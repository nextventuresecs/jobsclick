import 'reflect-metadata';
import { describe, expect, it, vi } from 'vitest';
import { createHash } from 'node:crypto';
import { BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@indian-job-portal/database';
import { ROLES_KEY } from '../src/auth/guards/roles.guard.js';
import { InstitutionStaffController } from '../src/auth/institution-staff.controller.js';
import { InstitutionStaffService } from '../src/auth/institution-staff.service.js';
import type { AuthService } from '../src/auth/auth.service.js';
import type { UserRepository } from '../src/database/repositories/user.repository.js';
import type { EmailOtpService } from '../src/auth/email-otp.service.js';
import type { RateLimitService } from '../src/auth/rate-limit.service.js';
import type { TurnstileVerifier } from '../src/auth/turnstile.service.js';

const OWNER_ID = '11111111-1111-4111-8111-111111111111';
const STAFF_ID = '22222222-2222-4222-8222-222222222222';
const INVITE_ID = '33333333-3333-4333-8333-333333333333';
const INST_ID = '44444444-4444-4444-8444-444444444444';

function makeService(rpcImpl: ReturnType<typeof vi.fn>) {
  const auth = {
    issueUserSession: vi.fn().mockResolvedValue({ accessToken: 'tok_staff', user: { id: STAFF_ID } }),
  } as unknown as AuthService;
  const users = {
    findById: vi.fn().mockResolvedValue({ id: STAFF_ID, status: 'active', role: 'job_seeker' }),
  } as unknown as UserRepository;
  const emailOtp = {
    sendOtp: vi.fn().mockResolvedValue({ success: true, ttlSeconds: 300 }),
    verifyOtp: vi.fn().mockResolvedValue({ verified: true }),
  } as unknown as EmailOtpService;
  const rate = {
    checkVerifyIpRateLimit: vi.fn().mockResolvedValue(undefined),
  } as unknown as RateLimitService;
  const turnstile = {
    verify: vi.fn().mockResolvedValue(true),
  } as unknown as TurnstileVerifier;
  const db = { rpc: rpcImpl } as unknown as SupabaseClient<Database>;

  return {
    svc: new InstitutionStaffService(auth, users, emailOtp, rate, turnstile, db),
    auth,
    emailOtp,
    turnstile,
    rpcImpl,
  };
}

describe('PR 3: Institution Staff Invites & Basic Roster (INT-01, AUTH-01)', () => {
  it('enforces @Roles metadata on owner-only staff management routes', () => {
    const proto = InstitutionStaffController.prototype;
    expect(Reflect.getMetadata(ROLES_KEY, proto.issueStaffInvite)).toEqual([
      'institution',
      'intermediary',
    ]);
    expect(Reflect.getMetadata(ROLES_KEY, proto.listStaffInvites)).toEqual([
      'institution',
      'intermediary',
    ]);
    expect(Reflect.getMetadata(ROLES_KEY, proto.revokeStaffInvite)).toEqual([
      'institution',
      'intermediary',
    ]);
  });

  it('stores only SHA-256 hash of CSPRNG invite token and never leaks raw token to DB', async () => {
    const rpc = vi.fn().mockResolvedValue({
      data: [{ id: INVITE_ID, expires_at: '2027-01-03T00:00:00.000Z' }],
      error: null,
    });
    const { svc } = makeService(rpc);
    const issued = await svc.issueInvite(OWNER_ID, 'Teacher@College.EDU');

    expect(issued.token).toMatch(/^[a-f0-9]{64}$/);
    const expectedHash = createHash('sha256').update(issued.token).digest('hex');
    expect(rpc).toHaveBeenCalledWith('issue_institution_staff_invite', {
      p_actor: OWNER_ID,
      p_email: 'teacher@college.edu',
      p_token_hash: expectedHash,
    });
  });

  it('gates invite OTP dispatch with Turnstile action and masks email on preview', async () => {
    const token = 'a'.repeat(64);
    const rpc = vi.fn().mockResolvedValue({
      data: [{ institution_name: 'Govt ITI Pune', invited_email: 'teacher@college.edu' }],
      error: null,
    });
    const { svc, turnstile, emailOtp } = makeService(rpc);

    const preview = await svc.previewInvite(token);
    expect(preview).toEqual({
      institutionName: 'Govt ITI Pune',
      emailMasked: 'te***@college.edu',
    });

    await svc.sendInviteOtp({ token, language: 'hi', turnstileToken: 'ts-ok' }, '127.0.0.1');
    expect(turnstile.verify).toHaveBeenCalledWith(
      'ts-ok',
      '127.0.0.1',
      'institution_staff_invite',
    );
    expect(emailOtp.sendOtp).toHaveBeenCalledWith(
      'teacher@college.edu',
      'hi',
      'institution-staff-invite',
    );

    (turnstile.verify as ReturnType<typeof vi.fn>).mockResolvedValueOnce(false);
    await expect(
      svc.sendInviteOtp({ token, language: 'en', turnstileToken: 'ts-bad' }, '127.0.0.1'),
    ).rejects.toThrow(BadRequestException);
  });

  it('accepts invite only after scoped email OTP verification and issues staff session', async () => {
    const token = 'b'.repeat(64);
    const rpc = vi
      .fn()
      .mockResolvedValueOnce({
        data: [{ institution_name: 'Govt ITI Pune', invited_email: 'teacher@college.edu' }],
        error: null,
      })
      .mockResolvedValueOnce({
        data: [{ user_id: STAFF_ID, institution_id: INST_ID }],
        error: null,
      });
    const { svc, emailOtp, auth } = makeService(rpc);

    const res = await svc.acceptInvite(
      { token, code: '123456', consentVersion: 'v1.2-2026-10' },
      '127.0.0.1',
    );
    expect(emailOtp.verifyOtp).toHaveBeenCalledWith(
      'teacher@college.edu',
      '123456',
      'institution-staff-invite',
    );
    expect(auth.issueUserSession).toHaveBeenCalledTimes(1);
    expect(res).toEqual({ accessToken: 'tok_staff', user: { id: STAFF_ID } });
  });

  it('rejects non-UUID / unknown revoke and returns 403 for non-owner invite issuance', async () => {
    const rpc = vi.fn().mockResolvedValueOnce({ data: [], error: null }).mockResolvedValueOnce({
      data: false,
      error: null,
    });
    const { svc } = makeService(rpc);

    await expect(svc.issueInvite(OWNER_ID, 'x@college.edu')).rejects.toThrow(ForbiddenException);
    await expect(svc.revokeInvite(OWNER_ID, INVITE_ID)).rejects.toThrow(NotFoundException);
    await expect(svc.revokeInvite(OWNER_ID, 'not-a-uuid')).rejects.toThrow(BadRequestException);
  });
});
