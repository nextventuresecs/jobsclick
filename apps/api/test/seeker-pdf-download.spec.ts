import { describe, it, expect, beforeEach, vi } from 'vitest';
import { Test, TestingModule } from '@nestjs/testing';
import { ProfilesController } from '../src/profiles/profiles.controller.js';
import { ProfilesService } from '../src/profiles/profiles.service.js';
import { InstitutionCmsService } from '../src/profiles/institution-cms.service.js';
import { QueueService } from '../src/queue/queue.service.js';
import { AuthUser } from '../src/auth/decorators/current-user.decorator.js';
import { PublicDiscoveryRepository } from '../src/database/repositories/public-discovery.repository.js';

describe('Seeker PDF Download Endpoint (JS-03 / Hard Invariant #8a)', () => {
  let controller: ProfilesController;

  beforeEach(async () => {
    const mockProfilesService = {
      getSeekerResumeMe: async (userId: string) => ({
        brand: 'JobsClick',
        locale: 'en',
        fullName: `Seeker ${userId}`,
        isVerified: false,
        socialLinks: [],
        includePhone: false,
        includeEmail: false,
        entitlement: { tier: 'free', status: 'none', pricePaise: 9900, currency: 'INR' },
        style: { template: 'classic', accent: 'terracotta', showWatermark: true, showFooterBranding: true },
        selectedSections: ['summary', 'skills'],
        skills: ['Tally'],
        experience: [],
        projects: [],
        education: [],
        certifications: [],
        languages: [],
        selectedProjectIds: [],
        availableProjects: [],
        warnings: [],
        updatedAt: Date.now(),
      }),
      getSeekerPdfDownload: async (userId: string) => ({
        downloadUrl: `https://storage.example.com/private/resumes/seeker_${userId}.pdf?token=mock`,
        cached: true,
      }),
    };

    const module: TestingModule = await Test.createTestingModule({
      controllers: [ProfilesController],
      providers: [
        { provide: ProfilesService, useValue: mockProfilesService },
        { provide: InstitutionCmsService, useValue: {} },
        { provide: PublicDiscoveryRepository, useValue: {} },
        { provide: QueueService, useValue: {} },
      ],
    }).compile();

    controller = module.get<ProfilesController>(ProfilesController);
  });

  it('delivers signed download URL for authenticated candidate CV PDF', async () => {
    const user: AuthUser = { id: 'usr-seeker-1', role: 'job_seeker', status: 'active' };
    const result = await controller.getSeekerPdfMe(user);

    expect(result.downloadUrl).toContain('resumes/seeker_usr-seeker-1.pdf');
    expect(result.cached).toBe(true);
  });

  it('delivers allow-listed owner-only resume DTO without internal IDs or contact by default', async () => {
    const user: AuthUser = { id: 'usr-seeker-1', role: 'job_seeker', status: 'active' };
    const result = await controller.getSeekerResumeMe(user, {});

    expect(result.brand).toBe('JobsClick');
    expect(result.isVerified).toBe(false);
    expect(result.contact).toBeUndefined();
    expect('id' in result).toBe(false);
  });

  describe('ProfilesService.getSeekerPdfDownload fail-closed behavior', () => {
    it('throws ServiceUnavailableException when createSignedUrl throws an error', async () => {
      const mockProfileRepo = {
        findSeekerProfileByUserId: async () => ({
          id: 'skr-123',
          user_id: 'usr-1',
          full_name: 'Test Seeker',
          seeker_type: 'experienced',
          city: 'Delhi',
          skills: ['Welding'],
          photo_url: 'http://127.0.0.1:54321/storage/v1/object/public/profile-media/test.png',
        }),
      } as unknown as import('../src/database/repositories/profile.repository.js').ProfileRepository;

      const mockSupabase = {
        storage: {
          from: () => ({
            createSignedUrl: async () => {
              throw new Error('Supabase network error');
            },
          }),
        },
      } as unknown as import('@supabase/supabase-js').SupabaseClient<import('@indian-job-portal/database').Database>;

      const service = new ProfilesService(
        mockProfileRepo,
        {} as import('../src/database/repositories/user.repository.js').UserRepository,
        {} as import('../src/database/repositories/location.repository.js').LocationRepository,
        undefined,
        mockSupabase,
      );

      await expect(service.getSeekerPdfDownload('usr-1')).rejects.toThrowError(
        /Storage service unavailable for signed URL generation/,
      );
    });

    it('queues a first-time PDF when storage reports a missing object', async () => {
      const mockProfileRepo = {
        findSeekerProfileByUserId: async () => ({
          id: 'skr-123',
          user_id: 'usr-1',
          full_name: 'Test Seeker',
          seeker_type: 'experienced',
          city: 'Delhi',
          skills: ['Welding'],
          photo_url: 'http://127.0.0.1:54321/storage/v1/object/public/profile-media/test.png',
        }),
      } as unknown as import('../src/database/repositories/profile.repository.js').ProfileRepository;

      const createSignedUrl = vi.fn()
        .mockResolvedValueOnce({ data: null, error: { status: 400, statusCode: '404', message: 'Object not found' } })
        .mockResolvedValueOnce({ data: { signedUrl: 'https://storage.example.test/resume.pdf' }, error: null });
      const publishPdfJob = vi.fn().mockResolvedValue({});
      const mockSupabase = {
        storage: {
          from: () => ({ createSignedUrl }),
        },
      } as unknown as import('@supabase/supabase-js').SupabaseClient<import('@indian-job-portal/database').Database>;

      const service = new ProfilesService(
        mockProfileRepo,
        {} as import('../src/database/repositories/user.repository.js').UserRepository,
        {} as import('../src/database/repositories/location.repository.js').LocationRepository,
        { publishPdfJob } as unknown as QueueService,
        mockSupabase,
      );

      await expect(service.getSeekerPdfDownload('usr-1')).resolves.toEqual({ downloadUrl: null, cached: false });
      expect(publishPdfJob).toHaveBeenCalledOnce();
      expect(publishPdfJob).toHaveBeenCalledWith(expect.objectContaining({ seekerId: 'skr-123' }));
      await expect(service.getSeekerPdfDownload('usr-1')).resolves.toEqual({
        downloadUrl: 'https://storage.example.test/resume.pdf',
        cached: true,
      });
      expect(publishPdfJob).toHaveBeenCalledOnce();
    });

    it('blocks PDF download with 422 PHOTO_REQUIRED_FOR_RESUME when photo_url is missing', async () => {
      const mockProfileRepo = {
        findSeekerProfileByUserId: async () => ({
          id: 'skr-no-photo',
          user_id: 'usr-no-photo',
          full_name: 'No Photo Seeker',
          seeker_type: 'student',
          city: 'Indore',
          skills: ['Tally'],
          photo_url: null,
        }),
      } as unknown as import('../src/database/repositories/profile.repository.js').ProfileRepository;

      const service = new ProfilesService(
        mockProfileRepo,
        {} as import('../src/database/repositories/user.repository.js').UserRepository,
        {} as import('../src/database/repositories/location.repository.js').LocationRepository,
      );

      await expect(service.getSeekerPdfDownload('usr-no-photo')).rejects.toThrowError(
        /profile photo is required/i,
      );
    });
  });
});
