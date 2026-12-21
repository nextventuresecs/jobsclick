export type StartupErrorKind = 'permanent' | 'transient';

export interface StartupErrorClassification {
  kind: StartupErrorKind;
  reason: string;
}

const PERMANENT_PATTERNS: Array<{ pattern: RegExp; reason: string }> = [
  { pattern: /max requests limit exceeded|max daily request limit|quota exceeded/i, reason: 'REDIS_QUOTA_EXHAUSTED' },
  { pattern: /WRONGPASS|NOAUTH|ERR AUTH|NOPERM|invalid password/i, reason: 'REDIS_AUTH_FAILED' },
  { pattern: /CROSSSLOT/i, reason: 'REDIS_CLUSTER_CROSSSLOT' },
  { pattern: /Environment validation failed|REDIS_URL_|REDIS_RESOURCE_ID_|must not point to localhost|must use rediss:/i, reason: 'INVALID_CONFIGURATION' },
];

const TRANSIENT_PATTERNS: Array<{ pattern: RegExp; reason: string }> = [
  { pattern: /ECONNREFUSED|ETIMEDOUT|ENOTFOUND|ECONNRESET|EPIPE|EAI_AGAIN/i, reason: 'NETWORK_TRANSIENT' },
  { pattern: /Connection is closed|Stream isn't writeable|Command timed out/i, reason: 'REDIS_CONNECTION_TRANSIENT' },
  { pattern: /\b(LOADING|READONLY|BUSY|TRYAGAIN)\b/i, reason: 'REDIS_STATE_TRANSIENT' },
];

export function classifyStartupError(err: unknown): StartupErrorClassification {
  const message = err instanceof Error ? err.message : String(err);

  for (const { pattern, reason } of PERMANENT_PATTERNS) {
    if (pattern.test(message)) {
      return { kind: 'permanent', reason };
    }
  }
  for (const { pattern, reason } of TRANSIENT_PATTERNS) {
    if (pattern.test(message)) {
      return { kind: 'transient', reason };
    }
  }
  // Unknown startup errors default to transient with bounded wait so a brief blip can recover,
  // while still bounding total startup retries via maxTotalWaitMs.
  return { kind: 'transient', reason: 'UNKNOWN_STARTUP_ERROR' };
}

export interface RetryStartupOptions {
  baseDelayMs?: number;
  maxDelayMs?: number;
  maxTotalWaitMs?: number;
  sleep?: (ms: number) => Promise<void>;
  onRetry?: (attempt: number, delayMs: number, classification: StartupErrorClassification, err: Error) => void;
}

const defaultSleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

export async function retryStartupWithBackoff<T>(
  fn: (signal: AbortSignal) => Promise<T>,
  opts: RetryStartupOptions = {},
): Promise<T> {
  const baseDelayMs = opts.baseDelayMs ?? 1000;
  const maxDelayMs = opts.maxDelayMs ?? 15_000;
  const maxTotalWaitMs = opts.maxTotalWaitMs ?? 60_000;
  const sleep = opts.sleep ?? defaultSleep;
  const startedAt = Date.now();
  let attempt = 0;

  const controller = new AbortController();
  const timeoutError = Object.assign(new Error(`Startup exceeded ${maxTotalWaitMs}ms`), {
    startupReason: 'STARTUP_TIMEOUT',
    startupKind: 'transient',
  });
  let timer: ReturnType<typeof setTimeout> | undefined;
  const deadline = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      reject(timeoutError);
      controller.abort(timeoutError);
    }, maxTotalWaitMs);
  });

  try {
    while (true) {
      if (Date.now() - startedAt >= maxTotalWaitMs) throw timeoutError;
      try {
        return await Promise.race([fn(controller.signal), deadline]);
      } catch (rawErr) {
        if (controller.signal.aborted) throw timeoutError;
        const err = rawErr instanceof Error ? rawErr : new Error(String(rawErr));
        const classification = classifyStartupError(err);

        if (classification.kind === 'permanent') {
          throw Object.assign(err, { startupReason: classification.reason, startupKind: 'permanent' });
        }

        const remaining = maxTotalWaitMs - (Date.now() - startedAt);
        if (remaining <= 0) throw timeoutError;

        attempt++;
        const expDelay = Math.min(maxDelayMs, baseDelayMs * Math.pow(2, attempt - 1));
        const jitter = Math.floor(Math.random() * Math.min(500, expDelay * 0.25));
        const delayMs = Math.min(remaining, expDelay + jitter);
        opts.onRetry?.(attempt, delayMs, classification, err);
        await Promise.race([sleep(delayMs), deadline]);
      }
    }
  } finally {
    clearTimeout(timer);
  }
}

export interface DrainableWorker {
  pause: (doNotWaitActive?: boolean) => Promise<void>;
  close: (force?: boolean) => Promise<void>;
}

export interface DrainableCloseable {
  close: () => Promise<unknown>;
}

export async function gracefulDrain(params: {
  workers: DrainableWorker[];
  queues: Array<DrainableCloseable | undefined>;
  quitConnection: () => Promise<unknown>;
  timeoutMs?: number;
}): Promise<{ timedOut: boolean }> {
  const timeoutMs = params.timeoutMs ?? 25_000;

  // 1. Pause all workers immediately so no new jobs are picked up during drain.
  await Promise.allSettled(params.workers.map((w) => w.pause(true)));

  let timedOut = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const deadline = new Promise<'timeout'>((resolve) => {
    timer = setTimeout(() => {
      timedOut = true;
      resolve('timeout');
    }, timeoutMs);
    timer.unref();
  });

  // 2. Wait for active jobs + queue close up to timeoutMs.
  const closeAll = Promise.allSettled([
    ...params.workers.map((w) => w.close(false)),
    ...params.queues.map((q) => q?.close()),
  ]).then(() => 'closed' as const);

  await Promise.race([closeAll, deadline]);
  if (timer) clearTimeout(timer);

  // 3. Always quit Redis connection cleanly at the end.
  try {
    await Promise.race([params.quitConnection(), defaultSleep(2000)]);
  } catch {
    // Ignore connection quit errors during shutdown
  }

  return { timedOut };
}
