import { describe, it, expect, vi, beforeEach } from 'vitest';
import { ConflictException } from '@nestjs/common';
import { ProfilesService } from '../src/profiles/profiles.service.js';
import { ProfilesController } from '../src/profiles/profiles.controller.js';
import { ProfileRepository } from '../src/database/repositories/profile.repository.js';
import type {
  UserRow,
  JobSeekerProfileRow,
  InstitutionProfileRow,
  InstitutionSponsorshipRow,
} from '@indian-job-portal/database';

describe('#182 Seeker Sponsorship Status & Institution Quick-Add Seat Claiming', () => {
  const now = new Date().toISOString();
  const futureExpiry = new Date(Date.now() + 90 * 24 * 60 * 60 * 1000).toISOString();
  const pastExpiry = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();

  const instUserId = '11111111-1111-4111-8111-111111111111';
  const instId = '22222222-2222-4222-8222-222222222222';
  const studentUserId = '33333333-3333-4333-8333-333333333333';
  const studentProfileId = '44444444-4444-4444-8444-444444444444';
  const sponsorshipId = '55555555-5555-4555-8555-555555555555';

  const baseStudentUser: UserRow = {
    id: studentUserId,
    phone: '9876543210',
    email: null,
    role: 'job_seeker',
    status: 'invited',
    source: 'Gov ITI Indore',
    token_version: 0,
    created_by: instUserId,
    updated_by: null,
    created_at: now,
    updated_at: now,
  };

  const baseStudentProfile: JobSeekerProfileRow = {
    id: studentProfileId,
    user_id: studentUserId,
    public_slug: 'abc123def456',
    full_name: 'Rahul Verma',
    photo_url: null,
    seeker_type: 'student',
    apaar_id: null,
    aadhaar_last_four: null,
    aadhaar_verified: false,
    dpdp_consent_given: false,
    skills: ['CNC', 'Welding'],
    preferred_categories: ['manufacturing'],
    city: 'Indore',
    district: 'Indore',
    state: 'Madhya Pradesh',
    state_code: null,
    district_id: null,
    pincode: null,
    qualification: 'ITI Fitter',
    institution: null,
    graduation_year: '2026',
    experience_years: 0,
    current_role: null,
    languages: ['Hindi'],
    preferred_locations: ['Indore'],
    willing_to_relocate: false,
    bio: null,
    institution_id: instId,
    sponsorship_id: sponsorshipId,
    is_sponsored: true,
    source: 'Gov ITI Indore',
    created_by: instUserId,
    updated_by: null,
    created_at: now,
    updated_at: now,
  };

  const baseInstitution: InstitutionProfileRow = {
    id: instId,
    user_id: instUserId,
    public_slug: 'iti-indore-01',
    institution_name: 'Gov ITI Indore',
    institution_type: 'iti',
    affiliation: 'NCVT',
    affiliation_code: null,
    establishment_year: 1985,
    principal_name: null,
    contact_person: 'Director',
    contact_designation: null,
    contact_email: null,
    contact_phone: null,
    website: null,
    address: 'Nanda Nagar, Indore',
    city: 'Indore',
    district: 'Indore',
    state: 'Madhya Pradesh',
    state_code: null,
    district_id: null,
    pincode: '452011',
    trades_offered: ['Fitter'],
    annual_capacity: 400,
    placement_brochure_url: null,
    about: null,
    source: 'direct',
    created_by: instUserId,
    updated_by: null,
    created_at: now,
    updated_at: now,
  };

  let profileRepo: Record<string, ReturnType<typeof vi.fn>>;
  let userRepo: Record<string, ReturnType<typeof vi.fn>>;
  let service: ProfilesService;

  beforeEach(() => {
    profileRepo = {
      findSeekerProfileByUserId: vi.fn(),
      findSeekerProfileById: vi.fn(),
      saveSeekerProfile: vi.fn(async (row: JobSeekerProfileRow) => row),
      findInstitutionProfileByUserId: vi.fn(async () => baseInstitution),
      findInstitutionProfileById: vi.fn(async () => baseInstitution),
      findSponsorshipById: vi.fn(),
      claimSponsorshipSeats: vi.fn(async () => 0),
    };
    userRepo = {
      findById: vi.fn(async () => baseStudentUser),
      findByPhone: vi.fn(async () => null),
      create: vi.fn(async (input: Partial<UserRow>) => ({
        ...baseStudentUser,
        ...input,
      })),
    };

    service = new ProfilesService(
      profileRepo as unknown as ProfileRepository,
      userRepo as never,
    );
  });

  describe('GET /profiles/seeker/me sponsorship status', () => {
    it('returns active sponsorship metadata when sponsorship grant is active and unexpired', async () => {
      profileRepo.findSeekerProfileByUserId.mockResolvedValue(baseStudentProfile);
      profileRepo.findSponsorshipById.mockResolvedValue({
        id: sponsorshipId,
        institution_id: instId,
        tier: 'Small',
        student_cap: 500,
        seats_used: 12,
        status: 'active',
        starts_at: now,
        expires_at: futureExpiry,
      } satisfies InstitutionSponsorshipRow);

      const res = await service.getSeekerProfileMe(studentUserId);

      expect(res.isSponsored).toBe(true);
      expect(res.sponsorshipId).toBe(sponsorshipId);
      expect(res.sponsorshipExpiresAt).toBe(futureExpiry);
      expect(res.sponsoredByInstitution).toBe('Gov ITI Indore');
      expect(res.enrolledViaInstitution).toBe('Gov ITI Indore');
    });

    it('returns isSponsored: false when sponsorship grant is expired or missing', async () => {
      profileRepo.findSeekerProfileByUserId.mockResolvedValue(baseStudentProfile);
      profileRepo.findSponsorshipById.mockResolvedValue({
        id: sponsorshipId,
        institution_id: instId,
        tier: 'Small',
        student_cap: 500,
        seats_used: 12,
        status: 'active',
        starts_at: now,
        expires_at: pastExpiry,
      } satisfies InstitutionSponsorshipRow);

      const res = await service.getSeekerProfileMe(studentUserId);

      expect(res.isSponsored).toBe(false);
      expect(res.sponsorshipId).toBeNull();
      expect(res.sponsorshipExpiresAt).toBeNull();
      expect(res.sponsoredByInstitution).toBeNull();
    });
  });

  describe('POST /profiles/institution/students quick-add & seat claiming', () => {
    it('registers route metadata with institution/intermediary/admin Roles', () => {
      const handler = ProfilesController.prototype.createInstitutionStudent;
      expect(handler).toBeDefined();
      const roles = Reflect.getMetadata('roles', handler);
      expect(roles).toEqual(['institution', 'intermediary', 'admin']);
    });

    it('creates student in invited state and claims available sponsorship seat via rpc_claim_sponsorship_seats', async () => {
      profileRepo.findSeekerProfileByUserId.mockResolvedValue(null);
      profileRepo.claimSponsorshipSeats.mockResolvedValue(1);
      profileRepo.findSeekerProfileById.mockResolvedValue({
        ...baseStudentProfile,
        id: studentProfileId,
        sponsorship_id: sponsorshipId,
        is_sponsored: true,
      });

      const created = await service.addInstitutionStudent(
        instUserId,
        {
          studentName: 'Rahul Verma',
          rollNumber: '0801ME221199',
          phone: '9876543210',
          stream: 'ITI Fitter',
          passingYear: '2026',
        },
        'institution',
      );

      expect(userRepo.create).toHaveBeenCalledWith(
        expect.objectContaining({
          phone: '9876543210',
          role: 'job_seeker',
          status: 'invited',
          source: 'Gov ITI Indore',
        }),
      );
      expect(profileRepo.saveSeekerProfile).toHaveBeenCalledWith(
        expect.objectContaining({
          institution_id: instId,
          roll_number: '0801ME221199',
          seeker_type: 'student',
          source: 'Gov ITI Indore',
        }),
      );
      expect(profileRepo.claimSponsorshipSeats).toHaveBeenCalledWith(
        instId,
        [expect.any(String)],
      );
      expect(created.isSponsored).toBe(true);
      expect(created.sponsoredSeatsClaimed).toBe(1);
    });

    it('rejects adding a student already enrolled at a different institution', async () => {
      userRepo.findByPhone.mockResolvedValue(baseStudentUser);
      profileRepo.findSeekerProfileByUserId.mockResolvedValue({
        ...baseStudentProfile,
        institution_id: '99999999-9999-4999-8999-999999999999',
      });

      await expect(
        service.addInstitutionStudent(
          instUserId,
          {
            studentName: 'Rahul Verma',
            rollNumber: '0801ME221199',
            phone: '9876543210',
          },
          'institution',
        ),
      ).rejects.toThrow(ConflictException);
    });
  });

  describe('ProfileRepository.claimSponsorshipSeats RPC delegation', () => {
    it('calls rpc_claim_sponsorship_seats with institution id and profile ids', async () => {
      const rpcMock = vi.fn(async function (this: { seats: number }) {
        return { data: this.seats, error: null };
      });
      const repo = new ProfileRepository({ rpc: rpcMock, seats: 1 } as never, false);

      const claimed = await repo.claimSponsorshipSeats(instId, [studentProfileId]);

      expect(claimed).toBe(1);
      expect(rpcMock).toHaveBeenCalledWith('rpc_claim_sponsorship_seats', {
        p_inst: instId,
        p_profile_ids: [studentProfileId],
      });
    });
  });
});
