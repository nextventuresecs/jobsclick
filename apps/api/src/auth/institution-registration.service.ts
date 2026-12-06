import {
  BadRequestException, ConflictException, Inject, Injectable, ServiceUnavailableException, UnauthorizedException,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@indian-job-portal/database';
import {
  OTP_TURNSTILE_ACTIONS, type z, type institutionMobileVerifySchema,
  type institutionEmailSendSchema, type institutionEmailVerifySchema,
  type institutionOnboardingSchema, type institutionRegistrationProfileSchema,
} from '@indian-job-portal/validation';
import { UserRepository } from '../database/repositories/user.repository.js';
import { SUPABASE_CLIENT } from '../database/supabase.provider.js';
import { AuthService } from './auth.service.js';
import { EmailOtpService } from './email-otp.service.js';
import { OtpRedisService } from './otp-redis.service.js';
import { RateLimitService } from './rate-limit.service.js';
import { TurnstileVerifier } from './turnstile.service.js';

@Injectable()
export class InstitutionRegistrationService {
  constructor(
    @Inject(AuthService) private readonly auth: AuthService,
    @Inject(OtpRedisService) private readonly redis: OtpRedisService,
    @Inject(UserRepository) private readonly users: UserRepository,
    @Inject(EmailOtpService) private readonly emailOtp: EmailOtpService,
    @Inject(RateLimitService) private readonly rate: RateLimitService,
    @Inject(TurnstileVerifier) private readonly turnstile: TurnstileVerifier,
    @Inject(SUPABASE_CLIENT) private readonly db: SupabaseClient<Database> | null,
  ) {}

  async verifyMobile(input: z.infer<typeof institutionMobileVerifySchema>, ip?: string) {
    await this.rate.checkVerifyIpRateLimit(ip);
    const result = await this.redis.verifyOtp(`institution-registration:${input.phone}`, input.code);
    if (result.status !== 'SUCCESS') throw new UnauthorizedException('OTP_CHALLENGE_FAILED');
    if (await this.users.findByPhone(input.phone)) throw new ConflictException('REGISTRATION_CONTACT_IN_USE');
    const progress = await this.advance(input.phone, 'mobile', { consentVersion: input.consentVersion });
    const token = randomUUID();
    await this.redis.client.set(`auth:institution-registration:${token}`, input.phone, 'EX', 1800);
    return { ...progress, token };
  }

  async sendEmail({ token, email, language, turnstileToken }: z.infer<typeof institutionEmailSendSchema>, ip?: string) {
    const phone = await this.verifiedPhone(token);
    const valid = await this.turnstile.verify(turnstileToken, ip, OTP_TURNSTILE_ACTIONS.institutionRegistrationEmail);
    if (!valid) throw new BadRequestException('OTP_CHALLENGE_FAILED');
    const { step } = await this.advance(phone, 'status');
    if (step !== 'email') throw new ConflictException('REGISTRATION_STEP_INVALID');
    await this.emailOtp.sendOtp(email, language, `institution-registration:${phone}`);
    return { cooldownSeconds: 60 };
  }

  async verifyEmail({ token, email, code }: z.infer<typeof institutionEmailVerifySchema>, ip?: string) {
    const phone = await this.verifiedPhone(token);
    await this.rate.checkVerifyIpRateLimit(ip);
    await this.emailOtp.verifyOtp(email, code, `institution-registration:${phone}`);
    if (await this.users.findByEmail(email)) throw new ConflictException('REGISTRATION_CONTACT_IN_USE');
    return this.advance(phone, 'email', { email });
  }

  async saveOnboarding({ token, ...fields }: z.infer<typeof institutionOnboardingSchema>) {
    return this.advance(await this.verifiedPhone(token), 'onboarding', fields);
  }

  async complete({ token, ...fields }: z.infer<typeof institutionRegistrationProfileSchema>) {
    const phone = await this.verifiedPhone(token);
    const result = await this.advance(phone, 'complete', fields);
    if (!result.userId) throw new ServiceUnavailableException('REGISTRATION_UNAVAILABLE');
    const user = await this.users.findById(result.userId);
    if (user?.phone !== phone || user.role !== 'intermediary' || user.status !== 'active') {
      throw new UnauthorizedException('REGISTRATION_SESSION_EXPIRED');
    }
    return this.auth.issueUserSession(user);
  }

  private async verifiedPhone(token: string) {
    const phone = await this.redis.client.get(`auth:institution-registration:${token}`);
    if (!phone) throw new UnauthorizedException('REGISTRATION_SESSION_EXPIRED');
    return phone;
  }

  private async advance(
    phone: string, action: 'mobile' | 'status' | 'email' | 'onboarding' | 'complete',
    payload: Record<string, string | undefined> = {},
  ) {
    if (!this.db) throw new ServiceUnavailableException('REGISTRATION_UNAVAILABLE');
    const { data, error } = await this.db.rpc('register_institution_step', {
      p_phone: phone, p_action: action, p_payload: payload,
    });
    if (error || !data) throw new ServiceUnavailableException('REGISTRATION_UNAVAILABLE');
    if (data.step === 'conflict') throw new ConflictException('REGISTRATION_CONTACT_IN_USE');
    if (data.step === 'invalid') throw new ConflictException('REGISTRATION_STEP_INVALID');
    return data;
  }
}
