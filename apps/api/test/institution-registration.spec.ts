import { describe, expect, it, vi } from 'vitest';
import { FastifyAdapter, type NestFastifyApplication } from '@nestjs/platform-fastify';
import { Test } from '@nestjs/testing';
import { InstitutionRegistrationController } from '../src/auth/institution-registration.controller.js';
import { InstitutionRegistrationService } from '../src/auth/institution-registration.service.js';
import { AuthService } from '../src/auth/auth.service.js';
import type { EmailOtpService } from '../src/auth/email-otp.service.js';
import type { OtpRedisService } from '../src/auth/otp-redis.service.js';
import type { UserRepository } from '../src/database/repositories/user.repository.js';
import type { RateLimitService } from '../src/auth/rate-limit.service.js';
import type { TurnstileVerifier } from '../src/auth/turnstile.service.js';
import type { Database } from '@indian-job-portal/database';
import type { SupabaseClient } from '@supabase/supabase-js';

const phone = '9876514201';
const email = 'placement@example.com';
const code = '123456';
const contact = { phone, code, consentVersion: 'v1.2-2026-10' };
const onboarding = { institutionName: 'Test College', institutionType: 'degree_college', affiliation: 'Test Board', contactPerson: 'Test Officer' } as const;
const profile = { address: '1 Test Street', city: 'Indore', state: 'Madhya Pradesh', pincode: '452001' };

function setup() {
  const tokens = new Map<string, string>();
  const client = {
    set: vi.fn(async (key: string, value: string) => tokens.set(key, value)),
    get: vi.fn(async (key: string) => tokens.get(key) ?? null),
  };
  const redis = { client, verifyOtp: vi.fn().mockResolvedValue({ status: 'SUCCESS' }) };
  const auth = { sendRegistrationMobileOtp: vi.fn(), issueUserSession: vi.fn().mockResolvedValue({ accessToken: 'workspace-token' }) };
  const users = { findByPhone: vi.fn().mockResolvedValue(null), findById: vi.fn(), findByEmail: vi.fn().mockResolvedValue(null) };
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
  it('binds both OTPs, resumes the draft after a fresh mobile proof and only issues a workspace session after completion', async () => {
    const { service, auth, users, emailOtp, redis, rpc } = setup();
    auth.sendRegistrationMobileOtp.mockResolvedValue({ cooldownSeconds: 60 });
    const module = await Test.createTestingModule({
      controllers: [InstitutionRegistrationController],
      providers: [
        { provide: InstitutionRegistrationService, useValue: service },
        { provide: AuthService, useValue: auth },
      ],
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
      await expect(post('mobile/send', { phone, turnstileToken: 'challenge' })).resolves.toEqual({ cooldownSeconds: 60 });
      rpc.mockResolvedValueOnce({ data: { step: 'email' } });
      const { token, step } = await post('mobile/verify', contact);
      expect(step).toBe('email');
      expect(redis.verifyOtp).toHaveBeenCalledWith(`institution-registration:${phone}`, code);
      expect(auth.issueUserSession).not.toHaveBeenCalled();

      rpc.mockResolvedValueOnce({ data: { step: 'email' } });
      await post('email/send', { token, email, language: 'en', turnstileToken: 'challenge' });
      expect(emailOtp.sendOtp).toHaveBeenCalledWith(email, 'en', `institution-registration:${phone}`);
      rpc.mockResolvedValueOnce({ data: { step: 'onboarding' } });
      await expect(post('email/verify', { token, email, code })).resolves.toEqual({ step: 'onboarding' });
      expect(emailOtp.verifyOtp).toHaveBeenCalledWith(email, code, `institution-registration:${phone}`);
      rpc.mockResolvedValueOnce({ data: { step: 'profile' } });
      await expect(post('onboarding', { token, ...onboarding })).resolves.toEqual({ step: 'profile' });
      expect(auth.issueUserSession).not.toHaveBeenCalled();

      rpc.mockResolvedValueOnce({ data: { step: 'profile' } });
      const resumed = await post('mobile/verify', contact);
      expect(resumed.step).toBe('profile');
      expect(resumed.token).not.toBe(token);
      rpc.mockResolvedValueOnce({ data: { step: 'complete', userId: 'owner' } });
      users.findById.mockResolvedValue({ id: 'owner', role: 'intermediary', status: 'active', email, phone });
      await expect(post('profile', { token: resumed.token, ...profile })).resolves.toEqual({ accessToken: 'workspace-token' });
      expect(auth.issueUserSession).toHaveBeenCalledOnce();
    } finally {
      await app.close();
    }
  });

  it('requires mobile proof and keeps existing accounts out of registration', async () => {
    const { service, users, auth, rpc } = setup();
    await expect(service.complete({ token: 'missing', ...profile })).rejects.toThrow('REGISTRATION_SESSION_EXPIRED');
    users.findByPhone.mockResolvedValue({ id: 'existing' });
    await expect(service.verifyMobile(contact)).rejects.toThrow('REGISTRATION_CONTACT_IN_USE');
    expect(rpc).not.toHaveBeenCalled();
    expect(auth.issueUserSession).not.toHaveBeenCalled();
  });
});
