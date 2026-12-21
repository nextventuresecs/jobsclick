import type { JobItem } from '../../../data/sampleJobs';
import type { ApplicationData, SeekerProfileData } from '../../../data/sampleWorkspaces';
import { mapApiJobToJobItem, type ApiJobPayload } from '../../../lib/job-mapper';

export type JobFeedFilter = 'for-you' | 'latest' | 'nearby';

export type SavedJobEntry =
  | { readonly status: 'loading' }
  | { readonly status: 'loaded'; readonly job: JobItem }
  | { readonly status: 'unavailable' }
  | { readonly status: 'error' };

export type PublicJobLookupResult =
  | { readonly status: 'found'; readonly job: JobItem }
  | { readonly status: 'unavailable' }
  | { readonly status: 'error' };

export function isInterviewApplication(app: ApplicationData): boolean {
  return app.status === 'interview_scheduled' || Boolean(app.interviewDate);
}

export async function fetchPublicJobBySlug(
  apiUrl: string,
  slug: string,
  signal?: AbortSignal,
): Promise<PublicJobLookupResult> {
  if (!slug.trim()) return { status: 'unavailable' };
  try {
    const res = await fetch(`${apiUrl}/jobs/${encodeURIComponent(slug)}`, { signal });
    if (res.status === 404) return { status: 'unavailable' };
    if (!res.ok) return { status: 'error' };
    const data = (await res.json()) as ApiJobPayload | null;
    if (!data || typeof data.title !== 'string' || !data.title.trim()) {
      return { status: 'unavailable' };
    }
    return { status: 'found', job: mapApiJobToJobItem(data) };
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      throw err;
    }
    return { status: 'error' };
  }
}

function normalizeTerm(value: string): string {
  return value.trim().toLowerCase();
}

function matchesLocation(job: JobItem, targetLocations: readonly string[]): boolean {
  if (targetLocations.length === 0) return false;
  const jobLocs = [job.location, job.district, job.state]
    .filter(Boolean)
    .map(normalizeTerm);
  return targetLocations.some((target) => {
    const normalized = normalizeTerm(target);
    if (!normalized) return false;
    return jobLocs.some((loc) => loc.includes(normalized) || normalized.includes(loc));
  });
}

function getFreshnessScore(postedDate: string, nowMs: number): number {
  const postedMs = Date.parse(postedDate);
  if (!Number.isFinite(postedMs)) return 0;
  const ageDays = Math.max(0, (nowMs - postedMs) / 86_400_000);
  if (ageDays >= 30) return 0;
  return Math.round(((30 - ageDays) / 30) * 5 * 10) / 10;
}

export function scoreJobRelevance(
  job: JobItem,
  profile: SeekerProfileData,
  nowMs: number = Date.now(),
): number {
  let score = 0;

  // 1. Skills overlap (up to 40 pts)
  const seekerSkills = profile.skills.map(normalizeTerm).filter(Boolean);
  if (seekerSkills.length > 0) {
    const jobTextTerms = [
      ...job.skills.map(normalizeTerm),
      normalizeTerm(job.title),
    ];
    let matches = 0;
    for (const skill of seekerSkills) {
      if (jobTextTerms.some((term) => term.includes(skill) || skill.includes(term))) {
        matches += 1;
      }
    }
    score += Math.min(40, Math.round((matches / seekerSkills.length) * 40));
  }

  // 2. Preferred category match (25 pts)
  if (profile.preferredCategories.includes(job.category)) {
    score += 25;
  }

  // 3. Preferred location / city match (20 pts)
  const preferredLocs = [
    ...profile.preferredLocations,
    ...(profile.city ? [profile.city] : []),
    ...(profile.district ? [profile.district] : []),
  ];
  if (matchesLocation(job, preferredLocs)) {
    score += 20;
  }

  // 4. Experience suitability (10 pts)
  const expText = normalizeTerm(job.experienceLevel || '');
  if (profile.experienceYears <= 0) {
    if (!expText || expText.includes('fresher') || expText.includes('0')) {
      score += 10;
    }
  } else if (expText && !expText.includes('fresher')) {
    score += 10;
  }

  // 5. Freshness (up to 5 pts)
  score += getFreshnessScore(job.postedDate, nowMs);

  return score;
}

export function rankJobsForFeed(
  jobs: readonly JobItem[],
  filter: JobFeedFilter,
  profile: SeekerProfileData,
  nowMs: number = Date.now(),
): JobItem[] {
  const copy = [...jobs];
  const getPostedMs = (j: JobItem) => {
    const ms = Date.parse(j.postedDate);
    return Number.isFinite(ms) ? ms : 0;
  };

  if (filter === 'latest') {
    return copy.sort((a, b) => getPostedMs(b) - getPostedMs(a));
  }

  if (filter === 'nearby') {
    const preferredLocs = [
      ...profile.preferredLocations,
      ...(profile.city ? [profile.city] : []),
      ...(profile.district ? [profile.district] : []),
    ];
    return copy.sort((a, b) => {
      const aMatch = matchesLocation(a, preferredLocs) ? 1 : 0;
      const bMatch = matchesLocation(b, preferredLocs) ? 1 : 0;
      if (aMatch !== bMatch) return bMatch - aMatch;
      return getPostedMs(b) - getPostedMs(a);
    });
  }

  return copy.sort((a, b) => {
    const scoreDiff = scoreJobRelevance(b, profile, nowMs) - scoreJobRelevance(a, profile, nowMs);
    if (scoreDiff !== 0) return scoreDiff;
    return getPostedMs(b) - getPostedMs(a);
  });
}
