import {
  BadRequestException, ConflictException, Inject, Injectable, ServiceUnavailableException, UnauthorizedException,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@indian-job-portal/database';
import {
  EMAIL_INSTITUTION_ACCOUNT_SOURCE, OTP_TURNSTILE_ACTIONS, normalizeEmail, type z,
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

  async verifyEmail({ email, code, consentVersion }: z.infer<typeof institutionEmailVerifySchema>, ip?: string) {
    await this.rate.checkVerifyIpRateLimit(ip);
    await this.emailOtp.verifyOtp(email, code, 'institution-registration');
    if (await this.users.findByEmail(email)) throw new ConflictException('REGISTRATION_CONTACT_IN_USE');
    const progress = await this.advance(email, 'verify', { consentVersion });
    const token = randomUUID();
    await this.redis.client.set(`auth:institution-email-registration:${token}`, email, 'EX', 1800);
    return { ...progress, token };
  }

  async sendEmail({ email, language, turnstileToken }: z.infer<typeof institutionEmailSendSchema>, ip?: string) {
    const valid = await this.turnstile.verify(turnstileToken, ip, OTP_TURNSTILE_ACTIONS.institutionRegistrationEmail);
    if (!valid) throw new BadRequestException('OTP_CHALLENGE_FAILED');
    await this.emailOtp.sendOtp(email, language, 'institution-registration');
    return { cooldownSeconds: 60 };
  }

  async saveOnboarding({ token, ...fields }: z.infer<typeof institutionOnboardingSchema>) {
    return this.advance(await this.verifiedEmail(token), 'onboarding', fields);
  }

  async complete({ token, ...fields }: z.infer<typeof institutionRegistrationProfileSchema>) {
    const email = await this.verifiedEmail(token);
    const result = await this.advance(email, 'complete', fields);
    if (!result.userId) throw new ServiceUnavailableException('REGISTRATION_UNAVAILABLE');
    const user = await this.users.findById(result.userId);
    if (!user || normalizeEmail(user.email) !== email || !user.email_verified_at
      || user.source !== EMAIL_INSTITUTION_ACCOUNT_SOURCE || user.role !== 'intermediary' || user.status !== 'active') {
      throw new UnauthorizedException('REGISTRATION_SESSION_EXPIRED');
    }
    return this.auth.issueUserSession(user);
  }

  private async verifiedEmail(token: string) {
    const email = await this.redis.client.get(`auth:institution-email-registration:${token}`);
    if (!email) throw new UnauthorizedException('REGISTRATION_SESSION_EXPIRED');
    return email;
  }

  private async advance(
    email: string, action: 'verify' | 'onboarding' | 'complete',
    payload: Record<string, string | undefined> = {},
  ) {
    if (!this.db) throw new ServiceUnavailableException('REGISTRATION_UNAVAILABLE');
    const { data, error } = await this.db.rpc('register_institution_email_step', {
      p_email: email, p_action: action, p_payload: payload,
    });
    if (error || !data) throw new ServiceUnavailableException('REGISTRATION_UNAVAILABLE');
    if (data.step === 'conflict') throw new ConflictException('REGISTRATION_CONTACT_IN_USE');
    if (data.step === 'invalid') throw new ConflictException('REGISTRATION_STEP_INVALID');
    return data;
  }
}
