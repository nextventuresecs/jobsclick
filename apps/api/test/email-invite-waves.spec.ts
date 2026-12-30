import { describe, expect, it, vi } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@indian-job-portal/database';
import { inviteWaveSchema } from '@indian-job-portal/validation';
import { BulkService } from '../src/bulk/bulk.service.js';
import type { QstashService } from '../src/qstash/qstash.service.js';
import type { QueueService } from '../src/queue/queue.service.js';
import type { AuthenticatedUser } from '../src/auth/decorators/current-user.decorator.js';

describe('PR 4: BulkService email-only invite wave preview & schema', () => {
  it('accepts channel=email with costPerSmsInr=0 and defaults channel to sms', () => {
    expect(inviteWaveSchema.parse({ batchId: 'b1', waveSize: 10 }).channel).toBe('sms');
    const parsed = inviteWaveSchema.parse({
      batchId: 'b1',
      waveSize: 10,
      costPerSmsInr: 0,
      channel: 'email',
    });
    expect(parsed.channel).toBe('email');
    expect(parsed.costPerSmsInr).toBe(0);
  });

  it('previews only pending email-only rows with zero INR cost', async () => {
    const isSpy = vi.fn().mockReturnValue({
      not: vi.fn().mockResolvedValue({ count: 3, error: null }),
    });
    const supabase = {
      from: vi.fn().mockImplementation((table: string) => {
        if (table === 'bulk_import_batches') {
          return {
            select: () => ({
              eq: () => ({
                eq: () => ({
                  single: async () => ({
                    data: {
                      id: 'b-1',
                      created_by: 'inst-owner',
                      entity_type: 'student',
                      status: 'completed',
                      valid_rows: 5,
                    },
                    error: null,
                  }),
                }),
                single: async () => ({
                  data: {
                    id: 'b-1',
                    created_by: 'inst-owner',
                    entity_type: 'student',
                    status: 'completed',
                    valid_rows: 5,
                  },
                  error: null,
                }),
              }),
            }),
          };
        }
        return {
          select: () => ({
            eq: () => ({
              eq: () => ({ is: isSpy }),
            }),
          }),
        };
      }),
    } as unknown as SupabaseClient<Database>;

    const service = new BulkService(
      {} as unknown as QstashService,
      { publishInviteWaveJob: vi.fn() } as unknown as QueueService,
      undefined,
      supabase,
    );
    (service as unknown as { isTestMode: boolean }).isTestMode = false;
    const actor = { id: 'inst-owner', role: 'intermediary' } as AuthenticatedUser;
    const preview = await service.previewInviteWave(
      { batchId: 'b-1', waveSize: 2, costPerSmsInr: 0.2, channel: 'email' },
      actor,
    );

    expect(isSpy).toHaveBeenCalledWith('phone', null);
    expect(preview).toEqual({
      waveSize: 2,
      channel: 'email',
      costPerSmsInr: 0,
      totalCostInr: 0,
    });
  });
});
