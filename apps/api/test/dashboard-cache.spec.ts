import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { ForbiddenException } from '@nestjs/common';
import RedisMock from 'ioredis-mock';
import { CacheService, type CacheRedisLike } from '../src/cache/cache.service.js';
import { CacheInvalidationService } from '../src/cache/cache-invalidation.service.js';
import { JobsService } from '../src/jobs/jobs.service.js';

describe('CACHE-06: Employer Dashboard Cache & Cross-Tenant Isolation', () => {
  const origEnv = { ...process.env };

  const mockJobRepo = {
    findByEmployerId: vi.fn(),
    findById: vi.fn(),
    create: vi.fn(),
    updateForTenant: vi.fn(),
    softDeleteForTenant: vi.fn(),
  };
  const mockAppRepo = {};
  const mockProfileRepo = {};
  const mockWalletService = {};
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
    process.env['CACHE_EMPLOYER_DASHBOARD_ENABLED'] = 'true';
  });

  afterEach(() => {
    process.env = { ...origEnv };
  });

  async function setupJobsService() {
    const redis = new RedisMock() as unknown as CacheRedisLike & { flushall(): Promise<unknown> };
    await redis.flushall();
    const cache = new CacheService(redis);
    const invalidation = new CacheInvalidationService(cache);
    const service = new JobsService(
      mockJobRepo as never,
      mockAppRepo as never,
      mockProfileRepo as never,
      mockWalletService as never,
      mockUserRepo as never,
      mockSmsGateway as never,
      mockLocationRepo as never,
      cache,
      invalidation,
    );
    return { redis, cache, invalidation, service };
  }

  it('isolates cached employer dashboards by employerId (cross-tenant isolation)', async () => {
    const { service } = await setupJobsService();

    mockJobRepo.findByEmployerId.mockImplementation(async (empId: string) => [
      {
        id: `job-${empId}`,
        public_slug: `slug-${empId}`,
        employer_id: empId,
        title: `Role for ${empId}`,
        description: 'Desc',
        category: 'technology',
        city: 'Mumbai',
        skills: [],
        openings: 1,
        is_active: true,
        source: 'direct',
        created_at: '2026-11-29T00:00:00Z',
        updated_at: '2026-11-29T00:00:00Z',
      },
    ]);

    const a1 = await service.getEmployerJobs('emp-A', 'employer');
    const a2 = await service.getEmployerJobs('emp-A', 'employer');
    const b1 = await service.getEmployerJobs('emp-B', 'employer');

    expect(a1[0]?.title).toBe('Role for emp-A');
    expect(a2[0]?.title).toBe('Role for emp-A');
    expect(b1[0]?.title).toBe('Role for emp-B');
    // 1 DB call for emp-A + 1 DB call for emp-B
    expect(mockJobRepo.findByEmployerId).toHaveBeenCalledTimes(2);
  });

  it('enforces authorization context before reading cache', async () => {
    const { redis, service } = await setupJobsService();
    const spyGet = vi.spyOn(redis, 'get');

    await expect(service.getEmployerJobs('', 'employer')).rejects.toThrow(ForbiddenException);
    expect(spyGet).not.toHaveBeenCalled();
  });

  it('invalidates only the mutating employer dashboard cache on create/delete', async () => {
    const { service } = await setupJobsService();

    mockJobRepo.findByEmployerId.mockResolvedValue([]);
    await service.getEmployerJobs('emp-A', 'employer');
    await service.getEmployerJobs('emp-B', 'employer');
    expect(mockJobRepo.findByEmployerId).toHaveBeenCalledTimes(2);

    // Mutate emp-A
    mockJobRepo.create.mockResolvedValueOnce(undefined);
    await service.createJob('emp-A', {
      title: 'New Role',
      description: 'Description at least ten chars',
      category: 'technology',
      employmentType: 'Full-time',
      experienceLevel: 'Mid',
      minPay: 20000,
      maxPay: 40000,
      city: 'Mumbai',
      openings: 1,
      skills: ['ts'],
    });

    // emp-A must re-query DB; emp-B remains cached
    await service.getEmployerJobs('emp-A', 'employer');
    await service.getEmployerJobs('emp-B', 'employer');
    expect(mockJobRepo.findByEmployerId).toHaveBeenCalledTimes(3);
  });

  it('bypasses cache when CACHE_ENABLED=false', async () => {
    process.env['CACHE_ENABLED'] = 'false';
    const { redis, service } = await setupJobsService();
    const spyGet = vi.spyOn(redis, 'get');

    mockJobRepo.findByEmployerId.mockResolvedValue([]);
    await service.getEmployerJobs('emp-A', 'employer');
    await service.getEmployerJobs('emp-A', 'employer');

    expect(mockJobRepo.findByEmployerId).toHaveBeenCalledTimes(2);
    expect(spyGet).not.toHaveBeenCalled();
  });

  it('bypasses cache when CACHE_EMPLOYER_DASHBOARD_ENABLED=false', async () => {
    process.env['CACHE_EMPLOYER_DASHBOARD_ENABLED'] = 'false';
    const { redis, service } = await setupJobsService();
    const spyGet = vi.spyOn(redis, 'get');

    mockJobRepo.findByEmployerId.mockResolvedValue([]);
    await service.getEmployerJobs('emp-A', 'employer');
    await service.getEmployerJobs('emp-A', 'employer');

    expect(mockJobRepo.findByEmployerId).toHaveBeenCalledTimes(2);
    expect(spyGet).not.toHaveBeenCalled();
  });
});
