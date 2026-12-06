import { Test } from '@nestjs/testing';
import { describe, expect, it, vi } from 'vitest';
import { OTP_TURNSTILE_ACTIONS, VerifyInstitutionOtpSchema } from '@indian-job-portal/validation';
import { AuthService } from '../src/auth/auth.service.js';
import { EmailOtpService } from '../src/auth/email-otp.service.js';
import { JwtService } from '../src/auth/jwt.service.js';
import { OtpGenerator } from '../src/auth/otp-generator.service.js';
import { OtpRedisService } from '../src/auth/otp-redis.service.js';
import { RateLimitService } from '../src/auth/rate-limit.service.js';
import { SmsGateway } from '../src/auth/sms.service.js';
import { TurnstileVerifier } from '../src/auth/turnstile.service.js';
import { UserRepository } from '../src/database/repositories/user.repository.js';

const institution = {
  id: 'institution-owner', email: 'placement@example.com', phone: '9876514201',
  role: 'intermediary', status: 'active',
};

async function setup() {
  const users = {
    findByEmail: vi.fn().mockResolvedValue(institution),
    findByPhone: vi.fn().mockResolvedValue(institution),
    create: vi.fn(),
  };
  const otp = {
    verifyOtp: vi.fn().mockResolvedValue({ status: 'VALID' }),
    storeOtp: vi.fn(), setSession: vi.fn(), setAuthState: vi.fn(),
  };
  const rates = {
    checkVerifyIpRateLimit: vi.fn(),
    checkAndIncrementOtpLimits: vi.fn().mockResolvedValue({ uniqueMember: 'fixture' }),
  };
  const sms = { sendOtp: vi.fn().mockResolvedValue({ success: true }) };
  const turnstile = { verify: vi.fn().mockResolvedValue(true) };
  const module = await Test.createTestingModule({
    providers: [
      AuthService,
      { provide: UserRepository, useValue: users },
      { provide: OtpRedisService, useValue: otp },
      { provide: RateLimitService, useValue: rates },
      { provide: SmsGateway, useValue: sms },
      { provide: TurnstileVerifier, useValue: turnstile },
      { provide: OtpGenerator, useValue: { generate: () => '123456' } },
      { provide: JwtService, useValue: { signAccessToken: () => 'signed-test-token' } },
      { provide: EmailOtpService, useValue: {} },
    ],
  }).compile();
  return { auth: module.get(AuthService), users, otp, rates, sms, turnstile };
}

describe('existing institution sign-in', () => {
  it('signs in the existing account using a canonical email and its assigned mobile', async () => {
    const { auth, otp, users } = await setup();
    const input = VerifyInstitutionOtpSchema.parse({ email: ' Placement@EXAMPLE.com ', code: '123456' });

    await expect(auth.verifyInstitutionOtp(input)).resolves.toMatchObject({
      user: { id: institution.id, role: 'intermediary' },
    });
    expect(otp.verifyOtp).toHaveBeenCalledWith(institution.phone, '123456');
    expect(users.create).not.toHaveBeenCalled();
  });

  it.each([null, { ...institution, role: 'employer' }, { ...institution, status: 'disabled' }])(
    'denies a missing or ineligible institution account', async (account) => {
      const { auth, users, otp, rates } = await setup();
      users.findByEmail.mockResolvedValue(account);

      await expect(auth.verifyInstitutionOtp({ email: institution.email, code: '123456' })).rejects.toThrow('OTP_CHALLENGE_FAILED');
      expect(rates.checkVerifyIpRateLimit).toHaveBeenCalledOnce();
      expect(otp.verifyOtp).not.toHaveBeenCalled();
      expect(users.create).not.toHaveBeenCalled();
    },
  );

  it('denies session creation when the mobile account changed after the email lookup', async () => {
    const { auth, users, otp } = await setup();
    users.findByPhone.mockResolvedValue(null);

    await expect(auth.verifyInstitutionOtp({ email: institution.email, code: '123456' })).rejects.toThrow('OTP_CHALLENGE_FAILED');
    expect(otp.setSession).not.toHaveBeenCalled();
    expect(users.create).not.toHaveBeenCalled();
  });

  it('checks Turnstile and existing phone limits before sending to the registered mobile', async () => {
    const { auth, users, rates, sms, turnstile } = await setup();
    const input = { email: institution.email, language: 'hi', turnstileToken: 'fixture' } as const;

    await expect(auth.sendInstitutionOtp(input, '127.0.0.1')).resolves.toEqual({ cooldownSeconds: 60 });
    expect(turnstile.verify).toHaveBeenCalledWith('fixture', '127.0.0.1', OTP_TURNSTILE_ACTIONS.institutionOtp);
    expect(rates.checkAndIncrementOtpLimits).toHaveBeenCalledWith(institution.phone, '127.0.0.1');
    expect(sms.sendOtp).toHaveBeenCalledWith({ phone: institution.phone, otp: '123456', language: 'hi' });

    users.findByEmail.mockResolvedValue(null);
    await expect(auth.sendInstitutionOtp(input)).resolves.toEqual({ cooldownSeconds: 60 });
    expect(sms.sendOtp).toHaveBeenCalledOnce();
  });

  it('uses the common phone limits but keeps registration OTPs separate from sign-in', async () => {
    const { auth, otp, rates, turnstile } = await setup();
    await auth.sendRegistrationMobileOtp({ phone: institution.phone, language: 'en', turnstileToken: 'fixture' }, '127.0.0.1');
    expect(turnstile.verify).toHaveBeenCalledWith('fixture', '127.0.0.1', OTP_TURNSTILE_ACTIONS.institutionRegistrationMobile);
    expect(rates.checkAndIncrementOtpLimits).toHaveBeenCalledWith(institution.phone, '127.0.0.1');
    expect(otp.storeOtp).toHaveBeenCalledWith(`institution-registration:${institution.phone}`, '123456', 300);
  });
});
