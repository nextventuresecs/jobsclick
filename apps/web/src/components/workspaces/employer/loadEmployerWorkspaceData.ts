import type { CompanyItem } from '../../../data/sampleCompanies';
import type { JobItem } from '../../../data/sampleJobs';
import type { ApplicationData } from '../../../data/sampleWorkspaces';
import {
  fetchBusinessProfile,
  fetchEmployerJobs,
  fetchJobApplications,
} from './employerApi';
import { isCompanyOnboardingComplete } from './employerOnboarding';
import { deriveEmployerJobStatus } from './employerJobStatus';

function getIsoDate(dateStr?: string): string {
  if (dateStr) {
    const part = dateStr.split('T')[0];
    if (part) return part;
  }
  const fallback = new Date().toISOString().split('T')[0];
  return fallback || '';
}

interface BusinessProfileSyncPayload {
  slug?: string;
  companyName?: string;
  sector?: string;
  address?: string;
  city?: string;
  district?: string;
  state?: string;
  stateCode?: number | null;
  districtId?: string | null;
  pincode?: string | null;
  ownershipType?: string;
  companySize?: string;
  phone?: string;
  email?: string;
  website?: string;
  yearOfRegistration?: string;
  commencementYear?: string;
  founderOrDirector?: string;
  directorPhotoUrl?: string;
  designation?: string;
  knowMyBusiness?: string;
  productsBrief?: string;
  servicesBrief?: string;
  isMsme?: boolean;
  udyamNumber?: string;
  udyamVerified?: boolean;
  isDpiitStartup?: boolean;
  dpiitNumber?: string;
  socialMedia?: CompanyItem['socialMedia'];
}

interface LoaderParams {
  apiUrl: string;
  authHeader: string;
  userId: string;
  company: CompanyItem;
  companyJobs?: JobItem[];
  setCompany: React.Dispatch<React.SetStateAction<CompanyItem>>;
  setIsOnboardingComplete?: React.Dispatch<React.SetStateAction<boolean>>;
  syncFromBusinessProfile: (busProfile: BusinessProfileSyncPayload) => void;
  setCompanyJobs: React.Dispatch<React.SetStateAction<JobItem[]>>;
  setApplicants: React.Dispatch<React.SetStateAction<readonly ApplicationData[]>>;
  setIsLoading?: React.Dispatch<React.SetStateAction<boolean>>;
  setLoadError?: React.Dispatch<React.SetStateAction<boolean>>;
}

export function loadEmployerWorkspaceData({
  apiUrl,
  authHeader,
  userId,
  company,
  setCompany,
  setIsOnboardingComplete,
  syncFromBusinessProfile,
  setCompanyJobs,
  setApplicants,
  setIsLoading,
  setLoadError,
}: LoaderParams) {
  let isMounted = true;
  let resolvedCompanyName = company.name;
  let resolvedCompanySlug = company.slug;

  setIsLoading?.(true);
  setLoadError?.(false);

  const profilePromise = fetchBusinessProfile(apiUrl, authHeader, userId).then((busProfile) => {
    if (!isMounted) return false;
    const extended = busProfile as BusinessProfileSyncPayload | null;
    if (extended && extended.companyName) {
      resolvedCompanyName = extended.companyName;
      resolvedCompanySlug = extended.slug || resolvedCompanySlug;
      setCompany((prev) => ({
        ...prev,
        slug: extended.slug || prev.slug,
        name: extended.companyName || prev.name,
        sector: extended.sector ?? prev.sector,
        address: extended.address ?? prev.address,
        city: extended.city ?? prev.city,
        district: extended.district ?? prev.district,
        state: extended.state ?? prev.state,
        stateCode: extended.stateCode !== undefined ? extended.stateCode : prev.stateCode,
        districtId: extended.districtId !== undefined ? extended.districtId : prev.districtId,
        pincode: extended.pincode ?? prev.pincode,
        ownershipType: (extended.ownershipType as CompanyItem['ownershipType']) || prev.ownershipType,
        enterpriseSize: (extended.companySize as CompanyItem['enterpriseSize']) || prev.enterpriseSize,
        phone: extended.phone ?? prev.phone,
        email: extended.email ?? prev.email,
        website: extended.website ?? prev.website,
        yearOfRegistration: extended.yearOfRegistration ?? prev.yearOfRegistration,
        commencementYear: extended.commencementYear ?? prev.commencementYear,
        founderOrDirector: extended.founderOrDirector ?? prev.founderOrDirector,
        directorPhotoUrl: extended.directorPhotoUrl ?? prev.directorPhotoUrl,
        designation: extended.designation ?? prev.designation,
        knowMyBusiness: extended.knowMyBusiness ?? prev.knowMyBusiness,
        description: extended.knowMyBusiness ?? prev.description,
        productsBrief: extended.productsBrief ?? prev.productsBrief,
        servicesBrief: extended.servicesBrief ?? prev.servicesBrief,
        isMsme: extended.isMsme !== undefined ? extended.isMsme : prev.isMsme,
        udyamNumber: extended.udyamNumber ?? prev.udyamNumber,
        udyamVerified: extended.udyamVerified !== undefined ? extended.udyamVerified : prev.udyamVerified,
        verified: extended.udyamVerified !== undefined ? extended.udyamVerified : prev.verified,
        isDpiitStartup: extended.isDpiitStartup !== undefined ? extended.isDpiitStartup : prev.isDpiitStartup,
        dpiitNumber: extended.dpiitNumber ?? prev.dpiitNumber,
        socialMedia: extended.socialMedia ?? prev.socialMedia,
      }));
      syncFromBusinessProfile(extended);
      setIsOnboardingComplete?.(
        isCompanyOnboardingComplete({
          name: extended.companyName,
          sector: extended.sector,
          city: extended.city,
          district: extended.district,
        }),
      );
      return true;
    }
    setIsOnboardingComplete?.(false);
    return extended !== null;
  });

  const jobsPromise = fetchEmployerJobs(apiUrl, authHeader, userId, company.id).then(async (jobsData) => {
    if (!isMounted || !jobsData?.jobs) return false;
    const rawJobs = jobsData.jobs as Array<{
      id: string;
      slug?: string;
      title: string;
      category: JobItem['category'];
      employmentType?: JobItem['employmentType'];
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
      isActive?: boolean;
      expiryDate?: string | null;
      isPromoted?: boolean;
      featuredUntil?: string;
    }>;

    const apiJobs: JobItem[] = rawJobs.map((j) => {
      const locationParts = [j.city, j.district && j.district !== j.city ? j.district : ''].filter(Boolean);
      return {
        id: j.id,
        slug: j.slug,
        title: j.title,
        companyName: resolvedCompanyName,
        companyId: company.id,
        companySlug: resolvedCompanySlug,
        location: locationParts.join(', '),
        district: j.district || j.city || '',
        state: j.state || company.state || '',
        category: j.category,
        employmentType: j.employmentType || 'Full-time',
        salaryMin: j.minPay ?? 0,
        salaryMax: j.maxPay ?? 0,
        openings: j.openings || 1,
        experienceLevel: j.experienceLevel || 'Fresher',
        skills: j.skills || [],
        description: j.description || '',
        requirements: [],
        postedDate: getIsoDate(j.createdAt),
        expiryDate: j.expiryDate ? getIsoDate(j.expiryDate) : '',
        status: deriveEmployerJobStatus(j.isActive, j.expiryDate),
        applicantCount: 0,
        isUrgent: false,
        isPromoted: j.isPromoted,
        featuredUntil: j.featuredUntil,
      };
    });

    setCompanyJobs(apiJobs);

    const appResults = await Promise.all(
      apiJobs.slice(0, 20).map(async (j) => {
        const appsList = await fetchJobApplications(apiUrl, authHeader, userId, j.id);
        return { job: j, appsList };
      }),
    );

    const countsByJob = new Map<string, number>();
    const loadedApps: ApplicationData[] = [];
    for (const { job, appsList } of appResults) {
      countsByJob.set(job.id, appsList.length);
      for (const a of appsList) {
        loadedApps.push({
          id: a.id,
          jobId: a.jobId,
          jobTitle: job.title,
          companyName: resolvedCompanyName,
          companyId: company.id,
          candidateId: a.applicantProfile?.seekerId || a.applicantId,
          candidateName: a.applicantProfile?.fullName || 'Candidate',
          candidateEducation: '',
          candidateExperience: '',
          candidateSkills: a.applicantProfile?.skills || [],
          appliedDate: getIsoDate(a.createdAt),
          status: a.status,
        });
      }
    }

    if (isMounted) {
      setCompanyJobs((prev) =>
        prev.map((j) => ({
          ...j,
          companyName: resolvedCompanyName,
          companySlug: resolvedCompanySlug || j.companySlug,
          applicantCount: countsByJob.get(j.id) ?? j.applicantCount,
        })),
      );
      setApplicants(loadedApps);
    }
    return true;
  });

  Promise.allSettled([profilePromise, jobsPromise]).then((results) => {
    if (!isMounted) return;
    setIsLoading?.(false);
    const anyFailed = results.some((r) => r.status === 'rejected' || r.value === false);
    if (anyFailed) {
      // Only flag load error if both failed or fetch rejected
      const allRejected = results.every((r) => r.status === 'rejected' || r.value === false);
      setLoadError?.(allRejected);
    }
  });

  return () => { isMounted = false; };
}
