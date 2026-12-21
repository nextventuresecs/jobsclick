import { describe, it, expect, vi } from 'vitest';
import {
  classifyStartupError,
  retryStartupWithBackoff,
  gracefulDrain,
} from '../src/config/lifecycle.js';

describe('Worker Lifecycle (INFRA-08)', () => {
  it('classifies quota-exhausted and auth errors as permanent and fails fast without retrying', async () => {
    expect(classifyStartupError(new Error('ERR max requests limit exceeded')).kind).toBe('permanent');
    expect(classifyStartupError(new Error('WRONGPASS invalid username-password pair')).kind).toBe('permanent');
    expect(classifyStartupError(new Error('CROSSSLOT Keys in request')).kind).toBe('permanent');
    expect(classifyStartupError(new Error('connect ECONNREFUSED 127.0.0.1:6379')).kind).toBe('transient');

    const fn = vi.fn().mockRejectedValue(new Error('ERR max requests limit exceeded'));
    await expect(
      retryStartupWithBackoff(fn, {
        baseDelayMs: 1,
        maxTotalWaitMs: 500,
        sleep: async () => undefined,
      }),
    ).rejects.toThrow('max requests limit exceeded');
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it('retries transient startup errors with bounded backoff and recovers when dependency is ready', async () => {
    let calls = 0;
    const fn = vi.fn(async () => {
      calls++;
      if (calls < 3) throw new Error('connect ECONNREFUSED 127.0.0.1:6379');
      return 'ready';
    });
    const onRetry = vi.fn();

    const res = await retryStartupWithBackoff(fn, {
      baseDelayMs: 10,
      maxDelayMs: 40,
      maxTotalWaitMs: 2000,
      sleep: async () => undefined,
      onRetry,
    });

    expect(res).toBe('ready');
    expect(fn).toHaveBeenCalledTimes(3);
    expect(onRetry).toHaveBeenCalledTimes(2);
  });


  it('expires startup while a Redis readiness attempt is still pending', async () => {
    vi.useFakeTimers();
    try {
      const startup = retryStartupWithBackoff(() => new Promise(() => undefined), { maxTotalWaitMs: 50 });
      const result = startup.then(() => 'ready', (error: unknown) => error);
      await vi.advanceTimersByTimeAsync(50);
      expect(await Promise.race([result, Promise.resolve().then(() => 'pending')]))
        .toMatchObject({ startupReason: 'STARTUP_TIMEOUT' });
    } finally {
      vi.useRealTimers();
    }
  });

  it('pauses workers before closing and enforces graceful SIGTERM drain deadline', async () => {
    const order: string[] = [];
    const worker = {
      pause: vi.fn(async () => {
        order.push('pause');
      }),
      close: vi.fn(async () => {
        order.push('worker-close');
      }),
    };
    const queue = {
      close: vi.fn(async () => {
        order.push('queue-close');
      }),
    };
    const quitConnection = vi.fn(async () => {
      order.push('quit');
    });

    const res = await gracefulDrain({
      workers: [worker],
      queues: [queue],
      quitConnection,
      timeoutMs: 500,
    });

    expect(res.timedOut).toBe(false);
    expect(order[0]).toBe('pause');
    expect(order[order.length - 1]).toBe('quit');
    expect(worker.pause).toHaveBeenCalledWith(true);

    // Timeout enforcement when an active job hangs
    const hungWorker = {
      pause: vi.fn(async () => undefined),
      close: vi.fn(() => new Promise<void>(() => undefined)),
    };
    const timed = await gracefulDrain({
      workers: [hungWorker],
      queues: [],
      quitConnection: vi.fn(async () => undefined),
      timeoutMs: 25,
    });
    expect(timed.timedOut).toBe(true);
  });
});
