import { z } from 'zod';

export const resumeTemplateSchema = z.enum(['classic', 'modern', 'minimal']);
export type ResumeTemplate = z.infer<typeof resumeTemplateSchema>;

export const PRO_RESUME_TEMPLATES: readonly ResumeTemplate[] = ['modern', 'minimal'];

export const resumeAccentSchema = z.enum(['terracotta', 'navy', 'emerald', 'slate', 'plum']);
export type ResumeAccent = z.infer<typeof resumeAccentSchema>;

export const RESUME_ACCENT_HEX: Record<ResumeAccent, string> = {
  terracotta: '#C2410C',
  navy: '#1E3A8A',
  emerald: '#047857',
  slate: '#334155',
  plum: '#6D28D9',
};

export const RESUME_CHAR_LIMITS = {
  summary: 450,
  experienceDescription: 300,
  projectDescription: 300,
  educationDescription: 220,
  certificationDescription: 220,
} as const;

export const generateResumeSchema = z.object({
  template: resumeTemplateSchema.default('classic'),
  seekerId: z.string().min(1, 'Seeker ID is required'),
  customSummary: z.string().optional(),
});
export type GenerateResumeInput = z.infer<typeof generateResumeSchema>;

export const RESUME_MAX_PROJECTS = 3;

export const RESUME_SECTION_ORDER = [
  'summary',
  'skills',
  'experience',
  'projects',
  'education',
  'certifications',
  'languages',
] as const;

export const resumeSectionKeySchema = z.enum(RESUME_SECTION_ORDER);
export type ResumeSectionKey = z.infer<typeof resumeSectionKeySchema>;

export const resumeLocaleSchema = z.enum(['en', 'hi']);
export type ResumeLocale = z.infer<typeof resumeLocaleSchema>;

export const resumeTierSchema = z.enum(['free', 'pro']);
export type ResumeTier = z.infer<typeof resumeTierSchema>;

export const resumeEntitlementStatusSchema = z.enum([
  'none',
  'pending',
  'active',
  'failed',
  'refunded',
]);
export type ResumeEntitlementStatus = z.infer<typeof resumeEntitlementStatusSchema>;

function parseCommaList(raw: unknown): string[] | undefined {
  if (raw === undefined || raw === null || raw === '') return undefined;
  if (Array.isArray(raw)) {
    const items = raw
      .flatMap((v) => (typeof v === 'string' ? v.split(',') : []))
      .map((s) => s.trim())
      .filter(Boolean);
    return Array.from(new Set(items));
  }
  if (typeof raw === 'string') {
    const items = raw
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    return Array.from(new Set(items));
  }
  return undefined;
}

const optionalBooleanParamSchema = z
  .union([z.boolean(), z.enum(['true', 'false', '1', '0'])])
  .optional()
  .transform((val) => {
    if (val === undefined) return undefined;
    if (typeof val === 'boolean') return val;
    return val === 'true' || val === '1';
  });

export const resumeSelectionQuerySchema = z
  .object({
    sections: z.preprocess((val) => parseCommaList(val), z.array(resumeSectionKeySchema).optional()),
    projectIds: z.preprocess((val) => {
      const list = parseCommaList(val);
      return list ? list.slice(0, RESUME_MAX_PROJECTS) : undefined;
    }, z.array(z.string().trim().min(1).max(128)).max(RESUME_MAX_PROJECTS).optional()),
    includeContact: optionalBooleanParamSchema,
    includePhone: optionalBooleanParamSchema,
    includeEmail: optionalBooleanParamSchema,
    lang: z.preprocess((val) => (val === 'hi' || val === 'en' ? val : 'en'), resumeLocaleSchema).default('en'),
    template: z
      .preprocess(
        (val) => (val === 'classic' || val === 'modern' || val === 'minimal' ? val : 'classic'),
        resumeTemplateSchema,
      )
      .default('classic'),
    accent: z
      .preprocess(
        (val) =>
          val === 'terracotta' || val === 'navy' || val === 'emerald' || val === 'slate' || val === 'plum'
            ? val
            : 'terracotta',
        resumeAccentSchema,
      )
      .default('terracotta'),
  })
  .transform((val) => ({
    sections: val.sections,
    projectIds: val.projectIds,
    includePhone: val.includePhone ?? val.includeContact ?? false,
    includeEmail: val.includeEmail ?? val.includeContact ?? false,
    lang: val.lang,
    template: val.template,
    accent: val.accent,
  }));

export type ResumeSelectionQuery = z.infer<typeof resumeSelectionQuerySchema>;

export const resumeSocialLinkSchema = z.object({
  platform: z.string(),
  url: z.string(),
});
export type ResumeSocialLink = z.infer<typeof resumeSocialLinkSchema>;

export const resumeExperienceSchema = z.object({
  role: z.string(),
  company: z.string(),
  location: z.string().optional(),
  startDate: z.string().optional(),
  endDate: z.string().optional(),
  isCurrent: z.boolean().optional(),
  description: z.string().optional(),
});
export type ResumeExperience = z.infer<typeof resumeExperienceSchema>;

export const resumeProjectSchema = z.object({
  title: z.string(),
  description: z.string().optional(),
  externalUrl: z.string().optional(),
  skills: z.array(z.string()).default([]),
  period: z.string().optional(),
});
export type ResumeProject = z.infer<typeof resumeProjectSchema>;

export const resumeEducationSchema = z.object({
  qualification: z.string(),
  institution: z.string(),
  passingYear: z.string().optional(),
  description: z.string().optional(),
});
export type ResumeEducation = z.infer<typeof resumeEducationSchema>;

export const resumeCertificationSchema = z.object({
  title: z.string(),
  issuer: z.string(),
  issueYear: z.string().optional(),
  description: z.string().optional(),
});
export type ResumeCertification = z.infer<typeof resumeCertificationSchema>;

export const resumeAvailableProjectSchema = z.object({
  id: z.string().min(1),
  title: z.string(),
  isFeatured: z.boolean().default(false),
});
export type ResumeAvailableProject = z.infer<typeof resumeAvailableProjectSchema>;

export const resumeContactSchema = z.object({
  phone: z.string().optional(),
  email: z.string().optional(),
});
export type ResumeContact = z.infer<typeof resumeContactSchema>;

export const resumeEntitlementSchema = z.object({
  tier: resumeTierSchema.default('free'),
  status: resumeEntitlementStatusSchema.default('none'),
  pricePaise: z.number().int().nonnegative().default(9900),
  currency: z.literal('INR').default('INR'),
  orderId: z.string().optional(),
});
export type ResumeEntitlement = z.infer<typeof resumeEntitlementSchema>;

export const resumeStyleSchema = z.object({
  template: resumeTemplateSchema.default('classic'),
  accent: resumeAccentSchema.default('terracotta'),
  showWatermark: z.boolean().default(true),
  showFooterBranding: z.boolean().default(true),
});
export type ResumeStyle = z.infer<typeof resumeStyleSchema>;

/**
 * Strict allow-listed owner-only Digital CV DTO.
 * Shared by both the preview UI and the server-generated A4 PDF.
 * Contains zero internal profile/entry IDs and zero Aadhaar/APAAR fields.
 * Phone/email are included strictly when selected by the owner (includePhone / includeEmail).
 */
export const resumePayloadSchema = z.object({
  brand: z.literal('JobsClick').default('JobsClick'),
  locale: resumeLocaleSchema.default('en'),
  fullName: z.string(),
  headline: z.string().optional(),
  photoUrl: z.string().optional(),
  city: z.string().optional(),
  state: z.string().optional(),
  experienceYears: z.number().nonnegative().optional(),
  isVerified: z.boolean().default(false),
  publicHandle: z.string().optional(),
  publicProfileUrl: z.string().optional(),
  socialLinks: z.array(resumeSocialLinkSchema).default([]),
  contact: resumeContactSchema.optional(),
  includePhone: z.boolean().default(false),
  includeEmail: z.boolean().default(false),
  entitlement: resumeEntitlementSchema.default({
    tier: 'free',
    status: 'none',
    pricePaise: 9900,
    currency: 'INR',
  }),
  style: resumeStyleSchema.default({
    template: 'classic',
    accent: 'terracotta',
    showWatermark: true,
    showFooterBranding: true,
  }),
  selectedSections: z.array(resumeSectionKeySchema),
  summary: z.string().optional(),
  skills: z.array(z.string()).default([]),
  experience: z.array(resumeExperienceSchema).default([]),
  projects: z.array(resumeProjectSchema).max(RESUME_MAX_PROJECTS).default([]),
  education: z.array(resumeEducationSchema).default([]),
  certifications: z.array(resumeCertificationSchema).default([]),
  languages: z.array(z.string()).default([]),
  selectedProjectIds: z.array(z.string()).max(RESUME_MAX_PROJECTS).default([]),
  availableProjects: z.array(resumeAvailableProjectSchema).default([]),
  warnings: z.array(z.string()).default([]),
  updatedAt: z.number(),
});

export type ResumePayload = z.infer<typeof resumePayloadSchema>;

/**
 * Strips raw Markdown syntax into clean plain text suitable for vector PDF rendering.
 */
export function stripMarkdownForResume(raw: string | undefined): string {
  if (!raw) return '';
  return raw
    .replace(/\r\n/g, '\n')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g, '$1 ($2)')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/__([^_]+)__/g, '$1')
    .replace(/\*([^*\n]+)\*/g, '$1')
    .replace(/_([^_\n]+)_/g, '$1')
    .replace(/^\s*[-*]\s+/gm, '• ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

const MONTHS_EN = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'] as const;
const MONTHS_HI = ['जन', 'फर', 'मार्च', 'अप्रै', 'मई', 'जून', 'जुला', 'अग', 'सित', 'अक्टू', 'नव', 'दिस'] as const;

/**
 * Normalizes date strings ("2025-01", "2025-01-15", "01/2025", "Jan 2025") to "Jan 2025" (or HI equivalent).
 * Bare 4-digit years ("2025") remain "2025".
 */
export function formatResumeDate(raw: string | undefined, locale: ResumeLocale = 'en'): string | undefined {
  if (!raw) return undefined;
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  const months = locale === 'hi' ? MONTHS_HI : MONTHS_EN;

  // YYYY-MM or YYYY-MM-DD
  const isoMatch = /^(\d{4})-(\d{1,2})(?:-\d{1,2})?$/.exec(trimmed);
  if (isoMatch) {
    const year = isoMatch[1];
    const m = Number(isoMatch[2]);
    if (m >= 1 && m <= 12) return `${months[m - 1]} ${year}`;
    return year;
  }

  // MM/YYYY or MM-YYYY
  const slashMatch = /^(\d{1,2})[/-](\d{4})$/.exec(trimmed);
  if (slashMatch) {
    const m = Number(slashMatch[1]);
    const year = slashMatch[2];
    if (m >= 1 && m <= 12) return `${months[m - 1]} ${year}`;
    return year;
  }

  // Bare YYYY
  if (/^\d{4}$/.test(trimmed)) return trimmed;

  // Month name + YYYY (e.g. "January 2025" or "jan 2025")
  const namedMatch = /^([A-Za-z]{3,9})\s+(\d{4})$/.exec(trimmed);
  if (namedMatch) {
    const prefix = namedMatch[1]!.slice(0, 3).toLowerCase();
    const idx = MONTHS_EN.findIndex((name) => name.toLowerCase() === prefix);
    if (idx >= 0) return `${months[idx]} ${namedMatch[2]}`;
  }

  return trimmed;
}

/**
 * Repairs bare domains by adding https:// and rejects unsafe schemes or legacy /seeker/ links.
 */
export function normalizeSafeExternalUrl(raw: string | undefined): string | undefined {
  if (!raw) return undefined;
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  if (/^(javascript|data|vbscript|file):/i.test(trimmed)) return undefined;
  if (/\/seeker\//i.test(trimmed)) return undefined;
  const candidate = /^https?:\/\//i.test(trimmed)
    ? trimmed
    : /^[a-z0-9.-]+\.[a-z]{2,}(\/.*)?$/i.test(trimmed)
      ? `https://${trimmed}`
      : '';
  if (!candidate) return undefined;
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return undefined;
    return parsed.toString();
  } catch {
    return undefined;
  }
}

/**
 * Enforces server-side Free vs Pro styling. Never trust client-supplied template/accent/watermark.
 */
export function resolveServerResumeStyle(
  tier: ResumeTier,
  requestedTemplate: ResumeTemplate,
  requestedAccent: ResumeAccent,
): ResumeStyle {
  if (tier === 'pro') {
    return {
      template: requestedTemplate,
      accent: requestedAccent,
      showWatermark: false,
      showFooterBranding: false,
    };
  }
  return {
    template: 'classic',
    accent: 'terracotta',
    showWatermark: true,
    showFooterBranding: true,
  };
}
