import { describe, it, expect } from 'vitest';
import type { ConnectionOptions } from 'bullmq';
import { QUEUE_NAMES } from '@indian-job-portal/validation';
import {
  getWorkerOptions,
  resolveWorkerPollingProfile,
  QUEUE_CONCURRENCY_DEFAULTS,
} from '../src/config/worker-options.js';

describe('Centralized Worker Options (INFRA-05)', () => {
  const dummyConn = {} as ConnectionOptions;

  it('defaults to BullMQ v6 defaults when WORKER_TUNED_POLLING is unset/false', () => {
    const profile = resolveWorkerPollingProfile({ NODE_ENV: 'production', APP_ENV: 'staging' });
    expect(profile.tuned).toBe(false);
    expect(profile.drainDelay).toBe(5);
    expect(profile.stalledInterval).toBe(30_000);
    expect(profile.lockDuration).toBe(30_000);
  });

  it('applies staging tuned profile (drainDelay 60s, stalledInterval 120s) when WORKER_TUNED_POLLING=true', () => {
    const opts = getWorkerOptions(
      QUEUE_NAMES.ALERTS,
      { NODE_ENV: 'production', APP_ENV: 'staging', WORKER_TUNED_POLLING: 'true' },
      { connection: dummyConn, prefix: 'test-prefix', autorun: false },
    );
    expect(opts.drainDelay).toBe(60);
    expect(opts.stalledInterval).toBe(120_000);
    expect(opts.lockDuration).toBe(60_000);
    expect(opts.concurrency).toBe(QUEUE_CONCURRENCY_DEFAULTS[QUEUE_NAMES.ALERTS]);
    expect(opts.prefix).toBe('test-prefix');
    expect(opts.autorun).toBe(false);
  });

  it('applies production tuned profile (drainDelay 20s, stalledInterval 30s) and extends lockDuration for long-running queues', () => {
    const stdOpts = getWorkerOptions(
      QUEUE_NAMES.PAYMENTS_RECONCILE,
      { NODE_ENV: 'production', APP_ENV: 'production', WORKER_TUNED_POLLING: 'true' },
      { connection: dummyConn },
    );
    expect(stdOpts.drainDelay).toBe(20);
    expect(stdOpts.stalledInterval).toBe(30_000);
    expect(stdOpts.lockDuration).toBe(30_000);
    expect(stdOpts.concurrency).toBe(2);

    const pdfOpts = getWorkerOptions(
      QUEUE_NAMES.PDF_GENERATOR,
      { NODE_ENV: 'production', APP_ENV: 'production', WORKER_TUNED_POLLING: 'true' },
      { connection: dummyConn },
    );
    expect(pdfOpts.concurrency).toBe(10);
    expect(pdfOpts.lockDuration).toBe(120_000);
    expect(pdfOpts.stalledInterval).toBe(120_000);
  });
});
