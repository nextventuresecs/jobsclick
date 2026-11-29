import { describe, it, expect, vi, beforeEach } from 'vitest';
import { JobsService } from '../src/jobs/jobs.service.js';

describe('JobsService N+1 batch profile lookups', () => {
  const mockJobRepo = {
    findMany: vi.fn(),
    findById: vi.fn(),
  };
  const mockProfileRepo = {
    findBusinessProfileByUserId: vi.fn(),
    findBusinessProfilesByUserIds: vi.fn(),
    findSeekerProfileByUserId: vi.fn(),
    findSeekerProfilesByUserIds: vi.fn(),
  };
  const mockAppRepo = {
    findByJobIdForEmployer: vi.fn(),
  };
  const mockWalletService = {};
  const mockUserRepo = {};
  const mockSmsGateway = {};
  const mockLocationRepo = {};

  let service: JobsService;

  beforeEach(() => {
    vi.clearAllMocks();
    service = new JobsService(
      mockJobRepo as never,
      mockAppRepo as never,
      mockProfileRepo as never,
      mockWalletService as never,
      mockUserRepo as never,
      mockSmsGateway as never,
      mockLocationRepo as never,
    );
  });

  it('getJobs batch-fetches business profiles once instead of N+1 queries on fallback rows', async () => {
    mockJobRepo.findMany.mockResolvedValue({
      jobs: [
        {
          id: 'job-1',
          employer_id: 'emp-1',
          title: 'Dev 1',
          description: 'Desc',
          category: 'technology',
          city: 'Mumbai',
          skills: [],
          openings: 1,
          is_active: true,
          public_slug: 'job-slug-1',
          created_at: '2026-11-29T00:00:00Z',
          updated_at: '2026-11-29T00:00:00Z',
        },
        {
          id: 'job-2',
          employer_id: 'emp-2',
          title: 'Dev 2',
          description: 'Desc',
          category: 'technology',
          city: 'Mumbai',
          skills: [],
          openings: 1,
          is_active: true,
          public_slug: 'job-slug-2',
          created_at: '2026-11-29T00:00:00Z',
          updated_at: '2026-11-29T00:00:00Z',
        },
      ],
      total: 2,
    });
    mockProfileRepo.findBusinessProfilesByUserIds.mockResolvedValue(
      new Map([
        ['emp-1', { public_slug: 'co-1' }],
        ['emp-2', { public_slug: 'co-2' }],
      ]),
    );

    const res = await service.getJobs({ employmentType: 'Full-time', limit: 20, offset: 0 });

    expect(mockProfileRepo.findBusinessProfilesByUserIds).toHaveBeenCalledTimes(1);
    expect(mockProfileRepo.findBusinessProfilesByUserIds).toHaveBeenCalledWith(['emp-1', 'emp-2']);
    expect(mockProfileRepo.findBusinessProfileByUserId).not.toHaveBeenCalled();
    expect(res.jobs.map((j) => j.companySlug)).toEqual(['co-1', 'co-2']);
  });

  it('getJobApplications batch-fetches seeker profiles once and excludes phone/email', async () => {
    mockJobRepo.findById.mockResolvedValue({ id: 'job-1', employer_id: 'emp-1' });
    mockAppRepo.findByJobIdForEmployer.mockResolvedValue([
      {
        id: 'app-1',
        job_id: 'job-1',
        applicant_id: 'seeker-u1',
        status: 'applied',
        source: 'web',
        created_at: '2026-11-29T00:00:00Z',
      },
      {
        id: 'app-2',
        job_id: 'job-1',
        applicant_id: 'seeker-u2',
        status: 'applied',
        source: 'web',
        created_at: '2026-11-29T00:00:00Z',
      },
    ]);
    mockProfileRepo.findSeekerProfilesByUserIds.mockResolvedValue(
      new Map([
        [
          'seeker-u1',
          {
            id: 'sp-1',
            user_id: 'seeker-u1',
            full_name: 'Seeker One',
            seeker_type: 'individual',
            city: 'Mumbai',
            skills: ['ts'],
          },
        ],
        [
          'seeker-u2',
          {
            id: 'sp-2',
            user_id: 'seeker-u2',
            full_name: 'Seeker Two',
            seeker_type: 'individual',
            city: 'Pune',
            skills: ['sql'],
          },
        ],
      ]),
    );

    const res = await service.getJobApplications('emp-1', 'job-1', 'employer');

    expect(mockProfileRepo.findSeekerProfilesByUserIds).toHaveBeenCalledTimes(1);
    expect(mockProfileRepo.findSeekerProfilesByUserIds).toHaveBeenCalledWith(['seeker-u1', 'seeker-u2']);
    expect(mockProfileRepo.findSeekerProfileByUserId).not.toHaveBeenCalled();
    expect(res).toHaveLength(2);
    expect(res[0].applicantProfile.fullName).toBe('Seeker One');
    expect((res[0].applicantProfile as Record<string, unknown>)['phone']).toBeUndefined();
    expect((res[0].applicantProfile as Record<string, unknown>)['email']).toBeUndefined();
  });
});
