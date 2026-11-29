import { describe, it, expect, vi } from 'vitest';
import { CANONICAL_SCHEDULERS } from '../src/config/scheduler-matrix.js';
import { scheduleRepeatableJobs } from '../src/main.js';

describe('Scheduling Ownership Matrix (INFRA-12)', () => {
  it('defines unique scheduler IDs and positive intervals with no duplicates', () => {
    const ids = CANONICAL_SCHEDULERS.map((s) => s.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const s of CANONICAL_SCHEDULERS) {
      expect(s.everyMs).toBeGreaterThanOrEqual(60_000);
    }
  });

  it('registers each canonical scheduler once via upsertJobScheduler', async () => {
    const upsertJobScheduler = vi.fn().mockResolvedValue(undefined);
    const mockQueue = { upsertJobScheduler } as never;

    await scheduleRepeatableJobs({
      reconcileQueue: mockQueue,
      expireQueue: mockQueue,
      invoiceOutboxQueue: mockQueue,
      dispatchOutboxQueue: mockQueue,
      broadcastQueue: mockQueue,
    });

    expect(upsertJobScheduler).toHaveBeenCalledTimes(CANONICAL_SCHEDULERS.length);
    for (const spec of CANONICAL_SCHEDULERS) {
      expect(upsertJobScheduler).toHaveBeenCalledWith(
        spec.id,
        { every: spec.everyMs },
        { name: spec.id, data: spec.data },
      );
    }
  });
});
