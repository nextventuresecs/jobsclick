import { describe, it, expect } from 'vitest';
import {
  QUEUE_NAMES,
  DEFAULT_BULLMQ_RETRY_OPTIONS,
  PAYMENTS_BULLMQ_JOB_OPTIONS,
  resolveQueueRetention,
  getQueueJobOptions,
  sanitizeFailedJobData,
} from '../src/queues.js';

describe('Queue Retention & Payload Sanitization (INFRA-11 / B11)', () => {
  it('enforces both age and count on every queue in staging and production', () => {
    expect(DEFAULT_BULLMQ_RETRY_OPTIONS.removeOnComplete).toEqual({ age: 86400, count: 1000 });
    expect(DEFAULT_BULLMQ_RETRY_OPTIONS.removeOnFail).toEqual({ age: 604800, count: 1000 });
    expect(PAYMENTS_BULLMQ_JOB_OPTIONS.removeOnComplete).toEqual({ age: 86400, count: 1000 });
    expect(PAYMENTS_BULLMQ_JOB_OPTIONS.removeOnFail).toEqual({ age: 604800, count: 1000 });

    const stagingRetention = resolveQueueRetention({ APP_ENV: 'staging', NODE_ENV: 'production' });
    expect(stagingRetention).toEqual({
      removeOnComplete: { age: 3600, count: 100 },
      removeOnFail: { age: 86400, count: 200 },
    });

    const prodRetention = resolveQueueRetention({ APP_ENV: 'production', NODE_ENV: 'production' });
    expect(prodRetention).toEqual({
      removeOnComplete: { age: 86400, count: 1000 },
      removeOnFail: { age: 604800, count: 1000 },
    });

    for (const queueName of Object.values(QUEUE_NAMES)) {
      const opts = getQueueJobOptions(queueName, { APP_ENV: 'staging', NODE_ENV: 'production' });
      expect(opts.removeOnComplete.age).toBe(3600);
      expect(opts.removeOnComplete.count).toBe(100);
      expect(opts.removeOnFail.age).toBe(86400);
      expect(opts.removeOnFail.count).toBe(200);
    }
  });

  it('strips PII and inline csvContent from failed-job data, keeping IDs only', () => {
    const sanitized = sanitizeFailedJobData({
      batchId: 'b-1',
      waveId: 'w-1',
      userId: 'u-1',
      phone: '9876543210',
      email: 'user@example.com',
      csvContent: 'phone,name\n9876543210,Test',
      fullName: 'Test User',
      recipients: [{ businessProfileId: 'bp-1', phone: '9876543210', idempotencyKey: 'k1' }],
    });

    expect(sanitized.batchId).toBe('b-1');
    expect(sanitized.waveId).toBe('w-1');
    expect(sanitized.userId).toBe('u-1');
    expect(sanitized.phone).toBe('[REDACTED]');
    expect(sanitized.email).toBe('[REDACTED]');
    expect(sanitized.csvContent).toBe('[REDACTED]');
    expect(sanitized.fullName).toBe('[REDACTED]');
    expect(sanitized.recipients).toBe('[REDACTED]');
  });
});
