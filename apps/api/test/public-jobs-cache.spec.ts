import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { createClient } from '@supabase/supabase-js';
import type { Database } from '@indian-job-portal/database';
import { ApplicationRepository } from '../src/database/repositories/application.repository.js';
import { JobRepository } from '../src/database/repositories/job.repository.js';
import { BadRequestException, NotFoundException } from '@nestjs/common';
import RedisMock from 'ioredis-mock';
import { CacheService, type CacheRedisLike } from '../src/cache/cache.service.js';
import { CacheInvalidationService } from '../src/cache/cache-invalidation.service.js';
import {
  JobsService,
  buildNormalizedJobListHash,
  isCacheableJobListQuery,
} from '../src/jobs/jobs.service.js';
import { ProfilesService } from '../src/profiles/profiles.service.js';

describe('CACHE-03 + CACHE-04 + CACHE-05: Public Jobs & Company Cache', () => {
  const origEnv = { ...process.env };

  const mockJobRepo = {
    findMany: vi.fn(),
    findByPublicSlug: vi.fn(),
    findById: vi.fn(),
    create: vi.fn(),
    updateForTenant: vi.fn(),
    softDeleteForTenant: vi.fn(),
  };
  const mockAppRepo = {
    findByJobAndApplicant: vi.fn(),
    create: vi.fn(),
  };
  const mockProfileRepo = {
    findBusinessProfileByUserId: vi.fn(),
    findBusinessProfilesByUserIds: vi.fn(),
    findBusinessProfileByPublicSlug: vi.fn(),
    saveBusinessProfile: vi.fn(),
    findSeekerProfileByUserId: vi.fn(),
  };
  const mockWalletService = {
    deductForJobApplication: vi.fn(),
    refundApplicationDeduction: vi.fn(),
  };
  const mockUserRepo = {};
  const mockSmsGateway = {};
  const mockLocationRepo = {
    validateDistrictForState: vi.fn().mockResolvedValue({
      stateCode: null,
      districtId: null,
      stateNameEn: null,
      districtNameEn: null,
    }),
  };

  beforeEach(() => {
    vi.resetAllMocks();
    mockLocationRepo.validateDistrictForState.mockResolvedValue({
      stateCode: null,
      districtId: null,
      stateNameEn: null,
      districtNameEn: null,
    });
    process.env = { ...origEnv };
    process.env['CACHE_ENABLED'] = 'true';
    process.env['CACHE_PUBLIC_JOBS_ENABLED'] = 'true';
    process.env['CACHE_PUBLIC_PROFILES_ENABLED'] = 'true';
  });

  afterEach(() => {
    process.env = { ...origEnv };
  });

  async function setupServices(applicationRepo: Pick<ApplicationRepository, 'create' | 'findByJobAndApplicant'> = mockAppRepo) {
    const redis = new RedisMock() as unknown as CacheRedisLike & { flushall(): Promise<unknown> };
    await redis.flushall();
    const cache = new CacheService(redis);
    const invalidation = new CacheInvalidationService(cache);
    const jobsService = new JobsService(
      mockJobRepo as never,
      applicationRepo as never,
      mockProfileRepo as never,
      mockWalletService as never,
      mockUserRepo as never,
      mockSmsGateway as never,
      mockLocationRepo as never,
      cache,
      invalidation,
    );
    const profilesService = new ProfilesService(
      mockProfileRepo as never,
      mockUserRepo as never,
      mockLocationRepo as never,
      undefined,
      undefined,
      undefined,
      cache,
      invalidation,
    );
    return { redis, cache, invalidation, jobsService, profilesService };
  }

  it.each([
    ['false', 'false', 'false'],
    ['false', 'true', 'true'],
    ['true', 'false', 'true'],
    ['true', 'true', 'false'],
  ])('keeps JOB-03 available when recharge is unavailable (%s, %s, %s)', async (payments, recharge, wallet) => {
    process.env['ENABLE_P2_PAYMENTS'] = payments;
    process.env['ENABLE_P2_WALLET_RECHARGE'] = recharge;
    process.env['WALLET_ENABLED'] = wallet;
    const { jobsService } = await setupServices();
    mockJobRepo.findByPublicSlug.mockResolvedValue({ id: 'job-1', is_active: true, employer_id: 'employer-1' });
    mockAppRepo.findByJobAndApplicant.mockResolvedValue(null);
    mockWalletService.deductForJobApplication.mockRejectedValue(new Error('INSUFFICIENT_CREDITS'));

    await expect(jobsService.applyToJob('seeker-1', 'job-slug')).resolves.toMatchObject({ status: 'applied' });
    expect(mockWalletService.deductForJobApplication).not.toHaveBeenCalled();
    expect(mockAppRepo.create).toHaveBeenCalledOnce();
  });


  it('resolves a company slug before loading only that employer’s vacancies', async () => {
    const { jobsService } = await setupServices();
    const employerId = 'ad340597-f105-4ea0-a77e-4cb5b329b73a';
    mockProfileRepo.findBusinessProfileByPublicSlug.mockImplementation(async (slug: string) =>
      slug === 'acme' ? { user_id: employerId } : null
    );
    mockJobRepo.findMany.mockImplementation(async ({ companyId }: { companyId?: string }) => {
      const ownJob = { public_slug: 'acme-vacancy', employer_id: employerId, is_active: true, company_slug: 'acme' };
      const otherJob = { public_slug: 'other-vacancy', employer_id: 'other-id', is_active: true, company_slug: 'other' };
      const jobs = [ownJob, otherJob].filter((job) => !companyId || job.employer_id === companyId);
      return { jobs, total: jobs.length };
    });

    const result = await jobsService.getJobs({ companyId: 'acme', limit: 20, offset: 0 });
    expect(result.total).toBe(1);
    expect(result.jobs.map((job) => job.slug)).toEqual(['acme-vacancy']);
    await expect(jobsService.getJobs({ companyId: 'missing', limit: 20, offset: 0 }))
      .resolves.toEqual({ jobs: [], total: 0 });
  });

  it('applies employer scope before paging for company queries with or without employment type', async () => {
    const employerId = 'ad340597-f105-4ea0-a77e-4cb5b329b73a';
    const own = { public_slug: 'acme-vacancy', employer_id: employerId };
    const other = { public_slug: 'other-vacancy', employer_id: 'other-id' };
    const supabase = createClient<Database>('http://localhost:54321', 'test-key', {
      global: {
        fetch: async (input) => {
          const url = new URL(String(input));
          if (url.pathname.endsWith('/rpc/search_jobs')) {
            return Response.json([{ slug: other.public_slug, total_count: 2 }]);
          }
          const scoped = url.searchParams.get('employer_id') === 'eq.' + employerId;
          const jobs = scoped ? [own] : [other, own];
          return Response.json(jobs.slice(0, 1), { headers: { 'content-range': '0-0/' + jobs.length } });
        },
      },
    });
    const repository = new JobRepository(supabase, false);

    for (const employmentType of [undefined, 'Full-time'] as const) {
      const result = await repository.findMany({ companyId: employerId, employmentType, limit: 1 });
      expect(result.total).toBe(1);
      expect(result.jobs.map((job) => job.public_slug)).toEqual(['acme-vacancy']);
    }
  });

  it('returns JOB_NOT_ACTIVE when the vacancy closes before a free submission commits', async () => {
    process.env['ENABLE_P2_PAYMENTS'] = 'false';
    const { jobsService } = await setupServices();
    mockJobRepo.findByPublicSlug.mockResolvedValue({ id: 'job-1', is_active: true, employer_id: 'employer-1' });
    mockAppRepo.findByJobAndApplicant.mockResolvedValue(null);
    mockAppRepo.create.mockRejectedValue(new BadRequestException({ code: 'JOB_NOT_ACTIVE' }));

    const submission = jobsService.applyToJob('seeker-1', 'job-slug');
    await expect(submission).rejects.toMatchObject({ response: { code: 'JOB_NOT_ACTIVE' } });
  });

  it.each([
    { dbCode: '23505', dbMessage: 'duplicate key value violates unique constraint', status: 400, code: 'APPLICATION_ALREADY_SUBMITTED' },
    { dbCode: '42501', dbMessage: 'APPLICATION_FORBIDDEN', status: 403, code: 'APPLICATION_FORBIDDEN' },
  ])('returns $code when the free application RPC returns $dbCode', async ({ dbCode, dbMessage, status, code }) => {
    process.env['ENABLE_P2_PAYMENTS'] = 'false';
    const supabase = createClient<Database>('http://localhost:54321', 'test-key', {
      global: {
        fetch: async (input) => {
          const { pathname } = new URL(String(input));
          if (pathname.endsWith('/rpc/rpc_submit_free_application')) {
            return Response.json({ code: dbCode, message: dbMessage }, { status: dbCode === '23505' ? 409 : 403 });
          }
          expect(pathname).toBe('/rest/v1/applications');
          return Response.json([]);
        },
      },
    });
    const { jobsService } = await setupServices(new ApplicationRepository(supabase, false));
    mockJobRepo.findByPublicSlug.mockResolvedValue({ id: 'job-1', is_active: true, employer_id: 'employer-1' });

    await expect(jobsService.applyToJob('seeker-1', 'job-slug')).rejects.toMatchObject({
      status,
      response: { code },
    });
  });

  it('caches published job detail and never serves or caches unpublished/expired jobs', async () => {
    const { jobsService } = await setupServices();

    mockJobRepo.findByPublicSlug.mockResolvedValueOnce({
      id: 'j1',
      public_slug: 'slug-active',
      employer_id: 'emp-1',
      title: 'Backend Dev',
      description: 'Desc',
      category: 'technology',
      employment_type: 'Full-time',
      experience_level: 'Mid',
      min_pay: 30000,
      max_pay: 50000,
      city: 'Mumbai',
      skills: [],
      openings: 1,
      is_active: true,
      expiry_date: null,
      created_at: '2026-11-29T00:00:00Z',
      updated_at: '2026-11-29T00:00:00Z',
    });
    mockProfileRepo.findBusinessProfileByUserId.mockResolvedValueOnce({ public_slug: 'acme' });

    const r1 = await jobsService.getJobBySlug('slug-active');
    const r2 = await jobsService.getJobBySlug('slug-active');
    expect(r1).toEqual(r2);
    expect(mockJobRepo.findByPublicSlug).toHaveBeenCalledTimes(1);

    // Unpublished job
    mockJobRepo.findByPublicSlug.mockResolvedValueOnce({
      id: 'j2',
      public_slug: 'slug-inactive',
      employer_id: 'emp-1',
      is_active: false,
    });
    await expect(jobsService.getJobBySlug('slug-inactive')).rejects.toThrow(NotFoundException);

    // Expired job
    mockJobRepo.findByPublicSlug.mockResolvedValueOnce({
      id: 'j3',
      public_slug: 'slug-expired',
      employer_id: 'emp-1',
      is_active: true,
      expiry_date: '2020-01-01T00:00:00Z',
    });
    await expect(jobsService.getJobBySlug('slug-expired')).rejects.toThrow(NotFoundException);
  });

  it('normalizes job list filters and enforces key cardinality bounds', () => {
    const h1 = buildNormalizedJobListHash({ keyword: '  Node   JS ', city: ' Mumbai ', limit: 20, offset: 0 });
    const h2 = buildNormalizedJobListHash({ keyword: 'node js', city: 'mumbai', limit: 20, offset: 0 });
    expect(h1).toBe(h2);

    expect(isCacheableJobListQuery({ limit: 20, offset: 0 })).toBe(true);
    expect(isCacheableJobListQuery({ limit: 20, offset: 120 })).toBe(false);
    expect(isCacheableJobListQuery({ limit: 60, offset: 0 })).toBe(false);
    expect(isCacheableJobListQuery({ keyword: 'a'.repeat(41), limit: 20, offset: 0 })).toBe(false);
  });

  it('invalidates job detail and list namespace on update/delete and re-reads DB on apply', async () => {
    const { invalidation, jobsService } = await setupServices();

    mockJobRepo.findMany.mockResolvedValue({
      jobs: [
        {
          id: 'j1',
          public_slug: 'slug-1',
          employer_id: 'emp-1',
          title: 'Initial Title',
          description: 'Desc',
          category: 'technology',
          city: 'Mumbai',
          skills: [],
          openings: 1,
          is_active: true,
          created_at: '2026-11-29T00:00:00Z',
          updated_at: '2026-11-29T00:00:00Z',
        },
      ],
      total: 1,
    });
    mockProfileRepo.findBusinessProfilesByUserIds.mockResolvedValue(
      new Map([['emp-1', { public_slug: 'acme' }]]),
    );

    await jobsService.getJobs({ city: 'Mumbai', limit: 20, offset: 0 });
    expect(mockJobRepo.findMany).toHaveBeenCalledTimes(1);

    // Delete job -> invalidates detail key and bumps jobs namespace
    mockJobRepo.findById.mockResolvedValueOnce({ id: 'j1', employer_id: 'emp-1', public_slug: 'slug-1' });
    mockJobRepo.softDeleteForTenant.mockResolvedValueOnce(undefined);
    await jobsService.deleteJob('emp-1', 'j1', 'employer');
    expect(await invalidation.getNamespaceVersion('jobs')).toBe(2);

    // applyToJob ALWAYS reads authoritative DB row (if inactive in DB, throws BadRequestException)
    mockJobRepo.findByPublicSlug.mockResolvedValueOnce({
      id: 'j1',
      public_slug: 'slug-1',
      is_active: false,
    });
    await expect(jobsService.applyToJob('seeker-1', 'slug-1')).rejects.toThrow(BadRequestException);
  });

  it('caches public company profile and QR, and invalidates on update', async () => {
    const { profilesService } = await setupServices();

    const existingBiz = {
      id: 'bp-1',
      user_id: 'emp-1',
      public_slug: 'acme-co',
      company_name: 'Acme Co',
      ownership_type: 'Private',
      company_size: 'Small',
      sector: 'Tech',
      address: '123 St',
      city: 'Mumbai',
      district: 'Mumbai',
    };
    mockProfileRepo.findBusinessProfileByPublicSlug.mockResolvedValue(existingBiz);
    mockProfileRepo.findBusinessProfileByUserId.mockResolvedValue(existingBiz);

    await profilesService.getBusinessProfilePublic('acme-co');
    await profilesService.getBusinessProfilePublic('acme-co');
    expect(mockProfileRepo.findBusinessProfileByPublicSlug).toHaveBeenCalledTimes(1);

    await profilesService.updateBusinessProfileMe('emp-1', {
      companyName: 'Acme Updated',
      ownershipType: 'Private',
      companySize: 'Small',
      city: 'Mumbai',
      district: 'Mumbai',
    });

    await profilesService.getBusinessProfilePublic('acme-co');
    expect(mockProfileRepo.findBusinessProfileByPublicSlug).toHaveBeenCalledTimes(2);
  });

  it('bounds DB fallback concurrency and supports SWR stale-while-revalidate', async () => {
    const { cache } = await setupServices();

    let concurrent = 0;
    let maxConcurrent = 0;
    await Promise.all(
      Array.from({ length: 40 }, () =>
        cache.runBoundedFallback(async () => {
          concurrent++;
          maxConcurrent = Math.max(maxConcurrent, concurrent);
          await new Promise((r) => setTimeout(r, 10));
          concurrent--;
        }),
      ),
    );
    expect(maxConcurrent).toBeLessThanOrEqual(20);

    // SWR: fresh=1s, swr=5s -> after 1.1s, serves stale immediately and triggers 1 background refresh
    let loads = 0;
    const loader = vi.fn().mockImplementation(async () => `val-${++loads}`);
    expect(await cache.getOrSetSwr('jobsclick:test:jobs:v1:swr', 1, 5, loader)).toBe('val-1');
    await new Promise((r) => setTimeout(r, 1100));
    const staleServed = await cache.getOrSetSwr('jobsclick:test:jobs:v1:swr', 1, 5, loader);
    expect(staleServed).toBe('val-1');
    await new Promise((r) => setTimeout(r, 50));
    expect(loader).toHaveBeenCalledTimes(2);
    expect(await cache.getOrSetSwr('jobsclick:test:jobs:v1:swr', 1, 5, loader)).toBe('val-2');
  });

  it('rejects applyToJob when job is expired even if is_active is true', async () => {
    const { jobsService } = await setupServices();
    mockJobRepo.findByPublicSlug.mockResolvedValue({
      id: 'job-expired-1',
      public_slug: 'expired-job',
      employer_id: 'emp-1',
      title: 'Expired Role',
      is_active: true,
      expiry_date: '2020-01-01T00:00:00.000Z',
    });

    await expect(jobsService.applyToJob('seeker-1', 'expired-job')).rejects.toThrow(BadRequestException);
    expect(mockWalletService.deductForJobApplication).not.toHaveBeenCalled();
  });
});
