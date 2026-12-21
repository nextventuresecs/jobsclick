import type { CompanyItem } from '../../../data/sampleCompanies';
import type { JobItem } from '../../../data/sampleJobs';
import type { ApplicationData } from '../../../data/sampleWorkspaces';
import {
  fetchBusinessProfile,
  fetchEmployerJobs,
  fetchJobApplications,
} from './employerApi';
import { isCompanyOnboardingComplete } from './employerOnboarding';

function getIsoDate(dateStr?: string): string {
  if (dateStr) {
    const part = dateStr.split('T')[0];
    if (part) return part;
  }
  const fallback = new Date().toISOString().split('T')[0];
  return fallback || '';
}

interface BusinessProfileSyncPayload {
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
}

export function loadEmployerWorkspaceData({
  apiUrl, authHeader, userId, company,
  setCompany, setIsOnboardingComplete, syncFromBusinessProfile, setCompanyJobs, setApplicants,
}: LoaderParams) {
  let isMounted = true;

  fetchBusinessProfile(apiUrl, authHeader, userId).then((busProfile) => {
    if (!isMounted) return;
    if (busProfile && busProfile.companyName) {
      setCompany((prev) => ({
        ...prev,
        slug: busProfile.slug || prev.slug,
        name: busProfile.companyName || prev.name,
        sector: busProfile.sector || prev.sector,
        address: busProfile.address || prev.address,
        city: busProfile.city || prev.city,
        district: busProfile.district || prev.district,
        state: busProfile.state || prev.state,
        stateCode: busProfile.stateCode !== undefined ? busProfile.stateCode : prev.stateCode,
        districtId: busProfile.districtId !== undefined ? busProfile.districtId : prev.districtId,
        pincode: busProfile.pincode || prev.pincode,
        ownershipType: (busProfile.ownershipType as CompanyItem['ownershipType']) || prev.ownershipType,
        enterpriseSize: (busProfile.companySize as CompanyItem['enterpriseSize']) || prev.enterpriseSize,
        socialMedia: busProfile.socialMedia ?? prev.socialMedia,
      }));
      syncFromBusinessProfile(busProfile);
      setIsOnboardingComplete?.(
        isCompanyOnboardingComplete({
          name: busProfile.companyName,
          sector: busProfile.sector,
          city: busProfile.city,
          district: busProfile.district,
        }),
      );
    } else {
      setIsOnboardingComplete?.(false);
    }
  });

  fetchEmployerJobs(apiUrl, authHeader, userId, company.id).then(async (jobsData) => {
    if (!isMounted || !jobsData?.jobs) return;
    const apiJobs: JobItem[] = jobsData.jobs.map((j: {
      id: string; slug?: string; title: string; category: JobItem['category']; employmentType?: JobItem['employmentType'];
      experienceLevel?: JobItem['experienceLevel']; minPay?: number; maxPay?: number; openings?: number;
      city?: string; district?: string; state?: string; skills?: string[]; description?: string; createdAt?: string; isActive?: boolean;
    }) => ({
      id: j.id, slug: j.slug, title: j.title, companyName: company.name, companyId: company.id, companySlug: company.slug,
      location: `${j.city || ''}, ${j.district || j.city || ''}`, district: j.district || j.city || '',
      state: j.state || company.state || '', category: j.category, employmentType: j.employmentType || 'Full-time',
      salaryMin: j.minPay || 0, salaryMax: j.maxPay || 0, openings: j.openings || 1,
      experienceLevel: j.experienceLevel || '1-2 Years', skills: j.skills || [], description: j.description || '',
      requirements: ['Vocational certificate or relevant technical experience', 'Factory compliance and safety standard adherence'],
      postedDate: getIsoDate(j.createdAt), expiryDate: '', status: j.isActive === false ? 'closed' : 'active',
      applicantCount: 0, isUrgent: false,
    }));

    setCompanyJobs(apiJobs);

    const loadedApps: ApplicationData[] = [];
    for (const j of apiJobs.slice(0, 10)) {
      const appsList = await fetchJobApplications(apiUrl, authHeader, userId, j.id);
      for (const a of appsList) {
        loadedApps.push({
          id: a.id, jobId: a.jobId, jobTitle: j.title, companyName: company.name, companyId: company.id,
          candidateId: a.applicantProfile?.seekerId || a.applicantId, candidateName: a.applicantProfile?.fullName || 'Candidate',
          candidateEducation: 'Trade Certified', candidateExperience: 'Vocational Experience',
          candidateSkills: a.applicantProfile?.skills || [], appliedDate: getIsoDate(a.createdAt),
          status: a.status,
        });
      }
    }
    if (isMounted) {
      setApplicants(loadedApps);
    }
  });

  return () => { isMounted = false; };
}
