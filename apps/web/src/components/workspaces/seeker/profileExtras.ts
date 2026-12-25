import { safeHttpUrl } from '../../../lib/safe-url';

export type EmploymentTypeValue =
  | ''
  | 'full_time'
  | 'part_time'
  | 'contract'
  | 'internship'
  | 'freelance'
  | 'apprenticeship';

export type WorkModeValue = '' | 'onsite' | 'hybrid' | 'remote';

export type NoticePeriodValue =
  | ''
  | 'immediate'
  | '15_days'
  | '30_days'
  | '60_days'
  | 'serving';

export interface SeekerProfileExtras {
  headline: string;
  employmentType: EmploymentTypeValue;
  workMode: WorkModeValue;
  noticePeriod: NoticePeriodValue;
  openToWork: boolean;
  linkedinUrl: string;
  githubUrl: string;
  portfolioUrl: string;
  twitterUrl: string;
  instagramUrl: string;
}

export const EMPTY_PROFILE_EXTRAS: SeekerProfileExtras = {
  headline: '',
  employmentType: '',
  workMode: '',
  noticePeriod: '',
  openToWork: true,
  linkedinUrl: '',
  githubUrl: '',
  portfolioUrl: '',
  twitterUrl: '',
  instagramUrl: '',
};

export function getProfileExtrasStorageKey(userId: string): string {
  return `jobsclick:profile-extras:v1:${userId || 'anon'}`;
}

export function normalizeSocialUrl(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  const withScheme = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  return safeHttpUrl(withScheme) ?? '';
}

export function sanitizeProfileExtras(extras: Partial<SeekerProfileExtras>): SeekerProfileExtras {
  return {
    headline: typeof extras.headline === 'string' ? extras.headline.trim().slice(0, 140) : '',
    employmentType: extras.employmentType ?? '',
    workMode: extras.workMode ?? '',
    noticePeriod: extras.noticePeriod ?? '',
    openToWork: typeof extras.openToWork === 'boolean' ? extras.openToWork : true,
    linkedinUrl: normalizeSocialUrl(extras.linkedinUrl ?? ''),
    githubUrl: normalizeSocialUrl(extras.githubUrl ?? ''),
    portfolioUrl: normalizeSocialUrl(extras.portfolioUrl ?? ''),
    twitterUrl: normalizeSocialUrl(extras.twitterUrl ?? ''),
    instagramUrl: normalizeSocialUrl(extras.instagramUrl ?? ''),
  };
}

export function readProfileExtras(userId: string): SeekerProfileExtras {
  try {
    if (typeof window === 'undefined' || !userId) return EMPTY_PROFILE_EXTRAS;
    const raw = window.localStorage.getItem(getProfileExtrasStorageKey(userId));
    if (!raw) return EMPTY_PROFILE_EXTRAS;
    const parsed = JSON.parse(raw) as Partial<SeekerProfileExtras>;
    return sanitizeProfileExtras(parsed);
  } catch {
    return EMPTY_PROFILE_EXTRAS;
  }
}

export function writeProfileExtras(userId: string, extras: SeekerProfileExtras): SeekerProfileExtras {
  const clean = sanitizeProfileExtras(extras);
  try {
    if (typeof window !== 'undefined' && userId) {
      window.localStorage.setItem(getProfileExtrasStorageKey(userId), JSON.stringify(clean));
    }
  } catch {
    // Ignore storage quota or private-mode errors
  }
  return clean;
}

export function hasAnySocialLink(extras: SeekerProfileExtras): boolean {
  return Boolean(
    extras.linkedinUrl ||
      extras.githubUrl ||
      extras.portfolioUrl ||
      extras.twitterUrl ||
      extras.instagramUrl,
  );
}
