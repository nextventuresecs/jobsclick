import { describe, expect, it, vi } from 'vitest';
import { Readable } from 'node:stream';
import type { Job } from 'bullmq';
import { BulkService } from '../apps/api/src/bulk/bulk.service.js';
import { ImportProcessor, type BulkImportJobData } from '../apps/worker/src/processors/import.processor.js';

function makeBulkServiceWithSupabase(supabaseMock: unknown, isTestMode = false): BulkService {
  const qstashMock = { cancelMessage: vi.fn() };
  const queueMock = {
    publishBulkImportJob: vi.fn().mockResolvedValue({ id: 'job-1' }),
    publishInviteWaveJob: vi.fn().mockResolvedValue({ id: 'job-2' }),
    getLiveQueueMetrics: vi.fn().mockResolvedValue({ status: 'healthy', queues: [] }),
  };
  const service = new BulkService(
    qstashMock as never,
    queueMock as never,
    undefined,
    supabaseMock as never,
  );
  (service as unknown as { isTestMode: boolean }).isTestMode = isTestMode;
  return service;
}

describe('Bulk Students & MSME Employer Pipelines — Adversarial Audit Spec', () => {
  it('BULK-01: blocks Aadhaar column in student/employer CSV upload', async () => {
    const service = makeBulkServiceWithSupabase({}, true);
    const csv = Buffer.from('name,phone,aadhaar\nRahul,9876543210,123456789012\n');
    await expect(
      service.processRosterFile(
        { source: 'Test ITI', entityType: 'student' },
        csv,
        { id: 'inst-1', role: 'intermediary' } as never,
        false,
      ),
    ).rejects.toMatchObject({ status: 400 });
  });

  it('BULK-02: reproduces role mismatch — BulkController/BulkService rejects msme_dept & platform_admin allowed by UI canAccessMsmeBulkOnboard', async () => {
    const service = makeBulkServiceWithSupabase({}, true);
    const csv = Buffer.from('company_name,phone\nAcme MSME,9876543210\n');

    await expect(
      service.processRosterFile(
        { source: 'MSME Dept MP', entityType: 'employer' },
        csv,
        { id: 'u-1', role: 'msme_dept' } as never,
        false,
      ),
    ).rejects.toMatchObject({ status: 403 });

    await expect(
      service.processRosterFile(
        { source: 'Platform Admin', entityType: 'employer' },
        csv,
        { id: 'u-2', role: 'platform_admin' } as never,
        false,
      ),
    ).rejects.toMatchObject({ status: 403 });
  });

  it('BULK-03: reproduces useBulkUploadState previewInviteWave failure when upTo=false on email-only/mixed student batch', async () => {
    const batchId = '11111111-1111-4111-8111-111111111111';
    const supabaseMock = {
      from: vi.fn((table: string) => {
        if (table === 'bulk_import_batches') {
          return {
            select: () => ({
              eq: () => ({
                single: async () => ({
                  data: {
                    id: batchId,
                    created_by: 'inst-1',
                    institution_id: 'inst-prof-1',
                    source: 'Govt ITI',
                    entity_type: 'student',
                    total_rows: 10,
                    processed_rows: 10,
                    valid_rows: 10,
                    error_rows: 0,
                    status: 'completed',
                    created_at: new Date().toISOString(),
                  },
                  error: null,
                }),
              }),
            }),
          };
        }
        if (table === 'invitations') {
          return {
            select: () => ({
              eq: () => ({
                eq: () => ({
                  not: async () => ({ count: 4, error: null }), // 4 phone + 6 email-only
                }),
              }),
            }),
          };
        }
        throw new Error(`Unexpected table ${table}`);
      }),
    };

    const service = makeBulkServiceWithSupabase(supabaseMock, false);
    const actor = { id: 'inst-1', role: 'intermediary' } as never;

    // useBulkUploadState calls previewInviteWave(batchId, validRows) without upTo=true
    // (even on origin/integration/staging 0d0c5d1, upTo=true was only added to BulkEmployerOnboardPanel, not useBulkUploadState)
    await expect(
      service.previewInviteWave({ batchId, waveSize: 10, costPerSmsInr: 0.2 }, actor, false),
    ).rejects.toMatchObject({ status: 400 });
  });

  it('BULK-04: reproduces MSME ImportProcessor dropping sector, city, district from business_profiles insert', async () => {
    const insertedBizProfiles: Array<Record<string, unknown>> = [];
    const supabaseMock = {
      from: vi.fn((table: string) => {
        if (table === 'users') {
          return {
            select: () => ({
              in: async () => ({ data: [], error: null }),
            }),
            upsert: () => ({
              select: async () => ({
                data: [{ id: 'u-emp-1', phone: '9876543210', email: 'owner@msme.in' }],
                error: null,
              }),
            }),
          };
        }
        if (table === 'business_profiles') {
          return {
            insert: async (rows: Array<Record<string, unknown>>) => {
              insertedBizProfiles.push(...rows);
              return { data: rows, error: null };
            },
          };
        }
        if (table === 'invitations' || table === 'bulk_import_batches') {
          return {
            insert: async () => ({ error: null }),
            update: () => ({ eq: async () => ({ error: null }) }),
          };
        }
        return {};
      }),
    };

    const emailMock = { sendBulkOnboardingWelcomeEmail: vi.fn().mockResolvedValue({ success: true }) };
    const processor = new ImportProcessor(supabaseMock as never, emailMock as never);
    const csv = 'company_name,phone,ownership_type,company_size,sector,address,city,district,email,logo_url\n' +
      'Indore Tools Pvt Ltd,9876543210,Private Limited,Small,Manufacturing,Plot 12,Indore,Indore,owner@msme.in,\n';

    const result = await processor.process(
      {
        id: 'job-msme-1',
        attemptsMade: 0,
        data: {
          batchId: '22222222-2222-4222-8222-222222222222',
          source: 'MSME Dept MP',
          entityType: 'employer',
        },
      } as unknown as Job<BulkImportJobData>,
      Readable.from([csv]),
    );

    expect(result.status).toBe('completed');
    expect(insertedBizProfiles).toHaveLength(1);
    expect(insertedBizProfiles[0]!['sector']).toBeUndefined();
    expect(insertedBizProfiles[0]!['city']).toBeUndefined();
    expect(insertedBizProfiles[0]!['district']).toBeUndefined();
  });

  it('BULK-05: reproduces ImportProcessor silently ignoring profile/invitation DB insert errors and reporting completed with validRows=1', async () => {
    const supabaseMock = {
      from: vi.fn((table: string) => {
        if (table === 'users') {
          return {
            select: () => ({ in: async () => ({ data: [], error: null }) }),
            upsert: () => ({
              select: async () => ({
                data: [{ id: 'u-stu-1', phone: '9876543210', email: null }],
                error: null,
              }),
            }),
          };
        }
        if (table === 'job_seeker_profiles') {
          return {
            insert: () => ({
              select: async () => ({
                data: null,
                error: { message: 'insert violates foreign key constraint' },
              }),
            }),
          };
        }
        if (table === 'invitations') {
          return {
            insert: async () => ({ error: { message: 'invitations insert failed' } }),
          };
        }
        if (table === 'bulk_import_batches') {
          return {
            update: () => ({ eq: async () => ({ error: null }) }),
          };
        }
        return {};
      }),
    };

    const emailMock = { sendBulkOnboardingWelcomeEmail: vi.fn().mockResolvedValue({ success: true }) };
    const processor = new ImportProcessor(supabaseMock as never, emailMock as never);
    const csv = 'student_name,phone\nAarav Kumar,9876543210\n';

    const result = await processor.process(
      {
        id: 'job-stu-1',
        attemptsMade: 0,
        data: {
          batchId: '33333333-3333-4333-8333-333333333333',
          source: 'Govt ITI Bhopal',
          entityType: 'student',
          institutionId: 'inst-1',
        },
      } as unknown as Job<BulkImportJobData>,
      Readable.from([csv]),
    );

    // Both profile & invitation inserts returned errors, yet batch reports 100% success
    expect(result.status).toBe('completed');
    expect(result.validRows).toBe(1);
    expect(result.errorRows).toBe(0);
  });
});
