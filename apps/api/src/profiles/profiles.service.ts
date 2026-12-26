import { BadRequestException, Injectable, NotFoundException, ConflictException, ServiceUnavailableException, Inject, Optional, Logger } from '@nestjs/common';
import type { SupabaseClient } from '@supabase/supabase-js';
import { randomUUID, createHash } from 'node:crypto';
import {
  JobSeekerProfileInput,
  BusinessProfileInput,
  InstitutionProfileInput,
  QuickAddStudentInput,
  JobCategory,
  InstitutionType,
  type InstitutionStudentResume,
  generatePublicSlug,
} from '@indian-job-portal/validation';
import { ProfileRepository } from '../database/repositories/profile.repository.js';
import { CacheService } from '../cache/cache.service.js';
import { CacheInvalidationService } from '../cache/cache-invalidation.service.js';
import { buildCacheKey } from '../cache/cache.keys.js';

const COMPANY_PUBLIC_TTL_SECONDS = 300; // 5 min (within 5-15 min policy)

function containsDirectContact(value: string): boolean {
  const text = value.normalize('NFKC').replace(/\p{Cf}/gu, '');
  return /@|https?:|\bwww\.|[\p{L}\p{N}-]+\.[\p{L}]{2,}(?:\b|$)|(?:\p{Nd}[\s.()+/-]*){7}/iu.test(text);
}
import { UserRepository } from '../database/repositories/user.repository.js';
import { QueueService } from '../queue/queue.service.js';
import { AuditLogRepository } from '../database/repositories/audit-log.repository.js';
import { LocationRepository } from '../database/repositories/location.repository.js';
import { SUPABASE_CLIENT } from '../database/supabase.provider.js';
import { createActorAuthorizationContext } from '../auth/authorization-context.js';
import type {
  Database,
  JobSeekerProfileRow,
  BusinessProfileRow,
  InstitutionProfileRow,
} from '@indian-job-portal/database';

export interface SeekerProfileRecord extends JobSeekerProfileInput {
  id: string;
  slug?: string;
  userId: string;
  phone: string | null;
  email: string | null;
  completenessScore: number;
  enrolledViaInstitution?: string;
  isSponsored: boolean;
  sponsorshipId: string | null;
  sponsorshipExpiresAt: string | null;
  sponsoredByInstitution: string | null;
}

function institutionStudentSummary(profile: JobSeekerProfileRow) {
  return {
    id: profile.id,
    institution_id: profile.institution_id,
    institution: profile.institution,
    full_name: profile.full_name,
    qualification: profile.qualification,
    graduation_year: profile.graduation_year,
    skills: profile.skills,
    source: profile.source,
    created_at: profile.created_at,
  };
}

export interface QuickAddedStudentRecord extends ReturnType<typeof institutionStudentSummary> {
  rollNumber: string;
  sponsoredSeatsClaimed: number;
  isSponsored: boolean;
}

export interface SeekerPublicRecord {
  slug: string;
  firstName: string;
  skills: string[];
  city: string;
  district?: string;
  seekerType: string;
  profileCompleted: boolean;
}

export interface BusinessProfileRecord extends BusinessProfileInput {
  id: string;
  slug?: string;
  userId: string;
}

export interface BusinessPublicRecord {
  slug: string;
  companyName: string;
  ownershipType: string;
  companySize: string;
  sector: string;
  address: string;
  city: string;
  district: string;
  state?: string;
  logoUrl?: string;
  website?: string;
}

export interface InstitutionProfileRecord extends InstitutionProfileInput {
  id: string;
  slug?: string;
  userId: string;
  verificationStatus?: 'unverified';
}

export interface InstitutionPublicRecord {
  slug: string;
  institutionName: string;
  institutionType: string;
  affiliation?: string | null;
  affiliationCode?: string | null;
  establishmentYear?: number | null;
  principalName?: string | null;
  contactPerson?: string | null;
  contactDesignation?: string | null;
  website?: string | null;
  address?: string | null;
  city?: string | null;
  district?: string | null;
  state?: string | null;
  pincode?: string | null;
  tradesOffered: string[];
  annualCapacity?: number | null;
  about?: string | null;
  isSponsorshipActive: boolean;
}

@Injectable()
export class ProfilesService {
  private readonly logger = new Logger(ProfilesService.name);

  constructor(
    @Inject(ProfileRepository) private readonly profileRepository: ProfileRepository,
    @Inject(UserRepository) private readonly userRepository: UserRepository,
    @Inject(LocationRepository) private readonly locationRepository: LocationRepository,
    @Optional() @Inject(QueueService) private readonly queueService?: QueueService,
    @Optional() @Inject(SUPABASE_CLIENT) private readonly supabase?: SupabaseClient<Database>,
    @Optional() @Inject(AuditLogRepository) private readonly auditLogRepo?: AuditLogRepository,
    @Optional() @Inject(CacheService) private readonly cacheService?: CacheService,
    @Optional() @Inject(CacheInvalidationService) private readonly invalidation?: CacheInvalidationService,
  ) {}

  private async resolveLocationRefs(
    stateCode?: number | null,
    districtId?: string | null,
    options?: { readonly requireActiveDistrict?: boolean },
  ): Promise<{
    stateCode: number | null;
    districtId: string | null;
    stateNameEn: string | null;
    districtNameEn: string | null;
  }> {
    if (stateCode == null && districtId == null) {
      return { stateCode: null, districtId: null, stateNameEn: null, districtNameEn: null };
    }
    return this.locationRepository.validateDistrictForState(stateCode, districtId, options);
  }

  // JS-03: Authenticated candidate CV PDF retrieval and generation dispatch
  async getSeekerPdfDownload(userId: string): Promise<{ downloadUrl: string | null; cached: boolean }> {
    const profile = await this.profileRepository.findSeekerProfileByUserId(userId);
    if (!profile) {
      throw new NotFoundException('Job seeker profile not found');
    }

    return this.resolveOrQueueSeekerPdf(profile);
  }

  async resolveOrQueueSeekerPdf(profile: {
    id: string;
    full_name: string;
    seeker_type: string;
    city?: string | null;
    skills?: string[] | null;
    updated_at?: string | null;
  }): Promise<{ downloadUrl: string | null; cached: boolean }> {
    if (!this.supabase) {
      throw new ServiceUnavailableException('Storage service not configured');
    }
    const storagePath = `resumes/${profile.id}.pdf`;
    const { data, error } = await this.supabase.storage
      .from('private')
      .createSignedUrl(storagePath, 300, { download: 'JobsClick-resume.pdf' })
      .catch(() => {
        throw new ServiceUnavailableException('Storage service unavailable for signed URL generation');
      });

    if (data?.signedUrl && !error) return { downloadUrl: data.signedUrl, cached: true };
    const missingObject = error && 'statusCode' in error && String(error.statusCode) === '404'
      && (error.message === 'Object not found' || error.message === 'NoSuchKey');
    if (!missingObject) {
      throw new ServiceUnavailableException('Storage service unavailable for signed URL generation');
    }
    if (!this.queueService) {
      throw new ServiceUnavailableException('Resume generation service unavailable');
    }

    try {
      await this.queueService.publishPdfJob({
        seekerId: profile.id,
        fullName: profile.full_name,
        seekerType: profile.seeker_type,
        city: profile.city || '',
        skills: profile.skills || [],
        updatedAt: (profile.updated_at ? Date.parse(profile.updated_at) : NaN) || Date.now(),
      });
    } catch {
      throw new ServiceUnavailableException('Resume generation service unavailable');
    }
    return { downloadUrl: null, cached: false };
  }

  // Calculate completeness score (JS-02 / Section 3.2 measure)
  private calculateCompleteness(input: JobSeekerProfileInput): number {
    let score = 20; // Base score
    if (input.fullName) score += 20;
    if (input.city) score += 20;
    if (input.skills && input.skills.length > 0) score += 20;
    if (input.photoUrl) score += 10;
    if (input.aadhaarLastFour || input.apaarId) score += 10;
    return Math.min(score, 100);
  }

  private async resolveSeekerSponsorship(profile: JobSeekerProfileRow): Promise<{
    enrolledViaInstitution?: string;
    isSponsored: boolean;
    sponsorshipId: string | null;
    sponsorshipExpiresAt: string | null;
    sponsoredByInstitution: string | null;
  }> {
    let institutionName = profile.institution || undefined;
    if (!institutionName && profile.institution_id) {
      const inst = await this.profileRepository.findInstitutionProfileById(profile.institution_id);
      if (inst?.institution_name) {
        institutionName = inst.institution_name;
      }
    }

    if (!profile.sponsorship_id) {
      return {
        enrolledViaInstitution: institutionName,
        isSponsored: false,
        sponsorshipId: null,
        sponsorshipExpiresAt: null,
        sponsoredByInstitution: null,
      };
    }

    const grant = await this.profileRepository.findSponsorshipById(profile.sponsorship_id);
    const isGrantActive = Boolean(
      grant && grant.status === 'active' && new Date(grant.expires_at).getTime() > Date.now(),
    );
    if (!isGrantActive || !grant) {
      return {
        enrolledViaInstitution: institutionName,
        isSponsored: false,
        sponsorshipId: null,
        sponsorshipExpiresAt: null,
        sponsoredByInstitution: null,
      };
    }

    if (!institutionName && grant.institution_id) {
      const grantInst = await this.profileRepository.findInstitutionProfileById(grant.institution_id);
      institutionName = grantInst?.institution_name || undefined;
    }

    return {
      enrolledViaInstitution: institutionName,
      isSponsored: true,
      sponsorshipId: grant.id,
      sponsorshipExpiresAt: grant.expires_at,
      sponsoredByInstitution: institutionName ?? null,
    };
  }

  async getSeekerProfileMe(userId: string): Promise<SeekerProfileRecord> {
    const user = await this.userRepository.findById(userId);
    if (!user) {
      throw new NotFoundException('User not found');
    }

    const profile = await this.profileRepository.findSeekerProfileByUserId(userId);
    if (!profile) {
      throw new NotFoundException('Job seeker profile not found');
    }

    const completenessScore = this.calculateCompleteness({
      fullName: profile.full_name,
      photoUrl: profile.photo_url || '',
      seekerType: profile.seeker_type as 'student' | 'individual',
      aadhaarLastFour: profile.aadhaar_last_four || undefined,
      apaarId: profile.apaar_id || undefined,
      skills: profile.skills,
      preferredCategories: (profile.preferred_categories || []) as JobCategory[],
      city: profile.city || '',
      dpdpConsentGiven: profile.dpdp_consent_given ?? false,
    });
    const sponsorship = await this.resolveSeekerSponsorship(profile);

    return {
      id: profile.id,
      slug: profile.public_slug,
      userId: profile.user_id,
      phone: user.phone,
      email: user.email || null,
      fullName: profile.full_name,
      photoUrl: profile.photo_url || '',
      seekerType: profile.seeker_type as 'student' | 'individual',
      aadhaarLastFour: profile.aadhaar_last_four || undefined,
      apaarId: profile.apaar_id || undefined,
      skills: profile.skills,
      preferredCategories: (profile.preferred_categories || []) as JobCategory[],
      city: profile.city || '',
      district: profile.district || undefined,
      state: profile.state || undefined,
      stateCode: profile.state_code ?? null,
      districtId: profile.district_id ?? null,
      pincode: profile.pincode?.trim() || undefined,
      qualification: profile.qualification || undefined,
      institution: profile.institution || undefined,
      graduationYear: profile.graduation_year || undefined,
      experienceYears: profile.experience_years || undefined,
      currentRole: profile.current_role || undefined,
      languages: profile.languages || [],
      preferredLocations: profile.preferred_locations || [],
      willingToRelocate: profile.willing_to_relocate,
      bio: profile.bio || undefined,
      dpdpConsentGiven: profile.dpdp_consent_given ?? false,
      completenessScore,
      enrolledViaInstitution: sponsorship.enrolledViaInstitution,
      isSponsored: sponsorship.isSponsored,
      sponsorshipId: sponsorship.sponsorshipId,
      sponsorshipExpiresAt: sponsorship.sponsorshipExpiresAt,
      sponsoredByInstitution: sponsorship.sponsoredByInstitution,
    };
  }

  async updateSeekerProfileMe(userId: string, input: JobSeekerProfileInput): Promise<SeekerProfileRecord> {
    const user = await this.userRepository.findById(userId);
    if (!user) {
      throw new NotFoundException('User not found');
    }

    const completenessScore = this.calculateCompleteness(input);
    const existing = await this.profileRepository.findSeekerProfileByUserId(userId);
    const locationChanged =
      !existing ||
      (input.stateCode ?? null) !== (existing.state_code ?? null) ||
      (input.districtId ?? null) !== (existing.district_id ?? null);
    const locationRefs = await this.resolveLocationRefs(input.stateCode, input.districtId, {
      requireActiveDistrict: locationChanged,
    });
    const now = new Date().toISOString();
    const id = existing?.id || randomUUID();

    const row: JobSeekerProfileRow = {
      id,
      user_id: userId,
      public_slug: existing?.public_slug || generatePublicSlug(),
      full_name: input.fullName,
      photo_url: input.photoUrl ?? null,
      seeker_type: input.seekerType as 'student' | 'individual',
      gender: null,
      dob: null,
      apaar_id: input.apaarId ?? null,
      aadhaar_last_four: input.aadhaarLastFour ?? null,
      aadhaar_verified: false,
      dpdp_consent_given: input.dpdpConsentGiven,
      skills: input.skills ?? [],
      preferred_categories: input.preferredCategories ?? [],
      city: input.city ?? null,
      district: locationRefs.districtNameEn ?? input.district ?? null,
      state: locationRefs.stateNameEn ?? input.state ?? null,
      state_code: locationRefs.stateCode,
      district_id: locationRefs.districtId,
      pincode: input.pincode ? input.pincode.trim() : null,
      qualification: input.qualification ?? null,
      institution: input.institution ?? null,
      graduation_year: input.graduationYear ?? null,
      experience_years: input.experienceYears ?? null,
      current_role: input.currentRole ?? null,
      languages: input.languages ?? [],
      preferred_locations: input.preferredLocations ?? [],
      willing_to_relocate: input.willingToRelocate,
      bio: input.bio ?? null,
      institution_id: existing?.institution_id ?? null,
      sponsorship_id: existing?.sponsorship_id ?? null,
      is_sponsored: existing?.is_sponsored ?? false,
      source: existing?.source || 'direct',
      created_by: existing?.created_by || userId,
      updated_by: userId,
      created_at: existing?.created_at || now,
      updated_at: now,
    };

    await this.profileRepository.saveSeekerProfile(row);
    const sponsorship = await this.resolveSeekerSponsorship(row);

    return {
      id,
      slug: row.public_slug,
      userId,
      phone: user.phone,
      email: user.email || null,
      ...input,
      district: locationRefs.districtNameEn ?? input.district,
      state: locationRefs.stateNameEn ?? input.state,
      stateCode: locationRefs.stateCode,
      districtId: locationRefs.districtId,
      completenessScore,
      enrolledViaInstitution: sponsorship.enrolledViaInstitution,
      isSponsored: sponsorship.isSponsored,
      sponsorshipId: sponsorship.sponsorshipId,
      sponsorshipExpiresAt: sponsorship.sponsorshipExpiresAt,
      sponsoredByInstitution: sponsorship.sponsoredByInstitution,
    };
  }

  // Hard Invariant #1 + ID-02: Public profile looks up by public_slug.
  // Response shape enforces strict allow-list (slug, firstName, skills, city, district, seekerType, profileCompleted).
  // Zero internal IDs, zero phone/email, zero sensitive fields.
  async getSeekerProfilePublic(slug: string): Promise<SeekerPublicRecord> {
    const profile = await this.profileRepository.findSeekerProfileByPublicSlug(slug);
    if (!profile) {
      throw new NotFoundException('Job seeker profile not found');
    }

    const firstName = profile.full_name ? profile.full_name.trim().split(/\s+/)[0] || '' : '';
    return {
      slug: profile.public_slug,
      firstName,
      skills: profile.skills || [],
      city: profile.city || '',
      district: profile.district || undefined,
      seekerType: profile.seeker_type,
      profileCompleted: Boolean(profile.city && (profile.skills || []).length > 0),
    };
  }

  async getBusinessProfileMe(userId: string): Promise<BusinessProfileRecord> {
    const profile = await this.profileRepository.findBusinessProfileByUserId(userId);
    if (!profile) {
      throw new NotFoundException('Business profile not found');
    }
    return {
      id: profile.id,
      slug: profile.public_slug,
      userId: profile.user_id,
      companyName: profile.company_name,
      ownershipType: profile.ownership_type as BusinessProfileInput['ownershipType'],
      companySize: (profile.company_size || 'Small') as BusinessProfileInput['companySize'],
      sector: profile.sector || '',
      address: profile.address || '',
      city: profile.city || 'Indore',
      district: profile.district || 'Indore',
      state: profile.state || undefined,
      stateCode: profile.state_code ?? null,
      districtId: profile.district_id ?? null,
      pincode: profile.pincode?.trim() || undefined,
      logoUrl: profile.logo_url || '',
      phone: profile.phone || undefined,
      email: profile.email || undefined,
      website: profile.website || undefined,
    };
  }

  async updateBusinessProfileMe(userId: string, input: BusinessProfileInput): Promise<BusinessProfileRecord> {
    const existing = await this.profileRepository.findBusinessProfileByUserId(userId);
    const locationChanged =
      !existing ||
      (input.stateCode ?? null) !== (existing.state_code ?? null) ||
      (input.districtId ?? null) !== (existing.district_id ?? null);
    const locationRefs = await this.resolveLocationRefs(input.stateCode, input.districtId, {
      requireActiveDistrict: locationChanged,
    });
    const id = existing?.id || randomUUID();
    const now = new Date().toISOString();

    const row: BusinessProfileRow = {
      id,
      user_id: userId,
      public_slug: existing?.public_slug || generatePublicSlug(),
      company_name: input.companyName,
      ownership_type: input.ownershipType,
      company_size: input.companySize,
      sector: input.sector ?? null,
      address: input.address ?? null,
      city: input.city ?? null,
      district: locationRefs.districtNameEn ?? input.district ?? null,
      state: locationRefs.stateNameEn ?? input.state ?? null,
      state_code: locationRefs.stateCode,
      district_id: locationRefs.districtId,
      pincode: input.pincode ? input.pincode.trim() : null,
      logo_url: input.logoUrl ?? null,
      phone: input.phone ?? null,
      email: input.email ?? null,
      website: input.website ?? null,
      source: existing?.source || 'direct',
      created_by: existing?.created_by || userId,
      updated_by: userId,
      created_at: existing?.created_at || now,
      updated_at: now,
    };

    await this.profileRepository.saveBusinessProfile(row);

    if (this.cacheService?.isEnabled()) {
      const keys = [
        buildCacheKey({ domain: 'company', version: 1, id: row.public_slug }),
        buildCacheKey({ domain: 'company-qr', version: 1, id: row.public_slug }),
      ];
      await (this.invalidation ? this.invalidation.invalidateKeys(keys) : this.cacheService.del(...keys));
    }

    return {
      id,
      slug: row.public_slug,
      userId,
      ...input,
      district: locationRefs.districtNameEn ?? input.district,
      state: locationRefs.stateNameEn ?? input.state,
      stateCode: locationRefs.stateCode,
      districtId: locationRefs.districtId,
    };
  }

  // ID-02: Public company profile looks up by public_slug.
  // Returns slug and company details; strictly strips internal id, userId, phone, email.
  async getBusinessProfilePublic(slug: string): Promise<BusinessPublicRecord> {
    const loadFromDb = async (): Promise<BusinessPublicRecord> => {
      const profile = await this.profileRepository.findBusinessProfileByPublicSlug(slug);
      if (!profile) {
        throw new NotFoundException('Business profile not found');
      }
      return {
        slug: profile.public_slug,
        companyName: profile.company_name,
        ownershipType: profile.ownership_type as BusinessProfileInput['ownershipType'],
        companySize: (profile.company_size || 'Small') as BusinessProfileInput['companySize'],
        sector: profile.sector || '',
        address: profile.address || '',
        city: profile.city || 'Indore',
        district: profile.district || 'Indore',
        state: profile.state || undefined,
        logoUrl: profile.logo_url || undefined,
        website: profile.website || undefined,
      };
    };

    if (!this.cacheService?.isDomainEnabled('CACHE_PUBLIC_PROFILES_ENABLED')) {
      return loadFromDb();
    }
    const key = buildCacheKey({ domain: 'company', version: 1, id: slug });
    return this.cacheService.getOrSet(key, COMPANY_PUBLIC_TTL_SECONDS, loadFromDb);
  }

  // EMP-03 / ID-02: Generate QR code for business profile using public_slug
  async generateBusinessQr(slug: string): Promise<{ slug: string; qrDataUrl: string }> {
    const loadFromDb = async (): Promise<{ slug: string; qrDataUrl: string }> => {
      const profile = await this.profileRepository.findBusinessProfileByPublicSlug(slug);
      if (!profile) {
        throw new NotFoundException('Business profile not found');
      }
      const webUrl = process.env['WEB_URL'] || 'http://localhost:3000';
      const profileUrl = `${webUrl}/company/${profile.public_slug}`;
      try {
        const QRCode = await import('qrcode');
        const qrDataUrl = await (QRCode.default || QRCode).toDataURL(profileUrl);
        return { slug: profile.public_slug, qrDataUrl };
      } catch {
        return {
          slug: profile.public_slug,
          qrDataUrl:
            'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
        };
      }
    };

    if (!this.cacheService?.isDomainEnabled('CACHE_PUBLIC_PROFILES_ENABLED')) {
      return loadFromDb();
    }
    const key = buildCacheKey({ domain: 'company-qr', version: 1, id: slug });
    return this.cacheService.getOrSet(key, COMPANY_PUBLIC_TTL_SECONDS, loadFromDb);
  }

  async getInstitutionStudents(
    userId: string,
    role: string = 'institution',
  ) {
    // 1. Derive institution profile ID on the server from the authenticated user (never from request input)
    const institution = await this.profileRepository.findInstitutionProfileByUserId(userId);
    if (!institution) {
      return [];
    }
    const instId = institution.id;

    // 2. Fetch the caller's OWN students only
    // 2. Fetch the caller's OWN students only using server-derived AuthorizationContext
    const ctx = createActorAuthorizationContext(userId, role, {
      tenant: { type: 'institution', id: instId },
    });
    const students = await this.profileRepository.findStudentsByInstitutionScoped(ctx, instId);
    if (students.length === 0) {
      return [];
    }

    if (this.auditLogRepo) {
      const studentIds = students.map((student) => student.id);
      try {
        await this.auditLogRepo.append({
          id: randomUUID(),
          actor_id: userId,
          action: 'INSTITUTION_STUDENT_ROSTER_VIEWED',
          meta: {
            institutionId: instId,
            count: studentIds.length,
            studentIds: studentIds.slice(0, 100),
            studentIdsSha256: createHash('sha256').update(studentIds.sort().join(',')).digest('hex'),
          },
          created_at: new Date().toISOString(),
        });
      } catch {
        this.logger.error('Failed to append institution roster access audit');
      }
    }

    return students.map(institutionStudentSummary);
  }

  async getInstitutionStudentApplications(userId: string, profileId: string) {
    const applications = await this.profileRepository.findInstitutionStudentApplications(userId, profileId);
    if (!applications) throw new NotFoundException({ code: 'INSTITUTION_STUDENT_NOT_FOUND' });
    return applications;
  }

  async getInstitutionStudentResume(userId: string, profileId: string): Promise<InstitutionStudentResume> {
    const resume = await this.profileRepository.findInstitutionStudentResume(userId, profileId);
    if (!resume) throw new NotFoundException({ code: 'INSTITUTION_STUDENT_NOT_FOUND' });
    // Drop unsafe user-supplied values wholesale, including contact details in skills.
    const display = (value: string | null) => {
      const text = value?.normalize('NFKC').trim();
      return text && /^[\p{L}\p{M} .’'&+()-]{1,120}$/u.test(text) && !containsDirectContact(text) ? text : null;
    };
    return {
      name: display(resume.name), qualification: display(resume.qualification), city: display(resume.city),
      skills: (resume.skills ?? []).slice(0, 30).flatMap((skill) => {
        const safe = display(skill);
        return safe ? [safe] : [];
      }),
      experienceYears: resume.experience_years !== null && resume.experience_years >= 0 && resume.experience_years <= 80
        ? resume.experience_years : null,
    };
  }

  async getInstitutionStudentMessages(userId: string, profileId?: string) {
    const messages = await this.profileRepository.findInstitutionStudentMessages(userId, profileId);
    if (!messages && profileId) throw new NotFoundException({ code: 'INSTITUTION_STUDENT_NOT_FOUND' });
    return messages ?? [];
  }

  async sendInstitutionStudentMessage(userId: string, profileId: string, body: string) {
    if (containsDirectContact(body)) throw new BadRequestException({ code: 'INSTITUTION_MESSAGE_CONTACT_NOT_ALLOWED' });
    const message = await this.profileRepository.sendInstitutionStudentMessage(userId, profileId, body);
    if (!message) throw new NotFoundException({ code: 'INSTITUTION_STUDENT_NOT_FOUND' });
    return message;
  }

  async getPendingInstitutionRoster(userId: string, role: string) {
    const institution = await this.profileRepository.findInstitutionProfileByUserId(userId);
    if (!institution) return [];
    const scope = createActorAuthorizationContext(userId, role, {
      tenant: { type: 'institution', id: institution.id },
    });
    return this.profileRepository.findPendingInstitutionRoster(scope, institution.id);
  }

  /**
   * Quick-add a single student under the caller's institution in invited state (Hard Invariants #2 & #3)
   * and claim an available sponsorship seat when the institution holds an active grant.
   */
  async addInstitutionStudent(
    userId: string,
    input: QuickAddStudentInput,
    _role: string = 'institution',
  ): Promise<QuickAddedStudentRecord> {
    const institution = await this.profileRepository.findInstitutionProfileByUserId(userId);
    if (!institution) {
      throw new NotFoundException('Institution profile not found');
    }

    const cleanPhone = input.phone.replace(/\D/g, '').slice(-10);
    let studentUser = await this.userRepository.findByPhone(cleanPhone);

    if (!studentUser) {
      studentUser = await this.userRepository.create({
        phone: cleanPhone,
        email: null,
        role: 'job_seeker',
        status: 'invited',
        source: institution.institution_name,
        createdBy: userId,
      });
    }
    if (studentUser.role !== 'job_seeker') {
      throw new ConflictException({
        code: 'PHONE_BELONGS_TO_OTHER_ROLE',
        message: 'Phone number already belongs to a non-seeker account',
      });
    }
    if (studentUser.status !== 'invited') {
      throw new ConflictException({ code: 'STUDENT_ALREADY_REGISTERED' });
    }

    const existingProfile = await this.profileRepository.findSeekerProfileByUserId(studentUser.id);
    if (
      existingProfile &&
      existingProfile.institution_id &&
      existingProfile.institution_id !== institution.id
    ) {
      throw new ConflictException({
        code: 'STUDENT_ALREADY_ENROLLED',
        message: 'Student is already enrolled with another institution',
      });
    }

    if (existingProfile?.institution_id !== institution.id && studentUser.created_by !== userId) {
      throw new ConflictException({ code: 'STUDENT_ROSTER_OWNERSHIP_REQUIRED' });
    }

    const now = new Date().toISOString();
    const profileId = existingProfile?.id || randomUUID();
    const profileRow: JobSeekerProfileRow = {
      id: profileId,
      user_id: studentUser.id,
      public_slug: existingProfile?.public_slug || generatePublicSlug(),
      full_name: input.studentName.trim(),
      photo_url: existingProfile?.photo_url ?? null,
      seeker_type: 'student',
      gender: existingProfile?.gender ?? null,
      dob: existingProfile?.dob ?? null,
      apaar_id: existingProfile?.apaar_id ?? null,
      aadhaar_last_four: existingProfile?.aadhaar_last_four ?? null,
      aadhaar_verified: existingProfile?.aadhaar_verified ?? false,
      dpdp_consent_given: existingProfile?.dpdp_consent_given ?? false,
      skills: existingProfile?.skills ?? [],
      preferred_categories: existingProfile?.preferred_categories ?? ['manufacturing'],
      city: existingProfile?.city ?? institution.city ?? null,
      district: existingProfile?.district ?? institution.district ?? null,
      state: existingProfile?.state ?? institution.state ?? null,
      state_code: existingProfile?.state_code ?? institution.state_code ?? null,
      district_id: existingProfile?.district_id ?? institution.district_id ?? null,
      pincode: existingProfile?.pincode ?? institution.pincode ?? null,
      qualification: input.stream?.trim() || existingProfile?.qualification || 'Vocational Trade',
      institution: institution.institution_name,
      graduation_year: input.passingYear?.trim() || existingProfile?.graduation_year || '2026',
      experience_years: existingProfile?.experience_years ?? 0,
      current_role: existingProfile?.current_role ?? null,
      languages: existingProfile?.languages ?? [],
      preferred_locations: existingProfile?.preferred_locations ?? [],
      willing_to_relocate: existingProfile?.willing_to_relocate ?? false,
      bio: existingProfile?.bio ?? null,
      institution_id: institution.id,
      sponsorship_id: existingProfile?.sponsorship_id ?? null,
      is_sponsored: existingProfile?.is_sponsored ?? false,
      source: existingProfile?.source || institution.institution_name,
      created_by: existingProfile?.created_by || userId,
      updated_by: userId,
      created_at: existingProfile?.created_at || now,
      updated_at: now,
    };

    const saved = await this.profileRepository.saveSeekerProfile(profileRow);
    const sponsoredSeatsClaimed = await this.profileRepository.claimSponsorshipSeats(
      institution.id,
      [saved.id],
    );
    const refreshed = (await this.profileRepository.findSeekerProfileById(saved.id)) ?? saved;

    return {
      ...institutionStudentSummary(refreshed),
      rollNumber: input.rollNumber.trim(),
      sponsoredSeatsClaimed,
      isSponsored: Boolean(refreshed.sponsorship_id) || sponsoredSeatsClaimed > 0,
    };
  }

  async getInstitutionProfileMe(userId: string): Promise<InstitutionProfileRecord> {
    const profile = await this.profileRepository.findInstitutionProfileByUserId(userId);
    if (!profile) {
      throw new NotFoundException('Institution profile not found');
    }
    return {
      id: profile.id,
      slug: profile.public_slug,
      userId: profile.user_id,
      institutionName: profile.institution_name,
      verificationStatus: profile.source === 'institution_self_signup' ? 'unverified' : undefined,
      institutionType: (profile.institution_type || 'iti') as InstitutionType,
      affiliation: profile.affiliation || '',
      address: profile.address || '',
      contactPerson: profile.contact_person || '',
      contactDesignation: profile.contact_designation || undefined,
      contactEmail: profile.contact_email || undefined,
      contactPhone: profile.contact_phone || undefined,
      website: profile.website || undefined,
      city: profile.city || undefined,
      district: profile.district || undefined,
      state: profile.state || undefined,
      stateCode: profile.state_code ?? null,
      districtId: profile.district_id ?? null,
      pincode: profile.pincode?.trim() || undefined,
    };
  }

  async updateInstitutionProfileMe(
    userId: string,
    input: InstitutionProfileInput,
  ): Promise<InstitutionProfileRecord> {
    const existing = await this.profileRepository.findInstitutionProfileByUserId(userId);
    const locationChanged =
      !existing ||
      (input.stateCode ?? null) !== (existing.state_code ?? null) ||
      (input.districtId ?? null) !== (existing.district_id ?? null);
    const locationRefs = await this.resolveLocationRefs(input.stateCode, input.districtId, {
      requireActiveDistrict: locationChanged,
    });
    const id = existing?.id || randomUUID();
    const now = new Date().toISOString();

    const row: InstitutionProfileRow = {
      id,
      user_id: userId,
      public_slug: existing?.public_slug || generatePublicSlug(),
      institution_name: input.institutionName,
      institution_type: input.institutionType || 'iti',
      affiliation: input.affiliation ?? null,
      affiliation_code: existing?.affiliation_code ?? null,
      establishment_year: null,
      principal_name: null,
      contact_person: input.contactPerson ?? null,
      contact_designation: input.contactDesignation ?? null,
      contact_email: input.contactEmail ?? null,
      contact_phone: input.contactPhone ?? null,
      website: input.website ?? null,
      address: input.address ?? null,
      city: input.city ?? null,
      district: locationRefs.districtNameEn ?? input.district ?? null,
      state: locationRefs.stateNameEn ?? input.state ?? null,
      state_code: locationRefs.stateCode,
      district_id: locationRefs.districtId,
      pincode: input.pincode ? input.pincode.trim() : null,
      trades_offered: [],
      annual_capacity: null,
      placement_brochure_url: null,
      about: null,
      source: existing?.source || 'direct',
      created_by: existing?.created_by || userId,
      updated_by: userId,
      created_at: existing?.created_at || now,
      updated_at: now,
    };

    await this.profileRepository.saveInstitutionProfile(row);

    return {
      id,
      slug: row.public_slug,
      userId,
      ...input,
      district: locationRefs.districtNameEn ?? input.district,
      state: locationRefs.stateNameEn ?? input.state,
      stateCode: locationRefs.stateCode,
      districtId: locationRefs.districtId,
    };
  }

  // ID-02: Public institution profile looks up by public_slug.
  // Strictly strips internal id, userId, and direct contact email/phone.
  async getInstitutionProfilePublic(slug: string): Promise<InstitutionPublicRecord | null> {
    const profile = await this.profileRepository.findInstitutionProfileByPublicSlug(slug);
    if (!profile) {
      return null;
    }
    return {
      slug: profile.public_slug,
      institutionName: profile.institution_name,
      institutionType: profile.institution_type || 'iti',
      affiliation: profile.affiliation,
      affiliationCode: profile.affiliation_code,
      establishmentYear: profile.establishment_year,
      principalName: profile.principal_name,
      contactPerson: profile.contact_person,
      contactDesignation: profile.contact_designation,
      website: profile.website,
      address: profile.address,
      city: profile.city,
      district: profile.district,
      state: profile.state,
      pincode: profile.pincode,
      tradesOffered: profile.trades_offered || [],
      annualCapacity: profile.annual_capacity,
      about: profile.about,
      isSponsorshipActive: profile.is_sponsorship_active || false,
    };
  }
}
