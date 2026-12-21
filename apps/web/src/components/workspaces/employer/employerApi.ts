import type { CompanyItem } from '../../../data/sampleCompanies';
import type { JobItem } from '../../../data/sampleJobs';
import type { IndustryCategory, EmploymentType, ApplicationStatus, BusinessProfileInput, CreateJobInput } from '@indian-job-portal/validation';
import * as Sentry from '@sentry/nextjs';

export interface ApiJobRow {
  id: string;
  title: string;
  category: IndustryCategory;
  employmentType?: EmploymentType;
  experienceLevel?: JobItem['experienceLevel'];
  minPay?: number;
  maxPay?: number;
  openings?: number;
  city?: string;
  district?: string;
  state?: string;
  skills?: string[];
  description?: string;
  createdAt?: string;
}

export interface ApiAppRow {
  id: string;
  jobId: string;
  applicantId: string;
  status: ApplicationStatus;
  createdAt?: string;
  applicantProfile?: {
    seekerId?: string;
    fullName?: string;
    skills?: string[];
  };
}

type BusinessProfileResponse = Partial<BusinessProfileInput> & { slug?: string };

export async function fetchBusinessProfile(
  _apiUrl: string,
  _authHeader: string,
  _userId: string,
): Promise<BusinessProfileResponse | null> {
  try {
    const res = await fetch('/api/bff/profiles/business/me', {
      credentials: 'include',
      cache: 'no-store',
    });
    return res.ok ? await res.json() : null;
  } catch {
    return null;
  }
}

export async function fetchEmployerJobs(
  _apiUrl: string,
  _authHeader: string,
  _userId: string,
  _companyId?: string,
) {
  try {
    const res = await fetch('/api/bff/jobs/employer/me', {
      credentials: 'include',
      cache: 'no-store',
    });
    if (!res.ok) return null;
    const data = await res.json();
    const jobs = Array.isArray(data)
      ? data
      : Array.isArray(data?.jobs)
        ? data.jobs
        : [];
    return { jobs };
  } catch {
    return null;
  }
}

export async function fetchJobApplications(
  _apiUrl: string,
  _authHeader: string,
  _userId: string,
  jobId: string
): Promise<ApiAppRow[]> {
  try {
    const res = await fetch(`/api/bff/jobs/${encodeURIComponent(jobId)}/applications`, {
      credentials: 'include',
      cache: 'no-store',
    });
    return res.ok ? await res.json() : [];
  } catch {
    return [];
  }
}

export async function postNewJobApi(_apiUrl: string, _authHeader: string, userId: string, payload: unknown) {
  try {
    const res = await fetch('/api/bff/jobs', {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const errBody = await res.json().catch(() => ({}));
      const errMsg = errBody?.message || errBody?.error || `Failed to create job posting (HTTP ${res.status})`;
      throw new Error(errMsg);
    }
    return await res.json();
  } catch (err) {
    Sentry.captureException(err, { tags: { operation: 'postNewJobApi', userId } });
    throw err;
  }
}

type VacancyDetails = Pick<CreateJobInput, 'title' | 'description'>;

export async function updateEmployerJob(id: string, details: VacancyDetails): Promise<VacancyDetails> {
  const response = await changeEmployerJob(id, 'PUT', details);
  const { title, description }: VacancyDetails = await response.json();
  return { title, description };
}

export async function closeEmployerJob(id: string): Promise<void> {
  await changeEmployerJob(id, 'DELETE');
}

async function changeEmployerJob(id: string, method: 'PUT' | 'DELETE', details?: VacancyDetails) {
  const response = await fetch(`/api/bff/jobs/${encodeURIComponent(id)}`, {
    method,
    credentials: 'include',
    ...(details && { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(details) }),
  });
  if (!response.ok) {
    const error = await response.json().catch(() => null);
    throw new Error(typeof error?.code === 'string' ? error.code : 'VACANCY_UPDATE_FAILED');
  }
  return response;
}

export async function updateAppStatusApi(
  _apiUrl: string,
  _authHeader: string,
  _userId: string,
  appId: string,
  status: ApplicationStatus
) {
  try {
    const res = await fetch(`/api/bff/jobs/applications/${encodeURIComponent(appId)}/status`, {
      method: 'PUT',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status }),
    });
    if (!res.ok) {
      const errBody = await res.json().catch(() => ({}));
      const errMsg = errBody?.message || errBody?.error || `Failed to update application status (HTTP ${res.status})`;
      throw new Error(errMsg);
    }
  } catch (err) {
    Sentry.captureException(err, { tags: { operation: 'updateAppStatusApi', appId, status } });
    throw err;
  }
}

export async function updateBusinessProfileApi(
  _apiUrl: string,
  _authHeader: string,
  userId: string,
  company: CompanyItem
) {
  try {
    const res = await fetch('/api/bff/profiles/business/me', {
      method: 'PUT',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        companyName: company.name,
        ownershipType: company.ownershipType,
        companySize: company.enterpriseSize,
        sector: company.sector,
        address: company.address,
        city: company.city,
        district: company.district,
        state: company.state,
        stateCode: company.stateCode ?? null,
        districtId: company.districtId ?? null,
        pincode: company.pincode || undefined,
        phone: company.phone || undefined,
        email: company.email || undefined,
        website: company.website || undefined,
        yearOfRegistration: company.yearOfRegistration || undefined,
        commencementYear: company.commencementYear || undefined,
        founderOrDirector: company.founderOrDirector || undefined,
        directorPhotoUrl: company.directorPhotoUrl || undefined,
        designation: company.designation || undefined,
        knowMyBusiness: company.knowMyBusiness || undefined,
        productsBrief: company.productsBrief || undefined,
        servicesBrief: company.servicesBrief || undefined,
        socialMedia: company.socialMedia || undefined,
        isMsme: company.isMsme,
        udyamNumber: company.udyamNumber || undefined,
        isDpiitStartup: company.isDpiitStartup,
        dpiitNumber: company.dpiitNumber || undefined,
      }),
    });
    if (!res.ok) {
      const errBody = await res.json().catch(() => ({}));
      const errMsg = errBody?.message || errBody?.error || `Failed to save business profile (HTTP ${res.status})`;
      throw new Error(errMsg);
    }
    return await res.json().catch(() => ({ success: true }));
  } catch (err) {
    Sentry.captureException(err, { tags: { operation: 'updateBusinessProfileApi', userId } });
    throw err;
  }
}

export async function sendInterviewInviteSmsApi(
  _apiUrl: string,
  _authHeader: string,
  userId: string,
  appId: string
): Promise<{ success: boolean; message: string }> {
  try {
    const res = await fetch(`/api/bff/jobs/applications/${encodeURIComponent(appId)}/interview-invite`, {
      method: 'POST',
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
      },
    });
    if (!res.ok) {
      const errBody = (await res.json().catch(() => ({}))) as Record<string, unknown>;
      const errMsg = (errBody['message'] as string) || (errBody['error'] as string) || `Failed to send interview invite (HTTP ${res.status})`;
      throw new Error(errMsg);
    }
    return (await res.json()) as { success: boolean; message: string };
  } catch (err) {
    Sentry.captureException(err, { tags: { operation: 'sendInterviewInviteSmsApi', appId, userId } });
    throw err;
  }
}
