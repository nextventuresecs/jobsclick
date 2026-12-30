import 'reflect-metadata';
import { describe, expect, it, vi } from 'vitest';
import { BadRequestException, HttpException } from '@nestjs/common';
import { ROLES_KEY } from '../src/auth/guards/roles.guard.js';
import {
  createActorAuthorizationContext,
  isPlatformAdminContext,
  requirePermission,
} from '../src/auth/authorization-context.js';
import { ProfilesController } from '../src/profiles/profiles.controller.js';
import { EmailOtpService, type EmailOtpRedisClient } from '../src/auth/email-otp.service.js';
import type { EmailService } from '../src/email/email.service.js';
import type { OtpRedisService } from '../src/auth/otp-redis.service.js';

describe('PR 1: Authz & scoped email OTP prerequisites', () => {
  it('excludes msme_admin from platform-admin context and placement:read permission', () => {
    const msmeCtx = createActorAuthorizationContext('msme_1', 'msme_admin');
    const adminCtx = createActorAuthorizationContext('admin_1', 'admin');

    expect(isPlatformAdminContext(adminCtx)).toBe(true);
    expect(isPlatformAdminContext(msmeCtx)).toBe(false);
    expect(msmeCtx.permissions).not.toContain('placement:read');
    expect(() => requirePermission(msmeCtx, 'placement:read')).toThrow();
  });

  it('enforces @Roles metadata on PUT /profiles/business/me and PUT /profiles/institution/me', () => {
    const proto = ProfilesController.prototype;
    expect(Reflect.getMetadata(ROLES_KEY, proto.updateBusinessProfileMe)).toEqual([
      'employer',
      'admin',
    ]);
    expect(Reflect.getMetadata(ROLES_KEY, proto.updateInstitutionProfileMe)).toEqual([
      'institution',
      'intermediary',
      'admin',
    ]);
    expect(Reflect.getMetadata(ROLES_KEY, proto.updateInstitutionCms)).toEqual([
      'institution',
      'intermediary',
      'admin',
    ]);
  });

  it('isolates scoped email OTPs while sharing cooldown and daily rate limits', async () => {
    const kv = new Map<string, string>();
    const otpStore = new Map<string, string>();

    const redisClient: EmailOtpRedisClient = {
      get: vi.fn(async (key: string) => kv.get(key) ?? null),
      set: vi.fn(async (key: string, val: string, _m?: string, _t?: number, cond?: 'NX') => {
        if (cond === 'NX' && kv.has(key)) return null;
        kv.set(key, val);
        return 'OK';
      }),
      incr: vi.fn(async (key: string) => {
        const next = Number(kv.get(key) ?? '0') + 1;
        kv.set(key, String(next));
        return next;
      }),
      expire: vi.fn(async () => 1),
      del: vi.fn(async (key: string) => (kv.delete(key) ? 1 : 0)),
    };

    const otpRedisService = {
      client: redisClient,
      storeOtp: vi.fn(async (id: string, code: string) => {
        otpStore.set(id, code);
      }),
      deleteOtp: vi.fn(async (id: string) => {
        otpStore.delete(id);
      }),
      verifyOtp: vi.fn(async (id: string, code: string) => {
        if (otpStore.get(id) === code) {
          otpStore.delete(id);
          return { status: 'SUCCESS' };
        }
        return { status: 'INVALID' };
      }),
    } as unknown as OtpRedisService;

    const emailService = {
      sendEmail: vi.fn(async () => ({ success: true })),
    } as unknown as EmailService;

    const svc = new EmailOtpService(emailService, otpRedisService, redisClient);

    const sent = await svc.sendOtp('Staff@Example.edu', 'en', 'institution-staff-invite');
    expect(sent.success).toBe(true);
    expect(otpStore.has('institution-staff-invite:staff@example.edu')).toBe(true);

    // Same code must NOT verify under a different scope or unscoped flow
    await expect(
      svc.verifyOtp('staff@example.edu', sent.codeForTest!, 'other-scope'),
    ).rejects.toThrow(BadRequestException);
    await expect(svc.verifyOtp('staff@example.edu', sent.codeForTest!)).rejects.toThrow(
      BadRequestException,
    );

    // Cooldown is shared across scopes so switching scope cannot bypass it
    await expect(svc.sendOtp('staff@example.edu', 'en', 'other-scope')).rejects.toThrow(
      BadRequestException,
    );

    // Valid scoped code verifies once
    await expect(
      svc.verifyOtp('staff@example.edu', sent.codeForTest!, 'institution-staff-invite'),
    ).resolves.toEqual({ verified: true });

    // Shared daily cap blocks dispatch regardless of scope
    kv.delete('cooldown:email-otp:staff@example.edu');
    kv.set('ratelimit:email-otp:staff@example.edu', '5');
    await expect(
      svc.sendOtp('staff@example.edu', 'en', 'institution-staff-invite'),
    ).rejects.toThrow(HttpException);
  });
});
