'use client';

import { legacyBookmarks, loadBookmarks, writeBookmark } from './bookmarkSync';
import { useState, useEffect, useCallback, useRef } from 'react';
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
import type { SeekerFormData } from './seekerFormTypes';
import {
  fetchPublicJobBySlug,
  rankJobsForFeed,
  type JobFeedFilter,
  type SavedJobEntry,
} from './seekerWorkspaceHelpers';

export type { JobFeedFilter, SavedJobEntry } from './seekerWorkspaceHelpers';
export type SeekerProfileStatus = 'loading' | 'loaded' | 'missing' | 'error';

export type SaveProfileResult =
  | { ok: true }
  | { ok: false; fieldErrors?: Record<string, string>; message?: string };

const ZOD_FIELD_ERROR_KEY: Record<string, string> = {
  fullName: 'valFullName',
  city: 'valCity',
  pincode: 'valPincode',
  aadhaarLastFour: 'valAadhaarLastFour',
  apaarId: 'valApaarId',
  dpdpConsentGiven: 'valDpdpConsent',
  dob: 'valDob',
  graduationYear: 'valYear',
  passingYear: 'valYear',
  issueYear: 'valYear',
  experienceYears: 'valExpYears',
  bio: 'valBio',
  role: 'valRole',
  company: 'valCompany',
  qualification: 'valQualification',
  institution: 'valInstitution',
  title: 'valCertTitle',
  issuer: 'valCertIssuer',
  linkedinUrl: 'valUrl',
  githubUrl: 'valUrl',
  portfolioUrl: 'valUrl',
  twitterUrl: 'valUrl',
  instagramUrl: 'valUrl',
};

export function mapZodIssueToErrorKey(path: readonly PropertyKey[]): string {
  const leaf = String(path[path.length - 1] ?? '');
  if (leaf && ZOD_FIELD_ERROR_KEY[leaf]) return ZOD_FIELD_ERROR_KEY[leaf];
  const root = String(path[0] ?? '');
  if (root && ZOD_FIELD_ERROR_KEY[root]) return ZOD_FIELD_ERROR_KEY[root];
  return 'valGeneric';
}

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
  const { user, addToast } = useApp();
  const [feedFilter, setFeedFilter] = useState<JobFeedFilter>('for-you');

  const [profile, setProfile] = useState<SeekerProfileData>(defaultEmptySeekerProfile);
  const [applications, setApplications] = useState<readonly ApplicationData[]>([]);
  const [recommendedJobs, setRecommendedJobs] = useState<readonly JobItem[]>([]);
  const [savedJobIds, setSavedJobIds] = useState<readonly string[]>([]);
  const [savedJobStates, setSavedJobStates] = useState<Record<string, SavedJobEntry>>({});
  const [isOnboardingComplete, setIsOnboardingComplete] = useState(false);
  const [isEditing, setIsEditingState] = useState(false);
  const [isDownloadingPdf, setIsDownloadingPdf] = useState(false);

  // Independent request states so one failure never breaks the whole workspace
  const [profileStatus, setProfileStatusState] = useState<SeekerProfileStatus>('loading');
  const [isLoadingProfile, setIsLoadingProfile] = useState(true);
  const [profileError, setProfileError] = useState(false);
  const [isLoadingApplications, setIsLoadingApplications] = useState(true);
  const [applicationsError, setApplicationsError] = useState(false);
  const [isLoadingJobs, setIsLoadingJobs] = useState(true);
  const [jobsError, setJobsError] = useState(false);

  // Guards for stale feed/profile responses and protecting in-progress profile edits
  const feedRequestSeqRef = useRef(0);
  const feedAbortRef = useRef<AbortController | null>(null);
  const hasUserSelectedFeedFilterRef = useRef(false);
  const feedFilterRef = useRef<JobFeedFilter>('for-you');
  const profileRequestSeqRef = useRef(0);
  const profileStatusRef = useRef<SeekerProfileStatus>('loading');
  const isMountedRef = useRef(true);
  const isEditingRef = useRef(false);
  const hasEditedProfileRef = useRef(false);
  const profileRef = useRef<SeekerProfileData>(defaultEmptySeekerProfile);
  const savedJobIdsRef = useRef<readonly string[]>([]);
  const savedJobRequestSeqRef = useRef<Map<string, number>>(new Map());

  const setProfileStatus = useCallback((next: SeekerProfileStatus) => {
    profileStatusRef.current = next;
    setProfileStatusState(next);
  }, []);

  const canEditProfile = profileStatus === 'loaded' || profileStatus === 'missing';

  const setIsEditing = useCallback((next: boolean) => {
    if (next && profileStatusRef.current !== 'loaded' && profileStatusRef.current !== 'missing') {
      return;
    }
    isEditingRef.current = next;
    setIsEditingState(next);
  }, []);

  useEffect(() => {
    isEditingRef.current = isEditing;
  }, [isEditing]);

  useEffect(() => {
    profileRef.current = profile;
  }, [profile]);

  useEffect(() => {
    savedJobIdsRef.current = savedJobIds;
  }, [savedJobIds]);

  const { formData, updateField: baseUpdateField, syncFromProfile, resetFromProfile } =
    useSeekerProfileFormState(profile);

  const updateField = useCallback(
    <K extends keyof SeekerFormData>(key: K, value: SeekerFormData[K]) => {
      hasEditedProfileRef.current = true;
      baseUpdateField(key, value);
    },
    [baseUpdateField]
  );

  const apiUrl =
    process.env.NEXT_PUBLIC_API_URL ||
    process.env.API_URL ||
    'http://localhost:3001';
  const userId = user?.id || '';


  const [syncError, setSyncError] = useState(false);
  const syncQueue = useRef(Promise.resolve());
  const pending = useRef(new Map<string, {save:boolean}>());
  const syncGeneration = useRef(0);
  const syncController = useRef<AbortController | null>(null);
  const publishBookmarks = useCallback((ids: readonly string[]) => {
    const set = new Set(ids);
    for (const [slug, {save:saved}] of pending.current) {
      if (saved) set.add(slug);
      else set.delete(slug);
    }
    const next = [...set];
    savedJobIdsRef.current = next;
    setSavedJobIds(next);
    setSavedJobStates(old => Object.fromEntries(Object.entries(old).filter(([slug]) => set.has(slug))));
  }, []);

  const reloadBookmarks = useCallback(() => {
    if (!userId) return;
    const generation = ++syncGeneration.current;
    syncController.current?.abort();
    const controller = new AbortController();
    syncController.current = controller;
    syncQueue.current = syncQueue.current.then(async () => {
      if (controller.signal.aborted) return;
      try {
        const ids = await loadBookmarks(getSavedJobsStorageKey(userId), controller.signal);
        if (generation === syncGeneration.current) {
          publishBookmarks(ids);
          setSyncError(false);
        }
      } catch {
        if (!controller.signal.aborted) setSyncError(true);
      }
    });
  }, [publishBookmarks, userId]);

  useEffect(() => {
    if (!userId) return;
    publishBookmarks(legacyBookmarks(getSavedJobsStorageKey(userId)));
    reloadBookmarks();
    window.addEventListener?.('focus', reloadBookmarks);
    return () => {
      syncController.current?.abort();
      window.removeEventListener?.('focus', reloadBookmarks);
    };
  }, [userId, reloadBookmarks, publishBookmarks]);

  const toggleSaveJob = useCallback((slug: string) => {
    if (!userId) return;
    const save = !savedJobIdsRef.current.includes(slug);
    const seq = (savedJobRequestSeqRef.current.get(slug) ?? 0) + 1;
    savedJobRequestSeqRef.current.set(slug, seq);
    const change={save};
    pending.current.set(slug, change);
    publishBookmarks(savedJobIdsRef.current);
    syncQueue.current = syncQueue.current.then(async () => {
      try {
        await writeBookmark(slug, save);
      } catch {
        if (pending.current.get(slug) === change) {
          const previous = new Set(savedJobIdsRef.current);
          if (save) previous.delete(slug);
          else previous.add(slug);
          pending.current.delete(slug);
          publishBookmarks([...previous]);
          setSyncError(true);
        }
      } finally {
        if (pending.current.get(slug) === change) pending.current.delete(slug);
      }
    });
  }, [userId, publishBookmarks]);

  const resolveSavedJob = useCallback(
    async (slug: string) => {
      const requestId = (savedJobRequestSeqRef.current.get(slug) ?? 0) + 1;
      savedJobRequestSeqRef.current.set(slug, requestId);
      setSavedJobStates((prev) => ({ ...prev, [slug]: { status: 'loading' } }));
      try {
        const result = await fetchPublicJobBySlug(apiUrl, slug);
        if (savedJobRequestSeqRef.current.get(slug) !== requestId) return;
        if (!savedJobIdsRef.current.includes(slug)) return;
        setSavedJobStates((prev) => ({
          ...prev,
          [slug]:
            result.status === 'found'
              ? { status: 'loaded', job: result.job }
              : { status: result.status },
        }));
      } catch {
        if (savedJobRequestSeqRef.current.get(slug) !== requestId) return;
        if (!savedJobIdsRef.current.includes(slug)) return;
        setSavedJobStates((prev) => ({ ...prev, [slug]: { status: 'error' } }));
      }
    },
    [apiUrl]
  );

  // Resolve any saved job slug not already present in memory via public GET /jobs/:slug
  useEffect(() => {
    const missingSlugs = savedJobIds.filter((slug) => !savedJobStates[slug]);
    if (missingSlugs.length === 0) return;

    const feedMap = new Map<string, JobItem>();
    for (const job of recommendedJobs) {
      feedMap.set(job.slug || job.id, job);
    }

    const toFetch: string[] = [];
    const immediate: Record<string, SavedJobEntry> = {};
    for (const slug of missingSlugs) {
      const hit = feedMap.get(slug);
      if (hit) {
        immediate[slug] = { status: 'loaded', job: hit };
      } else {
        immediate[slug] = { status: 'loading' };
        toFetch.push(slug);
      }
    }

    setSavedJobStates((prev) => ({ ...prev, ...immediate }));

    for (const slug of toFetch) {
      void resolveSavedJob(slug);
    }
  }, [recommendedJobs, resolveSavedJob, savedJobIds, savedJobStates]);

  const loadJobs = useCallback(
    async (filter: JobFeedFilter, profileSnapshot?: SeekerProfileData) => {
      feedAbortRef.current?.abort();
      const controller = new AbortController();
      feedAbortRef.current = controller;
      const requestId = ++feedRequestSeqRef.current;

      setIsLoadingJobs(true);
      setJobsError(false);
      try {
        const sourceProfile = profileSnapshot ?? profileRef.current;
        const limit = filter === 'for-you' ? '25' : '10';
        const params = new URLSearchParams({ limit, offset: '0' });
        if (filter === 'nearby') {
          const preferredCity =
            sourceProfile.preferredLocations?.[0] || sourceProfile.city;
          if (preferredCity) {
            params.set('city', preferredCity);
          }
        }

        const res = await fetch(`${apiUrl}/jobs?${params.toString()}`, {
          signal: controller.signal,
        });
        if (requestId !== feedRequestSeqRef.current) return;
        if (!res.ok) {
          setJobsError(true);
          return;
        }
        const jobsData = (await res.json()) as { jobs?: ApiJobPayload[] } | null;
        if (requestId !== feedRequestSeqRef.current) return;
        if (Array.isArray(jobsData?.jobs)) {
          const mapped = jobsData.jobs
            .filter((j) => typeof j?.title === 'string' && j.title.length > 0)
            .map((j) => mapApiJobToJobItem(j));
          const ranked = rankJobsForFeed(mapped, filter, sourceProfile).slice(0, 10);
          setRecommendedJobs(ranked);
        } else {
          setRecommendedJobs([]);
        }
      } catch (err) {
        if (err instanceof Error && err.name === 'AbortError') return;
        if (requestId !== feedRequestSeqRef.current) return;
        setJobsError(true);
      } finally {
        if (requestId === feedRequestSeqRef.current) {
          setIsLoadingJobs(false);
        }
      }
    },
    [apiUrl]
  );

  const loadProfile = useCallback(async () => {
    if (!userId) {
      profileRequestSeqRef.current += 1;
      setProfileStatus('missing');
      setIsLoadingProfile(false);
      return null;
    }
    const requestId = ++profileRequestSeqRef.current;
    setProfileStatus('loading');
    setIsLoadingProfile(true);
    setProfileError(false);
    try {
      // Authenticated request routed through allowlisted BFF proxy (no client Bearer token)
      const data = await fetchSeekerProfile(apiUrl, '', userId);
      if (requestId !== profileRequestSeqRef.current) return null;
      if (data) {
        const merged: SeekerProfileData = {
          ...defaultEmptySeekerProfile,
          ...data,
          id: data.id || userId,
          skills: data.skills || [],
          languages: data.languages || [],
          preferredLocations: data.preferredLocations || [],
        };
        profileRef.current = merged;
        setProfile(merged);
        setProfileStatus('loaded');
        if (data.isOnboardingComplete !== undefined) {
          setIsOnboardingComplete(data.isOnboardingComplete);
        }
        // Never overwrite in-progress user edits when a late fetch resolves
        if (!isEditingRef.current && !hasEditedProfileRef.current) {
          syncFromProfile(data);
        }
        // Refresh profile-dependent feeds (Nearby / For you) with loaded profile,
        // on both initial load and retry, without ever overriding or reloading Latest.
        if (
          isMountedRef.current &&
          (feedFilterRef.current === 'for-you' || feedFilterRef.current === 'nearby')
        ) {
          void loadJobs(feedFilterRef.current, merged);
        }
        return merged;
      }
      setProfileStatus('missing');
      return null;
    } catch {
      if (requestId !== profileRequestSeqRef.current) return null;
      setProfileError(true);
      setProfileStatus('error');
      return null;
    } finally {
      if (requestId === profileRequestSeqRef.current) {
        setIsLoadingProfile(false);
      }
    }
  }, [apiUrl, loadJobs, setProfileStatus, syncFromProfile, userId]);

  const loadApplications = useCallback(async () => {
    if (!userId) {
      setIsLoadingApplications(false);
      return;
    }
    setIsLoadingApplications(true);
    setApplicationsError(false);
    try {
      const mappedApps = await fetchSeekerApplications(apiUrl, '', userId);
      setApplications(mappedApps);
    } catch {
      setApplicationsError(true);
    } finally {
      setIsLoadingApplications(false);
    }
  }, [apiUrl, userId]);

  // Initial parallel, independent loads
  useEffect(() => {
    isMountedRef.current = true;
    if (!userId) {
      setIsLoadingProfile(false);
      setIsLoadingApplications(false);
      void loadJobs('latest');
      return () => {
        isMountedRef.current = false;
      };
    }

    void (async () => {
      const loadedProfile = await loadProfile();
      if (!isMountedRef.current) return;
      // When profile succeeded, loadProfile already refreshed For you / Nearby.
      // Only fall back to default feed if profile failed/missing and user hasn't picked a filter.
      if (!loadedProfile && !hasUserSelectedFeedFilterRef.current) {
        await loadJobs(feedFilterRef.current);
      }
    })();

    void loadApplications();

    return () => {
      isMountedRef.current = false;
      feedAbortRef.current?.abort();
    };
  }, [userId]);

  const handleSelectFeedFilter = useCallback(
    (nextFilter: JobFeedFilter) => {
      hasUserSelectedFeedFilterRef.current = true;
      feedFilterRef.current = nextFilter;
      setFeedFilter(nextFilter);
      void loadJobs(nextFilter);
    },
    [loadJobs]
  );

  const handleSaveProfile = async (
    e: Pick<React.FormEvent, 'preventDefault'>,
    overrides?: Partial<SeekerFormData>,
  ): Promise<SaveProfileResult> => {
    e.preventDefault();

    const effectiveForm: SeekerFormData = overrides ? { ...formData, ...overrides } : formData;
    const skillsArray = effectiveForm.formSkillsInput.split(',').map((s) => s.trim()).filter(Boolean);
    const languagesArray = effectiveForm.formLanguagesInput.split(',').map((l) => l.trim()).filter(Boolean);
    const locationsArray = effectiveForm.formLocationsInput.split(',').map((loc) => loc.trim()).filter(Boolean);

    const validationResult = jobSeekerProfileSchema.safeParse({
      fullName: effectiveForm.formName,
      photoUrl: effectiveForm.formPhotoUrl || '',
      coverUrl: effectiveForm.formCoverUrl || '',
      seekerType: effectiveForm.formSeekerType,
      gender: effectiveForm.formGender || undefined,
      dob: effectiveForm.formDob,
      city: effectiveForm.formCity,
      district: effectiveForm.formDistrict,
      state: effectiveForm.formState,
      stateCode: effectiveForm.formStateCode,
      districtId: effectiveForm.formDistrictId,
      pincode: effectiveForm.formPincode || undefined,
      qualification: effectiveForm.formQualification,
      institution: effectiveForm.formInstitution,
      graduationYear: effectiveForm.formGraduationYear,
      experienceYears: Number(effectiveForm.formExperienceYears),
      currentRole: effectiveForm.formCurrentRole,
      experiences: effectiveForm.formExperiences,
      educations: effectiveForm.formEducations,
      certifications: effectiveForm.formCertifications,
      skills: skillsArray,
      languages: languagesArray,
      preferredCategories: effectiveForm.formCategories ?? profile.preferredCategories,
      preferredLocations: locationsArray,
      willingToRelocate: effectiveForm.formWillingToRelocate,
      bio: effectiveForm.formBio,
      ...(effectiveForm.formHeadline !== undefined ? { headline: effectiveForm.formHeadline } : {}),
      ...(effectiveForm.formEmploymentTypes !== undefined
        ? {
            employmentTypes: effectiveForm.formEmploymentTypes,
            employmentType: effectiveForm.formEmploymentTypes[0] ?? undefined,
          }
        : effectiveForm.formEmploymentType
          ? { employmentType: effectiveForm.formEmploymentType }
          : {}),
      ...(effectiveForm.formWorkModes !== undefined
        ? {
            workModes: effectiveForm.formWorkModes,
            workMode: effectiveForm.formWorkModes[0] ?? undefined,
          }
        : effectiveForm.formWorkMode
          ? { workMode: effectiveForm.formWorkMode }
          : {}),
      ...(effectiveForm.formNoticePeriod ? { noticePeriod: effectiveForm.formNoticePeriod } : {}),
      ...(effectiveForm.formSocialLinks ? { socialLinks: effectiveForm.formSocialLinks } : {}),
      aadhaarLastFour: effectiveForm.formAadhaarLastFour || undefined,
      apaarId: effectiveForm.formApaarId || undefined,
      dpdpConsentGiven: effectiveForm.formDpdpConsent,
    });

    if (!validationResult.success) {
      const fieldErrors: Record<string, string> = {};
      for (const issue of validationResult.error.issues) {
        const key = String(issue.path[issue.path.length - 1] ?? issue.path[0] ?? 'generic');
        if (!fieldErrors[key]) {
          fieldErrors[key] = t(mapZodIssueToErrorKey(issue.path));
        }
      }
      const firstKey = mapZodIssueToErrorKey(validationResult.error.issues[0]?.path ?? []);
      const message = t(firstKey);
      addToast({ type: 'error', title: t('toastValidationError'), description: message });
      return { ok: false, fieldErrors, message };
    }

    if (!user?.id) {
      const message = t('signInAgain');
      addToast({
        type: 'error',
        title: t('loadFailed'),
        description: message,
      });
      return { ok: false, message };
    }

    try {
      const saveResult = await saveSeekerProfile(apiUrl, '', user.id, validationResult.data);
      const completeness = saveResult.completenessScore ?? profile.completionPercentage;

      const nextProfile: SeekerProfileData = {
        ...profileRef.current,
        name: validationResult.data.fullName,
        avatar: effectiveForm.formPhotoUrl || undefined,
        coverUrl: effectiveForm.formCoverUrl || undefined,
        preferredCategories: validationResult.data.preferredCategories,
        seekerType: effectiveForm.formSeekerType,
        gender: effectiveForm.formGender,
        dob: effectiveForm.formDob,
        address: effectiveForm.formAddress,
        city: validationResult.data.city,
        district: effectiveForm.formDistrict,
        state: effectiveForm.formState,
        stateCode: effectiveForm.formStateCode,
        districtId: effectiveForm.formDistrictId,
        pincode: effectiveForm.formPincode,
        qualification: effectiveForm.formQualification,
        institution: effectiveForm.formInstitution,
        graduationYear: effectiveForm.formGraduationYear,
        experienceYears: Number(effectiveForm.formExperienceYears),
        currentRole: effectiveForm.formCurrentRole,
        experiences: effectiveForm.formExperiences,
        educations: effectiveForm.formEducations,
        certifications: effectiveForm.formCertifications,
        skills: skillsArray,
        languages: languagesArray,
        preferredLocations: locationsArray,
        willingToRelocate: effectiveForm.formWillingToRelocate,
        ...(effectiveForm.formHeadline !== undefined ? { headline: effectiveForm.formHeadline } : {}),
        ...(effectiveForm.formEmploymentTypes !== undefined
          ? {
              employmentTypes: effectiveForm.formEmploymentTypes,
              employmentType: effectiveForm.formEmploymentTypes[0] ?? undefined,
            }
          : effectiveForm.formEmploymentType
            ? { employmentType: effectiveForm.formEmploymentType }
            : {}),
        ...(effectiveForm.formWorkModes !== undefined
          ? {
              workModes: effectiveForm.formWorkModes,
              workMode: effectiveForm.formWorkModes[0] ?? undefined,
            }
          : effectiveForm.formWorkMode
            ? { workMode: effectiveForm.formWorkMode }
            : {}),
        ...(effectiveForm.formNoticePeriod ? { noticePeriod: effectiveForm.formNoticePeriod } : {}),
        ...(effectiveForm.formSocialLinks ? { socialLinks: effectiveForm.formSocialLinks } : {}),
        bio: effectiveForm.formBio,
        aadhaarLastFour: effectiveForm.formAadhaarLastFour,
        aadhaarVerified: profileRef.current.aadhaarVerified ?? false,
        apaarId: effectiveForm.formApaarId,
        dpdpConsentGiven: effectiveForm.formDpdpConsent,
        completionPercentage: completeness,
        isOnboardingComplete: true,
      };
      profileRef.current = nextProfile;
      setProfile(nextProfile);
      if (overrides) {
        syncFromProfile(nextProfile);
      }

      setProfileStatus('loaded');
      setIsOnboardingComplete(true);
      hasEditedProfileRef.current = false;
      setIsEditing(false);
      addToast({
        type: 'success',
        title: t('toastProfileSaved'),
        description: t('toastProfileSavedDesc'),
      });
      return { ok: true };
    } catch {
      const message = t('saveFailed');
      addToast({
        type: 'error',
        title: message,
        description: t('retry'),
      });
      return { ok: false, message };
    }
  };

  const saveSeekerPatch = async (patch: Partial<SeekerFormData>): Promise<SaveProfileResult> => {
    return handleSaveProfile({ preventDefault: () => undefined }, patch);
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
      addToast({
        type: 'error',
        title: t('downloadPdf'),
        description: t(pending ? 'resumePending' : 'resumeUnavailable'),
      });
    } finally {
      setIsDownloadingPdf(false);
    }
  };

  const handleCancelEdit = () => {
    hasEditedProfileRef.current = false;
    resetFromProfile(profile);
    setIsEditing(false);
  };

  return {
    feedFilter,
    handleSelectFeedFilter,
    profile,
    profileStatus,
    canEditProfile,
    myApplications: applications,
    recommendedJobs,
    savedJobIds,
    syncError,
    reloadBookmarks,
    savedJobStates,
    toggleSaveJob,
    retrySavedJob: resolveSavedJob,
    isOnboardingComplete,
    isEditing,
    setIsEditing,
    formData,
    updateField,
    handleCancelEdit,
    handleSaveProfile,
    saveSeekerPatch,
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
