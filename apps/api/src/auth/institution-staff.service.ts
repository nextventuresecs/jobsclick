import {
  BadRequestException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { createHash, randomBytes } from 'node:crypto';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@indian-job-portal/database';
import {
  OTP_TURNSTILE_ACTIONS,
  isUuid,
  normalizeEmail,
  type InstitutionStaffAcceptInput,
  type InstitutionStaffSendOtpInput,
} from '@indian-job-portal/validation';
import { SUPABASE_CLIENT } from '../database/supabase.provider.js';
import { UserRepository } from '../database/repositories/user.repository.js';
import { AuthService } from './auth.service.js';
import { EmailOtpService } from './email-otp.service.js';
import { RateLimitService } from './rate-limit.service.js';
import { TurnstileVerifier } from './turnstile.service.js';

function hashInviteToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

function maskEmailAddress(email: string): string {
  const [local, domain] = email.split('@');
  if (!local || !domain) return '***';
  const visible = local.slice(0, Math.min(2, local.length));
  return `${visible}***@${domain}`;
}

@Injectable()
export class InstitutionStaffService {
  constructor(
    @Inject(AuthService) private readonly auth: AuthService,
    @Inject(UserRepository) private readonly users: UserRepository,
    @Inject(EmailOtpService) private readonly emailOtp: EmailOtpService,
    @Inject(RateLimitService) private readonly rate: RateLimitService,
    @Inject(TurnstileVerifier) private readonly turnstile: TurnstileVerifier,
    @Inject(SUPABASE_CLIENT) private readonly db: SupabaseClient<Database> | null,
  ) {}

  private requireDb(): SupabaseClient<Database> {
    if (!this.db) {
      throw new ServiceUnavailableException({ code: 'INSTITUTION_STAFF_INVITE_UNAVAILABLE' });
    }
    return this.db;
  }

  async issueInvite(actorId: string, rawEmail: string) {
    if (!isUuid(actorId)) {
      throw new ForbiddenException({ code: 'INSTITUTION_STAFF_ADMIN_REQUIRED' });
    }
    const email = normalizeEmail(rawEmail);
    if (!email) {
      throw new BadRequestException({ code: 'INSTITUTION_STAFF_INVITE_INVALID' });
    }
    const token = randomBytes(32).toString('hex');
    const tokenHash = hashInviteToken(token);
    const { data, error } = await this.requireDb().rpc('issue_institution_staff_invite', {
      p_actor: actorId,
      p_email: email,
      p_token_hash: tokenHash,
    });
    if (error) {
      throw new ServiceUnavailableException({ code: 'INSTITUTION_STAFF_INVITE_UNAVAILABLE' });
    }
    const row = Array.isArray(data) ? data[0] : null;
    if (!row) {
      throw new ForbiddenException({ code: 'INSTITUTION_STAFF_ADMIN_REQUIRED' });
    }
    return { id: row.id, token, expiresAt: row.expires_at };
  }

  async listInvites(actorId: string) {
    if (!isUuid(actorId)) {
      throw new ForbiddenException({ code: 'INSTITUTION_STAFF_ADMIN_REQUIRED' });
    }
    const { data, error } = await this.requireDb().rpc('list_institution_staff_invites', {
      p_actor: actorId,
    });
    if (error) {
      throw new ServiceUnavailableException({ code: 'INSTITUTION_STAFF_INVITE_UNAVAILABLE' });
    }
    return Array.isArray(data) ? data : [];
  }

  async revokeInvite(actorId: string, inviteId: string) {
    if (!isUuid(actorId)) {
      throw new ForbiddenException({ code: 'INSTITUTION_STAFF_ADMIN_REQUIRED' });
    }
    if (!isUuid(inviteId)) {
      throw new BadRequestException({ code: 'INSTITUTION_STAFF_INVITE_INVALID' });
    }
    const { data, error } = await this.requireDb().rpc('revoke_institution_staff_invite', {
      p_actor: actorId,
      p_invite: inviteId,
    });
    if (error) {
      throw new ServiceUnavailableException({ code: 'INSTITUTION_STAFF_INVITE_UNAVAILABLE' });
    }
    if (!data) {
      throw new NotFoundException({ code: 'INSTITUTION_STAFF_INVITE_NOT_FOUND' });
    }
    return { revoked: true };
  }

  private async resolveActiveInvite(token: string) {
    const { data, error } = await this.requireDb().rpc('resolve_institution_staff_invite', {
      p_token_hash: hashInviteToken(token),
    });
    if (error) {
      throw new ServiceUnavailableException({ code: 'INSTITUTION_STAFF_INVITE_UNAVAILABLE' });
    }
    const row = Array.isArray(data) ? data[0] : null;
    if (!row) {
      throw new ForbiddenException({ code: 'INSTITUTION_STAFF_INVITE_INVALID' });
    }
    return row;
  }

  async previewInvite(token: string) {
    const row = await this.resolveActiveInvite(token);
    return {
      institutionName: row.institution_name,
      emailMasked: maskEmailAddress(row.invited_email),
    };
  }

  async sendInviteOtp(input: InstitutionStaffSendOtpInput, ip?: string) {
    const validTurnstile = await this.turnstile.verify(
      input.turnstileToken,
      ip,
      OTP_TURNSTILE_ACTIONS.institutionStaffInvite,
    );
    if (!validTurnstile) {
      throw new BadRequestException({ code: 'OTP_CHALLENGE_FAILED' });
    }
    const invite = await this.resolveActiveInvite(input.token);
    await this.emailOtp.sendOtp(invite.invited_email, input.language, 'institution-staff-invite');
    return { cooldownSeconds: 60, emailMasked: maskEmailAddress(invite.invited_email) };
  }

  async acceptInvite(input: InstitutionStaffAcceptInput, ip?: string) {
    await this.rate.checkVerifyIpRateLimit(ip);
    const invite = await this.resolveActiveInvite(input.token);
    await this.emailOtp.verifyOtp(invite.invited_email, input.code, 'institution-staff-invite');

    const { data, error } = await this.requireDb().rpc('accept_institution_staff_invite', {
      p_token_hash: hashInviteToken(input.token),
      p_verified_email: invite.invited_email,
    });
    if (error) {
      throw new ServiceUnavailableException({ code: 'INSTITUTION_STAFF_INVITE_UNAVAILABLE' });
    }
    const accepted = Array.isArray(data) ? data[0] : null;
    if (!accepted) {
      throw new ForbiddenException({ code: 'INSTITUTION_STAFF_INVITE_INVALID' });
    }
    const user = await this.users.findById(accepted.user_id);
    if (!user || user.status !== 'active') {
      throw new ServiceUnavailableException({ code: 'INSTITUTION_STAFF_INVITE_UNAVAILABLE' });
    }
    return this.auth.issueUserSession(user);
  }

  async readMemberRosters(actorId: string) {
    if (!isUuid(actorId)) {
      return [];
    }
    const { data, error } = await this.requireDb().rpc('read_institution_member_rosters', {
      p_actor: actorId,
    });
    if (error) {
      throw new ServiceUnavailableException({ code: 'INSTITUTION_ROSTER_UNAVAILABLE' });
    }
    return Array.isArray(data) ? data : [];
  }
}
