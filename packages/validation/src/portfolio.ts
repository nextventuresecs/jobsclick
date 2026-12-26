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

export const publicSectionsSchema = z.object({
  showcase: z.boolean().default(true),
  skills: z.boolean().default(true),
  experience: z.boolean().default(true),
  education: z.boolean().default(true),
  certifications: z.boolean().default(true),
  social: z.boolean().default(true),
  institutionBadge: z.boolean().default(false),
});
export type PublicSectionsConfig = z.infer<typeof publicSectionsSchema>;

export const portfolioItemSchema = z
  .object({
    id: z.string().min(1).max(64),
    title: z.string().trim().min(2).max(120),
    description: z.string().max(1500).optional(),
    mediaUrls: z.array(z.string().url()).max(6).default([]),
    externalUrl: optionalHttpUrlSchema,
    skills: z.array(z.string().trim().min(1).max(60)).max(12).default([]),
    completedMonth: z.number().int().min(1).max(12).optional(),
    completedYear: z.number().int().min(1990).max(2100).optional(),
    clientName: z.string().trim().max(120).optional(),
    clientDisplayConfirmed: z.boolean().default(false),
    isFeatured: z.boolean().default(false),
    sortOrder: z.number().int().min(0).default(0),
  })
  .refine(
    (item) => !item.clientName || item.clientName.length === 0 || item.clientDisplayConfirmed,
    {
      message: 'Confirm permission before displaying a client name publicly',
      path: ['clientDisplayConfirmed'],
    },
  );
export type PortfolioItem = z.infer<typeof portfolioItemSchema>;

export const profileVisibilityUpdateSchema = z.object({
  handle: handleSchema.optional(),
  visibility: visibilitySchema,
  indexable: z.boolean().default(false),
  availability: availabilitySchema.default('open'),
  publicSections: publicSectionsSchema.default({
    showcase: true,
    skills: true,
    experience: true,
    education: true,
    certifications: true,
    social: true,
    institutionBadge: false,
  }),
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
