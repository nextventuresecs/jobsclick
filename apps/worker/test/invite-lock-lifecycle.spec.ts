import { describe, it, expect, vi, beforeEach } from 'vitest';
import IORedisMock from 'ioredis-mock';
import { DelayedError, type Job } from 'bullmq';
import { InviteProcessor, type InviteWaveJobData } from '../src/processors/invite.processor.js';
import { WorkerSmsService } from '../src/sms/sms.service.js';

describe('InviteProcessor Lock & Idempotency Lifecycle (INFRA-10)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('aborts mid-batch when batch lock ownership is lost and preserves the new owner lock', async () => {
    const redis = new IORedisMock();
    const batchId = 'batch-lock-loss';
    const waveId = 'wave-lock-loss';
    const lockKey = `lock:invite-batch:${batchId}`;

    let claimIndex = 0;
    const rows = Array.from({ length: 12 }, (_, idx) => ({
      id: `inv-${idx}`,
      phone: `98765000${String(idx).padStart(2, '0')}`,
      language: 'en',
    }));

    const supabase = {
      rpc: vi.fn(async (fn: string) => {
        if (fn === 'reclaim_stale_sending_invitations') return { data: 0, error: null };
        if (fn === 'claim_pending_invitations') {
          const row = rows[claimIndex++];
          return { data: row ? [row] : [], error: null };
        }
        return { data: null, error: null };
      }),
      from: vi.fn((table: string) => ({
        select: () => ({
          eq: () => ({
            single: async () =>
              table === 'invite_waves'
                ? { data: { status: 'dispatched', batch_id: batchId, created_at: new Date().toISOString() }, error: null }
                : { data: { language: 'en' }, error: null },
            maybeSingle: async () => ({ data: { status: 'dispatched' }, error: null }),
          }),
        }),
        update: () => ({ eq: async () => ({ error: null }) }),
      })),
    };

    const sendSpy = vi.spyOn(WorkerSmsService.prototype, 'sendInviteSms').mockImplementation(async () => {
      // Simulate lock expiry + takeover by another worker after 5 sends
      if (sendSpy.mock.calls.length === 5) {
        await redis.set(lockKey, 'other-worker-token', 'EX', 120);
      }
      return { success: true, messageId: `msg-${sendSpy.mock.calls.length}` };
    });

    const processor = new InviteProcessor(redis as never, supabase as never);
    const job = {
      id: 'job-owner-1',
      data: { waveId, batchId, waveSize: 12, costPerSmsInr: 0.2 },
      attemptsMade: 0,
      updateProgress: vi.fn().mockResolvedValue(undefined),
    } as unknown as Job<InviteWaveJobData>;

    const res = await processor.process(job);

    expect(res.status).toBe('failed');
    // Aborted at the 5-item ownership check before sending items 6..11
    expect(sendSpy).toHaveBeenCalledTimes(5);
    // Ownership-checked Lua release must NOT delete the other worker's lock
    expect(await redis.get(lockKey)).toBe('other-worker-token');
  });

  it('prevents two concurrent workers on the same wave via Redis lock + DelayedError', async () => {
    const redis = new IORedisMock();
    const batchId = 'batch-two-workers';
    const lockKey = `lock:invite-batch:${batchId}`;
    await redis.set(lockKey, 'worker-1-token', 'EX', 120);

    const supabase = {
      rpc: vi.fn(async () => ({ data: 0, error: null })),
      from: vi.fn(() => ({
        select: () => ({
          eq: () => ({
            single: async () => ({
              data: { status: 'dispatched', batch_id: batchId, created_at: new Date().toISOString() },
              error: null,
            }),
          }),
        }),
        update: () => ({ eq: async () => ({ error: null }) }),
      })),
    };

    const sendSpy = vi.spyOn(WorkerSmsService.prototype, 'sendInviteSms');
    const processor = new InviteProcessor(redis as never, supabase as never);
    const moveToDelayed = vi.fn().mockResolvedValue(undefined);
    const job2 = {
      id: 'worker-2-job',
      token: 'bull-token-2',
      data: { waveId: 'wave-2', batchId, waveSize: 5, costPerSmsInr: 0.2 },
      attemptsMade: 0,
      moveToDelayed,
    } as unknown as Job<InviteWaveJobData>;

    await expect(processor.process(job2)).rejects.toBeInstanceOf(DelayedError);
    expect(moveToDelayed).toHaveBeenCalledTimes(1);
    expect(sendSpy).not.toHaveBeenCalled();
  });

  it('does not re-send an invitation stuck in sending state after crash before mark until reaped', async () => {
    const redis = new IORedisMock();
    const batchId = 'batch-crash-after-send';

    // Simulate invitation already claimed ('sending') by a crashed worker;
    // claim_pending_invitations only returns status='pending' rows.
    const dbRows = [{ id: 'inv-crashed', status: 'sending', phone: '9876500099', language: 'en' }];
    const supabase = {
      rpc: vi.fn(async (fn: string) => {
        if (fn === 'reclaim_stale_sending_invitations') return { data: 0, error: null };
        if (fn === 'claim_pending_invitations') {
          const pending = dbRows.filter((r) => r.status === 'pending');
          return { data: pending.slice(0, 1), error: null };
        }
        return { data: null, error: null };
      }),
      from: vi.fn((table: string) => ({
        select: () => ({
          eq: () => ({
            single: async () =>
              table === 'invite_waves'
                ? { data: { status: 'dispatched', batch_id: batchId, created_at: new Date().toISOString() }, error: null }
                : { data: { language: 'en' }, error: null },
            maybeSingle: async () => ({ data: { status: 'dispatched' }, error: null }),
          }),
        }),
        update: () => ({ eq: async () => ({ error: null }) }),
      })),
    };

    const sendSpy = vi.spyOn(WorkerSmsService.prototype, 'sendInviteSms');
    const processor = new InviteProcessor(redis as never, supabase as never);
    const job = {
      id: 'job-recovery',
      data: { waveId: 'wave-crash', batchId, waveSize: 1, costPerSmsInr: 0.2 },
      attemptsMade: 0,
      updateProgress: vi.fn().mockResolvedValue(undefined),
    } as unknown as Job<InviteWaveJobData>;

    const res = await processor.process(job);
    expect(res.sentCount).toBe(0);
    expect(sendSpy).not.toHaveBeenCalled();
  });
});
