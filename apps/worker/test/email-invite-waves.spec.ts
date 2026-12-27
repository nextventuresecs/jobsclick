import { describe, expect, it, vi } from 'vitest';
import type { Job } from 'bullmq';
import type { SupabaseClient } from '@supabase/supabase-js';
import IORedisMock from 'ioredis-mock';
import { InviteProcessor, type InviteWaveJobData } from '../src/processors/invite.processor.js';
import { WorkerEmailService } from '../src/email/email.service.js';

describe('PR 4: Email-only student invite waves (BULK-02, BULK-03)', () => {
  it('claims pending email-only rows via claim_pending_email_invitations and dispatches zero-SMS-cost email once', async () => {
    const updateMock = vi.fn().mockReturnValue({
      eq: vi.fn().mockResolvedValue({ error: null }),
    });
    const rpcMock = vi.fn().mockImplementation(async (name: string) => {
      if (name === 'claim_pending_email_invitations') {
        // First call returns one email-only student row; second call returns empty (idempotent stop).
        const calls = rpcMock.mock.calls.filter(([fn]) => fn === 'claim_pending_email_invitations');
        return calls.length === 1
          ? { data: [{ id: 'inv-email-1', email: 'student@college.edu', language: 'hi' }], error: null }
          : { data: [], error: null };
      }
      return { data: 0, error: null };
    });

    const supabase = {
      from: vi.fn().mockImplementation((table: string) => {
        if (table === 'invite_waves') {
          return {
            select: () => ({
              eq: () => ({
                single: async () => ({
                  data: {
                    id: 'wave-email-1',
                    batch_id: 'batch-1',
                    channel: 'email',
                    status: 'processing',
                    sent_count: 0,
                    failed_count: 0,
                  },
                  error: null,
                }),
                maybeSingle: async () => ({
                  data: { status: 'processing' },
                  error: null,
                }),
              }),
            }),
            update: updateMock,
          };
        }
        if (table === 'bulk_import_batches') {
          return {
            select: () => ({
              eq: () => ({
                maybeSingle: async () => ({ data: { language: 'en' }, error: null }),
              }),
            }),
          };
        }
        return {
          update: () => ({
            eq: async () => ({ error: null }),
          }),
        };
      }),
      rpc: rpcMock,
    } as unknown as SupabaseClient;

    const sendSpy = vi
      .spyOn(WorkerEmailService.prototype, 'sendStudentRosterInvite')
      .mockResolvedValue({ success: true, messageId: 'resend-msg-1' });

    const processor = new InviteProcessor(new IORedisMock(), supabase);
    let result;
    try {
      result = await processor.process({
        data: {
          waveId: 'wave-email-1',
          batchId: 'batch-1',
          waveSize: 5,
          channel: 'email',
          costPerSmsInr: 0,
        },
      } as Job<InviteWaveJobData>);
    } finally {
      expect(sendSpy).toHaveBeenCalledWith('student@college.edu', 'inv-email-1', 'hi');
      sendSpy.mockRestore();
    }

    expect(rpcMock).toHaveBeenCalledWith('claim_pending_email_invitations', {
      p_batch_id: 'batch-1',
      p_wave_id: 'wave-email-1',
      p_limit: 1,
    });
    expect(result.sentCount).toBe(1);
    expect(result.totalCostInr).toBe(0);
    expect(result.status).toBe('completed');
  });

  it('builds localized EN/HI student invite emails linking to the correct locale route with idempotencyKey', async () => {
    const emailService = new WorkerEmailService();
    const sendEmailSpy = vi
      .spyOn(emailService, 'sendEmail')
      .mockResolvedValue({ success: true, messageId: 'm-1' });

    await emailService.sendStudentRosterInvite('a@college.edu', 'inv-99', 'hi');
    expect(sendEmailSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        to: 'a@college.edu',
        idempotencyKey: 'student-invite/inv-99',
        subject: 'JobsClick छात्र आमंत्रण',
        text: expect.stringContaining('/hi/workspace?invite=student'),
      }),
    );

    await emailService.sendStudentRosterInvite('b@college.edu', 'inv-100', 'en');
    expect(sendEmailSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        to: 'b@college.edu',
        idempotencyKey: 'student-invite/inv-100',
        subject: 'JobsClick student invitation',
        text: expect.stringContaining('/workspace?invite=student'),
      }),
    );

    sendEmailSpy.mockRestore();
  });
});
