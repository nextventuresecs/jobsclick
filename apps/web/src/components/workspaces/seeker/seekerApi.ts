import * as Sentry from '@sentry/nextjs';
import {
  RESUME_MAX_PROJECTS,
  resumeEntitlementSchema,
  resumePayloadSchema,
  type AvailabilityStatus,
  type ProfileVisibility,
  type ProfileVisibilityUpdateInput,
  type PublicSectionsConfig,
  type ResumeAccent,
  type ResumeEntitlement,
  type ResumeLocale,
  type ResumePayload,
  type ResumeSectionKey,
  type ResumeTemplate,
  type SeekerMediaKind,
} from '@indian-job-portal/validation';
import type { SeekerProfileData, ApplicationData } from '../../../data/sampleWorkspaces';

interface ApiCandidateAppRow {
  id: string;
  jobId: string;
  jobSlug?: string;
  applicantId: string;
  jobTitle?: string;
  companyName?: string;
  companyId?: string;
  companySlug?: string;
  applicantProfile?: {
    fullName?: string;
    skills?: string[];
  };
  createdAt?: string;
  status?: ApplicationData['status'];
  notes?: string;
  recruiterNotes?: string;
  interviewDate?: string;
  interviewAt?: string;
}

export interface SeekerProfileApiPayload extends Partial<SeekerProfileData> {
  headline?: string;
  employmentType?: string;
  employmentTypes?: string[];
  workMode?: string;
  workModes?: string[];
  noticePeriod?: string;
  openToWork?: boolean;
  socialLinks?: Record<string, string>;
}

export async function fetchSeekerProfile(
  _apiUrl: string,
  _authHeader: string,
  _userId: string
): Promise<SeekerProfileApiPayload | null> {
  try {
    const res = await fetch('/api/bff/profiles/seeker/me', {
      credentials: 'include',
      cache: 'no-store',
    });
    if (res.status === 404) return null;
    if (!res.ok) throw new Error('PROFILE_UNAVAILABLE');
    const data = await res.json();
    if (typeof data?.fullName !== 'string' || !data.fullName.trim()) throw new Error('PROFILE_UNAVAILABLE');

    return {
      id: data.id,
      slug: typeof data.slug === 'string' ? data.slug : undefined,
      handle: typeof data.handle === 'string' ? data.handle : null,
      visibility: data.visibility === 'public' ? 'public' : 'private',
      indexable: Boolean(data.indexable),
      availability:
        data.availability === 'freelance' || data.availability === 'not_looking'
          ? data.availability
          : 'open',
      publicSections:
        data.publicSections && typeof data.publicSections === 'object'
          ? (data.publicSections as PublicSectionsConfig)
          : undefined,
      publishedAt: typeof data.publishedAt === 'string' ? data.publishedAt : null,
      name: data.fullName,
      avatar: data.photoUrl || undefined,
      coverUrl: data.coverUrl || undefined,
      seekerType: data.seekerType,
      gender: data.gender ?? '',
      dob: data.dob ?? '',
      address: data.address ?? '',
      city: data.city ?? '',
      district: data.district ?? '',
      state: data.state ?? '',
      stateCode: data.stateCode ?? null,
      districtId: data.districtId ?? null,
      pincode: data.pincode ?? '',
      qualification: data.qualification ?? '',
      institution: data.institution ?? '',
      graduationYear: data.graduationYear ?? '',
      experienceYears: data.experienceYears ?? 0,
      currentRole: data.currentRole ?? '',
      experiences: Array.isArray(data.experiences) ? data.experiences : [],
      educations: Array.isArray(data.educations) ? data.educations : [],
      certifications: Array.isArray(data.certifications) ? data.certifications : [],
      skills: Array.isArray(data.skills) ? data.skills : [],
      languages: Array.isArray(data.languages) ? data.languages : [],
      preferredCategories: Array.isArray(data.preferredCategories) ? data.preferredCategories : [],
      preferredLocations: Array.isArray(data.preferredLocations) ? data.preferredLocations : [],
      willingToRelocate: Boolean(data.willingToRelocate),
      bio: data.bio ?? '',
      aadhaarLastFour: data.aadhaarLastFour ?? '',
      aadhaarVerified: Boolean(data.aadhaarVerified),
      isVerified: Boolean(data.isVerified ?? data.aadhaarVerified),
      apaarId: data.apaarId ?? '',
      dpdpConsentGiven: Boolean(data.dpdpConsentGiven),
      headline: typeof data.headline === 'string' ? data.headline : undefined,
      employmentType: typeof data.employmentType === 'string' ? data.employmentType : undefined,
      employmentTypes: Array.isArray(data.employmentTypes)
        ? data.employmentTypes.filter((v: unknown): v is string => typeof v === 'string')
        : undefined,
      workMode: typeof data.workMode === 'string' ? data.workMode : undefined,
      workModes: Array.isArray(data.workModes)
        ? data.workModes.filter((v: unknown): v is string => typeof v === 'string')
        : undefined,
      noticePeriod: typeof data.noticePeriod === 'string' ? data.noticePeriod : undefined,
      openToWork: typeof data.openToWork === 'boolean' ? data.openToWork : undefined,
      socialLinks:
        data.socialLinks && typeof data.socialLinks === 'object'
          ? (data.socialLinks as Record<string, string>)
          : undefined,
      completionPercentage: data.completenessScore ?? 0,
      isOnboardingComplete: true,
      enrolledViaInstitution:
        data.enrolledViaInstitution ??
        (data.seekerType === 'student' ? data.institution : undefined),
      isSponsored: Boolean(data.isSponsored),
      sponsorshipId: data.sponsorshipId ?? null,
      sponsorshipExpiresAt: data.sponsorshipExpiresAt ?? null,
      sponsoredByInstitution: data.sponsoredByInstitution ?? null,
    };
  } catch {
    throw new Error('PROFILE_UNAVAILABLE');
  }
}

export async function fetchSeekerApplications(
  _apiUrl: string,
  _authHeader: string,
  _userId: string
): Promise<ApplicationData[]> {
  try {
    const res = await fetch('/api/bff/jobs/applications/my', {
      credentials: 'include',
      cache: 'no-store',
    });
    if (!res.ok) throw new Error('APPLICATIONS_UNAVAILABLE');
    const appsData = await res.json();
    if (!Array.isArray(appsData)) throw new Error('APPLICATIONS_UNAVAILABLE');

    return (appsData as ApiCandidateAppRow[]).map((a) => ({
      id: a.id,
      // Prefer public slug so View job links never hit UUID 404 (ID-02)
      jobId: a.jobSlug || '',
      jobTitle: a.jobTitle || '',
      companyName: a.companyName || '',
      companyId: a.companySlug || a.companyId || '',
      candidateId: a.applicantId,
      candidateName: a.applicantProfile?.fullName || '',
      candidateEducation: '',
      candidateExperience: '',
      candidateSkills: a.applicantProfile?.skills || [],
      appliedDate: a.createdAt?.split('T')[0] ?? '',
      status: a.status || 'applied',
      notes: a.notes ?? a.recruiterNotes,
      interviewDate: a.interviewDate ?? a.interviewAt,
    }));
  } catch {
    throw new Error('APPLICATIONS_UNAVAILABLE');
  }
}

export async function saveSeekerProfile(
  apiUrl: string,
  _authHeader: string,
  userId: string,
  payload: Record<string, unknown>
): Promise<{ success: boolean; completenessScore?: number }> {
  try {
    const res = await fetch('/api/bff/profiles/seeker/me', {
      method: 'PUT',
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const errData = await res.json().catch(() => ({}));
      const message = errData?.message || errData?.error || `Failed to save seeker profile (${res.status} ${res.statusText})`;
      const error = new Error(message);
      Sentry.captureException(error, { extra: { apiUrl, status: res.status } });
      throw error;
    }
    const saved = await res.json();
    return { success: true, completenessScore: saved?.completenessScore };
  } catch (err) {
    Sentry.captureException(err, { extra: { apiUrl, userId } });
    throw err;
  }
}

export interface ResumeRequestOptions {
  sections?: ResumeSectionKey[];
  projectIds?: string[];
  includePhone?: boolean;
  includeEmail?: boolean;
  includeContact?: boolean;
  lang?: ResumeLocale;
  template?: ResumeTemplate;
  accent?: ResumeAccent;
}

export function buildResumeQueryString(options?: ResumeRequestOptions): string {
  const params = new URLSearchParams();
  if (options?.sections && options.sections.length > 0) {
    params.set('sections', options.sections.join(','));
  }
  if (options?.projectIds && options.projectIds.length > 0) {
    params.set('projectIds', options.projectIds.slice(0, RESUME_MAX_PROJECTS).join(','));
  }
  if (options?.includePhone === true) {
    params.set('includePhone', 'true');
  }
  if (options?.includeEmail === true) {
    params.set('includeEmail', 'true');
  }
  if (options?.includeContact === true && options.includePhone === undefined && options.includeEmail === undefined) {
    params.set('includeContact', 'true');
  }
  if (options?.lang === 'hi' || options?.lang === 'en') {
    params.set('lang', options.lang);
  }
  if (options?.template) {
    params.set('template', options.template);
  }
  if (options?.accent) {
    params.set('accent', options.accent);
  }
  const qs = params.toString();
  return qs ? `?${qs}` : '';
}

export async function fetchSeekerResumeApi(
  options?: ResumeRequestOptions,
): Promise<ResumePayload> {
  const response = await fetch(`/api/profiles/seeker/me/resume${buildResumeQueryString(options)}`, {
    credentials: 'include',
    cache: 'no-store',
  });
  if (!response.ok) throw new Error('RESUME_UNAVAILABLE');
  const raw = await response.json();
  return resumePayloadSchema.parse(raw);
}

export async function fetchResumeEntitlementApi(): Promise<ResumeEntitlement> {
  const response = await fetch('/api/profiles/seeker/me/resume/entitlement', {
    credentials: 'include',
    cache: 'no-store',
  });
  if (!response.ok) throw new Error('ENTITLEMENT_UNAVAILABLE');
  return resumeEntitlementSchema.parse(await response.json());
}

export interface ResumeProCheckoutResponse {
  orderId: string;
  amountPaise: number;
  currency: 'INR';
  keyId: string;
  reused: boolean;
}

export async function createResumeProCheckoutApi(
  idempotencyKey?: string,
): Promise<ResumeProCheckoutResponse> {
  const headers: Record<string, string> = {};
  if (idempotencyKey) headers['Idempotency-Key'] = idempotencyKey;
  const response = await fetch('/api/profiles/seeker/me/resume/checkout', {
    method: 'POST',
    credentials: 'include',
    headers,
  });
  if (!response.ok) {
    const err = (await response.json().catch(() => ({}))) as { code?: string };
    throw new Error(err.code || 'CHECKOUT_FAILED');
  }
  return response.json();
}

export async function requestSeekerPdfUrl(options?: ResumeRequestOptions): Promise<string> {
  const qs = buildResumeQueryString(options);
  for (let attempt = 0; attempt < 15; attempt++) {
    const response = await fetch(`/api/profiles/seeker/me/pdf${qs}`, {
      credentials: 'include',
      cache: 'no-store',
    });
    if (response.status === 202) {
      if (attempt < 14) await new Promise((resolve) => setTimeout(resolve, 2000));
      continue;
    }
    if (!response.ok) {
      const err = (await response.json().catch(() => ({}))) as { code?: string };
      throw new Error(err.code || 'RESUME_UNAVAILABLE');
    }
    const result: { downloadUrl?: string } = await response.json();
    if (!result.downloadUrl) throw new Error('RESUME_UNAVAILABLE');
    return result.downloadUrl;
  }
  throw new Error('RESUME_PENDING');
}

export async function fetchSeekerPdfBlobApi(options?: ResumeRequestOptions): Promise<Blob> {
  const qs = buildResumeQueryString(options);
  for (let attempt = 0; attempt < 15; attempt++) {
    const response = await fetch(`/api/profiles/seeker/me/pdf/file${qs}`, {
      credentials: 'include',
      cache: 'no-store',
    });
    if (response.status === 202) {
      if (attempt < 14) await new Promise((resolve) => setTimeout(resolve, 2000));
      continue;
    }
    if (!response.ok) {
      const err = (await response.json().catch(() => ({}))) as { code?: string };
      throw new Error(err.code || 'RESUME_UNAVAILABLE');
    }
    return response.blob();
  }
  throw new Error('RESUME_PENDING');
}

export async function uploadSeekerMediaApi(
  file: File,
  kind: SeekerMediaKind,
): Promise<{ url: string; path: string; kind: SeekerMediaKind }> {
  const formData = new FormData();
  formData.append('file', file);
  const res = await fetch(`/api/profiles/seeker/me/media?kind=${encodeURIComponent(kind)}`, {
    method: 'POST',
    credentials: 'include',
    body: formData,
  });
  if (!res.ok) {
    const err = (await res.json().catch(() => ({}))) as {
      code?: unknown;
      error?: unknown;
      message?: unknown;
    };
    const code =
      typeof err?.code === 'string'
        ? err.code
        : typeof err?.error === 'string'
          ? err.error
          : typeof err?.message === 'string'
            ? err.message
            : 'MEDIA_UPLOAD_FAILED';
    throw new Error(code);
  }
  return res.json();
}

export interface SeekerVisibilityResponse {
  handle: string | null;
  visibility: ProfileVisibility;
  indexable: boolean;
  availability: AvailabilityStatus;
  publicSections: PublicSectionsConfig;
  publishedAt: string | null;
}

export async function updateSeekerVisibilityApi(
  payload: ProfileVisibilityUpdateInput,
): Promise<{ ok: true; data: SeekerVisibilityResponse } | { ok: false; code: string }> {
  try {
    const res = await fetch('/api/bff/profiles/seeker/me/visibility', {
      method: 'PUT',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const err = (await res.json().catch(() => ({}))) as { code?: unknown; error?: unknown };
      const code =
        typeof err?.code === 'string'
          ? err.code
          : typeof err?.error === 'string'
            ? err.error
            : 'VISIBILITY_SAVE_FAILED';
      return { ok: false, code };
    }
    const data = (await res.json()) as SeekerVisibilityResponse;
    return { ok: true, data };
  } catch {
    return { ok: false, code: 'VISIBILITY_SAVE_FAILED' };
  }
}

export async function downloadSeekerPdfApi(
  candidateName?: string,
  options?: ResumeRequestOptions,
): Promise<void> {
  const targetUrl = await requestSeekerPdfUrl(options);
  const anchor = document.createElement('a');
  anchor.href = targetUrl;
  const name = (candidateName || '').trim().replace(/[^a-zA-Z0-9]/g, '-');
  anchor.download = `${name || 'JobsClick'}-Resume.pdf`;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
}

function isMobilePrintEnvironment(): boolean {
  if (typeof navigator === 'undefined') return false;
  return /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);
}

/**
 * Pop-up-free PDF printing:
 * - Desktop: same-origin PDF blob -> hidden iframe -> contentWindow.print()
 * - Mobile fallback: direct download of the exact server-generated PDF file
 */
export async function openSeekerPdfForPrintApi(
  options?: ResumeRequestOptions,
  candidateName?: string,
): Promise<'printed' | 'downloaded'> {
  const blob = await fetchSeekerPdfBlobApi(options);
  const blobUrl = URL.createObjectURL(blob);

  if (isMobilePrintEnvironment()) {
    const anchor = document.createElement('a');
    anchor.href = blobUrl;
    const safeName = (candidateName || '').trim().replace(/[^a-zA-Z0-9]/g, '-');
    anchor.download = `${safeName || 'JobsClick'}-Resume.pdf`;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    setTimeout(() => URL.revokeObjectURL(blobUrl), 60000);
    return 'downloaded';
  }

  return new Promise<'printed' | 'downloaded'>((resolve) => {
    const iframe = document.createElement('iframe');
    iframe.style.position = 'fixed';
    iframe.style.right = '0';
    iframe.style.bottom = '0';
    iframe.style.width = '0';
    iframe.style.height = '0';
    iframe.style.border = '0';
    iframe.src = blobUrl;
    iframe.setAttribute('aria-hidden', 'true');

    let settled = false;
    const cleanup = () => {
      setTimeout(() => {
        iframe.remove();
        URL.revokeObjectURL(blobUrl);
      }, 60000);
    };

    const fallbackDownload = () => {
      if (settled) return;
      settled = true;
      const anchor = document.createElement('a');
      anchor.href = blobUrl;
      const safeName = (candidateName || '').trim().replace(/[^a-zA-Z0-9]/g, '-');
      anchor.download = `${safeName || 'JobsClick'}-Resume.pdf`;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      cleanup();
      resolve('downloaded');
    };

    const timer = setTimeout(fallbackDownload, 8000);

    iframe.onload = () => {
      clearTimeout(timer);
      if (settled) return;
      try {
        iframe.contentWindow?.focus();
        iframe.contentWindow?.print();
        settled = true;
        cleanup();
        resolve('printed');
      } catch {
        fallbackDownload();
      }
    };

    document.body.appendChild(iframe);
  });
}
