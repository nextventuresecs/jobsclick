import { describe, it, expect, vi } from 'vitest';
import { ForbiddenException, UnauthorizedException } from '@nestjs/common';
import { ROLES_KEY } from '../src/auth/guards/roles.guard.js';
import { AdminController } from '../src/admin/admin.controller.js';
import { AdminService } from '../src/admin/admin.service.js';
import { ProfilesService } from '../src/profiles/profiles.service.js';
import type { AuditLogRepository } from '../src/database/repositories/audit-log.repository.js';
import type { ProfileRepository } from '../src/database/repositories/profile.repository.js';
import type { QueueService } from '../src/queue/queue.service.js';
import type { AuthUser } from '../src/auth/decorators/current-user.decorator.js';

describe('Issue #183: POST /resume/generate authorization and real PDF pipeline', () => {
  const seekerProfile = {
    id: 'profile-seeker-1',
    user_id: 'user-seeker-1',
    institution_id: 'inst-1',
    full_name: 'Asha Kumari',
    seeker_type: 'student',
    city: 'Pune',
    skills: ['CNC', 'AutoCAD'],
    updated_at: '2026-11-29T10:00:00.000Z',
  };

  function createServiceHarness(opts?: { signedUrl?: string | null; missingObject?: boolean }) {
    const createSignedUrl = opts?.missingObject
      ? vi.fn().mockResolvedValue({
          data: null,
          error: { status: 400, statusCode: '404', message: 'Object not found' },
        })
      : vi.fn().mockResolvedValue({
          data: { signedUrl: opts?.signedUrl ?? 'https://storage.example.test/private/resumes/profile-seeker-1.pdf?sig=1' },
          error: null,
        });

    const publishPdfJob = vi.fn().mockResolvedValue({ id: 'pdf-job-1' });

    const mockProfileRepo = {
      findSeekerProfileById: vi.fn(async (id: string) => (id === seekerProfile.id ? seekerProfile : null)),
      findSeekerProfileByUserId: vi.fn(async (uid: string) => (uid === seekerProfile.user_id ? seekerProfile : null)),
      findInstitutionProfileByUserId: vi.fn(async (uid: string) =>
        uid === 'user-inst-1'
          ? { id: 'inst-1', user_id: 'user-inst-1' }
          : uid === 'user-inst-other'
            ? { id: 'inst-other', user_id: 'user-inst-other' }
            : null,
      ),
    } as unknown as ProfileRepository;

    const mockSupabase = {
      storage: { from: () => ({ createSignedUrl }) },
    } as unknown as import('@supabase/supabase-js').SupabaseClient<import('@indian-job-portal/database').Database>;

    const profilesService = new ProfilesService(
      mockProfileRepo,
      {} as import('../src/database/repositories/user.repository.js').UserRepository,
      {} as import('../src/database/repositories/location.repository.js').LocationRepository,
      { publishPdfJob } as unknown as QueueService,
      mockSupabase,
    );

    const adminService = new AdminService(
      { create: vi.fn() } as unknown as AuditLogRepository,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      { publishPdfJob } as unknown as QueueService,
      mockProfileRepo,
      profilesService,
    );

    return { adminService, createSignedUrl, publishPdfJob };
  }

  it('requires explicit @Roles metadata on AdminController.generateResume', () => {
    const roles = Reflect.getMetadata(ROLES_KEY, AdminController.prototype.generateResume) as string[] | undefined;
    expect(roles).toBeDefined();
    expect(roles).toContain('job_seeker');
    expect(roles).toContain('intermediary');
    expect(roles).toContain('admin');
    expect(roles).not.toContain('employer');
  });

  it('rejects unauthenticated calls', async () => {
    const { adminService } = createServiceHarness();
    await expect(
      adminService.generateResume({ seekerId: seekerProfile.id, template: 'classic' }, undefined as unknown as AuthUser),
    ).rejects.toThrow(UnauthorizedException);
  });

  it('blocks IDOR when a job_seeker requests another seeker profile resume', async () => {
    const { adminService } = createServiceHarness();
    const attacker: AuthUser = { id: 'user-seeker-attacker', role: 'job_seeker', status: 'active' };

    await expect(
      adminService.generateResume({ seekerId: seekerProfile.id, template: 'classic' }, attacker),
    ).rejects.toThrow(ForbiddenException);
  });

  it('blocks IDOR when an institution requests a resume for a student outside its institution', async () => {
    const { adminService } = createServiceHarness();
    const otherInstitution: AuthUser = { id: 'user-inst-other', role: 'intermediary', status: 'active' };

    await expect(
      adminService.generateResume({ seekerId: seekerProfile.id, template: 'classic' }, otherInstitution),
    ).rejects.toThrow(ForbiddenException);
  });

  it('blocks employer role from generating seeker resumes', async () => {
    const { adminService } = createServiceHarness();
    const employer: AuthUser = { id: 'user-emp-1', role: 'employer', status: 'active' };

    await expect(
      adminService.generateResume({ seekerId: seekerProfile.id, template: 'classic' }, employer),
    ).rejects.toThrow(ForbiddenException);
  });

  it('returns real signed PDF URL when owner requests cached resume (never fake stub URL)', async () => {
    const { adminService } = createServiceHarness();
    const owner: AuthUser = { id: 'user-seeker-1', role: 'job_seeker', status: 'active' };

    const result = await adminService.generateResume({ seekerId: seekerProfile.id, template: 'modern' }, owner);
    expect(result.resumeId).toBe(seekerProfile.id);
    expect(result.template).toBe('modern');
    expect(result.downloadUrl).toContain('https://storage.example.test/private/resumes/profile-seeker-1.pdf');
    expect(result.downloadUrl).not.toContain('/api/resume/download/');
    expect(result.cached).toBe(true);
  });

  it('queues @react-pdf/renderer worker job when PDF does not yet exist in private storage', async () => {
    const { adminService, publishPdfJob } = createServiceHarness({ missingObject: true });
    const owningInstitution: AuthUser = { id: 'user-inst-1', role: 'intermediary', status: 'active' };

    const result = await adminService.generateResume({ seekerId: seekerProfile.id, template: 'classic' }, owningInstitution);
    expect(result.resumeId).toBe(seekerProfile.id);
    expect(result.downloadUrl).toBeNull();
    expect(result.cached).toBe(false);
    expect(publishPdfJob).toHaveBeenCalledWith(
      expect.objectContaining({
        seekerId: seekerProfile.id,
        fullName: seekerProfile.full_name,
        city: seekerProfile.city,
        skills: seekerProfile.skills,
      }),
    );
  });
});
