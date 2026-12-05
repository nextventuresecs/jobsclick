'use client';

import { useState, useEffect } from 'react';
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

export function useEmployerWorkspace({ user, accessToken: _accessToken, addToast }: UseEmployerWorkspaceProps) {
  const [activeTab, setActiveTab] = useState<'overview' | 'post-job' | 'manage-jobs' | 'applicants' | 'qr-code' | 'profile'>('overview');
  const [company, setCompany] = useState<CompanyItem>({
    id: user?.id || '',
    name: 'Enterprise',
    sector: 'Manufacturing',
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
    activeJobsCount: 0,
    logoUrl: '/images/companies/company-placeholder.svg',
  });
  const [isOnboardingComplete, setIsOnboardingComplete] = useState(false);
  const [viewingApplicant, setViewingApplicant] = useState<ApplicationData | null>(null);
  const [isEditingProfile, setIsEditingProfile] = useState(false);
  const [isSendingInvite, setIsSendingInvite] = useState(false);

  const { formData: editFormData, syncFromBusinessProfile, getUpdatedCompany, resetSocialMediaDraft } =
    useCompanyProfileState(company);
  const postJobState = useJobPostFormState(company);

  const [companyJobs, setCompanyJobs] = useState<JobItem[]>([]);
  const [applicants, setApplicants] = useState<readonly ApplicationData[]>([]);
  const [applicantSearch, setApplicantSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');

  const filteredApplicants = applicants.filter((app) => {
    if (applicantSearch.trim()) {
      const q = applicantSearch.toLowerCase();
      const matchName = app.candidateName.toLowerCase().includes(q);
      const matchJob = app.jobTitle.toLowerCase().includes(q);
      if (!matchName && !matchJob) return false;
    }
    if (statusFilter !== 'all' && app.status !== statusFilter) return false;
    return true;
  });

  const apiUrl = process.env.NEXT_PUBLIC_API_URL || process.env.API_URL || 'http://localhost:3001';
  const userId = user?.id || '';

  useEffect(() => {
    return loadEmployerWorkspaceData({
      apiUrl, authHeader: '', userId, company,
      setCompany, setIsOnboardingComplete, syncFromBusinessProfile, setCompanyJobs, setApplicants,
    });
  }, [user, company.id]);

  const handlePostJob = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isOnboardingComplete) {
      addToast({
        type: 'error',
        title: 'Complete Company Profile Required',
        message: 'Please complete your company name, sector, city, and district before posting a job.',
      });
      setActiveTab('profile');
      setIsEditingProfile(true);
      return;
    }
    postJobState.setFormErrors([]);
    const parsedSkills = postJobState.skillsInput.split(',').map((s) => s.trim()).filter(Boolean);
    const jobPayload = {
      title: postJobState.title.trim(), description: postJobState.description.trim(),
      category: postJobState.category, employmentType: postJobState.employmentType,
      experienceLevel: postJobState.experienceLevel, minPay: Number(postJobState.salaryMin),
      maxPay: Number(postJobState.salaryMax), city: postJobState.jobCity.trim() || company.city,
      district: postJobState.jobDistrict.trim() || company.district,
      state: postJobState.jobState.trim() || company.state || 'India',
      stateCode: postJobState.jobStateCode ?? company.stateCode ?? null,
      districtId: postJobState.jobDistrictId ?? company.districtId ?? null,
      openings: Number(postJobState.openings), skills: parsedSkills,
    };

    const validation = createJobSchema.safeParse(jobPayload);
    if (!validation.success) {
      const errs = validation.error.issues.map((i) => i.message);
      postJobState.setFormErrors(errs);
      addToast({ type: 'error', title: 'Validation Error', message: errs[0] || 'Please review fields.' });
      return;
    }

    try {
      const created = await postNewJobApi(apiUrl, '', userId, validation.data);
      if (!created || !created.id) {
        throw new Error('API did not return a valid job identifier.');
      }
      const newJob: JobItem = {
        id: created.id,
        title: postJobState.title.trim(),
        companyName: company.name,
        companyId: company.id,
        location: postJobState.plantLocation.trim() || company.address,
        district: postJobState.jobDistrict.trim() || company.district,
        state: postJobState.jobState.trim() || company.state,
        category: postJobState.category,
        employmentType: postJobState.employmentType,
        salaryMin: Number(postJobState.salaryMin),
        salaryMax: Number(postJobState.salaryMax),
        openings: Number(postJobState.openings),
        experienceLevel: postJobState.experienceLevel,
        skills: parsedSkills,
        description: postJobState.description.trim(),
        requirements: [`Qualification: ${postJobState.qualification}`, `Shift: ${postJobState.workShift}`, 'Valid certificate'],
        postedDate: new Date().toISOString().split('T')[0] ?? '',
        expiryDate: new Date(Date.now() + 45 * 24 * 60 * 60 * 1000).toISOString().split('T')[0] ?? '',
        status: 'active',
        applicantCount: 0,
        isUrgent: false,
      };

      setCompanyJobs([newJob, ...companyJobs]);
      addToast({ type: 'success', title: 'Vacancy Published Successfully', message: `Position "${newJob.title}" is active.` });
      postJobState.setSuccessNotice(`Job posting "${newJob.title}" published successfully.`);
      postJobState.resetForm();
      setTimeout(() => { setActiveTab('manage-jobs'); postJobState.setSuccessNotice(''); }, 1200);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to publish job vacancy. Please try again.';
      addToast({ type: 'error', title: 'Publishing Failed', message: msg });
    }
  };

  const handleUpdateStatus = async (appId: string, newStatus: ApplicationStatus) => {
    const previousApplicants = applicants;
    setApplicants((prev) => prev.map((a) => (a.id === appId ? { ...a, status: newStatus } : a)));
    try {
      await updateAppStatusApi(apiUrl, '', userId, appId, newStatus);
      addToast({ type: 'info', title: 'Status Updated', message: `Candidate status set to "${newStatus}".` });
    } catch (err) {
      setApplicants(previousApplicants);
      const msg = err instanceof Error ? err.message : 'Could not update applicant status. Changes reverted.';
      addToast({ type: 'error', title: 'Update Failed', message: msg });
    }
  };

  const handleSendInterviewInvite = async (appId: string) => {
    setIsSendingInvite(true);
    try {
      const res = await sendInterviewInviteSmsApi(apiUrl, '', userId, appId);
      addToast({
        type: 'success',
        title: 'Interview Invite Dispatched',
        message: res.message || 'Confidential interview invitation sent via SMS to candidate.',
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to send interview invitation.';
      addToast({
        type: 'error',
        title: 'Invite Failed',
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
        addToast({ type: 'error', title: 'Invalid Udyam Number', message: 'Format must be UDYAM-XX-00-0000000' });
        return;
      }
    }
    const previousCompany = company;
    const updated = getUpdatedCompany(company);
    setCompany(updated);
    try {
      await updateBusinessProfileApi(apiUrl, '', userId, updated);
      resetSocialMediaDraft();
      setIsEditingProfile(false);
      setIsOnboardingComplete(isCompanyOnboardingComplete(updated));
      addToast({ type: 'success', title: 'Profile Updated Successfully', message: `${updated.name} profile saved.` });
    } catch (err) {
      setCompany(previousCompany);
      const msg = err instanceof Error ? err.message : 'Failed to save business profile. Changes reverted.';
      addToast({ type: 'error', title: 'Profile Save Failed', message: msg });
    }
  };

  return {
    activeTab, setActiveTab, company, isOnboardingComplete,
    isEditingProfile, setIsEditingProfile, companyJobs, applicants,
    filteredApplicants, viewingApplicant, setViewingApplicant,
    updateJobCard: (id: string, changes: Partial<JobItem>) => {
      setCompanyJobs((jobs) => jobs.map((job) => job.id === id ? { ...job, ...changes } : job));
      if (changes.title !== undefined) {
        const title = changes.title;
        setApplicants((rows) => rows.map((row) => row.jobId === id ? { ...row, jobTitle: title } : row));
      }
    },
    handlePostJob, handleUpdateStatus, handleSaveProfile,
    handleSendInterviewInvite, isSendingInvite,
    applicantSearch, setApplicantSearch, statusFilter, setStatusFilter,
    editFormData, postJobState,
  };
}
