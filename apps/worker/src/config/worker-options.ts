import type { ConnectionOptions, WorkerOptions } from 'bullmq';
import { getAppEnv, QUEUE_NAMES, type QueueName } from '@indian-job-portal/validation';

export interface ResolvedWorkerPollingProfile {
  tuned: boolean;
  drainDelay: number;
  stalledInterval: number;
  lockDuration: number;
  maxStalledCount: number;
}

export const QUEUE_CONCURRENCY_DEFAULTS: Record<QueueName, number> = {
  [QUEUE_NAMES.BULK_IMPORT]: 5,
  [QUEUE_NAMES.INVITE_WAVE]: 5,
  [QUEUE_NAMES.PDF_GENERATOR]: 10, // Keep at 10 until prod memory profiling justifies change (INFRA-05)
  [QUEUE_NAMES.BROADCAST]: 5,
  [QUEUE_NAMES.ALERTS]: 5,
  [QUEUE_NAMES.PAYMENTS_RECONCILE]: 2,
  [QUEUE_NAMES.PAYMENTS_EXPIRE]: 2,
  [QUEUE_NAMES.PAYMENTS_REFUND]: 5,
  [QUEUE_NAMES.PAYMENTS_INVOICE_OUTBOX]: 1,
  [QUEUE_NAMES.PRIVACY_ERASURE]: 2,
  [QUEUE_NAMES.DISPATCH_OUTBOX]: 1,
};

const LONG_RUNNING_QUEUES = new Set<QueueName>([
  QUEUE_NAMES.BULK_IMPORT,
  QUEUE_NAMES.PDF_GENERATOR,
  QUEUE_NAMES.INVITE_WAVE,
]);

export function resolveWorkerPollingProfile(
  env: Record<string, string | undefined>,
): ResolvedWorkerPollingProfile {
  const tuned = env['WORKER_TUNED_POLLING'] === 'true' || env['WORKER_TUNED_POLLING'] === '1';
  if (!tuned) {
    // BullMQ v6 defaults (preserved until WORKER_TUNED_POLLING=true is verified on staging)
    return {
      tuned: false,
      drainDelay: 5,
      stalledInterval: 30_000,
      lockDuration: 30_000,
      maxStalledCount: 1,
    };
  }

  const appEnv = getAppEnv(env);
  if (appEnv === 'staging') {
    return {
      tuned: true,
      drainDelay: 60,
      stalledInterval: 120_000,
      lockDuration: 60_000,
      maxStalledCount: 2,
    };
  }

  if (appEnv === 'production') {
    return {
      tuned: true,
      drainDelay: 20,
      stalledInterval: 30_000,
      lockDuration: 30_000,
      maxStalledCount: 2,
    };
  }

  return {
    tuned: true,
    drainDelay: 5,
    stalledInterval: 30_000,
    lockDuration: 30_000,
    maxStalledCount: 1,
  };
}

/**
 * Builds centralized BullMQ WorkerOptions for a given queue and environment.
 * Ensures lockDuration <= stalledInterval and gives long-running CPU/I/O queues
 * (bulk-import, pdf-generator, invite-wave) a 120s lockDuration when tuned.
 */
export function getWorkerOptions(
  queueName: QueueName,
  env: Record<string, string | undefined>,
  base: {
    connection: ConnectionOptions;
    prefix?: string;
    autorun?: boolean;
  },
): WorkerOptions {
  const profile = resolveWorkerPollingProfile(env);
  const concurrency = QUEUE_CONCURRENCY_DEFAULTS[queueName];

  let lockDuration = profile.lockDuration;
  let stalledInterval = profile.stalledInterval;

  if (profile.tuned && LONG_RUNNING_QUEUES.has(queueName)) {
    lockDuration = Math.max(lockDuration, 120_000);
    stalledInterval = Math.max(stalledInterval, lockDuration);
  }

  return {
    connection: base.connection,
    ...(base.prefix ? { prefix: base.prefix } : {}),
    ...(base.autorun !== undefined ? { autorun: base.autorun } : {}),
    concurrency,
    drainDelay: profile.drainDelay,
    stalledInterval,
    lockDuration,
    maxStalledCount: profile.maxStalledCount,
  };
}
