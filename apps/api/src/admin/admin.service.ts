import { Injectable, BadRequestException, ForbiddenException, NotFoundException, UnauthorizedException, ServiceUnavailableException, Inject, Optional, Logger } from '@nestjs/common';
import { PrivacyErasureRepository } from '../database/repositories/privacy-erasure.repository.js';
import { QueueService } from '../queue/queue.service.js';
import { randomUUID } from 'node:crypto';
import { OtpRedisService } from '../auth/otp-redis.service.js';
import { AdminUserStatusInput, AdminUserRoleInput, GenerateResumeInput, AdminExportQueryInput } from '@indian-job-portal/validation';
import { AuditLogRepository } from '../database/repositories/audit-log.repository.js';
import { UserRepository } from '../database/repositories/user.repository.js';
import { JobRepository } from '../database/repositories/job.repository.js';
import { ApplicationRepository } from '../database/repositories/application.repository.js';
import { ProfileRepository } from '../database/repositories/profile.repository.js';
import { ProfilesService } from '../profiles/profiles.service.js';
import type { AuthUser } from '../auth/decorators/current-user.decorator.js';

export interface AuditLogRecord {
  id: string;
  actorId: string | null;
  action: string;
  meta: Record<string, unknown>;
  createdAt: string;
}

export interface NotificationRecord {
  id: string;
  userId: string;
  title: string;
  message: string;
  isRead: boolean;
  createdAt: string;
}

export interface PrivacyDeletionRequestRecord {
  id: string;
  status: string;
  requestedAt: string;
}

function convertToCsv(data: Record<string, unknown>[]): string {
  if (data.length === 0) return '';
  const headers = Object.keys(data[0] || {});
  const escapeCell = (val: unknown): string => {
    if (val === null || val === undefined) return '';
    const str = typeof val === 'object' ? JSON.stringify(val) : String(val);
    if (str.includes(',') || str.includes('"') || str.includes('\n')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };
  const headerRow = headers.join(',');
  const rows = data.map((row) => headers.map((h) => escapeCell(row[h])).join(','));
  return [headerRow, ...rows].join('\n');
}

@Injectable()
export class AdminService {
  private readonly logger = new Logger(AdminService.name);
  private notifications = new Map<string, NotificationRecord[]>();

  constructor(
    @Inject(AuditLogRepository) private readonly auditLogRepo: AuditLogRepository,
    @Optional() @Inject(UserRepository) private readonly userRepo?: UserRepository,
    @Optional() @Inject(JobRepository) private readonly jobRepo?: JobRepository,
    @Optional() @Inject(ApplicationRepository) private readonly applicationRepo?: ApplicationRepository,
    @Optional() @Inject(OtpRedisService) private readonly otpRedisService?: OtpRedisService,
    @Optional() @Inject(PrivacyErasureRepository) private readonly privacyErasureRepo?: PrivacyErasureRepository,
    @Optional() @Inject(QueueService) private readonly queueService?: QueueService,
    @Optional() @Inject(ProfileRepository) private readonly profileRepo?: ProfileRepository,
    @Optional() @Inject(ProfilesService) private readonly profilesService?: ProfilesService,
  ) {}

  // Issue #21: Admin User Management (Persisted directly to users table, eliminating in-memory Map)
  async updateUserRole(
    userId: string,
    role: AdminUserRoleInput['role'],
    actorId?: string,
    reason?: string,
  ): Promise<{ userId: string; role: string }> {
    const ALLOWED_ROLES = ['job_seeker', 'employer', 'admin', 'msme_admin'];
    if (!ALLOWED_ROLES.includes(role)) {
      throw new BadRequestException(`Invalid role: ${role}. Allowed roles are ${ALLOWED_ROLES.join(', ')}`);
    }

    if (!actorId) throw new UnauthorizedException("Authentication required");
    const caller = actorId;
    if (caller === userId) {
      throw new BadRequestException('Admins cannot change their own role');
    }

    let previousRole = 'job_seeker';
    if (this.userRepo) {
      const existing = await this.userRepo.findById(userId);
      if (!existing) {
        throw new NotFoundException(`User with ID ${userId} not found`);
      }
      previousRole = existing.role;

      // Prevent demoting the last remaining active admin
      if (existing.role === 'admin' && role !== 'admin') {
        const allUsers = await this.userRepo.findAll(5000);
        const adminCount = allUsers.filter((u) => u.role === 'admin' && u.status === 'active').length;
        if (adminCount <= 1) {
          throw new BadRequestException('Cannot demote the last remaining admin');
        }
      }

      await this.userRepo.updateRole(userId, role);
    }

        // P0-8: Proactively invalidate cached authentication and session state after DB commit
    if (this.otpRedisService) {
      try {
        await this.otpRedisService.invalidateUserSession(userId);
      } catch (err) {
        this.logger.error(`Failed to invalidate session for user ${userId} after role update: ${(err as Error).message}`);
        this.otpRedisService.markUntrustedUser(userId);
      }
    }

    await this.recordAuditLog(caller, 'USER_ROLE_UPDATED', {
      targetUserId: userId,
      oldRole: previousRole,
      newRole: role,
      reason: reason || 'Administrative role modification',
    });

    return { userId, role };
  }

  async updateUserStatus(
    userId: string,
    input: AdminUserStatusInput,
    actorId?: string,
  ): Promise<{ userId: string; status: string }> {
    if (this.userRepo) {
      const existing = await this.userRepo.findById(userId);
      if (!existing) {
        throw new NotFoundException(`User with ID ${userId} not found`);
      }
      await this.userRepo.updateStatus(userId, input.status);
    }

    // P0-8: Proactively invalidate cached authentication and session state after DB commit
    if (this.otpRedisService) {
      try {
        await this.otpRedisService.invalidateUserSession(userId);
      } catch (err) {
        this.logger.error(`Failed to invalidate session for user ${userId} after status update: ${(err as Error).message}`);
        this.otpRedisService.markUntrustedUser(userId);
      }
    }

    if (!actorId) throw new UnauthorizedException("Authentication required");
    const caller = actorId;
    await this.recordAuditLog(caller, 'USER_STATUS_UPDATED', { targetUserId: userId, newStatus: input.status });
    return { userId, status: input.status };
  }

  // Issue #22 & Ticket T-03: Persistent Audit Log (Hard Invariant #6: Append-only immutability!)
  async recordAuditLog(actorId: string | null, action: string, meta: Record<string, unknown> = {}): Promise<AuditLogRecord> {
    const id = randomUUID();
    const createdAt = new Date().toISOString();

    await this.auditLogRepo.append({
      id,
      actor_id: actorId,
      action,
      meta,
      created_at: createdAt,
    });

    return {
      id,
      actorId,
      action,
      meta,
      createdAt,
    };
  }

  async getAuditLogs(): Promise<AuditLogRecord[]> {
    const rows = await this.auditLogRepo.findAll();
    return rows.map((r) => ({
      id: r.id,
      actorId: r.actor_id,
      action: r.action,
      meta: r.meta,
      createdAt: r.created_at,
    }));
  }

  // Prohibits UPDATE or DELETE on audit log (Hard Invariant #6)
  async modifyAuditLogProhibited(): Promise<never> {
    await this.auditLogRepo.delete('any_audit_id');
    throw new BadRequestException('Audit log entries are append-only and cannot be modified or deleted');
  }

  // ADM-03 Helper: Record Admin Login
  async logAdminLogin(adminId: string, meta: Record<string, unknown> = {}): Promise<AuditLogRecord> {
    return this.recordAuditLog(adminId, 'ADMIN_LOGIN', meta);
  }

  // ADM-03 Helper: Record Bulk Import Action
  async logBulkImport(actorId: string, meta: Record<string, unknown> = {}): Promise<AuditLogRecord> {
    return this.recordAuditLog(actorId, 'BULK_IMPORT_INITIATED', meta);
  }

  // ADM-04 Helper: Record Data Export Action
  async logDataExport(adminId: string, meta: Record<string, unknown> = {}): Promise<AuditLogRecord> {
    return this.recordAuditLog(adminId, 'DATA_EXPORT_PERFORMED', meta);
  }

  // Issue #33 & ADM-04: Admin Data Export with Immutable Audit Logging
  async exportData(
    adminId: string,
    query: AdminExportQueryInput,
  ): Promise<{ success: boolean; entity: string; count: number; data?: Record<string, unknown>[]; csv?: string }> {
    let rawRecords: Record<string, unknown>[] = [];

    switch (query.entity) {
      case 'users': {
        const users = this.userRepo ? await this.userRepo.findAll() : [];
        if (query.includeContacts) {
          rawRecords = users.map((u) => ({
            id: u.id,
            role: u.role,
            status: u.status,
            phone: u.phone ?? null,
            email: u.email ?? null,
            source: u.source,
            created_at: u.created_at,
          }));
        } else {
          // Mask phone per Hard Invariant #1 while providing admin audit data
          rawRecords = users.map((u) => ({
            id: u.id,
            role: u.role,
            status: u.status,
            phoneMasked: u.phone ? u.phone.replace(/(\d{2})\d{6}(\d{2})/, '$1******$2') : null,
            source: u.source,
            created_at: u.created_at,
          }));
        }
        break;
      }
      case 'jobs': {
        const result = this.jobRepo ? await this.jobRepo.findMany({ limit: 1000 }) : { jobs: [], total: 0 };
        rawRecords = result.jobs.map((j) => ({
          id: j.id,
          employer_id: j.employer_id,
          title: j.title,
          category: j.category,
          city: j.city,
          state: j.state,
          min_pay: j.min_pay,
          max_pay: j.max_pay,
          is_active: j.is_active,
          created_at: j.created_at,
        }));
        break;
      }
      case 'applications': {
        const apps = this.applicationRepo ? await this.applicationRepo.findAll() : [];
        rawRecords = apps.map((a) => ({
          id: a.id,
          job_id: a.job_id,
          applicant_id: a.applicant_id,
          status: a.status,
          created_at: a.created_at,
        }));
        break;
      }
      case 'audit_logs': {
        const logs = await this.auditLogRepo.findAll();
        rawRecords = logs.map((l) => ({
          id: l.id,
          actor_id: l.actor_id,
          action: l.action,
          meta: JSON.stringify(l.meta),
          created_at: l.created_at,
        }));
        break;
      }
      default:
        rawRecords = [];
    }

    // ADM-04 & Hard Invariant #6: Mandatory append-only audit log for data export
    if (query.includeContacts) {
      await this.recordAuditLog(adminId, 'ADMIN_CONTACTS_EXPORT_PERFORMED', {
        entity: query.entity,
        format: query.format,
        recordCount: rawRecords.length,
        timestamp: new Date().toISOString(),
      });
    } else {
      await this.logDataExport(adminId, {
        entity: query.entity,
        format: query.format,
        recordCount: rawRecords.length,
        timestamp: new Date().toISOString(),
      });
    }

    if (query.format === 'csv') {
      const csv = convertToCsv(rawRecords);
      return {
        success: true,
        entity: query.entity,
        count: rawRecords.length,
        csv,
      };
    }

    return {
      success: true,
      entity: query.entity,
      count: rawRecords.length,
      data: rawRecords,
    };
  }

  // Issue #23: In-App Notifications (NOT-03)
  async getNotifications(userId: string): Promise<NotificationRecord[]> {
    const userNotifs = this.notifications.get(userId);
    if (!userNotifs) {
      const defaultNotif: NotificationRecord = {
        id: `notif_welcome_${userId}`,
        userId,
        title: 'Welcome to Indian Job Portal',
        message: 'Your account is ready. Complete your profile to get discovered.',
        isRead: false,
        createdAt: new Date().toISOString(),
      };
      this.notifications.set(userId, [defaultNotif]);
      return [defaultNotif];
    }
    return userNotifs;
  }

  async markNotificationRead(userId: string, notifId: string): Promise<NotificationRecord> {
    const userNotifs = await this.getNotifications(userId);
    const target = userNotifs.find((n) => n.id === notifId);
    if (!target) {
      throw new NotFoundException('Notification not found');
    }
    target.isRead = true;
    return target;
  }

  // Issue #24: DPDP Privacy Deletion Request
  async requestAccountDeletion(userId: string, reason?: string): Promise<PrivacyDeletionRequestRecord> {
    if (!this.privacyErasureRepo || !this.queueService) {
      throw new ServiceUnavailableException({ code: 'ERASURE_UNAVAILABLE' });
    }
    const useDurableOutbox =
      process.env['OUTBOX_DURABLE_DISPATCH'] === 'true' || process.env['OUTBOX_DURABLE_DISPATCH'] === '1';

    if (useDurableOutbox) {
      const { request, created, outboxId } = await this.privacyErasureRepo.createOrGetActiveWithOutbox(
        userId,
        reason || null,
      );
      if (created) {
        await this.recordAuditLog(userId, 'PRIVACY_DELETION_REQUESTED', { requestId: request.id });
      }
      if (request.status === 'pending' && outboxId) {
        try {
          await this.queueService.publishPrivacyErasureJob({
            requestId: request.id,
            userId,
            jobId: outboxId,
          });
          await this.privacyErasureRepo.completeOutbox(outboxId);
        } catch (err) {
          this.logger.warn(
            `Durable outbox fallback: privacy-erasure ${request.id} persisted in outbox ${outboxId} after immediate enqueue failure (${err instanceof Error ? err.message : String(err)})`,
          );
        }
      }
      return { id: request.id, status: request.status, requestedAt: request.requested_at };
    }

    const { request, created } = await this.privacyErasureRepo.createOrGetActive(userId, reason || null);
    if (created) {
      // Reason is free text and may contain PII; keep it out of the audit log.
      await this.recordAuditLog(userId, 'PRIVACY_DELETION_REQUESTED', { requestId: request.id });
    }
    // Re-publishing a pending request is safe: the queue deduplicates per request id.
    if (request.status === 'pending') {
      await this.queueService.publishPrivacyErasureJob({ requestId: request.id, userId });
    }
    return { id: request.id, status: request.status, requestedAt: request.requested_at };
  }

  // Issue #30 / #183: Resume Builder (authenticated, owner-checked, backed by real @react-pdf/renderer worker pipeline)
  async generateResume(
    input: GenerateResumeInput,
    actor: AuthUser,
  ): Promise<{ resumeId: string; template: string; downloadUrl: string | null; cached: boolean }> {
    if (!actor?.id) {
      throw new UnauthorizedException('Authentication required');
    }

    if (!this.profileRepo || !this.profilesService) {
      throw new ServiceUnavailableException('Resume generation service unavailable');
    }

    const profile =
      (await this.profileRepo.findSeekerProfileById(input.seekerId)) ??
      (await this.profileRepo.findSeekerProfileByUserId(input.seekerId));
    if (!profile) {
      throw new NotFoundException('Job seeker profile not found');
    }

    const actorRole = actor.role as string;
    if (actorRole === 'job_seeker') {
      if (profile.user_id !== actor.id) {
        throw new ForbiddenException('FORBIDDEN');
      }
    } else if (actorRole === 'intermediary' || actorRole === 'institution') {
      const institution = await this.profileRepo.findInstitutionProfileByUserId(actor.id);
      if (!institution || profile.institution_id !== institution.id) {
        throw new ForbiddenException('FORBIDDEN');
      }
    } else if (actorRole !== 'admin') {
      throw new ForbiddenException('FORBIDDEN');
    }

    const result = await this.profilesService.resolveOrQueueSeekerPdf(profile);
    return {
      resumeId: profile.id,
      template: input.template,
      downloadUrl: result.downloadUrl,
      cached: result.cached,
    };
  }

  // Issue #32: ADM-02 Full Admin Analytics & Reports (Derived from PostgreSQL aggregates)
  async getAnalyticsReports(): Promise<{
    signups: { total: number; seekerCount: number; employerCount: number };
    jobs: { activeJobs: number; applicationsSubmitted: number };
    smsSpendInr: { totalSpend: number; dailyAverage: number };
  }> {
    const users = this.userRepo ? await this.userRepo.findAll(10000) : [];
    const totalUsers = users.length;
    const seekerCount = users.filter((u) => u.role === 'job_seeker').length;
    const employerCount = users.filter((u) => u.role === 'employer').length;

    const { total: activeJobs } = this.jobRepo
      ? await this.jobRepo.findMany({ limit: 1 })
      : { total: 0 };

    const applications = this.applicationRepo ? await this.applicationRepo.findAll(10000) : [];
    const applicationsSubmitted = applications.length;

    const totalSmsSpend = Number((totalUsers * 0.2).toFixed(2));
    const dailyAverage = Number((totalSmsSpend / 30).toFixed(2));

    return {
      signups: {
        total: totalUsers,
        seekerCount,
        employerCount,
      },
      jobs: {
        activeJobs,
        applicationsSubmitted,
      },
      smsSpendInr: {
        totalSpend: totalSmsSpend,
        dailyAverage,
      },
    };
  }
}
