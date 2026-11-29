import { z } from 'zod';
import { isStaging } from './runtime-env.js';

/**
 * Canonical BullMQ queue registry shared between apps/api, Bull-Board, and apps/worker.
 * Keeping queue names and retry policies in one module prevents registry drift.
 */
export const QUEUE_NAMES = {
  BULK_IMPORT: 'bulk-import',
  INVITE_WAVE: 'invite-wave',
  PDF_GENERATOR: 'pdf-generator',
  BROADCAST: 'broadcast-queue',
  ALERTS: 'alerts-queue',
  PAYMENTS_RECONCILE: 'payments-reconcile',
  PAYMENTS_EXPIRE: 'payments-expire',
  PAYMENTS_REFUND: 'payments-refund',
  PAYMENTS_INVOICE_OUTBOX: 'payments-invoice-outbox',
  PRIVACY_ERASURE: 'privacy-erasure',
  DISPATCH_OUTBOX: 'dispatch-outbox',
} as const;

export type QueueName = (typeof QUEUE_NAMES)[keyof typeof QUEUE_NAMES];

export const MVP_QUEUE_NAMES = [
  QUEUE_NAMES.BULK_IMPORT,
  QUEUE_NAMES.INVITE_WAVE,
  QUEUE_NAMES.PDF_GENERATOR,
] as const;

export const P2_PAYMENT_QUEUE_NAMES = [
  QUEUE_NAMES.PAYMENTS_RECONCILE,
  QUEUE_NAMES.PAYMENTS_EXPIRE,
  QUEUE_NAMES.PAYMENTS_REFUND,
  QUEUE_NAMES.PAYMENTS_INVOICE_OUTBOX,
] as const;

export const DEFAULT_BULLMQ_RETRY_OPTIONS = {
  attempts: 3,
  backoff: {
    type: 'exponential' as const,
    delay: 1000,
  },
  removeOnComplete: { age: 86400, count: 1000 },
  removeOnFail: { age: 604800, count: 1000 },
};

export const PAYMENTS_BULLMQ_JOB_OPTIONS = {
  attempts: 3,
  backoff: {
    type: 'exponential' as const,
    delay: 1000,
  },
  removeOnComplete: { age: 86400, count: 1000 },
  removeOnFail: { age: 604800, count: 1000 },
};

export interface QueueRetentionPolicy {
  removeOnComplete: { age: number; count: number };
  removeOnFail: { age: number; count: number };
}

/**
 * Env-aware BullMQ retention policy (INFRA-11 / B11):
 * - staging: completed 1h / 100, failed 24h / 200
 * - production/default: completed 24h / 1000, failed 7d / 1000
 * Every queue enforces BOTH age AND count caps.
 */
export function resolveQueueRetention(
  env: Record<string, string | undefined> = process.env,
): QueueRetentionPolicy {
  if (isStaging(env)) {
    return {
      removeOnComplete: { age: 3600, count: 100 },
      removeOnFail: { age: 86400, count: 200 },
    };
  }
  return {
    removeOnComplete: { age: 86400, count: 1000 },
    removeOnFail: { age: 604800, count: 1000 },
  };
}

export function getQueueJobOptions(
  queueName: QueueName,
  env: Record<string, string | undefined> = process.env,
) {
  const base = P2_PAYMENT_QUEUE_NAMES.includes(queueName as (typeof P2_PAYMENT_QUEUE_NAMES)[number])
    ? PAYMENTS_BULLMQ_JOB_OPTIONS
    : DEFAULT_BULLMQ_RETRY_OPTIONS;
  const retention = resolveQueueRetention(env);
  return {
    ...base,
    ...retention,
  };
}

const PII_PAYLOAD_KEYS = new Set(['phone', 'email', 'csvContent', 'fullName', 'recipients']);

/**
 * Strips PII / inline CSV fields from job payloads for failed-job diagnostics & DPDP compliance.
 */
export function sanitizeFailedJobData(data: unknown): Record<string, unknown> {
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    return {};
  }
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(data as Record<string, unknown>)) {
    if (PII_PAYLOAD_KEYS.has(key)) {
      out[key] = '[REDACTED]';
    } else {
      out[key] = value;
    }
  }
  return out;
}

export const generatePdfTaskPayloadSchema = z.object({
  seekerId: z.string().min(1).max(128),
  fullName: z.string().min(1).max(200),
  seekerType: z.string().min(1).max(64),
  city: z.string().max(120).default(''),
  skills: z.array(z.string().max(80)).max(100).default([]),
  updatedAt: z.number().int().nonnegative().optional(),
});

export type GeneratePdfTaskPayload = z.infer<typeof generatePdfTaskPayloadSchema>;
