import { describe, it, expect, beforeAll, afterAll, beforeEach, vi } from 'vitest';
import { Test, TestingModule } from '@nestjs/testing';
import { FastifyAdapter, NestFastifyApplication } from '@nestjs/platform-fastify';
import { AppModule } from '../src/app.module.js';
import { PersistentDatabaseStore, SUPABASE_CLIENT } from '../src/database/supabase.provider.js';
import { AuditLogRepository } from '../src/database/repositories/audit-log.repository.js';
import { ProfileRepository } from '../src/database/repositories/profile.repository.js';
import { BulkService } from '../src/bulk/bulk.service.js';
import type { Database, InstitutionSponsorshipRow } from '@indian-job-portal/database';
import { OtpRedisService } from '../src/auth/otp-redis.service.js';
import { RateLimitService } from '../src/auth/rate-limit.service.js';
import { AuthService } from '../src/auth/auth.service.js';
import type { SupabaseClient } from '@supabase/supabase-js';

describe('Candidate Contact Visibility Policy & Audit Invariants (E2E)', () => {
  let app: NestFastifyApplication;
  let auditLogRepo: AuditLogRepository;
  const store = PersistentDatabaseStore.getInstance();

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication<NestFastifyApplication>(
      new FastifyAdapter(),
    );

    await app.init();
    await app.getHttpAdapter().getInstance().ready();

    auditLogRepo = app.get(AuditLogRepository);
    vi.spyOn(app.get(ProfileRepository), 'findActiveSponsorshipByInstitutionId')
      .mockImplementation(async (institutionId) => ({
        id: 'grant-' + institutionId,
      }) as InstitutionSponsorshipRow);
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(() => {
    store.clearTable('users');
    store.clearTable('job_seeker_profiles');
    store.clearTable('institution_profiles');
    store.clearTable('jobs');
    store.clearTable('applications');
    store.clearTable('institution_sponsorships');
    store.clearTable('institution_student_messages');
    store.clearTable('audit_logs');
    store.clearTable('institution_inquiries');

    // Seed Institution A & B users
    store.setRow('users', 'usr_inst_a', {
      id: 'usr_inst_a',
      role: 'institution',
      status: 'active',
      phone: '+919999000001',
      email: 'admin@itia.edu',
      source: 'web',
      created_at: new Date().toISOString(),
    });
    store.setRow('institution_profiles', 'inst_a', {
      id: 'inst_a',
      user_id: 'usr_inst_a',
      institution_name: 'Govt ITI Bhopal',
      created_at: new Date().toISOString(),
    });

    store.setRow('users', 'usr_inst_b', {
      id: 'usr_inst_b',
      role: 'institution',
      status: 'active',
      phone: '+919999000002',
      email: 'admin@itib.edu',
      source: 'web',
      created_at: new Date().toISOString(),
    });
    store.setRow('institution_profiles', 'inst_b', {
      id: 'inst_b',
      user_id: 'usr_inst_b',
      institution_name: 'Govt ITI Indore',
      created_at: new Date().toISOString(),
    });

    // Seed Students for Institution A
    store.setRow('users', 'usr_stu_1', {
      id: 'usr_stu_1',
      role: 'job_seeker',
      status: 'active',
      phone: '+919425188301',
      email: 'amitesh.c@iti.gov.in',
      source: 'institution_import',
      created_at: new Date().toISOString(),
    });
    store.setRow('job_seeker_profiles', 'jsp_stu_1', {
      id: 'jsp_stu_1',
      user_id: 'usr_stu_1',
      full_name: 'Amitesh Chouhan',
      seeker_type: 'student',
      institution_id: 'inst_a',
      city: 'Bhopal',
      sponsorship_id: 'grant-inst_a',
      aadhaar_last_four: '1234',
      apaar_id: 'fixture-private-id',
      skills: ['CNC Machinist'],
      created_at: new Date().toISOString(),
    });

    store.setRow('users', 'usr_stu_2', {
      id: 'usr_stu_2',
      role: 'job_seeker',
      status: 'active',
      phone: '+919753022194',
      email: 'pooja.v@iti.gov.in',
      source: 'institution_import',
      created_at: new Date().toISOString(),
    });
    store.setRow('job_seeker_profiles', 'jsp_stu_2', {
      id: 'jsp_stu_2',
      user_id: 'usr_stu_2',
      full_name: 'Pooja Vishwakarma',
      institution_id: 'inst_a',
      city: 'Bhopal',
      skills: ['Electrician'],
      created_at: new Date().toISOString(),
    });

    // Seed Student for Institution B
    store.setRow('users', 'usr_stu_3', {
      id: 'usr_stu_3',
      role: 'job_seeker',
      status: 'active',
      phone: '+919111438290',
      email: 'deepak.m@iti.gov.in',
      source: 'institution_import',
      created_at: new Date().toISOString(),
    });
    store.setRow('job_seeker_profiles', 'jsp_stu_3', {
      id: 'jsp_stu_3',
      user_id: 'usr_stu_3',
      full_name: 'Deepak Malviya',
      institution_id: 'inst_b',
      city: 'Indore',
      sponsorship_id: 'grant-inst_b',
      skills: ['COPA'],
      created_at: new Date().toISOString(),
    });

    // Seed Employer & Job
    store.setRow('users', 'usr_employer_1', {
      id: 'usr_employer_1',
      role: 'employer',
      status: 'active',
      phone: '+919826011111',
      email: 'hr@tata.com',
      source: 'web',
      created_at: new Date().toISOString(),
    });
    store.setRow('jobs', 'job_1', {
      id: 'job_1',
      employer_id: 'usr_employer_1',
      title: 'CNC Machinist Apprentice',
      description: 'CNC Machinist Apprentice position in Bhopal manufacturing plant.',
      category: 'manufacturing',
      city: 'Bhopal',
      state: 'Madhya Pradesh',
      min_pay: 15000,
      max_pay: 20000,
      skills: ['CNC Machinist'],
      is_active: true,
      created_at: new Date().toISOString(),
    });
    store.setRow('applications', 'app_1', {
      id: 'app_1',
      job_id: 'job_1',
      applicant_id: 'usr_stu_1',
      status: 'applied',
      source: 'web',
      created_at: new Date().toISOString(),
    });
    store.setRow('institution_sponsorships', 'grant-inst_a', {
      id: 'grant-inst_a', institution_id: 'inst_a', status: 'active',
      expires_at: new Date(Date.now() + 600_000).toISOString(),
    });
  });

  describe('1. GET /profiles/institution/students - Role Boundaries & IDOR Lockdown', () => {
    it('projects a sponsored resume without contacts, private IDs or original attachments', async () => {
      const profile = store.getTable<Record<string, unknown>>('job_seeker_profiles')['jsp_stu_1'];
      store.setRow('job_seeker_profiles', 'jsp_stu_1', {
        ...profile, bio: 'Reach me at amitesh.c@iti.gov.in', photo_url: 'https://example.test/private',
        skills: ['CNC Machinist', 'amitesh.c@iti.gov.in', '+91 94251 88301'],
      });
      const url = '/profiles/institution/students/jsp_stu_1/resume';
      const headers = { 'x-user-id': 'usr_inst_a', 'x-user-role': 'institution' };
      const allowed = await app.inject({ method: 'GET', url, headers });
      expect(allowed.statusCode).toBe(200);
      expect(allowed.json()).toEqual({ name: 'Amitesh Chouhan', qualification: null, city: 'Bhopal', skills: ['CNC Machinist'], experienceYears: null });
      expect((await app.inject({ method: 'GET', url, headers: { ...headers, 'x-user-id': 'usr_inst_b' } })).statusCode).toBe(404);
      expect((await app.inject({ method: 'GET', url, headers: { 'x-user-id': 'staff_member', 'x-user-role': 'job_seeker' } })).statusCode).toBe(403);
      const account = store.getTable<Record<string, unknown>>('users')['usr_stu_1'];
      store.setRow('users', 'usr_stu_1', { ...account, status: 'invited' });
      expect((await app.inject({ method: 'GET', url, headers })).statusCode).toBe(404);
      store.setRow('users', 'usr_stu_1', account);
      store.clearTable('institution_sponsorships');
      expect((await app.inject({ method: 'GET', url, headers })).statusCode).toBe(404);
    });

    it('keeps messages inside the current sponsored relationship and rejects contact text', async () => {
      const url = '/profiles/institution/students/jsp_stu_1/messages';
      const inbox = '/profiles/seeker/me/institution-messages';
      const owner = { 'x-user-id': 'usr_inst_a', 'x-user-role': 'institution' };
      const student = { 'x-user-id': 'usr_stu_1', 'x-user-role': 'job_seeker' };
      const payload = { body: 'Please bring your safety certificate.' };
      const request = (headers: typeof owner, body = payload) => app.inject({ method: 'POST', url, headers, payload: body });
      expect((await request({ ...owner, 'x-user-id': 'usr_inst_b' })).statusCode).toBe(404);
      expect((await request(student)).statusCode).toBe(403);
      expect((await request(owner, { body: 'Email me at candidate@example.test' })).statusCode).toBe(400);
      expect((await request(owner, { body: 'Call +९१ ९४२५१ ८८३०१' })).statusCode).toBe(400);
      expect((await request(owner)).statusCode).toBe(201);
      const received = await app.inject({ method: 'GET', url: inbox, headers: student });
      expect(received.json()).toEqual([expect.objectContaining(payload)]);
      expect((await app.inject({ method: 'GET', url: inbox, headers: { ...student, 'x-user-id': 'usr_stu_2' } })).json()).toEqual([]);
      expect((await app.inject({ method: 'GET', url, headers: owner })).json()).toEqual(received.json());
      store.clearTable('institution_sponsorships');
      expect((await request(owner)).statusCode).toBe(404);
      expect((await app.inject({ method: 'GET', url, headers: owner })).statusCode).toBe(404);
      expect((await app.inject({ method: 'GET', url: inbox, headers: student })).json()).toEqual([]);
    });
    it('denies staff invitation issuance to a regular seeker', async () => {
      const res = await app.inject({
        method: 'POST', url: '/auth/institution/staff-invites',
        headers: { 'x-user-id': 'usr_stu_1', 'x-user-role': 'job_seeker' },
        payload: { email: 'member@example.test' },
      });
      expect(res.statusCode).toBe(403);
    });

    it('returns a minimal onboarding roster for pending students', async () => {
      const user = store.getTable<Record<string, unknown>>('users')['usr_stu_1'];
      store.setRow('users', 'usr_stu_1', { ...user, status: 'invited' });
      const res = await app.inject({
        method: 'GET', url: '/profiles/institution/roster',
        headers: { 'x-user-id': 'usr_inst_a', 'x-user-role': 'institution' },
      });
      expect(res.statusCode).toBe(200);
      expect(res.json()).toEqual([{ id: 'jsp_stu_1', name: 'Amitesh Chouhan', status: 'invited' }]);
    });

    it('shows only the sponsored student’s job activity to their own institution', async () => {
      const url = '/profiles/institution/students/jsp_stu_1/applications';
      const allowed = await app.inject({ method: 'GET', url, headers: { 'x-user-id': 'usr_inst_a', 'x-user-role': 'institution' } });
      expect(allowed.statusCode).toBe(200);
      expect(allowed.json()).toEqual([{ id: 'app_1', jobTitle: 'CNC Machinist Apprentice', status: 'applied' }]);

      const other = await app.inject({ method: 'GET', url, headers: { 'x-user-id': 'usr_inst_b', 'x-user-role': 'institution' } });
      expect(other.statusCode).toBe(404);
      expect(other.body).not.toContain('CNC Machinist Apprentice');

      store.clearTable('institution_sponsorships');
      const revoked = await app.inject({ method: 'GET', url, headers: { 'x-user-id': 'usr_inst_a', 'x-user-role': 'institution' } });
      expect(revoked.statusCode).toBe(404);
      expect(revoked.body).not.toContain('CNC Machinist Apprentice');
    });

    it('requires a fresh mobile proof before accepting institution signup evidence', async () => {
      const rateLimit = vi.spyOn(app.get(RateLimitService), 'checkVerifyIpRateLimit').mockResolvedValueOnce(undefined);
      const verify = vi.spyOn(app.get(OtpRedisService), 'verifyOtp').mockResolvedValueOnce({ status: 'EXPIRED' });
      const res = await app.inject({
        method: 'POST',
        url: '/auth/institution/verify-mobile',
        payload: {
          phone: '9425188301', code: '111111', institutionName: 'MVP Institution',
        },
      });
      rateLimit.mockRestore();
      verify.mockRestore();

      expect(res.statusCode).toBe(401);
      expect(res.json().code).toBe('INSTITUTION_MOBILE_PROOF_REQUIRED');
    });

    it('reuses private evidence after an uncertain institution signup commit', async () => {
      const client = app.get<SupabaseClient<Database>>(SUPABASE_CLIENT);
      const proof = vi.spyOn(app.get(OtpRedisService).client, 'get').mockImplementation(async (key) =>
        String(key).endsWith(':email') ? 'owner@example.test' : JSON.stringify({ phone: '6888017820', institutionName: 'Test College' }));
      const upload = vi.fn().mockResolvedValueOnce({ error: null })
        .mockResolvedValueOnce({ error: { statusCode: '409' } });
      const remove = vi.fn();
      const bucket = vi.fn().mockReturnValue({ upload, remove });
      const storage = vi.spyOn(client, 'storage', 'get').mockReturnValue({ from: bucket } as unknown as typeof client.storage);
      const rpc = vi.spyOn(client, 'rpc').mockRejectedValueOnce(new Error('unknown transport outcome'))
        .mockResolvedValueOnce({ data: [{ user_id: 'fixture', institution_id: 'fixture-inst', created: false }], error: null,
          status: 200, statusText: 'OK', count: null });
      try {
        const request = { token: 'a'.repeat(64), institutionCode: 'MVP-178' };
        const photo = Buffer.from([255, 216, 255, 1, 255, 217]);
        const auth = app.get(AuthService);
        await expect(auth.completeInstitutionSignup(request, photo)).rejects.toThrow('unknown transport outcome');
        await expect(auth.completeInstitutionSignup(request, photo)).resolves.toMatchObject({ institutionId: 'fixture-inst' });
        expect(bucket).toHaveBeenCalledWith('institution-onboarding-evidence');
        expect(upload).toHaveBeenCalledTimes(2);
        expect(upload.mock.calls[0]?.[0]).toMatch(/^[a-f0-9]{64}\/id-card$/);
        expect(upload.mock.calls[1]?.[0]).toBe(upload.mock.calls[0]?.[0]);
        expect(upload.mock.calls[1]?.[2]).toMatchObject({ upsert: false });
        expect(remove).not.toHaveBeenCalled();
      } finally {
        rpc.mockRestore();
        storage.mockRestore();
        proof.mockRestore();
      }
    });

    it('returns only actively sponsored, tenant-owned students and omits private fields', async () => {
      const res = await app.inject({
        method: 'GET',
        url: '/profiles/institution/students',
        headers: { 'x-user-id': 'usr_inst_a', 'x-user-role': 'institution' },
      });
      expect(res.statusCode).toBe(200);
      const students = res.json();
      expect(students).toHaveLength(1);
      expect(students[0]).toMatchObject({ id: 'jsp_stu_1', institution_id: 'inst_a' });
      for (const key of ['phone', 'email', 'aadhaar_last_four', 'apaar_id']) {
        expect(students[0]).not.toHaveProperty(key);
      }
    });

    it('returns an empty roster when the institution has no current grant', async () => {
      vi.mocked(app.get(ProfileRepository).findActiveSponsorshipByInstitutionId).mockResolvedValueOnce(null);
      const res = await app.inject({
        method: 'GET',
        url: '/profiles/institution/students',
        headers: { 'x-user-id': 'usr_inst_a', 'x-user-role': 'institution' },
      });
      expect(res.statusCode).toBe(200);
      expect(res.json()).toEqual([]);
    });

    it.each(['invited', 'disabled'])('withholds detailed roster data for a %s sponsored student', async (status) => {
      const user = store.getTable<Record<string, unknown>>('users')['usr_stu_1'];
      store.setRow('users', 'usr_stu_1', { ...user, status });

      const res = await app.inject({
        method: 'GET',
        url: '/profiles/institution/students',
        headers: { 'x-user-id': 'usr_inst_a', 'x-user-role': 'institution' },
      });

      expect(res.statusCode).toBe(200);
      expect(res.json()).toEqual([]);
    });

    it('Institution B sees ONLY its OWN students and cannot read Institution A (IDOR Prevention)', async () => {
      const res = await app.inject({
        method: 'GET',
        url: '/profiles/institution/students',
        headers: {
          'x-user-id': 'usr_inst_b',
          'x-user-role': 'institution',
        },
      });

      expect(res.statusCode).toBe(200);
      const students = JSON.parse(res.payload);
      expect(students).toHaveLength(1);
      expect(students[0].id).toBe('jsp_stu_3');
    });

    it('rejects employer with 403 Forbidden', async () => {
      const res = await app.inject({
        method: 'GET',
        url: '/profiles/institution/students',
        headers: {
          'x-user-id': 'usr_employer_1',
          'x-user-role': 'employer',
        },
      });
      expect(res.statusCode).toBe(403);
    });

    it('rejects msme_admin with 403 Forbidden', async () => {
      const res = await app.inject({
        method: 'GET',
        url: '/profiles/institution/students',
        headers: {
          'x-user-id': 'usr_msme',
          'x-user-role': 'msme_admin',
        },
      });
      expect(res.statusCode).toBe(403);
    });

    it('rejects unauthenticated caller with 401 Unauthorized', async () => {
      const res = await app.inject({
        method: 'GET',
        url: '/profiles/institution/students',
      });
      expect(res.statusCode).toBe(401);
    });
  });

  describe('2. Hard Invariant #1: Employer Applicant JSON Contact Redaction', () => {
    it('employer applicant list completely excludes phone and email keys from JSON', async () => {
      const res = await app.inject({
        method: 'GET',
        url: '/jobs/job_1/applications',
        headers: {
          'x-user-id': 'usr_employer_1',
          'x-user-role': 'employer',
        },
      });

      expect(res.statusCode).toBe(200);
      const apps = JSON.parse(res.payload);
      expect(apps).toHaveLength(1);

      const appRecord = apps[0];
      // Neither root nor applicantProfile can contain phone or email keys
      expect('phone' in appRecord).toBe(false);
      expect('email' in appRecord).toBe(false);
      expect('phone' in appRecord.applicantProfile).toBe(false);
      expect('email' in appRecord.applicantProfile).toBe(false);

      const jsonStr = JSON.stringify(appRecord);
      expect(jsonStr).not.toContain('+919425188301');
      expect(jsonStr).not.toContain('amitesh.c@iti.gov.in');
    });
  });

  describe('4. Inquiries & Admin Audit Verification (Zero Contact PII in Logs)', () => {
    const inquiry = {
      id: 'inq_1',
      institution_id: 'inst_a',
      student_name: 'Fixture Candidate',
      student_phone: '+919826099999',
      student_email: 'candidate@example.test',
      status: 'new',
    };
    const inquiryUrl = '/profiles/institution/inquiries';
    const institutionHeaders = { 'x-user-id': 'usr_inst_a', 'x-user-role': 'institution' };

    it.each(['GET', 'PUT'] as const)('blocks inquiry contacts on %s when audit persistence fails', async (method) => {
      store.setRow('institution_inquiries', inquiry.id, inquiry);
      const audit = vi.spyOn(auditLogRepo, 'append').mockRejectedValue(new Error('Audit database unavailable'));
      try {
        const res = await app.inject({
          method,
          url: method === 'GET' ? inquiryUrl : `${inquiryUrl}/${inquiry.id}/status`,
          headers: institutionHeaders,
          ...(method === 'PUT' ? { payload: { status: 'admitted' } } : {}),
        });
        expect(res.statusCode).toBe(503);
        expect(res.json()).toMatchObject({ code: 'AUDIT_LOG_UNAVAILABLE' });
        expect(res.body).not.toContain(inquiry.student_phone);
        expect(res.body).not.toContain(inquiry.student_email);
        expect(res.body).not.toContain('Audit database unavailable');
        expect(store.getTable('institution_inquiries')[inquiry.id]).toMatchObject({ status: 'new' });
      } finally {
        audit.mockRestore();
      }
    });

    it('audits the contact disclosure from an inquiry status update', async () => {
      store.setRow('institution_inquiries', inquiry.id, inquiry);
      const res = await app.inject({
        method: 'PUT',
        url: `${inquiryUrl}/${inquiry.id}/status`,
        headers: institutionHeaders,
        payload: { status: 'contacted' },
      });
      expect(res.statusCode).toBe(200);
      expect(res.json()).toMatchObject({ status: 'contacted', student_email: inquiry.student_email });
      expect(await auditLogRepo.findAll()).toContainEqual(expect.objectContaining({
        action: 'INSTITUTION_INQUIRY_STATUS_UPDATE_REQUESTED',
        actor_id: 'usr_inst_a',
        meta: { institutionId: 'inst_a', inquiryId: inquiry.id, status: 'contacted' },
      }));
    });

    it('records INSTITUTION_INQUIRIES_VIEWED when inquiries are read', async () => {
      store.setRow('institution_inquiries', 'inq_1', {
        id: 'inq_1',
        institution_id: 'inst_a',
        student_name: 'Rohit Verma',
        phone: '+919826099999',
        email: 'rohit@example.com',
        created_at: new Date().toISOString(),
      });

      const res = await app.inject({
        method: 'GET',
        url: '/profiles/institution/inquiries',
        headers: {
          'x-user-id': 'usr_inst_a',
          'x-user-role': 'institution',
        },
      });

      expect(res.statusCode).toBe(200);
      const auditLogs = await auditLogRepo.findAll();
      const inqLog = auditLogs.find((l) => l.action === 'INSTITUTION_INQUIRIES_VIEWED');
      expect(inqLog).toBeDefined();
      expect(inqLog?.actor_id).toBe('usr_inst_a');
      expect(inqLog?.meta.institutionId).toBe('inst_a');
      expect(inqLog?.meta.count).toBe(1);

      // Verify no contact PII in audit meta
      const meta = JSON.stringify(inqLog?.meta);
      expect(meta).not.toContain('+919826099999');
      expect(meta).not.toContain('rohit@example.com');
    });

    it('records BULK_ERROR_REPORT_DOWNLOADED when bulk error report is downloaded', async () => {
      const bulkService = app.get(BulkService);
      (bulkService as unknown as { memBatches: Map<string, unknown> })['memBatches'].set('mock_batch_123', {
        id: 'mock_batch_123',
        createdBy: 'usr_admin_1',
        source: 'test',
        entityType: 'student',
        totalRows: 2,
        processedRows: 2,
        validRows: 0,
        errorRows: 2,
        status: 'completed',
        createdAt: new Date().toISOString(),
        errorCsvContent: 'row,phone,reason\n2,+919999999999,Invalid format\n3,+918888888888,Duplicate\n',
      });

      const res = await app.inject({
        method: 'GET',
        url: '/bulk/batches/mock_batch_123/error-report',
        headers: {
          'x-user-id': 'usr_admin_1',
          'x-user-role': 'admin',
        },
      });

      expect(res.statusCode).toBe(200);
      const auditLogs = await auditLogRepo.findAll();
      const bulkLog = auditLogs.find((l) => l.action === 'BULK_ERROR_REPORT_DOWNLOADED');
      expect(bulkLog).toBeDefined();
      expect(bulkLog?.actor_id).toBe('usr_admin_1');
      expect(bulkLog?.meta.batchId).toBe('mock_batch_123');
      expect(typeof bulkLog?.meta.errorRowCount).toBe('number');
    });
  });
});
