import { QUEUE_NAMES, type QueueName } from '@indian-job-portal/validation';

export const INSTITUTION_EVIDENCE_CLEANUP_JOB = 'institution-evidence-cleanup';

export interface CanonicalScheduleSpec {
  id: string;
  queueName: QueueName;
  everyMs: number;
  data: Record<string, unknown>;
}

/**
 * Single source of truth for all recurring BullMQ job schedulers (INFRA-12).
 * No per-type outbox polling loops; outbox polling is consolidated.
 */
export const CANONICAL_SCHEDULERS: readonly CanonicalScheduleSpec[] = [
  {
    id: 'reconcile-periodic',
    queueName: QUEUE_NAMES.PAYMENTS_RECONCILE,
    everyMs: 10 * 60_000,
    data: {},
  },
  {
    id: 'expire-periodic',
    queueName: QUEUE_NAMES.PAYMENTS_EXPIRE,
    everyMs: 60 * 60_000,
    data: { olderThanHours: 48 },
  },
  {
    id: 'outbox-periodic',
    queueName: QUEUE_NAMES.PAYMENTS_INVOICE_OUTBOX,
    everyMs: 60_000,
    data: { batchLimit: 20 },
  },
  {
    id: 'dispatch-outbox-periodic',
    queueName: QUEUE_NAMES.DISPATCH_OUTBOX,
    everyMs: 60_000,
    data: { batchLimit: 20 },
  },
  {
    id: INSTITUTION_EVIDENCE_CLEANUP_JOB,
    queueName: QUEUE_NAMES.DISPATCH_OUTBOX,
    everyMs: 15 * 60_000,
    data: {},
  },
  {
    id: 'broadcast-watchdog',
    queueName: QUEUE_NAMES.BROADCAST,
    everyMs: 15 * 60_000,
    data: { staleHours: 6 },
  },
] as const;
