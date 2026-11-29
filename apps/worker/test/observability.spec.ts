import { describe, it, expect, vi } from 'vitest';
import {
  WorkerMetricsSampler,
  resolveSampleIntervalMs,
  formatStructuredLog,
} from '../src/config/observability.js';

describe('Worker Observability Sampler (INFRA-14)', () => {
  it('clamps sample interval between 60s and 900s (default 300s) to avoid high-frequency Redis polling', () => {
    expect(resolveSampleIntervalMs({})).toBe(300_000);
    expect(resolveSampleIntervalMs({ METRICS_SAMPLE_INTERVAL_MS: '5000' })).toBe(60_000);
    expect(resolveSampleIntervalMs({ METRICS_SAMPLE_INTERVAL_MS: '120000' })).toBe(120_000);
    expect(resolveSampleIntervalMs({ METRICS_SAMPLE_INTERVAL_MS: '9999999' })).toBe(900_000);
  });

  it('skips sampling when another worker replica holds the leader lock', async () => {
    const sampler = new WorkerMetricsSampler(60_000);
    const queue = {
      name: 'invite-wave',
      getJobCounts: vi.fn(),
    };
    const snap = await sampler.sample([queue], Date.now(), async () => false);
    expect(snap).toBeNull();
    expect(queue.getJobCounts).not.toHaveBeenCalled();
  });

  it('samples queue depth, oldest waiting age, stalled/redis error counters, and emits PII-free JSON', async () => {
    const sampler = new WorkerMetricsSampler(30_000);
    sampler.recordRedisError();
    sampler.recordStalled('invite-wave');

    const now = 1_700_000_120_000;
    const queue = {
      name: 'invite-wave',
      getJobCounts: vi.fn().mockResolvedValue({ waiting: 3, active: 1, failed: 2, delayed: 0 }),
      getWaiting: vi.fn().mockResolvedValue([{ timestamp: now - 45_000 }]),
    };

    const snap = await sampler.sample([queue], now);
    expect(snap).not.toBeNull();
    expect(snap?.redisErrors).toBe(1);
    expect(snap?.queues[0]).toEqual({
      queue: 'invite-wave',
      waiting: 3,
      active: 1,
      failed: 2,
      delayed: 0,
      stalled: 1,
      oldestWaitingAgeSeconds: 45,
    });

    // Rate-limited within 30s window
    const skipped = await sampler.sample([queue], now + 10_000);
    expect(skipped).toBeNull();

    const json = formatStructuredLog(snap!);
    expect(() => JSON.parse(json)).not.toThrow();
    expect(json).not.toMatch(/rediss?:\/\/|password|phone|email/i);
  });
});
