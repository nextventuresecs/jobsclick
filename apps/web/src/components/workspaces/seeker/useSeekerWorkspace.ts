'use client';

import { useState, useEffect, useCallback } from 'react';
import { useTranslations } from 'next-intl';
import { useApp } from '../../../context/AppContext';
import type {
  SeekerProfileData,
  ApplicationData,
} from '../../../data/sampleWorkspaces';
import type { JobItem } from '../../../data/sampleJobs';
import { mapApiJobToJobItem, type ApiJobPayload } from '../../../lib/job-mapper';
import { jobSeekerProfileSchema } from '@indian-job-portal/validation';
import {
  fetchSeekerProfile,
  fetchSeekerApplications,
  saveSeekerProfile,
  downloadSeekerPdfApi,
} from './seekerApi';
import { useSeekerProfileFormState } from './useSeekerProfileFormState';
import type { SeekerNavTab } from './SeekerShell';

export type JobFeedFilter = 'for-you' | 'latest' | 'nearby';

const defaultEmptySeekerProfile: SeekerProfileData = {
  id: '',
  name: '',
  phone: '',
  email: '',
  seekerType: 'individual',
  gender: 'Male',
  dob: '',
  address: '',
  city: '',
  district: '',
  state: '',
  stateCode: null,
  districtId: null,
  pincode: '',
  qualification: '',
  institution: '',
  graduationYear: '',
  experienceYears: 0,
  skills: [],
  languages: [],
  preferredCategories: [],
  preferredLocations: [],
  willingToRelocate: false,
  completionPercentage: 0,
  bio: '',
  dpdpConsentGiven: false,
  isOnboardingComplete: false,
};

function getSavedJobsStorageKey(userId: string): string {
  return `jobsclick:saved-jobs:${userId || 'anon'}`;
}

export function useSeekerWorkspace() {
  const t = useTranslations('SeekerWorkspace');
  const { user, accessToken, addToast } = useApp();
  const [activeTab, setActiveTab] = useState<SeekerNavTab>('home');
  const [feedFilter, setFeedFilter] = useState<JobFeedFilter>('for-you');

  const [profile, setProfile] = useState<SeekerProfileData>(defaultEmptySeekerProfile);
  const [applications, setApplications] = useState<readonly ApplicationData[]>([]);
  const [recommendedJobs, setRecommendedJobs] = useState<readonly JobItem[]>([]);
  const [savedJobIds, setSavedJobIds] = useState<readonly string[]>([]);
  const [creditsBalance, setCreditsBalance] = useState<number | null>(null);
  const [isOnboardingComplete, setIsOnboardingComplete] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [isDownloadingPdf, setIsDownloadingPdf] = useState(false);

  // Independent request states so one failure never breaks the whole workspace
  const [isLoadingProfile, setIsLoadingProfile] = useState(true);
  const [profileError, setProfileError] = useState(false);
  const [isLoadingApplications, setIsLoadingApplications] = useState(true);
  const [applicationsError, setApplicationsError] = useState(false);
  const [isLoadingJobs, setIsLoadingJobs] = useState(true);
  const [jobsError, setJobsError] = useState(false);

  const { formData, updateField, syncFromProfile, resetFromProfile } =
    useSeekerProfileFormState(profile);

  const apiUrl =
    process.env.NEXT_PUBLIC_API_URL ||
    process.env.API_URL ||
    'http://localhost:3001';
  const authHeader = accessToken ? `Bearer ${accessToken}` : '';
  const userId = user?.id || '';

  // Load locally saved job bookmarks per user
  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(getSavedJobsStorageKey(userId));
      if (!raw) {
        setSavedJobIds([]);
        return;
      }
      const parsed: unknown = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        setSavedJobIds(parsed.filter((item): item is string => typeof item === 'string'));
      }
    } catch {
      setSavedJobIds([]);
    }
  }, [userId]);

  const toggleSaveJob = useCallback(
    (jobId: string) => {
      setSavedJobIds((prev) => {
        const next = prev.includes(jobId)
          ? prev.filter((id) => id !== jobId)
          : [...prev, jobId];
        try {
          window.localStorage.setItem(getSavedJobsStorageKey(userId), JSON.stringify(next));
        } catch {
          // ignore storage quota errors
        }
        return next;
      });
    },
    [userId]
  );

  const loadJobs = useCallback(
    async (filter: JobFeedFilter, profileSnapshot?: SeekerProfileData) => {
      setIsLoadingJobs(true);
      setJobsError(false);
      try {
        const params = new URLSearchParams({ limit: '10', offset: '0' });
        const sourceProfile = profileSnapshot ?? profile;
        if (filter === 'for-you' && sourceProfile.preferredCategories?.[0]) {
          params.set('category', sourceProfile.preferredCategories[0]);
        } else if (filter === 'nearby') {
          const preferredCity =
            sourceProfile.preferredLocations?.[0] || sourceProfile.city;
          if (preferredCity) {
            params.set('city', preferredCity);
          }
        }

        const res = await fetch(`${apiUrl}/jobs?${params.toString()}`);
        if (!res.ok) {
          setJobsError(true);
          return;
        }
        const jobsData = (await res.json()) as { jobs?: ApiJobPayload[] } | null;
        if (Array.isArray(jobsData?.jobs)) {
          const mapped = jobsData.jobs
            .filter((j) => typeof j?.title === 'string' && j.title.length > 0)
            .map((j) => mapApiJobToJobItem(j));
          setRecommendedJobs(mapped);
        } else {
          setRecommendedJobs([]);
        }
      } catch {
        setJobsError(true);
      } finally {
        setIsLoadingJobs(false);
      }
    },
    [apiUrl, profile]
  );

  const loadProfile = useCallback(async () => {
    if (!userId && !accessToken) {
      setIsLoadingProfile(false);
      return null;
    }
    setIsLoadingProfile(true);
    setProfileError(false);
    try {
      const data = await fetchSeekerProfile(apiUrl, authHeader, userId);
      if (data) {
        const merged: SeekerProfileData = {
          ...defaultEmptySeekerProfile,
          ...data,
          id: data.id || userId,
          skills: data.skills || [],
          languages: data.languages || [],
          preferredLocations: data.preferredLocations || [],
        };
        setProfile(merged);
        if (data.isOnboardingComplete !== undefined) {
          setIsOnboardingComplete(data.isOnboardingComplete);
        }
        syncFromProfile(data);
        return merged;
      }
      return null;
    } catch {
      setProfileError(true);
      return null;
    } finally {
      setIsLoadingProfile(false);
    }
  }, [accessToken, apiUrl, authHeader, syncFromProfile, userId]);

  const loadApplications = useCallback(async () => {
    if (!userId && !accessToken) {
      setIsLoadingApplications(false);
      return;
    }
    setIsLoadingApplications(true);
    setApplicationsError(false);
    try {
      const mappedApps = await fetchSeekerApplications(apiUrl, authHeader, userId);
      setApplications(mappedApps);
    } catch {
      setApplicationsError(true);
    } finally {
      setIsLoadingApplications(false);
    }
  }, [accessToken, apiUrl, authHeader, userId]);

  // Initial parallel, independent loads
  useEffect(() => {
    let isMounted = true;
    if (!userId && !accessToken) {
      setIsLoadingProfile(false);
      setIsLoadingApplications(false);
      void loadJobs('latest');
      return () => {
        isMounted = false;
      };
    }

    // 1. Profile -> feeds initial "For you" recommendations
    void (async () => {
      const loadedProfile = await loadProfile();
      if (!isMounted) return;
      await loadJobs('for-you', loadedProfile ?? undefined);
    })();

    // 2. Applications (independent)
    void loadApplications();

    // 3. Credit ledger balance via BFF (independent, non-blocking)
    fetch('/api/wallet/balance', {
      headers: { Accept: 'application/json' },
      cache: 'no-store',
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((balanceData) => {
        if (!isMounted || balanceData?.balance === undefined) return;
        setCreditsBalance(balanceData.balance);
      })
      .catch(() => {});

    return () => {
      isMounted = false;
    };
  }, [accessToken, userId]);

  const handleSelectFeedFilter = useCallback(
    (nextFilter: JobFeedFilter) => {
      setFeedFilter(nextFilter);
      void loadJobs(nextFilter);
    },
    [loadJobs]
  );

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();

    const skillsArray = formData.formSkillsInput.split(',').map((s) => s.trim()).filter(Boolean);
    const languagesArray = formData.formLanguagesInput.split(',').map((l) => l.trim()).filter(Boolean);
    const locationsArray = formData.formLocationsInput.split(',').map((loc) => loc.trim()).filter(Boolean);

    const validationResult = jobSeekerProfileSchema.safeParse({
      fullName: formData.formName,
      seekerType: formData.formSeekerType,
      gender: formData.formGender,
      dob: formData.formDob,
      city: formData.formCity,
      district: formData.formDistrict,
      state: formData.formState,
      stateCode: formData.formStateCode,
      districtId: formData.formDistrictId,
      pincode: formData.formPincode || undefined,
      qualification: formData.formQualification,
      institution: formData.formInstitution,
      graduationYear: formData.formGraduationYear,
      experienceYears: Number(formData.formExperienceYears),
      currentRole: formData.formCurrentRole,
      skills: skillsArray,
      languages: languagesArray,
      preferredCategories: profile.preferredCategories,
      preferredLocations: locationsArray,
      willingToRelocate: formData.formWillingToRelocate,
      bio: formData.formBio,
      aadhaarLastFour: formData.formAadhaarLastFour || undefined,
      apaarId: formData.formApaarId || undefined,
      dpdpConsentGiven: formData.formDpdpConsent,
    });

    if (!validationResult.success) {
      const err = validationResult.error.errors[0]?.message || t('toastValidationError');
      addToast({ type: 'error', title: t('toastValidationError'), message: err });
      return;
    }

    if (!accessToken || !user?.id) {
      addToast({
        type: 'error',
        title: t('toastValidationError'),
        message: t('profileLoadErrorDesc'),
      });
      return;
    }

    try {
      const saveResult = await saveSeekerProfile(apiUrl, authHeader, user.id, validationResult.data);
      const completeness = saveResult.completenessScore ?? 100;

      setProfile((prev) => ({
        ...prev,
        name: formData.formName,
        seekerType: formData.formSeekerType,
        gender: formData.formGender,
        dob: formData.formDob,
        address: formData.formAddress,
        city: formData.formCity,
        district: formData.formDistrict,
        state: formData.formState,
        stateCode: formData.formStateCode,
        districtId: formData.formDistrictId,
        pincode: formData.formPincode,
        qualification: formData.formQualification,
        institution: formData.formInstitution,
        graduationYear: formData.formGraduationYear,
        experienceYears: Number(formData.formExperienceYears),
        currentRole: formData.formCurrentRole,
        skills: skillsArray.length > 0 ? skillsArray : prev.skills,
        languages: languagesArray.length > 0 ? languagesArray : prev.languages,
        preferredLocations: locationsArray.length > 0 ? locationsArray : prev.preferredLocations,
        willingToRelocate: formData.formWillingToRelocate,
        bio: formData.formBio,
        aadhaarLastFour: formData.formAadhaarLastFour,
        aadhaarVerified: prev.aadhaarVerified ?? false,
        apaarId: formData.formApaarId,
        dpdpConsentGiven: formData.formDpdpConsent,
        completionPercentage: completeness,
        isOnboardingComplete: true,
      }));

      setIsOnboardingComplete(true);
      setIsEditing(false);
      addToast({
        type: 'success',
        title: t('toastProfileSaved'),
        message: t('toastProfileSavedDesc'),
      });
    } catch (err) {
      addToast({
        type: 'error',
        title: t('profileLoadErrorTitle'),
        message: err instanceof Error ? err.message : t('profileLoadErrorDesc'),
      });
    }
  };

  const handlePrint = () => {
    window.print();
  };

  const handleDownloadPdf = async () => {
    if (!user?.id || isDownloadingPdf) return;

    setIsDownloadingPdf(true);
    addToast({ type: 'info', title: t('downloadPdf'), message: t('resumePreparing') });
    try {
      await downloadSeekerPdfApi(profile.name);
      addToast({ type: 'success', title: t('downloadPdf'), message: t('resumeReady') });
    } catch (error) {
      const pending = error instanceof Error && error.message === 'RESUME_PENDING';
      addToast({
        type: 'error',
        title: t('downloadPdf'),
        message: t(pending ? 'resumePending' : 'resumeUnavailable'),
      });
    } finally {
      setIsDownloadingPdf(false);
    }
  };

  const handleCancelEdit = () => {
    resetFromProfile(profile);
    setIsEditing(false);
  };

  return {
    activeTab,
    setActiveTab,
    feedFilter,
    handleSelectFeedFilter,
    profile,
    myApplications: applications,
    recommendedJobs,
    savedJobIds,
    toggleSaveJob,
    creditsBalance,
    isOnboardingComplete,
    isEditing,
    setIsEditing,
    formData,
    updateField,
    handleCancelEdit,
    handleSaveProfile,
    handlePrint,
    handleDownloadPdf,
    isDownloadingPdf,
    isLoadingProfile,
    profileError,
    retryProfile: loadProfile,
    isLoadingApplications,
    applicationsError,
    retryApplications: loadApplications,
    isLoadingJobs,
    jobsError,
    retryJobs: () => loadJobs(feedFilter),
  };
}
