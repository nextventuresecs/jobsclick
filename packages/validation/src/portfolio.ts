import { z } from 'zod';
import {
  seekerEmploymentTypeSchema,
  noticePeriodSchema,
  seekerExperienceSchema,
  seekerEducationSchema,
  seekerCertificationSchema,
  workModeSchema,
} from './profiles';
import { optionalHttpUrlSchema } from './safe-url';
import { MAX_SOCIAL_POSTS, socialLinksSchema, socialPostSchema } from './social-posts';

export const availabilitySchema = z.enum(['open', 'freelance', 'not_looking']);
export type AvailabilityStatus = z.infer<typeof availabilitySchema>;

export const visibilitySchema = z.enum(['private', 'public']);
export type ProfileVisibility = z.infer<typeof visibilitySchema>;

export const RESERVED_HANDLES = new Set<string>([
  'admin',
  'administrator',
  'api',
  'app',
  'auth',
  'billing',
  'blog',
  'careers',
  'company',
  'companies',
  'dashboard',
  'employer',
  'employers',
  'help',
  'home',
  'institution',
  'institutions',
  'job',
  'jobs',
  'jobsclick',
  'legal',
  'login',
  'logout',
  'messages',
  'notifications',
  'onboarding',
  'privacy',
  'profile',
  'public',
  'register',
  'root',
  'search',
  'seeker',
  'settings',
  'share',
  'signin',
  'signup',
  'static',
  'status',
  'support',
  'terms',
  'verified',
  'workspace',
]);

export const handleSchema = z
  .string()
  .trim()
  .toLowerCase()
  .regex(
    /^[a-z0-9][a-z0-9-]{2,38}[a-z0-9]$/,
    'Handle must be 4–40 lowercase letters, numbers, or hyphens',
  )
  .refine((val) => !val.includes('--'), 'Handle cannot contain consecutive hyphens')
  .refine((val) => !RESERVED_HANDLES.has(val), 'This handle is reserved');

export const MAX_FEATURED_PROJECTS = 3;
export const MAX_PROJECT_MEDIA = 5;

export const projectTypeSchema = z.enum([
  'personal',
  'work',
  'college',
  'freelance',
  'open_source',
]);
export type ProjectType = z.infer<typeof projectTypeSchema>;

export const projectTeamModeSchema = z.enum(['solo', 'team']);
export type ProjectTeamMode = z.infer<typeof projectTeamModeSchema>;

export const projectVisibilitySchema = z.enum(['public', 'employers_only', 'only_me']);
export type ProjectVisibility = z.infer<typeof projectVisibilitySchema>;

export const publicSectionsSchema = z.object({
  showcase: z.boolean().default(true),
  projects: z.boolean().default(true),
  skills: z.boolean().default(true),
  experience: z.boolean().default(true),
  education: z.boolean().default(true),
  certifications: z.boolean().default(true),
  social: z.boolean().default(true),
  institutionBadge: z.boolean().default(false),
});
export type PublicSectionsConfig = z.infer<typeof publicSectionsSchema>;

export const publicSectionsUpdateSchema = z.object({
  showcase: z.boolean().optional(),
  projects: z.boolean().optional(),
  skills: z.boolean().optional(),
  experience: z.boolean().optional(),
  education: z.boolean().optional(),
  certifications: z.boolean().optional(),
  social: z.boolean().optional(),
  institutionBadge: z.boolean().optional(),
});
export type PublicSectionsUpdateInput = z.infer<typeof publicSectionsUpdateSchema>;

const SAFE_PROJECT_FILE_RE = /^[a-zA-Z0-9._-]+$/;

/**
 * Blocks non-http(s) schemes and private/internal/loopback hosts to prevent SSRF or
 * unsafe URL injection when accepting external image URLs.
 */
export function isSafeExternalImageUrl(rawUrl: string | null | undefined): boolean {
  if (!rawUrl || !isSafePublicUrl(rawUrl)) return false;
  try {
    const parsed = new URL(rawUrl.trim());
    const host = parsed.hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host === '::1' ||
      host === '[::1]' ||
      host.endsWith('.local') ||
      host.endsWith('.internal') ||
      /^127\./.test(host) ||
      /^10\./.test(host) ||
      /^192\.168\./.test(host) ||
      /^169\.254\./.test(host) ||
      /^172\.(1[6-9]|2\d|3[01])\./.test(host) ||
      /^0\./.test(host)
    ) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

/**
 * Allows either the caller's own storage path (`seekers/<userId>/projects/<file>`)
 * or a validated safe external http(s) image URL.
 */
export function isAllowedProjectMediaRef(userId: string, rawRef: string): boolean {
  if (typeof rawRef !== 'string') return false;
  const trimmed = rawRef.trim();
  if (!trimmed) return false;
  if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(trimmed)) {
    return isSafeExternalImageUrl(trimmed);
  }
  return isOwnedProjectMediaPath(userId, trimmed);
}

/**
 * Verifies a storage path belongs strictly to the caller's own private project folder:
 * `seekers/<userId>/projects/<filename>` (rejects schemes, traversal, backslashes, other users).
 */
export function isOwnedProjectMediaPath(userId: string, rawPath: string): boolean {
  if (!userId || typeof rawPath !== 'string') return false;
  const trimmed = rawPath.trim();
  if (!trimmed || trimmed.includes('..') || trimmed.includes('\\')) return false;
  if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(trimmed)) return false;
  const prefix = `seekers/${userId.toLowerCase()}/projects/`;
  if (!trimmed.toLowerCase().startsWith(prefix)) return false;
  const fileName = trimmed.slice(prefix.length);
  return Boolean(fileName) && !fileName.includes('/') && SAFE_PROJECT_FILE_RE.test(fileName);
}

/**
 * Builds a stable URL slug from title + short id; falls back to `project-<shortId>` for
 * non-ASCII / Hindi-only titles.
 */
export function buildProjectSlug(title: string, id: string): string {
  const shortId = id.replace(/-/g, '').toLowerCase().slice(0, 6) || 'item';
  const ascii = title
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64)
    .replace(/-+$/g, '');
  return ascii && /[a-z0-9]/.test(ascii) ? `${ascii}-${shortId}` : `project-${shortId}`;
}

export interface ProjectViewerContext {
  readonly kind: 'owner' | 'employer_with_profile' | 'public';
}

export interface ProjectProfileVisibilityContext {
  readonly visibility: ProfileVisibility;
  readonly projectsSectionEnabled: boolean;
}

export interface ProjectItemVisibilityContext {
  readonly visibility: ProjectVisibility;
  readonly deletedAt?: string | null;
}

/**
 * Single centralized access rule for every seeker project read path (owner preview,
 * public portfolio, case study, and media access).
 */
export function canViewSeekerProject(
  viewer: ProjectViewerContext,
  profile: ProjectProfileVisibilityContext,
  item: ProjectItemVisibilityContext,
): boolean {
  if (item.deletedAt) return false;
  if (viewer.kind === 'owner') return true;
  if (profile.visibility !== 'public' || !profile.projectsSectionEnabled) {
    return false;
  }
  if (item.visibility === 'public') return true;
  if (item.visibility === 'employers_only' && viewer.kind === 'employer_with_profile') {
    return true;
  }
  return false;
}

const isoDateOptionalSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must use YYYY-MM-DD')
  .optional();

const portfolioItemBaseSchema = z.object({
  id: z.string().min(1).max(64),
  slug: z.string().min(1).max(120).optional(),
  title: z.string().trim().min(2).max(120),
  summary: z.string().trim().max(120).optional(),
  projectType: projectTypeSchema.default('personal'),
  coverPath: z.string().max(500).optional(),
  problem: z.string().max(1000).optional(),
  contribution: z.string().max(1500).optional(),
  outcome: z.string().max(500).optional(),
  role: z.string().trim().max(100).optional(),
  teamMode: projectTeamModeSchema.optional(),
  description: z.string().max(1500).optional(),
  mediaUrls: z.array(z.string().max(500)).max(MAX_PROJECT_MEDIA).default([]),
  externalUrl: optionalHttpUrlSchema,
  liveUrl: optionalHttpUrlSchema,
  repoUrl: optionalHttpUrlSchema,
  videoUrl: optionalHttpUrlSchema,
  startDate: isoDateOptionalSchema,
  endDate: isoDateOptionalSchema,
  isOngoing: z.boolean().default(false),
  skills: z.array(z.string().trim().min(1).max(60)).max(12).default([]),
  completedMonth: z.number().int().min(1).max(12).optional(),
  completedYear: z.number().int().min(1990).max(2100).optional(),
  clientName: z.string().trim().max(120).optional(),
  clientDisplayConfirmed: z.boolean().default(false),
  visibility: projectVisibilitySchema.default('only_me'),
  isFeatured: z.boolean().default(false),
  sortOrder: z.number().int().min(0).default(0),
});

function validatePortfolioItemRefinements<T extends z.infer<typeof portfolioItemBaseSchema>>(
  item: T,
  ctx: z.RefinementCtx,
): void {
  if (item.clientName && item.clientName.length > 0 && !item.clientDisplayConfirmed) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: 'Confirm permission before displaying a client name publicly',
      path: ['clientDisplayConfirmed'],
    });
  }
  if (item.isOngoing && item.endDate) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: 'Ongoing projects cannot have an end date',
      path: ['endDate'],
    });
  }
  if (!item.isOngoing && item.startDate && item.endDate && item.endDate < item.startDate) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: 'End date cannot be before start date',
      path: ['endDate'],
    });
  }
}

export const portfolioItemSchema = portfolioItemBaseSchema.superRefine(
  validatePortfolioItemRefinements,
);
export type PortfolioItem = z.infer<typeof portfolioItemSchema>;

export const createFeaturedProjectSchema = portfolioItemBaseSchema
  .extend({
    summary: z.string().trim().min(1).max(120),
    projectType: projectTypeSchema,
  })
  .superRefine(validatePortfolioItemRefinements);

export const updateFeaturedProjectSchema = portfolioItemBaseSchema
  .omit({ slug: true })
  .superRefine(validatePortfolioItemRefinements);

export const profileVisibilityUpdateSchema = z.object({
  handle: handleSchema.optional(),
  visibility: visibilitySchema,
  indexable: z.boolean().default(false),
  availability: availabilitySchema.default('open'),
  publicSections: publicSectionsUpdateSchema.optional(),
});
export type ProfileVisibilityUpdateInput = z.infer<typeof profileVisibilityUpdateSchema>;

/**
 * Under-18 or unknown DOB check:
 * Public portfolio is disabled until age >= 18 is verified or legal clears the rule.
 */
export function isEligibleForPublicPortfolio(
  dob: string | null | undefined,
  referenceDate: Date = new Date(),
): boolean {
  if (!dob || !/^\d{4}-\d{2}-\d{2}$/.test(dob.trim())) {
    return false;
  }
  const [y, m, d] = dob.trim().split('-').map(Number);
  if (!y || !m || !d) return false;
  const birth = new Date(Date.UTC(y, m - 1, d));
  if (
    Number.isNaN(birth.getTime()) ||
    birth.getUTCFullYear() !== y ||
    birth.getUTCMonth() !== m - 1 ||
    birth.getUTCDate() !== d
  ) {
    return false;
  }
  let age = referenceDate.getUTCFullYear() - y;
  const monthDiff = referenceDate.getUTCMonth() - (m - 1);
  if (monthDiff < 0 || (monthDiff === 0 && referenceDate.getUTCDate() < d)) {
    age -= 1;
  }
  return age >= 18;
}

const EMAIL_PATTERN = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g;
const PHONE_PATTERN = /(?:\+?\d[\d\s\-()]{8,}\d)/g;
const BLOCKED_SCHEME_PATTERN = /\b(?:tel:|mailto:|https?:\/\/(?:www\.)?wa\.me\/|wa\.me\/)\S*/gi;

/**
 * Scrubs emails, phone numbers, tel:, mailto:, and wa.me links from public text.
 */
export function scrubPublicText(input: string): string {
  return input
    .replace(BLOCKED_SCHEME_PATTERN, '[link removed]')
    .replace(EMAIL_PATTERN, '[hidden]')
    .replace(PHONE_PATTERN, '[hidden]');
}

/**
 * Blocks tel:, mailto:, wa.me, javascript:, and non-https/http URLs on public surfaces.
 */
export function isSafePublicUrl(rawUrl: string | null | undefined): boolean {
  if (!rawUrl) return false;
  const trimmed = rawUrl.trim();
  if (!trimmed) return false;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return false;
    }
    const host = parsed.hostname.toLowerCase();
    if (host === 'wa.me' || host.endsWith('.wa.me') || host === 'api.whatsapp.com') {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

/**
 * Strict server-side allow-list DTO for public /p/{handle} portfolio responses.
 * Hard Invariants #1 & #3:
 * NEVER includes phone, email, DOB, gender, Aadhaar, APAAR ID, PIN code, or street address.
 */
export const publicSeekerPortfolioSchema = z.object({
  handle: z.string(),
  fullName: z.string(),
  photoUrl: z.string().optional(),
  coverUrl: z.string().optional(),
  headline: z.string().optional(),
  employmentType: seekerEmploymentTypeSchema.optional(),
  workMode: workModeSchema.optional(),
  noticePeriod: noticePeriodSchema.optional(),
  socialLinks: socialLinksSchema.optional(),
  socialPosts: z.array(socialPostSchema).max(MAX_SOCIAL_POSTS).default([]),
  city: z.string(),
  state: z.string().optional(),
  availability: availabilitySchema,
  indexable: z.boolean(),
  bio: z.string().optional(),
  skills: z.array(z.string()).default([]),
  experiences: z.array(seekerExperienceSchema).default([]),
  educations: z.array(seekerEducationSchema).default([]),
  certifications: z.array(seekerCertificationSchema).default([]),
  portfolioItems: z.array(portfolioItemSchema).default([]),
  institutionBadge: z.string().optional(),
  isSystemVerified: z.boolean().default(false),
  publicSections: publicSectionsSchema,
});
export type PublicSeekerPortfolio = z.infer<typeof publicSeekerPortfolioSchema>;
