import {
  Injectable,
  BadRequestException,
  NotFoundException,
  ConflictException,
  ForbiddenException,
  HttpException,
  HttpStatus,
  ServiceUnavailableException,
  UnprocessableEntityException,
  Inject,
  Optional,
  Logger,
} from '@nestjs/common';
import type { SupabaseClient } from '@supabase/supabase-js';
import { randomUUID, createHash } from 'node:crypto';
import {
  JobSeekerProfileInput,
  BusinessProfileInput,
  InstitutionProfileInput,
  QuickAddStudentInput,
  JobCategory,
  InstitutionType,
  businessProfileSchema,
  seekerExperienceSchema,
  seekerEducationSchema,
  seekerCertificationSchema,
  formatResumeDate,
  normalizeSafeExternalUrl,
  resolveServerResumeStyle,
  RESUME_CHAR_LIMITS,
  RESUME_MAX_PROJECTS,
  RESUME_SECTION_ORDER,
  resumePayloadSchema,
  resumeSelectionQuerySchema,
  type ResumeEntitlement,
  type ResumePayload,
  type ResumeSelectionQuery,
  type ResumeSectionKey,
  type ResumeSocialLink,
  seekerEmploymentTypeSchema,
  workModeSchema,
  noticePeriodSchema,
  socialLinksSchema,
  socialPostSchema,
  portfolioItemSchema,
  publicSectionsSchema,
  publicSeekerPortfolioSchema,
  availabilitySchema,
  visibilitySchema,
  isEligibleForPublicPortfolio,
  isAllowedProjectMediaRef,
  isSafeExternalImageUrl,
  isSafePublicUrl,
  canViewSeekerProject,
  scrubPublicText,
  type ProjectViewerContext,
  FREE_SOCIAL_POST_LIMIT,
  MAX_SOCIAL_POSTS,
  type AvailabilityStatus,
  type ProfileVisibility,
  type PublicSectionsConfig,
  type PortfolioItem,
  type ProfileVisibilityUpdateInput,
  type PublicSeekerPortfolio,
  type SocialPostItem,
  type SeekerMediaKind,
  type InstitutionStudentResume,
  containsDirectContact,
  generatePublicSlug,
  redactCandidateContactsBatch,
  type ViewerContext,
  type ContactViewerRole,
} from '@indian-job-portal/validation';
import {
  ProfileRepository,
  type SeekerPortfolioItemRow,
  type SeekerSocialPostRow,
} from '../database/repositories/profile.repository.js';
import { CreditLedgerRepository } from '../database/repositories/credit-ledger.repository.js';
import { ResumeEntitlementService, getResumeProPricePaise } from './resume-entitlement.service.js';
import { CacheService } from '../cache/cache.service.js';
import { CacheInvalidationService } from '../cache/cache-invalidation.service.js';
import { buildCacheKey } from '../cache/cache.keys.js';

const COMPANY_PUBLIC_TTL_SECONDS = 300; // 5 min (within 5-15 min policy)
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
  handle?: string | null;
  visibility?: ProfileVisibility;
  indexable?: boolean;
  availability?: AvailabilityStatus;
  publicSections?: PublicSectionsConfig;
  publishedAt?: string | null;
  userId: string;
  phone: string | null;
  email: string | null;
  aadhaarVerified: boolean;
  completenessScore: number;
  enrolledViaInstitution?: string;
  isSponsored: boolean;
  sponsorshipId: string | null;
  sponsorshipExpiresAt: string | null;
  sponsoredByInstitution: string | null;
}

export interface QuickAddedStudentRecord extends JobSeekerProfileRow {
  phone: string | null;
  email: string | null;
  rollNumber: string;
  sponsoredSeatsClaimed: number;
  isSponsored: boolean;
}

export interface SeekerPublicRecord {
  slug: string;
  handle?: string;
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
  isMsme: boolean;
  verified: boolean;
}

export interface InstitutionProfileRecord extends InstitutionProfileInput {
  id: string;
  slug?: string;
  userId: string;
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
    @Optional() @Inject(CreditLedgerRepository) private readonly creditLedgerRepo?: CreditLedgerRepository,
    @Optional() @Inject(ResumeEntitlementService) private readonly resumeEntitlementService?: ResumeEntitlementService,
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

  // JS-03: Allow-listed owner-only Digital CV data (shared by preview UI and server-generated A4 PDF)
  private formatProjectPeriod(item: SeekerPortfolioItemRow, locale: 'en' | 'hi'): string | undefined {
    const present = locale === 'hi' ? 'वर्तमान' : 'Present';
    if (item.completed_year) {
      if (item.completed_month && item.completed_month >= 1 && item.completed_month <= 12) {
        const ym = `${item.completed_year}-${String(item.completed_month).padStart(2, '0')}`;
        return formatResumeDate(ym, locale);
      }
      return String(item.completed_year);
    }
    if (item.start_date || item.end_date || item.is_ongoing) {
      const start = formatResumeDate(item.start_date || undefined, locale);
      const end = item.is_ongoing ? present : formatResumeDate(item.end_date || undefined, locale);
      return [start, end].filter(Boolean).join(' – ') || undefined;
    }
    return undefined;
  }

  private buildResumeCacheKey(profileId: string, payload: ResumePayload): { cacheKey: string; storagePath: string } {
    const deterministic = {
      ...payload,
      updatedAt: 0,
      availableProjects: [],
      warnings: [],
    };
    const hash = createHash('sha256')
      .update(JSON.stringify(deterministic))
      .digest('hex')
      .slice(0, 16);
    const cacheKey = `${profileId}-${hash}`;
    return {
      cacheKey,
      storagePath: `resumes/${profileId}-${hash}.pdf`,
    };
  }

  async getResumeEntitlementMe(userId: string): Promise<ResumeEntitlement> {
    if (!this.resumeEntitlementService) {
      return {
        tier: 'free',
        status: 'none',
        pricePaise: getResumeProPricePaise(),
        currency: 'INR',
      };
    }
    return this.resumeEntitlementService.getStatus(userId);
  }

  async createResumeProCheckoutMe(userId: string, idempotencyKey?: string) {
    if (!this.resumeEntitlementService) {
      throw new ServiceUnavailableException({
        code: 'PAYMENT_SERVICE_UNAVAILABLE',
        message: 'Resume Pro checkout service is not configured',
      });
    }
    return this.resumeEntitlementService.createCheckout(userId, idempotencyKey);
  }

  async buildSeekerResume(
    profile: JobSeekerProfileRow,
    rawSelection?: Partial<ResumeSelectionQuery>,
    contactUser?: { phone?: string | null; email?: string | null } | null,
  ): Promise<ResumePayload> {
    const selection = resumeSelectionQuerySchema.parse(rawSelection ?? {});
    const locale = selection.lang;
    const selectedSections: ResumeSectionKey[] = selection.sections && selection.sections.length > 0
      ? RESUME_SECTION_ORDER.filter((key) => selection.sections?.includes(key))
      : [...RESUME_SECTION_ORDER];

    const visibility = (profile as { visibility?: string | null }).visibility;
    const rawHandle = (profile as { handle?: string | null }).handle;
    const publicHandle =
      visibility === 'public' && typeof rawHandle === 'string' && rawHandle.trim()
        ? rawHandle.trim().toLowerCase()
        : undefined;
    const webUrl = (process.env['WEB_URL'] || 'https://jobsclick.in').replace(/\/+$/, '');
    const publicProfileUrl = publicHandle
      ? `${webUrl}/p/${encodeURIComponent(publicHandle)}`
      : undefined;

    const photoUrl = profile.photo_url ? normalizeSafeExternalUrl(profile.photo_url) : undefined;

    // Sanitize top social links from existing social_links JSONB
    const parsedLinks = socialLinksSchema.safeParse(profile.social_links ?? undefined);
    const socialLinks: ResumeSocialLink[] = [];
    if (parsedLinks.success) {
      for (const [platform, rawUrl] of Object.entries(parsedLinks.data)) {
        const safe = normalizeSafeExternalUrl(rawUrl);
        if (safe) {
          socialLinks.push({ platform, url: safe });
        }
      }
    }

    // Server-derived entitlement & style enforcement (never trust client template/accent/watermark)
    const entitlement = await this.getResumeEntitlementMe(profile.user_id);
    const style = resolveServerResumeStyle(entitlement.tier, selection.template, selection.accent);

    let allProjects: SeekerPortfolioItemRow[] = [];
    if (typeof this.profileRepository.listSeekerProjects === 'function' && profile.user_id) {
      try {
        allProjects = (await this.profileRepository.listSeekerProjects(profile.user_id))
          .filter((item) => !item.deleted_at);
      } catch {
        allProjects = [];
      }
    }

    const availableProjects = allProjects.map((item) => ({
      id: item.id,
      title: item.title,
      isFeatured: Boolean(item.is_featured),
    }));

    const selectedProjectRows: SeekerPortfolioItemRow[] = (() => {
      if (selection.projectIds && selection.projectIds.length > 0) {
        const byId = new Map(allProjects.map((p) => [p.id, p]));
        return selection.projectIds
          .map((id) => byId.get(id))
          .filter((p): p is SeekerPortfolioItemRow => Boolean(p))
          .slice(0, RESUME_MAX_PROJECTS);
      }
      const featured = allProjects.filter((p) => p.is_featured);
      const pool = featured.length > 0 ? featured : allProjects;
      return pool.slice(0, RESUME_MAX_PROJECTS);
    })();

    const warnings: string[] = [];
    const summaryText = profile.bio?.trim() || undefined;
    if (summaryText && summaryText.length > RESUME_CHAR_LIMITS.summary) {
      warnings.push('SUMMARY_EXCEEDS_RECOMMENDED_LENGTH');
    }

    const rawEducations = this.parseJsonArray(profile.educations, seekerEducationSchema).map((edu) => {
      const description = edu.description?.trim() || undefined;
      if (description && description.length > RESUME_CHAR_LIMITS.educationDescription) {
        warnings.push('EDUCATION_DESC_EXCEEDS_RECOMMENDED_LENGTH');
      }
      return {
        qualification: edu.qualification.trim(),
        institution: edu.institution.trim(),
        passingYear: formatResumeDate(edu.passingYear, locale),
        description,
      };
    });

    const primaryQual = profile.qualification?.trim();
    const primaryInst = profile.institution?.trim();
    const primaryYear = formatResumeDate(profile.graduation_year || undefined, locale);
    const hasPrimaryDup = Boolean(
      primaryQual && rawEducations.some(
        (e) => e.qualification.toLowerCase() === primaryQual.toLowerCase()
          && (!primaryInst || e.institution.toLowerCase() === primaryInst.toLowerCase()),
      ),
    );
    const education = [
      ...(primaryQual && !hasPrimaryDup
        ? [{
            qualification: primaryQual,
            institution: primaryInst || '',
            passingYear: primaryYear,
          }]
        : []),
      ...rawEducations,
    ];

    const experience = this.parseJsonArray(profile.experiences, seekerExperienceSchema).map((exp) => {
      const description = exp.description?.trim() || undefined;
      if (description && description.length > RESUME_CHAR_LIMITS.experienceDescription) {
        warnings.push('EXPERIENCE_DESC_EXCEEDS_RECOMMENDED_LENGTH');
      }
      return {
        role: exp.role.trim(),
        company: exp.company.trim(),
        location: exp.location?.trim() || undefined,
        startDate: formatResumeDate(exp.startDate, locale),
        endDate: exp.isCurrent ? undefined : formatResumeDate(exp.endDate, locale),
        isCurrent: Boolean(exp.isCurrent),
        description,
      };
    });

    const certifications = this.parseJsonArray(profile.certifications, seekerCertificationSchema).map((cert) => {
      const description = cert.description?.trim() || undefined;
      if (description && description.length > RESUME_CHAR_LIMITS.certificationDescription) {
        warnings.push('CERTIFICATION_DESC_EXCEEDS_RECOMMENDED_LENGTH');
      }
      return {
        title: cert.title.trim(),
        issuer: cert.issuer.trim(),
        issueYear: formatResumeDate(cert.issueYear, locale),
        description,
      };
    });

    const projects = selectedProjectRows.map((item) => {
      const description = item.description?.trim() || undefined;
      if (description && description.length > RESUME_CHAR_LIMITS.projectDescription) {
        warnings.push('PROJECT_DESC_EXCEEDS_RECOMMENDED_LENGTH');
      }
      return {
        title: item.title.trim(),
        description,
        externalUrl:
          normalizeSafeExternalUrl(item.live_url || undefined) ||
          normalizeSafeExternalUrl(item.external_url || undefined),
        skills: (item.skills ?? []).map((s) => s.trim()).filter(Boolean),
        period: this.formatProjectPeriod(item, locale),
      };
    });

    const phone = selection.includePhone ? contactUser?.phone?.trim() || undefined : undefined;
    const email = selection.includeEmail ? contactUser?.email?.trim() || undefined : undefined;
    const contact = phone || email ? { phone, email } : undefined;

    return resumePayloadSchema.parse({
      brand: 'JobsClick',
      locale,
      fullName: (profile.full_name || '').trim(),
      headline: profile.headline?.trim() || profile.current_role?.trim() || undefined,
      photoUrl,
      city: profile.city?.trim() || undefined,
      state: profile.state?.trim() || undefined,
      experienceYears:
        typeof profile.experience_years === 'number' && profile.experience_years >= 0
          ? profile.experience_years
          : undefined,
      isVerified: Boolean(profile.aadhaar_verified),
      publicHandle,
      publicProfileUrl,
      socialLinks,
      contact,
      includePhone: selection.includePhone,
      includeEmail: selection.includeEmail,
      entitlement,
      style,
      selectedSections,
      summary: summaryText,
      skills: (profile.skills ?? []).map((s) => s.trim()).filter(Boolean),
      experience,
      projects,
      education,
      certifications,
      languages: (profile.languages ?? []).map((l) => l.trim()).filter(Boolean),
      selectedProjectIds: selectedProjectRows.map((p) => p.id),
      availableProjects,
      warnings: Array.from(new Set(warnings)),
      updatedAt: (profile.updated_at ? Date.parse(profile.updated_at) : NaN) || Date.now(),
    });
  }

  async getSeekerResumeMe(
    userId: string,
    selection?: Partial<ResumeSelectionQuery>,
  ): Promise<ResumePayload> {
    const profile = await this.profileRepository.findSeekerProfileByUserId(userId);
    if (!profile) {
      throw new NotFoundException('Job seeker profile not found');
    }
    const wantsContact = Boolean(selection?.includePhone || selection?.includeEmail);
    const contactUser = wantsContact
      ? await this.userRepository.findById(userId).catch(() => null)
      : null;
    return this.buildSeekerResume(profile, selection, contactUser);
  }

  // JS-03: Authenticated candidate CV PDF retrieval and generation dispatch
  async getSeekerPdfDownload(
    userId: string,
    selection?: Partial<ResumeSelectionQuery>,
  ): Promise<{ downloadUrl: string | null; cached: boolean }> {
    const profile = await this.profileRepository.findSeekerProfileByUserId(userId);
    if (!profile) {
      throw new NotFoundException('Job seeker profile not found');
    }
    const wantsContact = Boolean(selection?.includePhone || selection?.includeEmail);
    const contactUser = wantsContact
      ? await this.userRepository.findById(userId).catch(() => null)
      : null;
    const resume = await this.buildSeekerResume(profile, selection, contactUser);

    // Mandatory photo gate: block PDF download & print when seeker has no profile photo
    if (!resume.photoUrl) {
      throw new UnprocessableEntityException({
        code: 'PHOTO_REQUIRED_FOR_RESUME',
        message: 'A profile photo is required to download or print your resume.',
      });
    }

    return this.resolveOrQueueSeekerPdf(profile, resume);
  }

  // Same-origin PDF byte stream for pop-up-free iframe printing
  async getSeekerPdfStream(
    userId: string,
    selection?: Partial<ResumeSelectionQuery>,
  ): Promise<{ buffer: Buffer | null; pending: boolean }> {
    const resolved = await this.getSeekerPdfDownload(userId, selection);
    if (!resolved.downloadUrl) {
      return { buffer: null, pending: true };
    }
    const response = await fetch(resolved.downloadUrl, { cache: 'no-store' });
    if (!response.ok) {
      throw new ServiceUnavailableException('Resume PDF stream unavailable');
    }
    const arrayBuffer = await response.arrayBuffer();
    return { buffer: Buffer.from(arrayBuffer), pending: false };
  }

  async resolveOrQueueSeekerPdf(
    profile: {
      id: string;
      full_name: string;
      seeker_type: string;
      city?: string | null;
      skills?: string[] | null;
      updated_at?: string | null;
    },
    resume?: ResumePayload,
  ): Promise<{ downloadUrl: string | null; cached: boolean }> {
    if (!this.supabase) {
      throw new ServiceUnavailableException('Storage service not configured');
    }
    const { storagePath } = resume
      ? this.buildResumeCacheKey(profile.id, resume)
      : { storagePath: `resumes/${profile.id}.pdf` };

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
        fullName: resume?.fullName || profile.full_name,
        seekerType: profile.seeker_type,
        city: resume?.city || profile.city || '',
        skills: resume?.skills || profile.skills || [],
        updatedAt: resume?.updatedAt || (profile.updated_at ? Date.parse(profile.updated_at) : NaN) || Date.now(),
        storagePath,
        resume: resume ? (resume as unknown as Record<string, unknown>) : undefined,
      });
    } catch {
      throw new ServiceUnavailableException('Resume generation service unavailable');
    }
    return { downloadUrl: null, cached: false };
  }

  private static readonly MAX_MEDIA_BYTES = 2 * 1024 * 1024;
  private static readonly EXT_TO_MEDIA_MIME = new Map<string, string>([
    ['jpg', 'image/jpeg'],
    ['png', 'image/png'],
    ['webp', 'image/webp'],
  ]);

  private toPublicMediaUrl(rawPublicUrl: string): string {
    const publicBase = process.env['SUPABASE_PUBLIC_URL']?.trim();
    if (!publicBase) return rawPublicUrl;
    try {
      const target = new URL(rawPublicUrl);
      const override = new URL(publicBase);
      return `${override.origin}${target.pathname}${target.search}`;
    } catch {
      return rawPublicUrl;
    }
  }

  private detectImageExtension(buffer: Buffer): string | null {
    if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
      return 'jpg';
    }
    if (
      buffer.length >= 8 &&
      buffer[0] === 0x89 &&
      buffer[1] === 0x50 &&
      buffer[2] === 0x4e &&
      buffer[3] === 0x47 &&
      buffer[4] === 0x0d &&
      buffer[5] === 0x0a &&
      buffer[6] === 0x1a &&
      buffer[7] === 0x0a
    ) {
      return 'png';
    }
    if (
      buffer.length >= 12 &&
      buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
      buffer.subarray(8, 12).toString('ascii') === 'WEBP'
    ) {
      return 'webp';
    }
    return null;
  }

  async uploadSeekerMedia(
    userId: string,
    kind: SeekerMediaKind,
    buffer: Buffer,
    _mimeType: string,
  ): Promise<{ url: string; path: string; kind: SeekerMediaKind }> {
    if (buffer.length === 0 || buffer.length > ProfilesService.MAX_MEDIA_BYTES) {
      throw new BadRequestException({ code: 'MEDIA_TOO_LARGE' });
    }
    const detectedExt = this.detectImageExtension(buffer);
    const canonicalMime = detectedExt ? ProfilesService.EXT_TO_MEDIA_MIME.get(detectedExt) : undefined;
    if (!detectedExt || !canonicalMime) {
      throw new BadRequestException({ code: 'INVALID_IMAGE_CONTENT' });
    }
    if (!this.supabase) {
      throw new ServiceUnavailableException({ code: 'MEDIA_STORAGE_UNAVAILABLE' });
    }

    if (kind === 'project') {
      const projectPath = `seekers/${userId}/projects/${randomUUID()}.${detectedExt}`;
      const { error } = await this.supabase.storage
        .from('profile-media')
        .upload(projectPath, buffer, {
          contentType: canonicalMime,
          upsert: false,
        });
      if (error) {
        this.logger.warn(`Failed to upload seeker project media: ${error.message}`);
        throw new ServiceUnavailableException({ code: 'MEDIA_STORAGE_UNAVAILABLE' });
      }
      const { data } = this.supabase.storage.from('profile-media').getPublicUrl(projectPath);
      if (!data?.publicUrl) {
        throw new ServiceUnavailableException({ code: 'MEDIA_STORAGE_UNAVAILABLE' });
      }
      return { url: this.toPublicMediaUrl(data.publicUrl), path: projectPath, kind };
    }

    const storagePath = `${userId}/${kind}-${randomUUID()}.${detectedExt}`;
    const { error } = await this.supabase.storage
      .from('profile-media')
      .upload(storagePath, buffer, {
        contentType: canonicalMime,
        upsert: false,
      });

    if (error) {
      this.logger.warn(`Failed to upload seeker media (${kind}): ${error.message}`);
      throw new ServiceUnavailableException({ code: 'MEDIA_STORAGE_UNAVAILABLE' });
    }

    const { data } = this.supabase.storage.from('profile-media').getPublicUrl(storagePath);
    if (!data?.publicUrl) {
      throw new ServiceUnavailableException({ code: 'MEDIA_STORAGE_UNAVAILABLE' });
    }

    return { url: this.toPublicMediaUrl(data.publicUrl), path: storagePath, kind };
  }

  private parseJsonArray<T>(
    raw: unknown,
    parser: { safeParse: (v: unknown) => { success: true; data: T } | { success: false } },
  ): T[] {
    if (!Array.isArray(raw)) return [];
    const items: T[] = [];
    for (const entry of raw) {
      const parsed = parser.safeParse(entry);
      if (parsed.success) items.push(parsed.data);
    }
    return items;
  }

  // Calculate completeness score (JS-02 / Section 3.2 measure)
  private calculateCompleteness(input: JobSeekerProfileInput): number {
    let score = 20; // Base score
    if (input.fullName) score += 20;
    if (input.city) score += 20;
    if (input.skills && input.skills.length > 0) score += 20;
    if (input.photoUrl) score += 10;
    if (input.preferredCategories.length > 0) score += 10;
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
      coverUrl: profile.cover_url || '',
      seekerType: profile.seeker_type as 'student' | 'individual',
      aadhaarLastFour: profile.aadhaar_last_four || undefined,
      aadhaarVerified: Boolean(profile.aadhaar_verified),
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
      gender: profile.gender === 'Male' || profile.gender === 'Female' || profile.gender === 'Other' ? profile.gender : undefined,
      dob: profile.dob || undefined,
      experienceYears: profile.experience_years ?? 0,
      currentRole: profile.current_role || undefined,
      experiences: this.parseJsonArray(profile.experiences, seekerExperienceSchema),
      educations: this.parseJsonArray(profile.educations, seekerEducationSchema),
      certifications: this.parseJsonArray(profile.certifications, seekerCertificationSchema),
      languages: profile.languages || [],
      preferredLocations: profile.preferred_locations || [],
      willingToRelocate: profile.willing_to_relocate,
      bio: profile.bio || undefined,
      headline: profile.headline || undefined,
      employmentType: seekerEmploymentTypeSchema.safeParse(profile.employment_type ?? undefined).data,
      employmentTypes: Array.isArray(profile.employment_types) && profile.employment_types.length > 0
        ? this.parseJsonArray(profile.employment_types, seekerEmploymentTypeSchema)
        : (seekerEmploymentTypeSchema.safeParse(profile.employment_type ?? undefined).success
            ? [seekerEmploymentTypeSchema.parse(profile.employment_type)]
            : []),
      workMode: workModeSchema.safeParse(profile.work_mode ?? undefined).data,
      workModes: Array.isArray(profile.work_modes) && profile.work_modes.length > 0
        ? this.parseJsonArray(profile.work_modes, workModeSchema)
        : (workModeSchema.safeParse(profile.work_mode ?? undefined).success
            ? [workModeSchema.parse(profile.work_mode)]
            : []),
      noticePeriod: noticePeriodSchema.safeParse(profile.notice_period ?? undefined).data,
      openToWork: Boolean(profile.open_to_work),
      socialLinks: socialLinksSchema.safeParse(profile.social_links ?? undefined).data,
      dpdpConsentGiven: profile.dpdp_consent_given ?? false,
      completenessScore,
      enrolledViaInstitution: sponsorship.enrolledViaInstitution,
      isSponsored: sponsorship.isSponsored,
      sponsorshipId: sponsorship.sponsorshipId,
      sponsorshipExpiresAt: sponsorship.sponsorshipExpiresAt,
      sponsoredByInstitution: sponsorship.sponsoredByInstitution,
      ...this.extractSeekerVisibility(profile),
    };
  }

  private extractSeekerVisibility(profile: JobSeekerProfileRow): {
    handle: string | null;
    visibility: ProfileVisibility;
    indexable: boolean;
    availability: AvailabilityStatus;
    publicSections: PublicSectionsConfig;
    publishedAt: string | null;
  } {
    const raw = profile as JobSeekerProfileRow & {
      handle?: string | null;
      visibility?: string | null;
      indexable?: boolean | null;
      availability?: string | null;
      public_sections?: unknown;
      published_at?: string | null;
    };
    const parsedVisibility = visibilitySchema.safeParse(raw.visibility);
    const parsedAvailability = availabilitySchema.safeParse(raw.availability);
    const parsedSections = publicSectionsSchema.safeParse(raw.public_sections);
    return {
      handle: typeof raw.handle === 'string' && raw.handle.trim() ? raw.handle.trim().toLowerCase() : null,
      visibility: parsedVisibility.success ? parsedVisibility.data : 'private',
      indexable: Boolean(raw.indexable),
      availability: parsedAvailability.success ? parsedAvailability.data : 'open',
      publicSections: parsedSections.success ? parsedSections.data : publicSectionsSchema.parse({}),
      publishedAt: typeof raw.published_at === 'string' ? raw.published_at : null,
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
      photo_url:
        input.photoUrl === ''
          ? null
          : (input.photoUrl ?? existing?.photo_url ?? null),
      cover_url:
        input.coverUrl === ''
          ? null
          : (input.coverUrl ?? existing?.cover_url ?? null),
      seeker_type: input.seekerType as 'student' | 'individual',
      gender: input.gender ?? null,
      dob: input.dob || null,
      apaar_id: input.apaarId ?? null,
      aadhaar_last_four: input.aadhaarLastFour ?? null,
      aadhaar_verified: Boolean(existing?.aadhaar_verified && input.aadhaarLastFour && existing.aadhaar_last_four === input.aadhaarLastFour),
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
      experiences: input.experiences ?? (existing?.experiences as JobSeekerProfileInput['experiences']) ?? [],
      educations: input.educations ?? (existing?.educations as JobSeekerProfileInput['educations']) ?? [],
      certifications: input.certifications ?? (existing?.certifications as JobSeekerProfileInput['certifications']) ?? [],
      languages: input.languages ?? [],
      preferred_locations: input.preferredLocations ?? [],
      willing_to_relocate: input.willingToRelocate,
      bio: input.bio ?? null,
      headline: input.headline !== undefined ? (input.headline || null) : (existing?.headline ?? null),
      employment_types:
        input.employmentTypes !== undefined
          ? Array.from(new Set(input.employmentTypes))
          : input.employmentType !== undefined
            ? (input.employmentType ? [input.employmentType] : [])
            : (existing?.employment_types ?? (existing?.employment_type ? [existing.employment_type] : [])),
      employment_type:
        input.employmentTypes !== undefined
          ? (input.employmentTypes[0] ?? null)
          : input.employmentType !== undefined
            ? (input.employmentType ?? null)
            : (existing?.employment_type ?? null),
      work_modes:
        input.workModes !== undefined
          ? Array.from(new Set(input.workModes))
          : input.workMode !== undefined
            ? (input.workMode ? [input.workMode] : [])
            : (existing?.work_modes ?? (existing?.work_mode ? [existing.work_mode] : [])),
      work_mode:
        input.workModes !== undefined
          ? (input.workModes[0] ?? null)
          : input.workMode !== undefined
            ? (input.workMode ?? null)
            : (existing?.work_mode ?? null),
      notice_period:
        input.noticePeriod !== undefined
          ? (input.noticePeriod ?? null)
          : (existing?.notice_period ?? null),
      open_to_work:
        input.openToWork !== undefined ? input.openToWork : Boolean(existing?.open_to_work),
      social_links:
        input.socialLinks !== undefined ? input.socialLinks : (existing?.social_links ?? {}),
      institution_id: existing?.institution_id ?? null,
      roll_number: existing?.roll_number ?? null,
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
      aadhaarVerified: Boolean(row.aadhaar_verified),
      headline: row.headline || undefined,
      employmentType: seekerEmploymentTypeSchema.safeParse(row.employment_type ?? undefined).data,
      employmentTypes: Array.isArray(row.employment_types)
        ? this.parseJsonArray(row.employment_types, seekerEmploymentTypeSchema)
        : [],
      workMode: workModeSchema.safeParse(row.work_mode ?? undefined).data,
      workModes: Array.isArray(row.work_modes)
        ? this.parseJsonArray(row.work_modes, workModeSchema)
        : [],
      noticePeriod: noticePeriodSchema.safeParse(row.notice_period ?? undefined).data,
      openToWork: Boolean(row.open_to_work),
      socialLinks: socialLinksSchema.safeParse(row.social_links ?? undefined).data,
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
      ...this.extractSeekerVisibility(row),
    };
  }

  // Hard Invariant #1 + ID-02: Public profile looks up by public_slug.
  // Private profiles return 404 to everyone except the owning user.
  // Response shape enforces strict allow-list (slug, firstName, skills, city, district, seekerType, profileCompleted).
  // Zero internal IDs, zero phone/email, zero sensitive fields.
  async getSeekerProfilePublic(slug: string, viewerUserId?: string): Promise<SeekerPublicRecord> {
    const profile = await this.profileRepository.findSeekerProfileByPublicSlug(slug);
    if (!profile) {
      throw new NotFoundException('Job seeker profile not found');
    }

    const visibility = (profile as { visibility?: string | null }).visibility;
    if (visibility === 'private' && viewerUserId !== profile.user_id) {
      throw new NotFoundException('Job seeker profile not found');
    }

    const rawHandle = (profile as { handle?: string | null }).handle;
    const publicHandle =
      visibility === 'public' && typeof rawHandle === 'string' && rawHandle.trim()
        ? rawHandle.trim().toLowerCase()
        : undefined;

    const firstName = profile.full_name ? profile.full_name.trim().split(/\s+/)[0] || '' : '';
    return {
      slug: profile.public_slug,
      ...(publicHandle ? { handle: publicHandle } : {}),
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
      yearOfRegistration: profile.year_of_registration ?? undefined,
      commencementYear: profile.commencement_year ?? undefined,
      founderOrDirector: profile.founder_or_director ?? undefined,
      designation: profile.designation ?? undefined,
      directorPhotoUrl: profile.director_photo_url ?? undefined,
      knowMyBusiness: profile.know_my_business ?? undefined,
      productsBrief: profile.products_brief ?? undefined,
      servicesBrief: profile.services_brief ?? undefined,
      isMsme: profile.is_msme ?? undefined,
      udyamNumber: profile.udyam_number ?? undefined,
      isDpiitStartup: profile.is_dpiit_startup ?? undefined,
      dpiitNumber: profile.dpiit_number ?? undefined,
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
      socialMedia: businessProfileSchema.shape.socialMedia.safeParse(profile.social_media).data,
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
      year_of_registration: input.yearOfRegistration ?? null,
      commencement_year: input.commencementYear ?? null,
      founder_or_director: input.founderOrDirector ?? null,
      designation: input.designation ?? null,
      director_photo_url: input.directorPhotoUrl ?? null,
      know_my_business: input.knowMyBusiness ?? null,
      products_brief: input.productsBrief ?? null,
      services_brief: input.servicesBrief ?? null,
      is_msme: input.isMsme ?? false,
      udyam_number: input.udyamNumber ?? null,
      is_dpiit_startup: input.isDpiitStartup ?? false,
      dpiit_number: input.dpiitNumber ?? null,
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
      ...(input.socialMedia !== undefined && { social_media: input.socialMedia }),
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
      socialMedia: input.socialMedia ?? businessProfileSchema.shape.socialMedia.safeParse(existing?.social_media).data,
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
        isMsme: Boolean(profile.is_msme),
        // No Udyam registry verification column exists yet; never infer verified from is_msme alone.
        verified: false,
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
  ): Promise<(JobSeekerProfileRow & { phone: string | null; email: string | null; contactVisible: boolean })[]> {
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

    // 3. Batched join of users for the caller's OWN students only
    const studentUserIds = [...new Set(students.map((s) => s.user_id).filter(Boolean))];
    const userMap = new Map<string, { phone: string | null; email: string | null }>();
    if (studentUserIds.length > 0) {
      try {
        const users = await this.userRepository.findByIds(studentUserIds);
        for (const u of users) {
          userMap.set(u.id, { phone: u.phone ?? null, email: u.email ?? null });
        }
      } catch (err) {
        this.logger.warn(`Failed to resolve users for student contact visibility: ${(err as Error).message}`);
      }
    }

    const recordsToRedact = students.map((s) => {
      const u = userMap.get(s.user_id);
      return {
        ...s,
        id: s.id,
        userId: s.user_id,
        phone: u?.phone ?? null,
        email: u?.email ?? null,
        institutionId: s.institution_id || instId,
      };
    });

    // ORDER OF OPERATIONS:
    // (a) write ONE audit_logs row INSTITUTION_STUDENT_CONTACTS_VIEWED with actor, institution id, count, first 100 student ids, and sha256 of sorted student ids (never phone or email);
    const allStudentIds = students.map((s) => s.id);
    const first100StudentIds = allStudentIds.slice(0, 100);
    const sortedStudentIds = [...allStudentIds].sort();
    const studentIdsSha256 = createHash('sha256').update(sortedStudentIds.join(',')).digest('hex');

    let auditConfirmed = false;
    if (this.auditLogRepo) {
      try {
        await this.auditLogRepo.append({
          id: randomUUID(),
          actor_id: userId,
          action: 'INSTITUTION_STUDENT_CONTACTS_VIEWED',
          meta: {
            institutionId: instId,
            count: students.length,
            studentIds: first100StudentIds,
            studentIdsSha256,
          },
          created_at: new Date().toISOString(),
        });
        auditConfirmed = true;
      } catch (auditErr) {
        this.logger.error(
          `Audit log write failed for institution student contacts read by user ${userId}`,
          auditErr instanceof Error ? auditErr.stack : String(auditErr),
        );
        auditConfirmed = false;
      }
    }

    // (b) call the batch redaction with auditConfirmed=true only if the audit write succeeded; if it failed, return the list with contacts redacted and log the error.
    const viewerContext: ViewerContext = {
      role: (role as ContactViewerRole) || 'institution',
      id: userId,
      institutionId: instId,
      auditConfirmed,
    };

    const batchResult = redactCandidateContactsBatch(viewerContext, recordsToRedact);
    return batchResult.records as (JobSeekerProfileRow & {
      phone: string | null;
      email: string | null;
      contactVisible: boolean;
    })[];
  }

  async getInstitutionStudentApplications(userId: string, profileId: string) {
    const applications = await this.profileRepository.findInstitutionStudentApplications(
      userId,
      profileId,
    );
    if (!applications) {
      throw new NotFoundException({ code: 'INSTITUTION_STUDENT_NOT_FOUND' });
    }
    return applications;
  }

  async getInstitutionStudentResume(
    userId: string,
    profileId: string,
  ): Promise<InstitutionStudentResume> {
    const resume = await this.profileRepository.findInstitutionStudentResume(userId, profileId);
    if (!resume) {
      throw new NotFoundException({ code: 'INSTITUTION_STUDENT_NOT_FOUND' });
    }
    // Allow short digit tokens (HTML5, Python 3, B.Tech 2025) while dropping values with contact details.
    const SAFE_DISPLAY_RE = /^[\p{L}\p{M}\p{Nd} .’'&+()/-]{1,120}$/u;
    const DEGREE_ABBR_RE =
      /(?<![@/\w])(?:B\.Tech|M\.Tech|B\.Sc|M\.Sc|B\.Com|M\.Com|B\.Ed|M\.Ed|B\.Voc|B\.Pharm|M\.Pharm|B\.Arch|Ph\.D)(?![\w./@])/gi;
    const display = (value: string | null, allowDegrees = false): string | null => {
      const text = value?.normalize('NFKC').trim();
      if (!text || !SAFE_DISPLAY_RE.test(text)) return null;
      const candidate = allowDegrees ? text.replace(DEGREE_ABBR_RE, 'DEGREE') : text;
      return !containsDirectContact(candidate) ? text : null;
    };
    return {
      name: display(resume.name),
      qualification: display(resume.qualification, true),
      city: display(resume.city),
      skills: (resume.skills ?? []).slice(0, 30).flatMap((skill) => {
        const safe = display(skill);
        return safe ? [safe] : [];
      }),
      experienceYears:
        resume.experience_years !== null &&
        resume.experience_years >= 0 &&
        resume.experience_years <= 80
          ? resume.experience_years
          : null,
    };
  }

  async getInstitutionStudentMessages(userId: string, profileId?: string) {
    const messages = await this.profileRepository.findInstitutionStudentMessages(userId, profileId);
    if (!messages && profileId) {
      throw new NotFoundException({ code: 'INSTITUTION_STUDENT_NOT_FOUND' });
    }
    return messages ?? [];
  }

  async sendInstitutionStudentMessage(userId: string, profileId: string, body: string) {
    if (containsDirectContact(body)) {
      throw new BadRequestException({ code: 'INSTITUTION_MESSAGE_CONTACT_NOT_ALLOWED' });
    }
    const message = await this.profileRepository.sendInstitutionStudentMessage(
      userId,
      profileId,
      body,
    );
    if (!message) {
      throw new NotFoundException({ code: 'INSTITUTION_STUDENT_NOT_FOUND' });
    }
    return message;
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
      });
    } else if (studentUser.role !== 'job_seeker') {
      throw new ConflictException({
        code: 'PHONE_BELONGS_TO_OTHER_ROLE',
        message: 'Phone number already belongs to a non-seeker account',
      });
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
      roll_number: input.rollNumber.trim(),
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
      ...refreshed,
      phone: studentUser.phone ?? cleanPhone,
      email: studentUser.email ?? null,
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
      institutionType: (profile.institution_type || 'iti') as InstitutionType,
      affiliation: profile.affiliation || '',
      about: profile.about ?? undefined,
      placementBrochureUrl: profile.placement_brochure_url ?? undefined,
      annualCapacity: profile.annual_capacity ?? undefined,
      tradesOffered: profile.trades_offered ?? [],
      principalName: profile.principal_name ?? undefined,
      establishmentYear: profile.establishment_year ?? undefined,
      affiliationCode: profile.affiliation_code ?? undefined,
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
      affiliation_code: input.affiliationCode ?? existing?.affiliation_code ?? null,
      establishment_year: input.establishmentYear ?? existing?.establishment_year ?? null,
      principal_name: input.principalName ?? existing?.principal_name ?? null,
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
      trades_offered: input.tradesOffered ?? existing?.trades_offered ?? [],
      annual_capacity: input.annualCapacity ?? existing?.annual_capacity ?? null,
      placement_brochure_url: input.placementBrochureUrl ?? existing?.placement_brochure_url ?? null,
      about: input.about ?? existing?.about ?? null,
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

  // ==========================================
  // Seeker Visibility, Portfolio Projects & Social Embeds
  // ==========================================
  private static readonly SOCIAL_EMBED_UNLOCK_REASON = 'social_embed_slot_unlock';

  private mapPortfolioItemRow(row: SeekerPortfolioItemRow): PortfolioItem {
    return portfolioItemSchema.parse({
      id: row.id,
      slug: row.slug ?? undefined,
      title: row.title,
      summary: row.summary ?? undefined,
      projectType: row.project_type ?? 'personal',
      coverPath: row.cover_path ?? undefined,
      problem: row.problem ?? undefined,
      contribution: row.contribution ?? undefined,
      outcome: row.outcome ?? undefined,
      role: row.role ?? undefined,
      teamMode: row.team_mode ?? undefined,
      description: row.description ?? undefined,
      mediaUrls: row.media_urls ?? [],
      externalUrl: row.external_url ?? undefined,
      liveUrl: row.live_url ?? undefined,
      repoUrl: row.repo_url ?? undefined,
      videoUrl: row.video_url ?? undefined,
      startDate: row.start_date ?? undefined,
      endDate: row.end_date ?? undefined,
      isOngoing: Boolean(row.is_ongoing),
      skills: row.skills ?? [],
      completedMonth: row.completed_month ?? undefined,
      completedYear: row.completed_year ?? undefined,
      clientName: row.client_name ?? undefined,
      clientDisplayConfirmed: Boolean(row.client_display_confirmed),
      visibility: row.visibility ?? 'only_me',
      isFeatured: Boolean(row.is_featured),
      sortOrder: row.sort_order ?? 0,
    });
  }

  private assertOwnedProjectMedia(
    userId: string,
    item: Pick<PortfolioItem, 'coverPath' | 'mediaUrls'>,
  ): void {
    if (item.coverPath && !isAllowedProjectMediaRef(userId, item.coverPath)) {
      throw new ForbiddenException({ code: 'MEDIA_OWNERSHIP_DENIED' });
    }
    for (const entry of item.mediaUrls ?? []) {
      if (!isAllowedProjectMediaRef(userId, entry)) {
        throw new ForbiddenException({ code: 'MEDIA_OWNERSHIP_DENIED' });
      }
    }
  }

  private sanitizeProjectForVisitor(item: PortfolioItem): PortfolioItem {
    return {
      ...item,
      title: scrubPublicText(item.title),
      summary: item.summary ? scrubPublicText(item.summary) : undefined,
      problem: item.problem ? scrubPublicText(item.problem) : undefined,
      contribution: item.contribution ? scrubPublicText(item.contribution) : undefined,
      outcome: item.outcome ? scrubPublicText(item.outcome) : undefined,
      role: item.role ? scrubPublicText(item.role) : undefined,
      description: item.description ? scrubPublicText(item.description) : undefined,
      skills: item.skills.map((skill) => scrubPublicText(skill)),
      externalUrl:
        item.externalUrl && isSafePublicUrl(item.externalUrl) ? item.externalUrl : undefined,
      liveUrl: item.liveUrl && isSafePublicUrl(item.liveUrl) ? item.liveUrl : undefined,
      repoUrl: item.repoUrl && isSafePublicUrl(item.repoUrl) ? item.repoUrl : undefined,
      videoUrl: item.videoUrl && isSafePublicUrl(item.videoUrl) ? item.videoUrl : undefined,
      clientName: item.clientDisplayConfirmed ? item.clientName : undefined,
    };
  }

  private mapSocialPostRow(row: SeekerSocialPostRow): SocialPostItem {
    return socialPostSchema.parse({
      id: row.id,
      platform: row.platform,
      url: row.url,
      title: row.title ?? undefined,
      sortOrder: row.sort_order ?? 0,
    });
  }

  /**
   * Ledger-derived entitlement helper (Hard Invariant #7):
   * Never reads or stores a mutable balance column.
   */
  async getSocialEmbedAllowedLimit(userId: string): Promise<number> {
    if (!this.creditLedgerRepo) {
      return FREE_SOCIAL_POST_LIMIT;
    }
    const entries = await this.creditLedgerRepo.findByUserId(userId);
    const unlockedSlots = entries.filter(
      (entry) => entry.reason === ProfilesService.SOCIAL_EMBED_UNLOCK_REASON,
    ).length;
    return Math.min(FREE_SOCIAL_POST_LIMIT + unlockedSlots, MAX_SOCIAL_POSTS);
  }

  async updateSeekerVisibility(userId: string, input: ProfileVisibilityUpdateInput) {
    const profile = await this.profileRepository.findSeekerProfileByUserId(userId);
    if (!profile) {
      throw new NotFoundException({ code: 'PROFILE_NOT_FOUND' });
    }

    if (input.visibility === 'public' && !isEligibleForPublicPortfolio(profile.dob)) {
      throw new ForbiddenException({ code: 'PORTFOLIO_AGE_INELIGIBLE' });
    }

    if (input.handle) {
      const existingByHandle = await this.profileRepository.findSeekerProfileByHandle(input.handle);
      if (existingByHandle && existingByHandle.user_id !== userId) {
        throw new ConflictException({ code: 'HANDLE_TAKEN' });
      }
    }

    const updated = await this.profileRepository.updateSeekerVisibility(userId, input);
    if (!updated) {
      throw new NotFoundException({ code: 'PROFILE_NOT_FOUND' });
    }

    return {
      handle: updated.handle,
      visibility: updated.visibility,
      indexable: updated.indexable,
      availability: updated.availability,
      publicSections: updated.public_sections,
      publishedAt: updated.published_at,
    };
  }

  async listSeekerProjects(userId: string): Promise<(PortfolioItem & { signedCoverUrl?: string; signedMediaUrls?: string[] })[]> {
    const rows = await this.profileRepository.listSeekerProjects(userId);
    return Promise.all(
      rows.map((row) => this.attachAuthorizedMedia(this.mapPortfolioItemRow(row))),
    );
  }

  async createSeekerProject(userId: string, item: PortfolioItem): Promise<PortfolioItem> {
    this.assertOwnedProjectMedia(userId, item);
    const created = await this.profileRepository.createSeekerProject(userId, item);
    if (!created) {
      throw new NotFoundException({ code: 'PROFILE_NOT_FOUND' });
    }
    return this.mapPortfolioItemRow(created);
  }

  async updateSeekerProject(
    userId: string,
    projectId: string,
    item: Omit<PortfolioItem, 'slug'>,
  ): Promise<PortfolioItem> {
    this.assertOwnedProjectMedia(userId, item);
    const updated = await this.profileRepository.updateSeekerProject(userId, projectId, item);
    if (!updated) {
      throw new NotFoundException({ code: 'PROJECT_NOT_FOUND' });
    }
    return this.mapPortfolioItemRow(updated);
  }

  async deleteSeekerProject(userId: string, projectId: string): Promise<{ deleted: true; id: string }> {
    const deleted = await this.profileRepository.deleteSeekerProject(userId, projectId);
    if (!deleted) {
      throw new NotFoundException({ code: 'PROJECT_NOT_FOUND' });
    }
    return { deleted: true, id: projectId };
  }

  async restoreSeekerProject(
    userId: string,
    projectId: string,
  ): Promise<{ restored: true; unfeaturedOnRestore: boolean; project: PortfolioItem }> {
    const result = await this.profileRepository.restoreSeekerProject(userId, projectId);
    if (!result) {
      throw new NotFoundException({ code: 'PROJECT_NOT_FOUND' });
    }
    return {
      restored: true,
      unfeaturedOnRestore: result.unfeaturedOnRestore,
      project: this.mapPortfolioItemRow(result.row),
    };
  }

  private async resolveProjectMediaRef(rawRef: string): Promise<string | undefined> {
    if (isSafeExternalImageUrl(rawRef)) {
      return rawRef.trim();
    }
    if (!this.supabase?.storage?.from) return undefined;
    // Prefer public profile-media URL; fall back to private signed URL for legacy rows.
    const pubBucket = this.supabase.storage.from('profile-media');
    if (typeof pubBucket.getPublicUrl === 'function') {
      const { data: pubData } = pubBucket.getPublicUrl(rawRef);
      if (pubData?.publicUrl) {
        return this.toPublicMediaUrl(pubData.publicUrl);
      }
    }
    try {
      const { data, error } = await this.supabase.storage
        .from('private')
        .createSignedUrl(rawRef, 300);
      if (error || !data?.signedUrl) return undefined;
      return data.signedUrl;
    } catch {
      return undefined;
    }
  }

  private async attachAuthorizedMedia(
    item: PortfolioItem,
  ): Promise<PortfolioItem & { signedCoverUrl?: string; signedMediaUrls?: string[] }> {
    const signedCoverUrl = item.coverPath
      ? await this.resolveProjectMediaRef(item.coverPath)
      : undefined;
    const signedMediaUrls =
      item.mediaUrls.length > 0
        ? (await Promise.all(item.mediaUrls.map((p) => this.resolveProjectMediaRef(p)))).filter(
            (u): u is string => Boolean(u),
          )
        : undefined;
    return {
      ...item,
      ...(signedCoverUrl ? { signedCoverUrl } : {}),
      ...(signedMediaUrls && signedMediaUrls.length > 0 ? { signedMediaUrls } : {}),
    };
  }

  async resolveProjectViewer(
    ownerUserId?: string | null,
    actor?: { id: string; role: string; status?: string } | null,
  ): Promise<ProjectViewerContext> {
    if (!actor?.id) return { kind: 'public' };
    if (ownerUserId && actor.id === ownerUserId) return { kind: 'owner' };
    if (actor.role === 'employer' && actor.status === 'active') {
      const businessProfile = await this.profileRepository.findBusinessProfileByUserId(actor.id);
      if (businessProfile) {
        return { kind: 'employer_with_profile' };
      }
    }
    return { kind: 'public' };
  }

  async getPublicProjectBySlug(
    handle: string,
    slug: string,
    actor?: { id: string; role: string; status?: string } | null,
  ): Promise<PortfolioItem & { signedCoverUrl?: string; signedMediaUrls?: string[] }> {
    const source = await this.profileRepository.getPublicPortfolioByHandle(handle);
    if (!source) {
      throw new NotFoundException({ code: 'PROJECT_NOT_FOUND' });
    }
    const viewer = await this.resolveProjectViewer(source.user_id, actor);
    const parsedSections = publicSectionsSchema.safeParse(source.public_sections);
    const publicSections = parsedSections.success
      ? parsedSections.data
      : publicSectionsSchema.parse({});
    const projectsEnabled = Boolean(publicSections.projects);

    const normalizedSlug = slug.trim().toLowerCase();
    const row = source.portfolio_items.find(
      (item) => (item.slug ?? '').trim().toLowerCase() === normalizedSlug,
    );
    if (
      !row ||
      !canViewSeekerProject(
        viewer,
        { visibility: 'public', projectsSectionEnabled: projectsEnabled },
        { visibility: row.visibility ?? 'only_me', deletedAt: row.deleted_at },
      )
    ) {
      throw new NotFoundException({ code: 'PROJECT_NOT_FOUND' });
    }

    const mapped = this.sanitizeProjectForVisitor(this.mapPortfolioItemRow(row));
    return this.attachAuthorizedMedia(mapped);
  }

  async previewSeekerProjects(
    userId: string,
    audience: 'employer' | 'public',
  ): Promise<(PortfolioItem & { signedCoverUrl?: string; signedMediaUrls?: string[] })[]> {
    const profile = await this.profileRepository.findSeekerProfileByUserId(userId);
    if (!profile) {
      throw new NotFoundException({ code: 'PROFILE_NOT_FOUND' });
    }
    const profileVisibility = profile as typeof profile & {
      public_sections?: unknown;
      visibility?: 'private' | 'public';
    };
    const parsedSections = publicSectionsSchema.safeParse(profileVisibility.public_sections);
    const publicSections = parsedSections.success
      ? parsedSections.data
      : publicSectionsSchema.parse({});
    const projectsEnabled = Boolean(publicSections.projects);
    const viewer: ProjectViewerContext =
      audience === 'employer' ? { kind: 'employer_with_profile' } : { kind: 'public' };
    const rows = await this.profileRepository.listSeekerProjects(userId);
    const filtered = rows
      .filter((row) =>
        canViewSeekerProject(
          viewer,
          {
            visibility: profileVisibility.visibility ?? 'private',
            projectsSectionEnabled: projectsEnabled,
          },
          { visibility: row.visibility ?? 'only_me', deletedAt: row.deleted_at },
        ),
      )
      .map((row) => this.sanitizeProjectForVisitor(this.mapPortfolioItemRow(row)));
    return Promise.all(filtered.map((item) => this.attachAuthorizedMedia(item)));
  }

  async listSeekerSocialPosts(userId: string): Promise<{
    items: SocialPostItem[];
    used: number;
    freeLimit: number;
    allowedLimit: number;
    maxLimit: number;
  }> {
    const [rows, allowedLimit] = await Promise.all([
      this.profileRepository.listSeekerSocialPosts(userId),
      this.getSocialEmbedAllowedLimit(userId),
    ]);
    const items = rows.map((row) => this.mapSocialPostRow(row));
    return {
      items,
      used: items.length,
      freeLimit: FREE_SOCIAL_POST_LIMIT,
      allowedLimit,
      maxLimit: MAX_SOCIAL_POSTS,
    };
  }

  async createSeekerSocialPost(userId: string, post: SocialPostItem): Promise<SocialPostItem> {
    const existing = await this.profileRepository.listSeekerSocialPosts(userId);
    const currentCount = existing.length;

    if (currentCount >= MAX_SOCIAL_POSTS) {
      throw new BadRequestException({ code: 'SOCIAL_EMBED_MAX_REACHED' });
    }

    const allowedLimit = await this.getSocialEmbedAllowedLimit(userId);
    if (currentCount >= allowedLimit) {
      throw new HttpException(
        { code: 'SOCIAL_EMBED_PAYMENT_REQUIRED' },
        HttpStatus.PAYMENT_REQUIRED,
      );
    }

    const created = await this.profileRepository.createSeekerSocialPost(userId, post);
    if (!created) {
      throw new NotFoundException({ code: 'PROFILE_NOT_FOUND' });
    }
    return this.mapSocialPostRow(created);
  }

  async deleteSeekerSocialPost(userId: string, postId: string): Promise<{ deleted: true; id: string }> {
    const deleted = await this.profileRepository.deleteSeekerSocialPost(userId, postId);
    if (!deleted) {
      throw new NotFoundException({ code: 'SOCIAL_POST_NOT_FOUND' });
    }
    return { deleted: true, id: postId };
  }

  async getPublicPortfolioByHandle(
    handle: string,
    viewer: ProjectViewerContext = { kind: 'public' },
  ): Promise<PublicSeekerPortfolio> {
    const source = await this.profileRepository.getPublicPortfolioByHandle(handle);
    if (!source) {
      throw new NotFoundException({ code: 'PORTFOLIO_NOT_FOUND' });
    }

    const parsedSections = publicSectionsSchema.safeParse(source.public_sections);
    const publicSections = parsedSections.success
      ? parsedSections.data
      : publicSectionsSchema.parse({});

    const safeSocialLinksRaw = socialLinksSchema.safeParse(source.social_links ?? undefined);
    const safeSocialLinks =
      publicSections.social && safeSocialLinksRaw.success
        ? Object.fromEntries(
            Object.entries(safeSocialLinksRaw.data).filter(
              ([, val]) => typeof val === 'string' && isSafePublicUrl(val),
            ),
          )
        : undefined;

    const experiences = publicSections.experience
      ? this.parseJsonArray(source.experiences, seekerExperienceSchema).map((exp) => ({
          ...exp,
          description: exp.description ? scrubPublicText(exp.description) : undefined,
        }))
      : [];

    const educations = publicSections.education
      ? this.parseJsonArray(source.educations, seekerEducationSchema).map((edu) => ({
          ...edu,
          description: edu.description ? scrubPublicText(edu.description) : undefined,
        }))
      : [];

    const certifications = publicSections.certifications
      ? this.parseJsonArray(source.certifications, seekerCertificationSchema).map((cert) => ({
          ...cert,
          description: cert.description ? scrubPublicText(cert.description) : undefined,
        }))
      : [];

    const projectsEnabled = Boolean(publicSections.projects);
    const portfolioItems = source.portfolio_items
      .filter((item) =>
        canViewSeekerProject(
          viewer,
          { visibility: 'public', projectsSectionEnabled: projectsEnabled },
          { visibility: item.visibility ?? 'only_me', deletedAt: item.deleted_at },
        ),
      )
      .map((item) => this.sanitizeProjectForVisitor(this.mapPortfolioItemRow(item)));

    const socialPosts = publicSections.social
      ? source.social_posts.map((post) => {
          const parsed = this.mapSocialPostRow(post);
          return {
            ...parsed,
            title: parsed.title ? scrubPublicText(parsed.title) : undefined,
          };
        })
      : [];

    const employmentType = seekerEmploymentTypeSchema.safeParse(source.employment_type ?? undefined);
    const workMode = workModeSchema.safeParse(source.work_mode ?? undefined);
    const noticePeriod = noticePeriodSchema.safeParse(source.notice_period ?? undefined);

    return publicSeekerPortfolioSchema.parse({
      handle: source.handle,
      fullName: source.full_name,
      photoUrl: source.photo_url && isSafePublicUrl(source.photo_url) ? source.photo_url : undefined,
      coverUrl: source.cover_url && isSafePublicUrl(source.cover_url) ? source.cover_url : undefined,
      headline: source.headline ? scrubPublicText(source.headline) : undefined,
      employmentType: employmentType.success ? employmentType.data : undefined,
      workMode: workMode.success ? workMode.data : undefined,
      noticePeriod: noticePeriod.success ? noticePeriod.data : undefined,
      socialLinks: safeSocialLinks,
      socialPosts,
      city: source.city || '',
      state: source.state || undefined,
      availability: source.availability,
      indexable: source.indexable,
      bio: source.bio ? scrubPublicText(source.bio) : undefined,
      skills: publicSections.skills
        ? (source.skills ?? []).map((skill) => scrubPublicText(skill))
        : [],
      experiences,
      educations,
      certifications,
      portfolioItems,
      institutionBadge:
        publicSections.institutionBadge && source.institution_name
          ? scrubPublicText(source.institution_name)
          : undefined,
      isSystemVerified: Boolean(source.is_verified),
      publicSections,
    });
  }
}
