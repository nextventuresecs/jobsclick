import { describe, it, expect, vi, afterEach } from 'vitest';
import { AdminService } from '../src/admin/admin.service.js';
import { PrivacyErasureRepository } from '../src/database/repositories/privacy-erasure.repository.js';

describe('Durable Outbox Dispatch (INFRA-13)', () => {
  const prevFlag = process.env['OUTBOX_DURABLE_DISPATCH'];

  afterEach(() => {
    if (prevFlag === undefined) delete process.env['OUTBOX_DURABLE_DISPATCH'];
    else process.env['OUTBOX_DURABLE_DISPATCH'] = prevFlag;
  });

  it('recovers from commit-then-enqueue-fail on privacy erasure without stranding', async () => {
    process.env['OUTBOX_DURABLE_DISPATCH'] = 'true';
    const rpc = vi.fn(async (fn: string) => {
      if (fn === 'rpc_create_privacy_erasure_with_outbox') {
        return {
          data: [
            {
              request_id: 'req-100',
              user_id: 'user-100',
              status: 'pending',
              reason: 'moving',
              requested_at: '2026-11-29T00:00:00.000Z',
              created: true,
              outbox_id: 'outbox-100',
            },
          ],
          error: null,
        };
      }
      return { data: null, error: null };
    });
    const repo = new PrivacyErasureRepository({ rpc } as never, false);
    const queueService = {
      publishPrivacyErasureJob: vi.fn().mockRejectedValue(new Error('QUEUE_UNAVAILABLE')),
    };
    const service = new AdminService(
      { append: vi.fn().mockResolvedValue(undefined) } as never,
      undefined,
      undefined,
      undefined,
      undefined,
      repo,
      queueService as never,
    );

    const res = await service.requestAccountDeletion('user-100', 'moving');
    expect(res).toEqual({
      id: 'req-100',
      status: 'pending',
      requestedAt: '2026-11-29T00:00:00.000Z',
    });
    expect(queueService.publishPrivacyErasureJob).toHaveBeenCalledWith({
      requestId: 'req-100',
      userId: 'user-100',
      jobId: 'outbox-100',
    });
    expect(rpc).not.toHaveBeenCalledWith('rpc_complete_dispatch_outbox', expect.anything());
  });

  it('marks dispatch_outbox completed immediately when enqueue succeeds', async () => {
    process.env['OUTBOX_DURABLE_DISPATCH'] = 'true';
    const rpc = vi.fn(async (fn: string) => {
      if (fn === 'rpc_create_privacy_erasure_with_outbox') {
        return {
          data: [
            {
              request_id: 'req-101',
              user_id: 'user-101',
              status: 'pending',
              reason: null,
              requested_at: '2026-11-29T00:00:00.000Z',
              created: true,
              outbox_id: 'outbox-101',
            },
          ],
          error: null,
        };
      }
      return { data: null, error: null };
    });
    const repo = new PrivacyErasureRepository({ rpc } as never, false);
    const queueService = {
      publishPrivacyErasureJob: vi.fn().mockResolvedValue({ id: 'outbox-101' }),
    };
    const service = new AdminService(
      { append: vi.fn().mockResolvedValue(undefined) } as never,
      undefined,
      undefined,
      undefined,
      undefined,
      repo,
      queueService as never,
    );

    await service.requestAccountDeletion('user-101');
    expect(rpc).toHaveBeenCalledWith('rpc_complete_dispatch_outbox', { p_id: 'outbox-101' });
  });
});
