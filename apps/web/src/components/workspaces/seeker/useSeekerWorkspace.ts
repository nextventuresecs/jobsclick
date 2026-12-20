'use client';

import { useState, useEffect } from 'react';
import { useTranslations } from 'next-intl';
import { useApp } from '../../../context/AppContext';
import type {
  SeekerProfileData,
  ApplicationData,
} from '../../../data/sampleWorkspaces';
import type { JobItem } from '../../../data/sampleJobs';
import { mapApiJobToJobItem, type ApiJobPayload } from '../../../lib/job-mapper';
import { jobSeekerProfileSchema } from '@indian-job-portal/validation';
import { fetchSeekerProfile, fetchSeekerApplications, saveSeekerProfile, downloadSeekerPdfApi } from './seekerApi';
import { useSeekerProfileFormState } from './useSeekerProfileFormState';

const defaultEmptySeekerProfile: SeekerProfileData = {
  id: '',
  name: '',
  phone: '',
  email: '',
  seekerType: 'individual',
  gender: '',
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

export function useSeekerWorkspace() {
  const t = useTranslations('SeekerWorkspace');
  const { user, addToast } = useApp();
  const [activeTab, setActiveTab] = useState<'overview' | 'applications' | 'profile' | 'cv-preview'>('overview');
  const [profile, setProfile] = useState<SeekerProfileData>(defaultEmptySeekerProfile);
  const [applications, setApplications] = useState<readonly ApplicationData[]>([]);
  const [recommendedJobs, setRecommendedJobs] = useState<readonly JobItem[]>([]);
  const [isOnboardingComplete, setIsOnboardingComplete] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [isDownloadingPdf, setIsDownloadingPdf] = useState(false);

  const { formData, updateField, syncFromProfile, resetFromProfile } = useSeekerProfileFormState(profile);

  const myApplications = applications;
  const [loadStatus, setLoadStatus] = useState<'loading' | 'failed' | 'ready'>('loading');
  const [attempt, setAttempt] = useState(0);
  const [recommendationsFailed, setRecommendationsFailed] = useState(false);

  // Mount effect to fetch remote profile, applications, credit balance, & live recommendations
  useEffect(() => {
    let isMounted = true;
    if (!user?.id) {
      return () => { isMounted = false; };
    }

    const apiUrl =
      process.env.NEXT_PUBLIC_API_URL ||
      process.env.API_URL ||
      'http://localhost:3001';
    const userId = user.id;
    setLoadStatus('loading');
    setRecommendationsFailed(false);

    const loadRecommendations = (category?: string) => {
      const categoryParam = category ? `?category=${encodeURIComponent(category)}` : '';
      fetch(`${apiUrl}/jobs${categoryParam}`)
        .then((res) => (res.ok ? res.json() : null))
        .then((jobsData) => {
          if (!isMounted) return;
          if (!Array.isArray(jobsData?.jobs)) throw new Error('JOBS_UNAVAILABLE');
          const mapped = jobsData.jobs.map((j: ApiJobPayload) => mapApiJobToJobItem(j));
          setRecommendedJobs(mapped.slice(0, 3));
        })
        .catch(() => { if (isMounted) setRecommendationsFailed(true); });
    };

    // 1. Fetch Seeker Profile & trigger recommendations
    Promise.all([
      fetchSeekerProfile(apiUrl, '', userId),
      fetchSeekerApplications(apiUrl, '', userId),
    ]).then(([data, mappedApps]) => {
      if (!isMounted) return;
      if (data) {
        setProfile((prev) => ({
          ...prev,
          ...data,
          id: data.id || prev.id || userId,
          skills: data.skills || prev.skills,
          languages: data.languages || prev.languages,
          preferredLocations: data.preferredLocations || prev.preferredLocations,
        }));
        if (data.isOnboardingComplete !== undefined) {
          setIsOnboardingComplete(data.isOnboardingComplete);
        }
        syncFromProfile(data);
        loadRecommendations(data.preferredCategories?.[0]);
      } else {
        loadRecommendations();
      }
      setApplications(mappedApps);
      setLoadStatus('ready');
    }).catch(() => {
      if (isMounted) setLoadStatus('failed');
    });

    return () => {
      isMounted = false;
    };
  }, [user?.id, attempt]);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();

    const skillsArray = formData.formSkillsInput.split(',').map((s) => s.trim()).filter(Boolean);
    const languagesArray = formData.formLanguagesInput.split(',').map((l) => l.trim()).filter(Boolean);
    const locationsArray = formData.formLocationsInput.split(',').map((loc) => loc.trim()).filter(Boolean);

    const validationResult = jobSeekerProfileSchema.safeParse({
      fullName: formData.formName.trim(),
      seekerType: formData.formSeekerType,
      gender: formData.formGender || undefined,
      dob: formData.formDob || undefined,
      city: formData.formCity.trim(),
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
      preferredCategories: formData.formCategories ?? profile.preferredCategories,
      preferredLocations: locationsArray,
      willingToRelocate: formData.formWillingToRelocate,
      bio: formData.formBio,
      aadhaarLastFour: formData.formAadhaarLastFour || undefined,
      apaarId: formData.formApaarId || undefined,
      dpdpConsentGiven: formData.formDpdpConsent,
    });

    if (!validationResult.success) {
      const err = t(validationResult.error.issues[0]?.path[0] === 'dpdpConsentGiven' ? 'checkIdentity' : 'checkFields');
      addToast({ type: 'error', title: t('toastValidationError'), description: err });
      return;
    }

    if (!user?.id) {
      addToast({
        type: 'error',
        title: t('loadFailed'),
        description: t('signInAgain'),
      });
      return;
    }

    const apiUrl =
      process.env.NEXT_PUBLIC_API_URL ||
      process.env.API_URL ||
      'http://localhost:3001';
    const userId = user.id;

    try {
      const saveResult = await saveSeekerProfile(apiUrl, '', userId, validationResult.data);
      const completeness = saveResult.completenessScore ?? profile.completionPercentage;

      setProfile((prev) => ({
        ...prev,
        name: validationResult.data.fullName,
        seekerType: formData.formSeekerType,
        gender: formData.formGender,
        dob: formData.formDob,
        address: formData.formAddress,
        city: validationResult.data.city,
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
        preferredCategories: validationResult.data.preferredCategories,
        skills: skillsArray,
        languages: languagesArray,
        preferredLocations: locationsArray,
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
      setAttempt(n => n + 1);
      setIsEditing(false);
      addToast({
        type: 'success',
        title: t('toastProfileSaved'),
        description: t('toastProfileSavedDesc'),
      });
    } catch {
      addToast({
        type: 'error',
        title: t('saveFailed'),
        description: t('retry'),
      });
    }
  };

  const handlePrint = () => {
    window.print();
  };

  const handleDownloadPdf = async () => {
    if (!user?.id || isDownloadingPdf) return;

    setIsDownloadingPdf(true);
    addToast({ type: 'info', title: t('downloadPdf'), description: t('resumePreparing') });
    try {
      await downloadSeekerPdfApi(profile.name);
      addToast({ type: 'success', title: t('downloadPdf'), description: t('resumeReady') });
    } catch (error) {
      const pending = error instanceof Error && error.message === 'RESUME_PENDING';
      addToast({ type: 'error', title: t('downloadPdf'), description: t(pending ? 'resumePending' : 'resumeUnavailable') });
    } finally {
      setIsDownloadingPdf(false);
    }
  };

  const handleCancelEdit = () => {
    resetFromProfile(profile);
    setIsEditing(false);
  };

  return {
    loadStatus,
    retry: () => setAttempt(n => n + 1),
    recommendationsFailed,
    activeTab,
    setActiveTab,
    profile,
    myApplications,
    recommendedJobs,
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
  };
}
