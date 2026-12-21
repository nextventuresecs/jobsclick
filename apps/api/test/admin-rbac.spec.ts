import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import crypto from 'node:crypto';
import { SignJWT } from 'jose';
import { Test, TestingModule } from '@nestjs/testing';
import { FastifyAdapter, NestFastifyApplication } from '@nestjs/platform-fastify';
import { AppModule } from '../src/app.module.js';
import { UserRepository } from '../src/database/repositories/user.repository.js';
import { ProfileRepository } from '../src/database/repositories/profile.repository.js';
import { ProfilesService } from '../src/profiles/profiles.service.js';
import { OtpRedisService } from '../src/auth/otp-redis.service.js';

describe('AdminController RBAC & Authentication (STF-02)', () => {
  let app: NestFastifyApplication;

  const secret =
    process.env['JWT_SECRET'] ||
    process.env['SUPABASE_SECRET_KEY'] ||
    'jobsclick-jwt-secret-key-32-chars-min';

  const seekerId = crypto.randomUUID();
  const seekerProfileId = crypto.randomUUID();
  const employerId = crypto.randomUUID();
  const msmeAdminId = crypto.randomUUID();
  const adminId = crypto.randomUUID();
  const targetUserId = crypto.randomUUID();
  const otherSeekerProfileId = crypto.randomUUID();
  const broadcastSector = `RBAC ${employerId}`;

  async function createAuthToken(sub: string, role: string): Promise<string> {
    const key = new TextEncoder().encode(secret);
    const token = await new SignJWT({
      sub,
      role,
      tv: 0,
    })
      .setProtectedHeader({ alg: 'HS256', typ: 'JWT' })
      .setSubject(sub)
      .setIssuer('jobsclick-api')
      .setAudience('jobsclick-web')
      .setJti(crypto.randomUUID())
      .setIssuedAt()
      .setExpirationTime(Math.floor(Date.now() / 1000) + 3600)
      .sign(key);

    return `Bearer ${token}`;
  }

  let seekerToken: string;
  let employerToken: string;
  let msmeAdminToken: string;
  let adminToken: string;

  beforeAll(async () => {
    process.env['ENABLE_P2_MSME_BROADCAST'] = 'true';
    seekerToken = await createAuthToken(seekerId, 'job_seeker');
    employerToken = await createAuthToken(employerId, 'employer');
    msmeAdminToken = await createAuthToken(msmeAdminId, 'msme_admin');
    adminToken = await createAuthToken(adminId, 'admin');

    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication<NestFastifyApplication>(
      new FastifyAdapter(),
    );

    await app.init();
    await app.getHttpAdapter().getInstance().ready();

    const otpRedis = app.get(OtpRedisService);
    await otpRedis.waitForReady();
    await otpRedis.setAuthState(seekerId, { role: 'job_seeker', status: 'active', tokenVersion: 0 }, 3600);
    await otpRedis.setAuthState(employerId, { role: 'employer', status: 'active', tokenVersion: 0 }, 3600);
    await otpRedis.setAuthState(msmeAdminId, { role: 'msme_admin', status: 'active', tokenVersion: 0 }, 3600);
    await otpRedis.setAuthState(adminId, { role: 'admin', status: 'active', tokenVersion: 0 }, 3600);

    // Persist token subjects because dispatch records a ledger entry for the actor.
    const userRepo = app.get(UserRepository);
    const now = new Date().toISOString();
    const users = [
      [seekerId, 'job_seeker'],
      [employerId, 'employer'],
      [msmeAdminId, 'msme_admin'],
      [adminId, 'admin'],
      [targetUserId, 'job_seeker'],
    ] as const;
    for (const [id, role] of users) {
      await userRepo.save({
        id,
        phone: id === employerId || id === targetUserId ? `98${crypto.randomInt(10000000, 99000000)}` : null,
        email: `rbac_${id}@example.test`,
        role,
        status: 'active',
        source: 'web',
        created_by: null,
        updated_by: null,
        created_at: now,
        updated_at: now,
      });
    }

    await app.get(ProfileRepository).saveBusinessProfile({
      id: crypto.randomUUID(),
      user_id: employerId,
      company_name: 'RBAC Broadcast Fixture',
      ownership_type: 'private_limited',
      company_size: 'micro',
      sector: broadcastSector,
      city: 'Bhopal',
      district: 'Bhopal',
      is_msme: true,
      created_at: now,
      updated_at: now,
    });

    await app.get(ProfileRepository).saveSeekerProfile({
      id: seekerProfileId,
      user_id: seekerId,
      public_slug: `cand-rbac-${seekerProfileId.slice(0, 8)}`,
      full_name: 'RBAC Seeker Fixture',
      photo_url: null,
      seeker_type: 'individual',
      apaar_id: null,
      aadhaar_last_four: null,
      aadhaar_verified: false,
      dpdp_consent_given: true,
      skills: ['Welding'],
      source: 'seed',
      created_by: null,
      updated_by: null,
      created_at: now,
      updated_at: now,
    });

    await app.get(ProfileRepository).saveSeekerProfile({
      id: otherSeekerProfileId,
      user_id: targetUserId,
      public_slug: `cand-other-${otherSeekerProfileId.slice(0, 8)}`,
      full_name: 'Other Seeker Fixture',
      photo_url: null,
      seeker_type: 'individual',
      apaar_id: null,
      aadhaar_last_four: null,
      aadhaar_verified: false,
      dpdp_consent_given: true,
      skills: ['CNC'],
      source: 'seed',
      created_by: null,
      updated_by: null,
      created_at: now,
      updated_at: now,
    });
  });

  afterAll(async () => {
    await app.close();
  });

  // ---------------------------------------------------------------------------
  // 1. PUT /admin/users/:id/status (admin only)
  // ---------------------------------------------------------------------------
  describe('PUT /admin/users/:id/status', () => {
    const url = `/admin/users/${targetUserId}/status`;
    const payload = { status: 'disabled' };

    it('rejects unauthenticated request with 401', async () => {
      const res = await app.inject({ method: 'PUT', url, payload });
      expect(res.statusCode).toBe(401);
    });

    it('rejects job_seeker role with 403', async () => {
      const res = await app.inject({
        method: 'PUT',
        url,
        headers: { authorization: seekerToken },
        payload,
      });
      expect(res.statusCode).toBe(403);
    });

    it('rejects employer role with 403', async () => {
      const res = await app.inject({
        method: 'PUT',
        url,
        headers: { authorization: employerToken },
        payload,
      });
      expect(res.statusCode).toBe(403);
    });

    it('rejects msme_admin role with 403', async () => {
      const res = await app.inject({
        method: 'PUT',
        url,
        headers: { authorization: msmeAdminToken },
        payload,
      });
      expect(res.statusCode).toBe(403);
    });

    it('allows admin role with 200', async () => {
      const res = await app.inject({
        method: 'PUT',
        url,
        headers: { authorization: adminToken },
        payload,
      });
      expect(res.statusCode).toBe(200);
      const data = JSON.parse(res.payload);
      expect(data.status).toBe('disabled');
    });
  });

  // ---------------------------------------------------------------------------
  // 2. GET /admin/audit-logs (admin only)
  // ---------------------------------------------------------------------------
  
  // ---------------------------------------------------------------------------
  // 1b. PUT /admin/users/:id/role (admin only, audited, role allowlist, no self-change)
  // ---------------------------------------------------------------------------
  describe('PUT /admin/users/:id/role', () => {
    it('rejects non-admin role with 403', async () => {
      const res = await app.inject({
        method: 'PUT',
        url: `/admin/users/${targetUserId}/role`,
        headers: { authorization: seekerToken },
        payload: { role: 'employer' },
      });
      expect(res.statusCode).toBe(403);
    });

    it('rejects self role change with 400', async () => {
      const res = await app.inject({
        method: 'PUT',
        url: `/admin/users/${adminId}/role`,
        headers: { authorization: adminToken },
        payload: { role: 'employer' },
      });
      expect(res.statusCode).toBe(400);
      const data = JSON.parse(res.payload);
      expect(data.message).toContain('Admins cannot change their own role');
    });

    it('rejects invalid role with 400', async () => {
      const res = await app.inject({
        method: 'PUT',
        url: `/admin/users/${targetUserId}/role`,
        headers: { authorization: adminToken },
        payload: { role: 'superadmin' },
      });
      expect(res.statusCode).toBe(400);
    });

    it('allows valid admin to change another user role and writes audit log row', async () => {
      const res = await app.inject({
        method: 'PUT',
        url: `/admin/users/${targetUserId}/role`,
        headers: { authorization: adminToken },
        payload: { role: 'employer', reason: 'Promoted to verified employer' },
      });
      expect(res.statusCode).toBe(200);

      // Verify audit log row was written
      const auditRes = await app.inject({
        method: 'GET',
        url: '/admin/audit-logs',
        headers: { authorization: adminToken },
      });
      expect(auditRes.statusCode).toBe(200);
      const logs = JSON.parse(auditRes.payload);
      const roleLog = logs.find(
        (l: { action: string; meta?: { targetUserId?: string } }) =>
          l.action === 'USER_ROLE_UPDATED' && l.meta?.targetUserId === targetUserId,
      );
      expect(roleLog).toBeDefined();
      expect(roleLog.meta.newRole).toBe('employer');
      expect(roleLog.meta.reason).toBe('Promoted to verified employer');
    });
  });

  describe('GET /admin/audit-logs', () => {
    const url = '/admin/audit-logs';

    it('rejects unauthenticated request with 401', async () => {
      const res = await app.inject({ method: 'GET', url });
      expect(res.statusCode).toBe(401);
    });

    it('rejects job_seeker role with 403', async () => {
      const res = await app.inject({
        method: 'GET',
        url,
        headers: { authorization: seekerToken },
      });
      expect(res.statusCode).toBe(403);
    });

    it('rejects employer role with 403', async () => {
      const res = await app.inject({
        method: 'GET',
        url,
        headers: { authorization: employerToken },
      });
      expect(res.statusCode).toBe(403);
    });

    it('rejects msme_admin role with 403', async () => {
      const res = await app.inject({
        method: 'GET',
        url,
        headers: { authorization: msmeAdminToken },
      });
      expect(res.statusCode).toBe(403);
    });

    it('allows admin role with 200', async () => {
      const res = await app.inject({
        method: 'GET',
        url,
        headers: { authorization: adminToken },
      });
      expect(res.statusCode).toBe(200);
      const data = JSON.parse(res.payload);
      expect(Array.isArray(data)).toBe(true);
    });
  });

  // ---------------------------------------------------------------------------
  // 3. POST /admin/audit-logs (admin only)
  // ---------------------------------------------------------------------------
  describe('POST /admin/audit-logs', () => {
    const url = '/admin/audit-logs';
    const payload = { action: 'SECURITY_AUDIT_VERIFIED', meta: { finding: 'STF-02' } };

    it('rejects unauthenticated request with 401', async () => {
      const res = await app.inject({ method: 'POST', url, payload });
      expect(res.statusCode).toBe(401);
    });

    it('rejects job_seeker role with 403', async () => {
      const res = await app.inject({
        method: 'POST',
        url,
        headers: { authorization: seekerToken },
        payload,
      });
      expect(res.statusCode).toBe(403);
    });

    it('rejects employer role with 403', async () => {
      const res = await app.inject({
        method: 'POST',
        url,
        headers: { authorization: employerToken },
        payload,
      });
      expect(res.statusCode).toBe(403);
    });

    it('rejects msme_admin role with 403', async () => {
      const res = await app.inject({
        method: 'POST',
        url,
        headers: { authorization: msmeAdminToken },
        payload,
      });
      expect(res.statusCode).toBe(403);
    });

    it('allows admin role with 201', async () => {
      const res = await app.inject({
        method: 'POST',
        url,
        headers: { authorization: adminToken },
        payload,
      });
      expect(res.statusCode).toBe(201);
      const data = JSON.parse(res.payload);
      expect(data.action).toBe('SECURITY_AUDIT_VERIFIED');
    });
  });

  // ---------------------------------------------------------------------------
  // 4. GET /admin/reports/analytics (admin only)
  // ---------------------------------------------------------------------------
  describe('GET /admin/reports/analytics', () => {
    const url = '/admin/reports/analytics';

    it('rejects unauthenticated request with 401', async () => {
      const res = await app.inject({ method: 'GET', url });
      expect(res.statusCode).toBe(401);
    });

    it('rejects job_seeker role with 403', async () => {
      const res = await app.inject({
        method: 'GET',
        url,
        headers: { authorization: seekerToken },
      });
      expect(res.statusCode).toBe(403);
    });

    it('rejects employer role with 403', async () => {
      const res = await app.inject({
        method: 'GET',
        url,
        headers: { authorization: employerToken },
      });
      expect(res.statusCode).toBe(403);
    });

    it('rejects msme_admin role with 403', async () => {
      const res = await app.inject({
        method: 'GET',
        url,
        headers: { authorization: msmeAdminToken },
      });
      expect(res.statusCode).toBe(403);
    });

    it('allows admin role with 200', async () => {
      const res = await app.inject({
        method: 'GET',
        url,
        headers: { authorization: adminToken },
      });
      expect(res.statusCode).toBe(200);
      const data = JSON.parse(res.payload);
      expect(data.signups).toBeDefined();
    });

    it('computes live dynamic aggregate analytics from database state', async () => {
      const userRepo = app.get(UserRepository);
      const testId = crypto.randomUUID();
      await userRepo.save({
        id: testId,
        phone: `987${Math.floor(1000000 + Math.random() * 9000000)}`,
        email: null,
        role: 'job_seeker',
        status: 'active',
        source: 'direct',
        created_by: null,
        updated_by: null,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      });

      const res = await app.inject({
        method: 'GET',
        url,
        headers: { authorization: adminToken },
      });

      expect(res.statusCode).toBe(200);
      const data = JSON.parse(res.payload);
      expect(data.signups.total).toBeGreaterThanOrEqual(1);
      expect(data.signups.seekerCount).toBeGreaterThanOrEqual(1);
    });
  });

  // ---------------------------------------------------------------------------
  // 5. POST /admin/broadcast/preview (admin and msme_admin)
  // ---------------------------------------------------------------------------
  describe('POST /admin/broadcast/preview', () => {
    const url = '/admin/broadcast/preview';
    const payload = {
      filters: { district: 'Bhopal' },
      templateId: 'DLT_MSME_NOTICE_EN',
      variables: { message: 'Preview test notice' },
    };

    it('rejects unauthenticated request with 401', async () => {
      const res = await app.inject({ method: 'POST', url, payload });
      expect(res.statusCode).toBe(401);
    });

    it('rejects job_seeker role with 403', async () => {
      const res = await app.inject({
        method: 'POST',
        url,
        headers: { authorization: seekerToken },
        payload,
      });
      expect(res.statusCode).toBe(403);
    });

    it('rejects employer role with 403', async () => {
      const res = await app.inject({
        method: 'POST',
        url,
        headers: { authorization: employerToken },
        payload,
      });
      expect(res.statusCode).toBe(403);
    });

    it('allows msme_admin role with 201', async () => {
      const res = await app.inject({
        method: 'POST',
        url,
        headers: { authorization: msmeAdminToken },
        payload,
      });
      expect(res.statusCode).toBe(201);
      const data = JSON.parse(res.payload);
      expect(data.segmentCount).toBeDefined();
    });

    it('allows admin role with 201', async () => {
      const res = await app.inject({
        method: 'POST',
        url,
        headers: { authorization: adminToken },
        payload,
      });
      expect(res.statusCode).toBe(201);
      const data = JSON.parse(res.payload);
      expect(data.segmentCount).toBeDefined();
    });
  });

  // ---------------------------------------------------------------------------
  // 6. POST /admin/broadcast/dispatch (admin and msme_admin)
  // ---------------------------------------------------------------------------
  describe('POST /admin/broadcast/dispatch', () => {
    const url = '/admin/broadcast/dispatch';
    const payload = {
      filters: { district: 'Bhopal', sector: broadcastSector },
      templateId: 'DLT_MSME_NOTICE_EN',
      variables: { message: 'Dispatch test notice' },
      confirmationToken: 'CONFIRM_DISPATCH_RBAC_TOKEN',
    };

    it('rejects unauthenticated request with 401', async () => {
      const res = await app.inject({ method: 'POST', url, payload });
      expect(res.statusCode).toBe(401);
    });

    it('rejects job_seeker role with 403', async () => {
      const res = await app.inject({
        method: 'POST',
        url,
        headers: { authorization: seekerToken },
        payload,
      });
      expect(res.statusCode).toBe(403);
    });

    it('rejects employer role with 403', async () => {
      const res = await app.inject({
        method: 'POST',
        url,
        headers: { authorization: employerToken },
        payload,
      });
      expect(res.statusCode).toBe(403);
    });

    it('allows msme_admin role with 201', async () => {
      const res = await app.inject({
        method: 'POST',
        url,
        headers: { authorization: msmeAdminToken },
        payload,
      });
      expect(res.statusCode).toBe(201);
      const data = JSON.parse(res.payload);
      expect(data).toMatchObject({ campaignId: expect.any(String), recipientCount: 1 });
      expect(data.estimatedCostPaise).toBeGreaterThan(0);
    });

    it('allows admin role with 201', async () => {
      const res = await app.inject({
        method: 'POST',
        url,
        headers: { authorization: adminToken },
        payload: {
          ...payload,
          confirmationToken: 'CONFIRM_DISPATCH_RBAC_TOKEN_ADMIN',
        },
      });
      expect(res.statusCode).toBe(201);
      const data = JSON.parse(res.payload);
      expect(data).toMatchObject({ campaignId: expect.any(String), recipientCount: 1 });
      expect(data.estimatedCostPaise).toBeGreaterThan(0);
    });
  });

  // ---------------------------------------------------------------------------
  // 7. GET /admin/reports/district-employment (admin and msme_admin)
  // ---------------------------------------------------------------------------
  describe('GET /admin/reports/district-employment', () => {
    const url = '/admin/reports/district-employment';

    it('rejects unauthenticated request with 401', async () => {
      const res = await app.inject({ method: 'GET', url });
      expect(res.statusCode).toBe(401);
    });

    it('rejects job_seeker role with 403', async () => {
      const res = await app.inject({
        method: 'GET',
        url,
        headers: { authorization: seekerToken },
      });
      expect(res.statusCode).toBe(403);
    });

    it('rejects employer role with 403', async () => {
      const res = await app.inject({
        method: 'GET',
        url,
        headers: { authorization: employerToken },
      });
      expect(res.statusCode).toBe(403);
    });

    it('allows msme_admin role with 200', async () => {
      const res = await app.inject({
        method: 'GET',
        url,
        headers: { authorization: msmeAdminToken },
      });
      expect(res.statusCode).toBe(200);
      const data = JSON.parse(res.payload);
      expect(Array.isArray(data)).toBe(true);
    });

    it('allows admin role with 200', async () => {
      const res = await app.inject({
        method: 'GET',
        url,
        headers: { authorization: adminToken },
      });
      expect(res.statusCode).toBe(200);
      const data = JSON.parse(res.payload);
      expect(Array.isArray(data)).toBe(true);
    });
  });

  // ---------------------------------------------------------------------------
  // 8. GET /notifications (authenticated user)
  // ---------------------------------------------------------------------------
  describe('GET /notifications', () => {
    const url = '/notifications';

    it('rejects unauthenticated request with 401', async () => {
      const res = await app.inject({ method: 'GET', url });
      expect(res.statusCode).toBe(401);
    });

    it('allows job_seeker with 200', async () => {
      const res = await app.inject({
        method: 'GET',
        url,
        headers: { authorization: seekerToken },
      });
      expect(res.statusCode).toBe(200);
      const data = JSON.parse(res.payload);
      expect(Array.isArray(data)).toBe(true);
    });

    it('allows employer with 200', async () => {
      const res = await app.inject({
        method: 'GET',
        url,
        headers: { authorization: employerToken },
      });
      expect(res.statusCode).toBe(200);
      const data = JSON.parse(res.payload);
      expect(Array.isArray(data)).toBe(true);
    });
  });

  // ---------------------------------------------------------------------------
  // 9. PUT /notifications/:id/read (authenticated user)
  // ---------------------------------------------------------------------------
  describe('PUT /notifications/:id/read', () => {
    it('rejects unauthenticated request with 401', async () => {
      const res = await app.inject({
        method: 'PUT',
        url: '/notifications/notif_1/read',
      });
      expect(res.statusCode).toBe(401);
    });

    it('allows job_seeker to mark their notification as read with 200', async () => {
      // First fetch notifications to generate default welcome notification
      const getRes = await app.inject({
        method: 'GET',
        url: '/notifications',
        headers: { authorization: seekerToken },
      });
      const notifs = JSON.parse(getRes.payload);
      const notifId = notifs[0].id;

      const res = await app.inject({
        method: 'PUT',
        url: `/notifications/${notifId}/read`,
        headers: { authorization: seekerToken },
      });
      expect(res.statusCode).toBe(200);
      const data = JSON.parse(res.payload);
      expect(data.isRead).toBe(true);
    });
  });

  // ---------------------------------------------------------------------------
  // 10. POST /privacy/request-deletion (authenticated user)
  // ---------------------------------------------------------------------------
  describe('POST /privacy/request-deletion', () => {
    const url = '/privacy/request-deletion';
    const payload = { confirmDeletion: true, reason: 'DPDP deletion request' };

    it('rejects unauthenticated request with 401', async () => {
      const res = await app.inject({ method: 'POST', url, payload });
      expect(res.statusCode).toBe(401);
    });

    it('allows job_seeker with 201', async () => {
      const res = await app.inject({
        method: 'POST',
        url,
        headers: { authorization: seekerToken },
        payload,
      });
      expect(res.statusCode).toBe(201);
      const data = JSON.parse(res.payload);
      expect(data.status).toBe('pending');
    });

    it('allows employer with 201', async () => {
      const res = await app.inject({
        method: 'POST',
        url,
        headers: { authorization: employerToken },
        payload,
      });
      expect(res.statusCode).toBe(201);
      const data = JSON.parse(res.payload);
      expect(data.status).toBe('pending');
    });
  });

  // ---------------------------------------------------------------------------
  // 11. POST /resume/generate (owner-checked seeker / intermediary / admin)
  // ---------------------------------------------------------------------------
  describe('POST /resume/generate', () => {
    const url = '/resume/generate';

    it('rejects unauthenticated request with 401', async () => {
      const res = await app.inject({
        method: 'POST',
        url,
        payload: { seekerId: seekerProfileId, template: 'classic' },
      });
      expect(res.statusCode).toBe(401);
    });

    it('rejects employer role with 403', async () => {
      const res = await app.inject({
        method: 'POST',
        url,
        headers: { authorization: employerToken },
        payload: { seekerId: seekerProfileId, template: 'classic' },
      });
      expect(res.statusCode).toBe(403);
    });

    it('rejects job_seeker requesting another seeker profile with 403', async () => {
      const res = await app.inject({
        method: 'POST',
        url,
        headers: { authorization: seekerToken },
        payload: { seekerId: otherSeekerProfileId, template: 'classic' },
      });
      expect(res.statusCode).toBe(403);
    });

    it('allows owning job_seeker with 201', async () => {
      const pdfSpy = vi
        .spyOn(app.get(ProfilesService), 'resolveOrQueueSeekerPdf')
        .mockResolvedValueOnce({
          downloadUrl: 'https://storage.example.test/private/resumes/rbac-seeker.pdf',
          cached: true,
        });

      const res = await app.inject({
        method: 'POST',
        url,
        headers: { authorization: seekerToken },
        payload: { seekerId: seekerProfileId, template: 'classic' },
      });
      expect(res.statusCode).toBe(201);
      const data = JSON.parse(res.payload);
      expect(data.resumeId).toBe(seekerProfileId);
      expect(data.downloadUrl).toContain('https://storage.example.test/private/resumes/rbac-seeker.pdf');
      pdfSpy.mockRestore();
    });
  });
});
