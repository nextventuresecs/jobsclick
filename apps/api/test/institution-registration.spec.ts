import { describe, expect, it, vi } from 'vitest';
import { FastifyAdapter, type NestFastifyApplication } from '@nestjs/platform-fastify';
import { Test } from '@nestjs/testing';
import { InstitutionRegistrationController } from '../src/auth/institution-registration.controller.js';
import { InstitutionRegistrationService } from '../src/auth/institution-registration.service.js';
import type { AuthService } from '../src/auth/auth.service.js';
import type { EmailOtpService } from '../src/auth/email-otp.service.js';
import type { OtpRedisService } from '../src/auth/otp-redis.service.js';
import type { UserRepository } from '../src/database/repositories/user.repository.js';
import type { RateLimitService } from '../src/auth/rate-limit.service.js';
import type { TurnstileVerifier } from '../src/auth/turnstile.service.js';
import type { Database } from '@indian-job-portal/database';
import type { SupabaseClient } from '@supabase/supabase-js';

const email = 'placement@example.edu.in';
const code = '123456';
const contact = { email, code, consentVersion: 'v1.2-2026-10' };
const onboarding = { institutionName: 'Test College', institutionType: 'degree_college', affiliation: 'Test Board', contactPerson: 'Test Officer' } as const;
const profile = { address: '1 Test Street', city: 'Indore', state: 'Madhya Pradesh', pincode: '452001' };

function setup() {
  const tokens = new Map<string, string>();
  const client = {
    set: vi.fn(async (key: string, value: string) => tokens.set(key, value)),
    get: vi.fn(async (key: string) => tokens.get(key) ?? null),
  };
  const redis = { client };
  const auth = { issueUserSession: vi.fn().mockResolvedValue({ accessToken: 'workspace-token' }) };
  const users = { findById: vi.fn(), findByEmail: vi.fn().mockResolvedValue(null) };
  const emailOtp = { sendOtp: vi.fn(), verifyOtp: vi.fn() };
  const rate = { checkVerifyIpRateLimit: vi.fn() };
  const turnstile = { verify: vi.fn().mockResolvedValue(true) };
  const rpc = vi.fn();
  const db = { rpc };
  const service = new InstitutionRegistrationService(
    auth as unknown as AuthService, redis as unknown as OtpRedisService, users as unknown as UserRepository,
    emailOtp as unknown as EmailOtpService, rate as unknown as RateLimitService,
    turnstile as unknown as TurnstileVerifier, db as unknown as SupabaseClient<Database>,
  );
  return { auth, redis, users, emailOtp, rate, turnstile, rpc, service };
}

describe('institution self-service registration', () => {
  it('verifies institutional email, resumes the draft after a fresh email proof and only issues a workspace session after completion', async () => {
    const { service, auth, users, emailOtp, rpc } = setup();
    const module = await Test.createTestingModule({
      controllers: [InstitutionRegistrationController],
      providers: [{ provide: InstitutionRegistrationService, useValue: service }],
    }).compile();
    const app = module.createNestApplication<NestFastifyApplication>(new FastifyAdapter());
    try {
      await app.init();
      const http = app.getHttpAdapter().getInstance();
      const post = async (path: string, payload: object) => {
        const result = await http.inject({ method: 'POST', url: '/auth/institution/register/' + path, payload });
        expect(result.statusCode).toBe(200);
        return result.json();
      };
      await expect(post('email/send', { email, turnstileToken: 'challenge' })).resolves.toEqual({ cooldownSeconds: 60 });
      expect(emailOtp.sendOtp).toHaveBeenCalledWith(email, 'en', 'institution-registration');
      rpc.mockResolvedValueOnce({ data: { step: 'onboarding' } });
      const { token, step } = await post('email/verify', contact);
      expect(step).toBe('onboarding');
      expect(token).toEqual(expect.any(String));
      expect(emailOtp.verifyOtp).toHaveBeenCalledWith(email, code, 'institution-registration');
      expect(auth.issueUserSession).not.toHaveBeenCalled();
      rpc.mockResolvedValueOnce({ data: { step: 'profile' } });
      await expect(post('onboarding', { token, ...onboarding })).resolves.toEqual({ step: 'profile' });
      expect(auth.issueUserSession).not.toHaveBeenCalled();

      rpc.mockResolvedValueOnce({ data: { step: 'profile' } });
      const resumed = await post('email/verify', contact);
      expect(resumed.step).toBe('profile');
      expect(resumed.token).not.toBe(token);
      rpc.mockResolvedValueOnce({ data: { step: 'complete', userId: 'owner' } });
      users.findById.mockResolvedValue({ id: 'owner', role: 'intermediary', status: 'active', email, phone: null, email_verified_at: 'verified', source: 'institution_registration_email' });
      await expect(post('profile', { token: resumed.token, ...profile })).resolves.toEqual({ accessToken: 'workspace-token' });
      expect(auth.issueUserSession).toHaveBeenCalledOnce();
    } finally {
      await app.close();
    }
  });

  it('requires email proof and keeps existing accounts out of registration', async () => {
    const { service, users, auth, rpc } = setup();
    await expect(service.complete({ token: 'missing', ...profile })).rejects.toThrow('REGISTRATION_SESSION_EXPIRED');
    users.findByEmail.mockResolvedValue({ id: 'existing' });
    await expect(service.verifyEmail(contact)).rejects.toThrow('REGISTRATION_CONTACT_IN_USE');
    expect(rpc).not.toHaveBeenCalled();
    expect(auth.issueUserSession).not.toHaveBeenCalled();
  });
});
