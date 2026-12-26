'use client';

import { useTranslations } from 'next-intl';
import { useWorkspaceTabs } from '../useWorkspaceTabs';
import { useState, useEffect, useCallback } from 'react';
import type { CompanyItem } from '../../../data/sampleCompanies';
import type { JobItem } from '../../../data/sampleJobs';
import type { ApplicationData } from '../../../data/sampleWorkspaces';
import type { ApplicationStatus } from '@indian-job-portal/validation';
import { udyamNumberSchema, createJobSchema } from '@indian-job-portal/validation';
import { useCompanyProfileState } from './useCompanyProfileState';
import { useJobPostFormState } from './useJobPostFormState';
import { postNewJobApi, updateAppStatusApi, updateBusinessProfileApi, sendInterviewInviteSmsApi } from './employerApi';
import { loadEmployerWorkspaceData } from './loadEmployerWorkspaceData';
import { isCompanyOnboardingComplete } from './employerOnboarding';

interface UseEmployerWorkspaceProps {
  readonly user: { id?: string } | null;
  readonly accessToken: string | null;
  readonly addToast: (toast: { type: 'success' | 'error' | 'info'; title: string; message: string }) => void;
}

const tabs = ['overview','post-job','manage-jobs','applicants','qr-code','profile','messages','notifications'] as const;

export function useEmployerWorkspace({ user, accessToken: _accessToken, addToast }: UseEmployerWorkspaceProps) {
  const tp = useTranslations('employerPolish');
  const [activeTab, setActiveTab, activeSection] = useWorkspaceTabs(tabs);
  const [company, setCompany] = useState<CompanyItem>({
    id: user?.id || '',
    name: '',
    sector: '',
    address: '',
    city: '',
    district: '',
    state: '',
    stateCode: null,
    districtId: null,
    pincode: '',
    description: '',
    ownershipType: 'Private Limited',
    enterpriseSize: 'Small',
    udyamNumber: '',
    verified: false,
    udyamVerified: false,
    activeJobsCount: 0,
    logoUrl: '/images/companies/company-placeholder.svg',
  });
  const [isOnboardingComplete, setIsOnboardingComplete] = useState(false);
  const [viewingApplicant, setViewingApplicant] = useState<ApplicationData | null>(null);
  const [isEditingProfile, setIsEditingProfile] = useState(false);
  const [isSendingInvite, setIsSendingInvite] = useState(false);
  const [isSubmittingJob, setIsSubmittingJob] = useState(false);
  const [isLoadingWorkspace, setIsLoadingWorkspace] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [reloadNonce, setReloadNonce] = useState(0);

  const { formData: editFormData, syncFromBusinessProfile, getUpdatedCompany, resetSocialMediaDraft } =
    useCompanyProfileState(company);
  const postJobState = useJobPostFormState(company);

  const [companyJobs, setCompanyJobs] = useState<JobItem[]>([]);
  const [applicants, setApplicants] = useState<readonly ApplicationData[]>([]);
  const [applicantSearch, setApplicantSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [jobFilter, setJobFilter] = useState<string>('all');

  const filteredApplicants = applicants.filter((app) => {
    if (jobFilter !== 'all' && app.jobId !== jobFilter) return false;
    if (applicantSearch.trim()) {
      const q = applicantSearch.toLowerCase();
      const matchName = app.candidateName.toLowerCase().includes(q);
      const matchJob = app.jobTitle.toLowerCase().includes(q);
      const matchId = app.candidateId.toLowerCase().includes(q);
      if (!matchName && !matchJob && !matchId) return false;
    }
    if (statusFilter !== 'all' && app.status !== statusFilter) return false;
    return true;
  });

  const apiUrl = process.env.NEXT_PUBLIC_API_URL || process.env.API_URL || 'http://localhost:3001';
  const userId = user?.id || '';

  useEffect(() => {
    return loadEmployerWorkspaceData({
      apiUrl,
      authHeader: '',
      userId,
      company,
      setCompany,
      setIsOnboardingComplete,
      syncFromBusinessProfile: (profile) => {
        syncFromBusinessProfile(profile);
        postJobState.syncLocationFromCompany(profile);
      },
      setCompanyJobs,
      setApplicants,
      setIsLoading: setIsLoadingWorkspace,
      setLoadError,
    });
  }, [userId, reloadNonce]);

  const reloadWorkspace = useCallback(() => {
    setReloadNonce((n) => n + 1);
  }, []);

  const handleReviewApplicants = useCallback((jobId?: string) => {
    setJobFilter(jobId ?? 'all');
    setActiveTab('applicants');
  }, [setActiveTab]);

  const clearApplicantFilters = useCallback(() => {
    setApplicantSearch('');
    setStatusFilter('all');
    setJobFilter('all');
  }, []);

  const handlePostJob = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmittingJob) return;

    if (!isOnboardingComplete) {
      addToast({
        type: 'error',
        title: tp('postJobGateTitle'),
        message: tp('postJobGateDesc'),
      });
      setActiveTab('profile');
      setIsEditingProfile(true);
      return;
    }

    postJobState.setFormErrors([]);
    postJobState.setSuccessNotice('');
    const minPay = Number(postJobState.salaryMin);
    const maxPay = Number(postJobState.salaryMax);
    if (!Number.isFinite(minPay) || !Number.isFinite(maxPay) || maxPay < minPay) {
      const msg = tp('payRange');
      postJobState.setFormErrors([msg]);
      addToast({ type: 'error', title: tp('invalid'), message: msg });
      return;
    }

    const parsedSkills = postJobState.skillsInput.split(',').map((s) => s.trim()).filter(Boolean);
    const jobPayload = {
      title: postJobState.title.trim(),
      description: postJobState.description.trim(),
      category: postJobState.category,
      employmentType: postJobState.employmentType,
      experienceLevel: postJobState.experienceLevel,
      minPay,
      maxPay,
      city: postJobState.jobCity.trim() || company.city,
      district: postJobState.jobDistrict.trim() || company.district,
      state: postJobState.jobState.trim() || company.state || 'India',
      stateCode: postJobState.jobStateCode ?? company.stateCode ?? null,
      districtId: postJobState.jobDistrictId ?? company.districtId ?? null,
      openings: Number(postJobState.openings),
      skills: parsedSkills,
    };

    const validation = createJobSchema.safeParse(jobPayload);
    if (!validation.success) {
      const errs = validation.error.issues.map((i) => i.message);
      postJobState.setFormErrors(errs);
      addToast({ type: 'error', title: tp('invalid'), message: errs[0] || tp('review') });
      return;
    }

    setIsSubmittingJob(true);
    try {
      const created = await postNewJobApi(apiUrl, '', userId, validation.data);
      if (!created || !created.id) {
        throw new Error('API did not return a valid job identifier.');
      }
      const newJob: JobItem = {
        id: created.id,
        slug: created.slug,
        title: postJobState.title.trim(),
        companyName: company.name,
        companyId: company.id,
        companySlug: company.slug,
        location: postJobState.plantLocation.trim() || `${jobPayload.city}, ${jobPayload.district}`,
        district: jobPayload.district,
        state: jobPayload.state,
        category: postJobState.category,
        employmentType: postJobState.employmentType,
        salaryMin: minPay,
        salaryMax: maxPay,
        openings: jobPayload.openings,
        experienceLevel: postJobState.experienceLevel,
        skills: parsedSkills,
        description: postJobState.description.trim(),
        requirements: [],
        postedDate: new Date().toISOString().split('T')[0] ?? '',
        expiryDate: '',
        status: 'active',
        applicantCount: 0,
        isUrgent: false,
      };

      setCompanyJobs((prev) => [newJob, ...prev]);
      addToast({ type: 'success', title: tp('published'), message: tp('activeJob', { title: newJob.title }) });
      postJobState.setSuccessNotice(tp('published'));
      postJobState.resetForm();
      setActiveTab('manage-jobs');
    } catch {
      const msg = tp('retryPublish');
      postJobState.setFormErrors([msg]);
      addToast({ type: 'error', title: tp('publishFailed'), message: msg });
    } finally {
      setIsSubmittingJob(false);
    }
  };

  const handleUpdateStatus = async (appId: string, newStatus: ApplicationStatus) => {
    const previousApplicants = applicants;
    setApplicants((prev) => prev.map((a) => (a.id === appId ? { ...a, status: newStatus } : a)));
    setViewingApplicant((prev) => (prev && prev.id === appId ? { ...prev, status: newStatus } : prev));
    try {
      await updateAppStatusApi(apiUrl, '', userId, appId, newStatus);
      addToast({ type: 'info', title: tp('changed'), message: tp('savedStatus') });
    } catch {
      setApplicants(previousApplicants);
      setViewingApplicant((prev) =>
        prev && prev.id === appId
          ? previousApplicants.find((a) => a.id === appId) ?? prev
          : prev,
      );
      const msg = tp('reverted');
      addToast({ type: 'error', title: tp('changeFailed'), message: msg });
    }
  };

  const handleSendInterviewInvite = async (appId: string) => {
    setIsSendingInvite(true);
    try {
      const res = await sendInterviewInviteSmsApi(apiUrl, '', userId, appId);
      if (!res.success) throw new Error('INVITE_FAILED');
      addToast({
        type: 'success',
        title: tp('invite'),
        message: tp('inviteRequest'),
      });
    } catch {
      const msg = tp('retryInvite');
      addToast({
        type: 'error',
        title: tp('inviteFailed'),
        message: msg,
      });
    } finally {
      setIsSendingInvite(false);
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (editFormData.formIsMsme && editFormData.formUdyamNumber) {
      const parsedUdyam = udyamNumberSchema.safeParse(editFormData.formUdyamNumber);
      if (!parsedUdyam.success) {
        addToast({ type: 'error', title: tp('udyam'), message: tp('format') });
        return;
      }
    }
    const previousCompany = company;
    const updated = getUpdatedCompany(company);
    setCompany(updated);
    try {
      const savedResponse = await updateBusinessProfileApi(apiUrl, '', userId, updated);
      if (savedResponse && typeof savedResponse === 'object' && 'slug' in savedResponse && typeof savedResponse.slug === 'string') {
        setCompany((prev) => ({ ...prev, slug: savedResponse.slug }));
      }
      resetSocialMediaDraft();
      setIsEditingProfile(false);
      setIsOnboardingComplete(isCompanyOnboardingComplete(updated));
      postJobState.syncLocationFromCompany(updated);
      addToast({ type: 'success', title: tp('savedCompany'), message: tp('savedName', { name: updated.name }) });
    } catch {
      setCompany(previousCompany);
      const msg = tp('review');
      addToast({ type: 'error', title: tp('saveFailed'), message: msg });
    }
  };

  return {
    activeTab,
    setActiveTab, activeSection,
    company,
    isOnboardingComplete,
    isEditingProfile,
    setIsEditingProfile,
    isLoadingWorkspace,
    loadError,
    reloadWorkspace,
    companyJobs,
    applicants,
    filteredApplicants,
    viewingApplicant,
    setViewingApplicant,
    updateJobCard: (id: string, changes: Partial<JobItem>) => {
      setCompanyJobs((jobs) => jobs.map((job) => (job.id === id ? { ...job, ...changes } : job)));
      if (changes.title !== undefined) {
        const title = changes.title;
        setApplicants((rows) => rows.map((row) => (row.jobId === id ? { ...row, jobTitle: title } : row)));
      }
    },
    handlePostJob,
    isSubmittingJob,
    handleUpdateStatus,
    handleSaveProfile,
    handleSendInterviewInvite,
    isSendingInvite,
    handleReviewApplicants,
    applicantSearch,
    setApplicantSearch,
    statusFilter,
    setStatusFilter,
    jobFilter,
    setJobFilter,
    clearApplicantFilters,
    editFormData,
    postJobState,
  };
}
