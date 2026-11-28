import { describe, it, expect, vi, beforeEach } from 'vitest';
import { DispatchOutboxService } from '../src/outbox/dispatch-outbox.processor.js';

describe('DispatchOutboxService (INFRA-13)', () => {
  const makeQueues = () => ({
    bulkImportQueue: { add: vi.fn().mockResolvedValue({ id: 'job-1' }) },
    inviteWaveQueue: { add: vi.fn().mockResolvedValue({ id: 'job-2' }) },
    privacyErasureQueue: { add: vi.fn().mockResolvedValue({ id: 'job-3' }) },
  });

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('claims pending rows, enqueues with deterministic jobId = outbox.id, and marks dispatched', async () => {
    const queues = makeQueues();
    const pendingRows = [
      {
        id: 'outbox-erasure-1',
        topic: 'privacy-erasure',
        aggregate_id: 'req-1',
        payload: { requestId: 'req-1', userId: 'user-1' },
        attempts: 1,
        max_attempts: 5,
        created_at: new Date().toISOString(),
      },
      {
        id: 'outbox-bulk-1',
        topic: 'bulk-import',
        aggregate_id: 'batch-1',
        payload: { batchId: 'batch-1', source: 'web', storagePath: 'bulk/1.csv' },
        attempts: 1,
        max_attempts: 5,
        created_at: new Date().toISOString(),
      },
      {
        id: 'outbox-wave-1',
        topic: 'invite-wave',
        aggregate_id: 'wave-1',
        payload: { waveId: 'wave-1', batchId: 'batch-1', waveSize: 50 },
        attempts: 1,
        max_attempts: 5,
        created_at: new Date().toISOString(),
      },
    ];

    const rpc = vi.fn(async (fn: string) => {
      if (fn === 'rpc_claim_dispatch_outbox') return { data: pendingRows, error: null };
      if (fn === 'rpc_complete_dispatch_outbox') return { data: null, error: null };
      if (fn === 'rpc_dispatch_outbox_metrics') {
        return {
          data: [{ pending_count: 0, dead_count: 0, oldest_pending_age_seconds: 12 }],
          error: null,
        };
      }
      return { data: null, error: null };
    });

    const service = new DispatchOutboxService({ rpc } as never, queues);
    const res = await service.processBatch(20);

    expect(res).toEqual({
      processed: 3,
      dispatched: 3,
      failed: 0,
      dead: 0,
      oldestPendingAgeSeconds: 12,
    });
    expect(queues.privacyErasureQueue.add).toHaveBeenCalledWith(
      'erase-user',
      pendingRows[0].payload,
      expect.objectContaining({ jobId: 'outbox-erasure-1' }),
    );
    expect(queues.bulkImportQueue.add).toHaveBeenCalledWith(
      'bulk-import',
      pendingRows[1].payload,
      expect.objectContaining({ jobId: 'outbox-bulk-1' }),
    );
    expect(queues.inviteWaveQueue.add).toHaveBeenCalledWith(
      'invite-wave',
      pendingRows[2].payload,
      expect.objectContaining({ jobId: 'outbox-wave-1' }),
    );
    expect(rpc).toHaveBeenCalledWith('rpc_complete_dispatch_outbox', { p_id: 'outbox-erasure-1' });
    expect(rpc).toHaveBeenCalledWith('rpc_complete_dispatch_outbox', { p_id: 'outbox-bulk-1' });
    expect(rpc).toHaveBeenCalledWith('rpc_complete_dispatch_outbox', { p_id: 'outbox-wave-1' });
  });

  it('failure-injection: marks pending retry or dead when BullMQ enqueue fails (Redis down)', async () => {
    const queues = makeQueues();
    queues.privacyErasureQueue.add.mockRejectedValueOnce(new Error('ECONNREFUSED'));
    queues.bulkImportQueue.add.mockRejectedValueOnce(new Error('ECONNREFUSED'));

    const pendingRows = [
      {
        id: 'outbox-retry-1',
        topic: 'privacy-erasure',
        aggregate_id: 'req-retry',
        payload: { requestId: 'req-retry', userId: 'u-1' },
        attempts: 1,
        max_attempts: 5,
        created_at: new Date().toISOString(),
      },
      {
        id: 'outbox-dead-1',
        topic: 'bulk-import',
        aggregate_id: 'batch-dead',
        payload: { batchId: 'batch-dead', source: 'web', storagePath: 'p.csv' },
        attempts: 5,
        max_attempts: 5,
        created_at: new Date().toISOString(),
      },
    ];

    const rpc = vi.fn(async (fn: string, args?: Record<string, unknown>) => {
      if (fn === 'rpc_claim_dispatch_outbox') return { data: pendingRows, error: null };
      if (fn === 'rpc_fail_dispatch_outbox') {
        return { data: args?.p_id === 'outbox-dead-1' ? 'dead' : 'pending', error: null };
      }
      if (fn === 'rpc_dispatch_outbox_metrics') {
        return {
          data: [{ pending_count: 1, dead_count: 1, oldest_pending_age_seconds: 95 }],
          error: null,
        };
      }
      return { data: null, error: null };
    });

    const service = new DispatchOutboxService({ rpc } as never, queues);
    const res = await service.processBatch(20);

    expect(res).toEqual({
      processed: 2,
      dispatched: 0,
      failed: 1,
      dead: 1,
      oldestPendingAgeSeconds: 95,
    });
    expect(rpc).toHaveBeenCalledWith('rpc_fail_dispatch_outbox', {
      p_id: 'outbox-retry-1',
      p_error: 'ECONNREFUSED',
    });
    expect(rpc).toHaveBeenCalledWith('rpc_fail_dispatch_outbox', {
      p_id: 'outbox-dead-1',
      p_error: 'ECONNREFUSED',
    });
    expect(rpc).not.toHaveBeenCalledWith('rpc_complete_dispatch_outbox', expect.anything());
  });
});
