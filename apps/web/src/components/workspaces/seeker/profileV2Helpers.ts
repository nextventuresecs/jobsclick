import type { JobCategory } from '@indian-job-portal/validation';
import type { SeekerProfileData } from '../../../data/sampleWorkspaces';

export type AvailabilityStatus = 'open' | 'freelance' | 'not_looking';
export type CollarVariant = 'blue' | 'white' | 'grey' | 'freelance';
export type ProfilePreviewAudience = 'employer' | 'public';

export type EditableProfileSection =
  | 'hero'
  | 'about'
  | 'projects'
  | 'skills'
  | 'experience'
  | 'education'
  | 'certifications'
  | 'interests'
  | 'locations'
  | 'preferences'
  | 'privacy'
  | 'social';

export type NextBestStepKey =
  | 'add-photo'
  | 'add-skill'
  | 'add-experience'
  | 'add-cert'
  | 'add-bio'
  | 'complete';

export interface NextBestStep {
  readonly key: NextBestStepKey;
  readonly section: EditableProfileSection;
}

const BLUE_COLLAR_CATEGORIES = new Set<JobCategory>([
  'blue',
  'manufacturing',
  'logistics_supply',
]);

const WHITE_COLLAR_CATEGORIES = new Set<JobCategory>([
  'white',
  'technology',
  'creative_services',
]);

export function getCollarVariant(
  categories: readonly JobCategory[],
  availability: AvailabilityStatus = 'open',
): CollarVariant {
  if (availability === 'freelance') return 'freelance';
  const primary = categories[0];
  if (!primary) return 'blue';
  if (primary === 'open') return 'freelance';
  if (BLUE_COLLAR_CATEGORIES.has(primary)) return 'blue';
  if (WHITE_COLLAR_CATEGORIES.has(primary)) return 'white';
  return 'grey';
}

export function getNextBestStep(profile: SeekerProfileData): NextBestStep {
  if (!profile.avatar) return { key: 'add-photo', section: 'hero' };
  if (profile.skills.length === 0) return { key: 'add-skill', section: 'skills' };
  if ((profile.experiences?.length ?? 0) === 0 && !profile.currentRole?.trim()) {
    return { key: 'add-experience', section: 'experience' };
  }
  if ((profile.certifications?.length ?? 0) === 0) {
    return { key: 'add-cert', section: 'certifications' };
  }
  if (!profile.bio?.trim()) return { key: 'add-bio', section: 'about' };
  return { key: 'complete', section: 'hero' };
}

export function computeStrengthV2(profile: SeekerProfileData): number {
  let score = 0;
  if (profile.name?.trim().length >= 2) score += 20;
  if (profile.city?.trim().length >= 2) score += 15;
  if (profile.skills.length > 0) score += 20;
  if (profile.avatar) score += 15;
  if ((profile.experiences?.length ?? 0) > 0 || profile.currentRole?.trim()) score += 10;
  if ((profile.certifications?.length ?? 0) > 0) score += 10;
  if (profile.bio?.trim().length >= 10) score += 10;
  return Math.min(100, score);
}

/**
 * Matches each skill to proof entries (certifications / experiences)
 * whose title, role, or description mentions that skill.
 */
export function findSkillProofCount(
  skill: string,
  profile: SeekerProfileData,
): number {
  const needle = skill.trim().toLowerCase();
  if (!needle) return 0;
  let count = 0;
  for (const exp of profile.experiences ?? []) {
    const haystack = `${exp.role} ${exp.company} ${exp.description ?? ''}`.toLowerCase();
    if (haystack.includes(needle)) count += 1;
  }
  for (const cert of profile.certifications ?? []) {
    const haystack = `${cert.title} ${cert.issuer} ${cert.description ?? ''}`.toLowerCase();
    if (haystack.includes(needle)) count += 1;
  }
  return count;
}

export function getLocalDraftStorageKey(userId: string, section: EditableProfileSection): string {
  return `jobsclick:profile-draft:v2:${userId}:${section}`;
}

export function readLocalDraft<T>(key: string): { data: T; savedAt: number } | null {
  try {
    if (typeof window === 'undefined') return null;
    const raw = window.localStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { data?: T; savedAt?: number };
    if (!parsed || typeof parsed.savedAt !== 'number' || !('data' in parsed)) return null;
    return { data: parsed.data as T, savedAt: parsed.savedAt };
  } catch {
    return null;
  }
}

export function writeLocalDraft<T>(key: string, data: T): number {
  const savedAt = Date.now();
  try {
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(key, JSON.stringify({ data, savedAt }));
    }
  } catch {
    // Ignore quota / private-mode storage errors
  }
  return savedAt;
}

export function clearLocalDraft(key: string): void {
  try {
    if (typeof window !== 'undefined') {
      window.localStorage.removeItem(key);
    }
  } catch {
    // Ignore
  }
}
