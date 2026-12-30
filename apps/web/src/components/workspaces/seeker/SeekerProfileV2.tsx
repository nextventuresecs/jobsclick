'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslations } from 'next-intl';
import {
  calculateRoleDuration,
  calculateTotalExperience,
  formatDurationWithTranslator,
  isEligibleForPublicPortfolio,
  type PortfolioItem,
  type ProfileVisibility,
  type SeekerCertification,
  type SeekerEducation,
  type SeekerExperience,
} from '@indian-job-portal/validation';
import type { SeekerProfileData } from '../../../data/sampleWorkspaces';
import {
  ArrowRight,
  Briefcase,
  CheckCircle2,
  Edit3,
  Eye,
  FileText,
  Globe,
  GraduationCap,
  Link2,
  Lock,
  MapPin,
  Plus,
  ShieldCheck,
} from 'lucide-react';
import type { SeekerFormData } from './seekerFormTypes';
import { SeekerSummaryFields } from './SeekerSummaryFields';
import { SeekerDemographicsFields } from './SeekerDemographicsFields';
import { SeekerKycAndEduFields } from './SeekerKycAndEduFields';
import { SeekerSkillsAndPrefsFields } from './SeekerSkillsAndPrefsFields';
import {
  CertificationEntryForm,
  EducationEntryForm,
  ExperienceEntryForm,
} from './SingleEntryModalForms';
import { ProfileCover } from './ProfileCover';
import { SectionEditorSheet } from './SectionEditorSheet';
import { ShareProfileSheet } from './ShareProfileSheet';
import { resolveConfiguredPublicUrl } from './shareCardHelpers';
import {
  VisibilityToggleBar,
  type PublicPortfolioSections,
  type VisibilityToggleBarPatch,
} from './VisibilityToggleBar';
import { updateSeekerVisibilityApi } from './seekerApi';
import { AddProfileSectionDropdown } from './AddProfileSectionDropdown';
import { FeaturedProjectsSection, type ProjectCardItem } from './FeaturedProjectsSection';
import { ProjectEditorDrawer } from './ProjectEditorDrawer';
import { EntityLogoPlaceholder } from './PremiumFieldControls';
import { SafeMarkdownText } from './SafeMarkdownText';
import {
  EMPTY_PROFILE_EXTRAS,
  hasAnySocialLink,
  readProfileExtras,
  validateSocialLinks,
  writeProfileExtras,
  type SeekerProfileExtras,
} from './profileExtras';
import {
  LinkedInCareerExtrasFields,
  SocialLinksFields,
  SocialLinksStrip,
} from './SocialLinksEditor';
import {
  clearLocalDraft,
  computeStrengthV2,
  findSkillProofCount,
  getCollarVariant,
  getLocalDraftStorageKey,
  getNextBestStep,
  readLocalDraft,
  writeLocalDraft,
  type AvailabilityStatus,
  type EditableProfileSection,
  type ProfilePreviewAudience,
} from './profileV2Helpers';
import type { SaveProfileResult } from './useSeekerWorkspace';

interface SeekerProfileV2Props {
  readonly userId: string;
  readonly profile: SeekerProfileData;
  readonly formData: SeekerFormData;
  readonly updateField: <K extends keyof SeekerFormData>(key: K, value: SeekerFormData[K]) => void;
  readonly onResetForm: () => void;
  readonly onSave: (e: Pick<React.FormEvent, 'preventDefault'>) => Promise<SaveProfileResult | void>;
  readonly onSavePatch?: (patch: Partial<SeekerFormData>) => Promise<SaveProfileResult>;
  readonly onOpenCvPreview?: () => void;
}

const SECTION_TITLE_KEYS: Record<EditableProfileSection, string> = {
  hero: 'v2EditHeroTitle',
  about: 'secBio',
  projects: 'featuredProjectsHeading',
  skills: 'secSkills',
  experience: 'addExperienceTitle',
  education: 'addEducationTitle',
  certifications: 'addCertificationTitle',
  interests: 'preferredSectors',
  locations: 'preferredLocationsHeading',
  preferences: 'workPrefsHeading',
  privacy: 'privacyModalTitle',
  social: 'socialLinksHeading',
};

function makeEntryId(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

function isValidOptionalYear(year?: string): boolean {
  const trimmed = (year ?? '').trim();
  if (!trimmed) return true;
  if (!/^\d{4}$/.test(trimmed)) return false;
  const num = Number(trimmed);
  const maxYear = new Date().getFullYear() + 10;
  return num >= 1950 && num <= maxYear;
}

function getPublicShareUrl(profile: SeekerProfileData, visibility?: ProfileVisibility, handle?: string): string | undefined {
  const effectiveVisibility = visibility ?? profile.visibility ?? 'private';
  const normalizedHandle = (handle ?? profile.handle ?? '').trim().toLowerCase();
  if (effectiveVisibility !== 'public' || !normalizedHandle) return undefined;
  return resolveConfiguredPublicUrl(normalizedHandle);
}

const DEFAULT_VISIBLE_SECTIONS: PublicPortfolioSections = {
  projects: true,
  skills: true,
  experience: true,
  education: true,
  certifications: true,
  social: true,
  institutionBadge: false,
};

function extractBackendExtras(profile: SeekerProfileData): Partial<SeekerProfileExtras> {
  const p = profile as SeekerProfileData & {
    headline?: string;
    employmentType?: string;
    employmentTypes?: string[];
    workMode?: string;
    workModes?: string[];
    noticePeriod?: string;
    openToWork?: boolean;
    socialLinks?: {
      linkedin?: string;
      github?: string;
      portfolio?: string;
      twitter?: string;
      instagram?: string;
    };
  };
  const out: Partial<SeekerProfileExtras> = {};
  if (typeof p.headline === 'string' && p.headline) out.headline = p.headline;
  if (typeof p.employmentType === 'string' && p.employmentType) {
    out.employmentType = p.employmentType as SeekerProfileExtras['employmentType'];
  }
  if (Array.isArray(p.employmentTypes) && p.employmentTypes.length > 0) {
    out.employmentTypes = p.employmentTypes as SeekerProfileExtras['employmentTypes'];
    if (!out.employmentType) out.employmentType = out.employmentTypes[0];
  } else if (out.employmentType) {
    out.employmentTypes = [out.employmentType];
  }
  if (typeof p.workMode === 'string' && p.workMode) {
    out.workMode = p.workMode as SeekerProfileExtras['workMode'];
  }
  if (Array.isArray(p.workModes) && p.workModes.length > 0) {
    out.workModes = p.workModes as SeekerProfileExtras['workModes'];
    if (!out.workMode) out.workMode = out.workModes[0];
  } else if (out.workMode) {
    out.workModes = [out.workMode];
  }
  if (typeof p.noticePeriod === 'string' && p.noticePeriod) {
    out.noticePeriod = p.noticePeriod as SeekerProfileExtras['noticePeriod'];
  }
  if (typeof p.openToWork === 'boolean') out.openToWork = p.openToWork;
  if (p.socialLinks?.linkedin) out.linkedinUrl = p.socialLinks.linkedin;
  if (p.socialLinks?.github) out.githubUrl = p.socialLinks.github;
  if (p.socialLinks?.portfolio) out.portfolioUrl = p.socialLinks.portfolio;
  if (p.socialLinks?.twitter) out.twitterUrl = p.socialLinks.twitter;
  if (p.socialLinks?.instagram) out.instagramUrl = p.socialLinks.instagram;
  return out;
}

function createBlankExperience(): SeekerExperience {
  return { id: makeEntryId('exp'), role: '', company: '', location: '', startDate: '', endDate: '', isCurrent: false, description: '' };
}

function createBlankEducation(): SeekerEducation {
  return { id: makeEntryId('edu'), qualification: '', institution: '', passingYear: '', description: '' };
}

function createBlankCertification(): SeekerCertification {
  return { id: makeEntryId('cert'), title: '', issuer: '', issueYear: '', description: '' };
}

export function SeekerProfileV2({
  userId,
  profile,
  formData,
  updateField,
  onResetForm,
  onSave,
  onSavePatch,
  onOpenCvPreview,
}: SeekerProfileV2Props) {
  const t = useTranslations('SeekerWorkspace');
  const categoryT = useTranslations('Categories');

  const [previewAudience, setPreviewAudience] = useState<ProfilePreviewAudience>('employer');
  const isOwnerEditable = previewAudience === 'employer';
  const [availability, setAvailability] = useState<AvailabilityStatus>(profile.availability ?? 'open');
  const [availabilityMenuOpen, setAvailabilityMenuOpen] = useState(false);
  const [availabilitySaving, setAvailabilitySaving] = useState(false);
  const [availabilityError, setAvailabilityError] = useState<string | null>(null);
  const availabilityMenuRef = useRef<HTMLDivElement | null>(null);
  const [portfolioVisibility, setPortfolioVisibility] = useState<ProfileVisibility>(
    profile.visibility ?? 'private',
  );
  const [portfolioHandle, setPortfolioHandle] = useState<string>(profile.handle ?? '');
  const [portfolioIndexable, setPortfolioIndexable] = useState<boolean>(
    Boolean(profile.indexable),
  );
  const [portfolioSections, setPortfolioSections] = useState<PublicPortfolioSections>(() => ({
    ...DEFAULT_VISIBLE_SECTIONS,
    ...(profile.publicSections ?? {}),
    projects: profile.publicSections?.projects ?? DEFAULT_VISIBLE_SECTIONS.projects,
  }));
  const [visibilitySaving, setVisibilitySaving] = useState(false);
  const [visibilitySaveError, setVisibilitySaveError] = useState<string | null>(null);
  const [visibilitySaveSuccess, setVisibilitySaveSuccess] = useState(false);
  const [shareSheetOpen, setShareSheetOpen] = useState(false);
  const [activeSection, setActiveSection] = useState<EditableProfileSection | null>(null);
  const [editingIndex, setEditingIndex] = useState<number | null>(null);
  const [editingPrimaryEdu, setEditingPrimaryEdu] = useState(false);
  const [draftExp, setDraftExp] = useState<SeekerExperience>(() => createBlankExperience());
  const [draftEdu, setDraftEdu] = useState<SeekerEducation>(() => createBlankEducation());
  const [draftCert, setDraftCert] = useState<SeekerCertification>(() => createBlankCertification());
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [isDirty, setIsDirty] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [draftSavedAt, setDraftSavedAt] = useState<number | null>(null);
  const [showVerifiedInfo, setShowVerifiedInfo] = useState(false);
  const [avatarFailed, setAvatarFailed] = useState(false);
  const avatarImgRef = useRef<HTMLImageElement | null>(null);
  const [activeNavId, setActiveNavId] = useState<string>('section-hero');
  const [extras, setExtras] = useState<SeekerProfileExtras>(() => ({
    ...EMPTY_PROFILE_EXTRAS,
    ...extractBackendExtras(profile),
  }));
  const [draftExtras, setDraftExtras] = useState<SeekerProfileExtras>(extras);
  const [projects, setProjects] = useState<ProjectCardItem[]>([]);
  const [projectsLoading, setProjectsLoading] = useState(false);
  const [projectsError, setProjectsError] = useState<string | null>(null);
  const [projectDrawerOpen, setProjectDrawerOpen] = useState(false);
  const [editingProject, setEditingProject] = useState<PortfolioItem | null>(null);
  const [projectSaving, setProjectSaving] = useState(false);
  const [projectSaveError, setProjectSaveError] = useState<string | null>(null);
  const [projectToast, setProjectToast] = useState<{
    message: string;
    undoProjectId?: string;
  } | null>(null);

  const profileHandle = (portfolioHandle.trim().toLowerCase() || profile.handle || null);

  // Keep local visibility + availability state aligned with server profile reloads
  useEffect(() => {
    if (profile.availability) setAvailability(profile.availability);
    if (profile.visibility) setPortfolioVisibility(profile.visibility);
    if (typeof profile.handle === 'string') setPortfolioHandle(profile.handle);
    if (typeof profile.indexable === 'boolean') setPortfolioIndexable(profile.indexable);
    if (profile.publicSections) {
      setPortfolioSections({
        ...DEFAULT_VISIBLE_SECTIONS,
        ...profile.publicSections,
        projects: profile.publicSections.projects,
      });
    }
  }, [
    profile.availability,
    profile.visibility,
    profile.handle,
    profile.indexable,
    profile.publicSections,
  ]);

  // Close availability menu on outside click or Escape
  useEffect(() => {
    if (!availabilityMenuOpen) return;
    const onPointerDown = (event: MouseEvent) => {
      if (
        availabilityMenuRef.current &&
        !availabilityMenuRef.current.contains(event.target as Node)
      ) {
        setAvailabilityMenuOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setAvailabilityMenuOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [availabilityMenuOpen]);

  const mapVisibilityErrorCode = (code: string): string => {
    if (code === 'HANDLE_TAKEN') return t('visibilityHandleTakenError');
    if (code === 'PORTFOLIO_AGE_INELIGIBLE') return t('visibilityAgeIneligibleError');
    return t('visibilitySaveError');
  };

  const handleVisibilityChange = (patch: Partial<VisibilityToggleBarPatch>) => {
    setVisibilitySaveSuccess(false);
    setVisibilitySaveError(null);
    if (patch.visibility !== undefined) setPortfolioVisibility(patch.visibility);
    if (patch.handle !== undefined) setPortfolioHandle(patch.handle);
    if (patch.indexable !== undefined) setPortfolioIndexable(patch.indexable);
    if (patch.publicSections !== undefined) setPortfolioSections(patch.publicSections);
  };

  const handleSaveVisibility = async () => {
    setVisibilitySaving(true);
    setVisibilitySaveError(null);
    setVisibilitySaveSuccess(false);
    const trimmedHandle = portfolioHandle.trim().toLowerCase();
    const res = await updateSeekerVisibilityApi({
      ...(trimmedHandle ? { handle: trimmedHandle } : {}),
      visibility: portfolioVisibility,
      indexable: portfolioIndexable,
      availability,
      publicSections: portfolioSections,
    });
    setVisibilitySaving(false);
    if (!res.ok) {
      setVisibilitySaveError(mapVisibilityErrorCode(res.code));
      return;
    }
    setPortfolioVisibility(res.data.visibility);
    setPortfolioHandle(res.data.handle ?? '');
    setPortfolioIndexable(res.data.indexable);
    setAvailability(res.data.availability);
    setPortfolioSections({
      ...DEFAULT_VISIBLE_SECTIONS,
      ...res.data.publicSections,
      projects: res.data.publicSections.projects,
    });
    setVisibilitySaveSuccess(true);
  };

  const handleSelectAvailability = async (next: AvailabilityStatus) => {
    setAvailabilityMenuOpen(false);
    if (next === availability || availabilitySaving) return;
    const previous = availability;
    setAvailability(next);
    setAvailabilityError(null);
    setAvailabilitySaving(true);
    const trimmedHandle = portfolioHandle.trim().toLowerCase();
    const res = await updateSeekerVisibilityApi({
      ...(trimmedHandle ? { handle: trimmedHandle } : {}),
      visibility: portfolioVisibility,
      indexable: portfolioIndexable,
      availability: next,
      publicSections: portfolioSections,
    });
    setAvailabilitySaving(false);
    if (!res.ok) {
      setAvailability(previous);
      setAvailabilityError(t('availabilitySaveError'));
    }
  };

  const portfolioHiddenReason: 'profile_private' | 'projects_section_off' | null =
    portfolioVisibility !== 'public'
      ? 'profile_private'
      : !portfolioSections.projects
        ? 'projects_section_off'
        : null;

  const hasPublicProjectHidden =
    isOwnerEditable &&
    Boolean(portfolioHiddenReason) &&
    projects.some((item) => item.visibility === 'public');

  const isEligibleForPublic = isEligibleForPublicPortfolio(profile.dob);

  const jumpToVisibilitySection = () => {
    setShareSheetOpen(false);
    setActiveNavId('section-privacy');
    const el = document.getElementById('section-public-portfolio');
    el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const loadProjects = useMemo(
    () => async (audience: ProfilePreviewAudience) => {
      if (!userId) return;
      setProjectsLoading(true);
      setProjectsError(null);
      try {
        const endpoint =
          audience === 'public'
            ? '/api/bff/profiles/seeker/me/projects/preview?audience=public'
            : '/api/bff/profiles/seeker/me/projects';
        const res = await fetch(endpoint, { cache: 'no-store' });
        if (!res.ok) {
          throw new Error(`HTTP ${res.status}`);
        }
        const data = (await res.json()) as ProjectCardItem[];
        setProjects(Array.isArray(data) ? data : []);
      } catch {
        setProjectsError(t('featuredProjectsError'));
      } finally {
        setProjectsLoading(false);
      }
    },
    [userId, t],
  );

  useEffect(() => {
    void loadProjects(previewAudience);
  }, [previewAudience, loadProjects]);

  const handleSaveProject = async (item: PortfolioItem, isEdit: boolean): Promise<boolean> => {
    setProjectSaving(true);
    setProjectSaveError(null);
    try {
      const endpoint = isEdit
        ? `/api/bff/profiles/seeker/me/projects/${encodeURIComponent(item.id)}`
        : '/api/bff/profiles/seeker/me/projects';
      const res = await fetch(endpoint, {
        method: isEdit ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(item),
      });
      if (res.status === 409) {
        const payload = (await res.json().catch(() => null)) as { code?: string } | null;
        setProjectSaveError(
          payload?.code === 'MAX_FEATURED_PROJECTS'
            ? t('projectMaxFeaturedError')
            : t('projectSaveFailedError'),
        );
        return false;
      }
      if (res.status === 403) {
        const payload = (await res.json().catch(() => null)) as { code?: string } | null;
        setProjectSaveError(
          payload?.code === 'MEDIA_OWNERSHIP_DENIED'
            ? t('projectMediaOwnershipError')
            : t('projectSaveFailedError'),
        );
        return false;
      }
      if (!res.ok) {
        const payload = (await res.json().catch(() => null)) as { code?: string } | null;
        setProjectSaveError(
          payload?.code
            ? `${t('projectSaveFailedError')} (${payload.code})`
            : t('projectSaveFailedError'),
        );
        return false;
      }
      setProjectDrawerOpen(false);
      setEditingProject(null);
      await loadProjects(previewAudience);
      return true;
    } catch {
      setProjectSaveError(t('projectSaveFailedError'));
      return false;
    } finally {
      setProjectSaving(false);
    }
  };

  const handleDeleteProject = async (item: ProjectCardItem) => {
    setProjectSaving(true);
    setProjectSaveError(null);
    try {
      const res = await fetch(
        `/api/bff/profiles/seeker/me/projects/${encodeURIComponent(item.id)}`,
        { method: 'DELETE' },
      );
      if (!res.ok) {
        setProjectSaveError(t('projectSaveFailedError'));
        return;
      }
      setProjectDrawerOpen(false);
      setEditingProject(null);
      setProjectToast({ message: t('projectDeletedToast'), undoProjectId: item.id });
      await loadProjects(previewAudience);
    } catch {
      setProjectSaveError(t('projectSaveFailedError'));
    } finally {
      setProjectSaving(false);
    }
  };

  const handleRestoreProject = async (projectId: string) => {
    try {
      const res = await fetch(
        `/api/bff/profiles/seeker/me/projects/${encodeURIComponent(projectId)}/restore`,
        { method: 'POST' },
      );
      if (!res.ok) {
        setProjectToast({ message: t('projectSaveFailedError') });
        return;
      }
      const data = (await res.json().catch(() => null)) as {
        unfeaturedOnRestore?: boolean;
      } | null;
      setProjectToast({
        message: data?.unfeaturedOnRestore
          ? t('projectRestoredUnfeaturedToast')
          : t('projectRestoredToast'),
      });
      await loadProjects(previewAudience);
    } catch {
      setProjectToast({ message: t('projectSaveFailedError') });
    }
  };

  useEffect(() => {
    setAvatarFailed(false);
    const el = avatarImgRef.current;
    if (el && el.complete && el.naturalWidth === 0) {
      setAvatarFailed(true);
    }
  }, [profile.avatar]);

  useEffect(() => {
    const local = readProfileExtras(userId);
    const backend = extractBackendExtras(profile);
    const merged: SeekerProfileExtras = {
      ...EMPTY_PROFILE_EXTRAS,
      ...local,
      ...backend,
    };
    setExtras(merged);
    setDraftExtras(merged);
  }, [userId, profile]);

  const strength = useMemo(() => computeStrengthV2(profile), [profile]);
  const nextStep = useMemo(() => getNextBestStep(profile), [profile]);
  const collar = useMemo(
    () => getCollarVariant(profile.preferredCategories, availability),
    [profile.preferredCategories, availability],
  );

  const isSystemVerified = Boolean(profile.isVerified || profile.aadhaarVerified);
  const locationText = [profile.city, profile.state].filter(Boolean).join(', ');
  const headline = extras.headline || profile.currentRole || profile.qualification || t('roleFresher');
  const initial = (profile.name?.trim().charAt(0) || 'U').toUpperCase();

  // Persist local draft when editing a section
  useEffect(() => {
    if (!activeSection || !isDirty || !userId) return;
    const key = getLocalDraftStorageKey(userId, activeSection);
    const savedAt = writeLocalDraft(key, formData);
    setDraftSavedAt(savedAt);
  }, [activeSection, isDirty, formData, userId]);

  const openSection = (section: EditableProfileSection, index: number | null = null) => {
    if (section === 'projects') {
      setEditingProject(null);
      setProjectSaveError(null);
      setProjectDrawerOpen(true);
      return;
    }
    onResetForm();
    setDraftExtras(extras);
    setFieldErrors({});
    setSaveError(null);
    setIsDirty(false);
    setEditingIndex(index);
    setEditingPrimaryEdu(false);

    if (section === 'experience') {
      const existingList = profile.experiences ?? [];
      setDraftExp(index !== null && existingList[index] ? { ...existingList[index] } : createBlankExperience());
    } else if (section === 'education') {
      const existingList = profile.educations ?? [];
      setDraftEdu(index !== null && existingList[index] ? { ...existingList[index] } : createBlankEducation());
    } else if (section === 'certifications') {
      const existingList = profile.certifications ?? [];
      setDraftCert(index !== null && existingList[index] ? { ...existingList[index] } : createBlankCertification());
    }

    const existing = userId
      ? readLocalDraft<Partial<SeekerFormData>>(getLocalDraftStorageKey(userId, section))
      : null;
    setDraftSavedAt(existing ? existing.savedAt : null);
    setActiveSection(section);
  };

  const closeSection = () => {
    if (activeSection && userId) {
      clearLocalDraft(getLocalDraftStorageKey(userId, activeSection));
    }
    onResetForm();
    setEditingIndex(null);
    setEditingPrimaryEdu(false);
    setFieldErrors({});
    setIsDirty(false);
    setSaveError(null);
    setDraftSavedAt(null);
    setActiveSection(null);
  };

  const openPrimaryEducationEdit = () => {
    onResetForm();
    setFieldErrors({});
    setSaveError(null);
    setIsDirty(false);
    setEditingIndex(null);
    setEditingPrimaryEdu(true);
    setDraftEdu({
      id: 'primary-edu',
      qualification: profile.qualification ?? '',
      institution: profile.institution ?? '',
      passingYear: profile.graduationYear ?? '',
      description: '',
    });
    setDraftSavedAt(null);
    setActiveSection('education');
  };

  const handleFieldUpdate = <K extends keyof SeekerFormData>(key: K, value: SeekerFormData[K]) => {
    setIsDirty(true);
    updateField(key, value);
  };

  const finalizeClose = () => {
    if (activeSection && userId) {
      clearLocalDraft(getLocalDraftStorageKey(userId, activeSection));
    }
    setEditingIndex(null);
    setEditingPrimaryEdu(false);
    setFieldErrors({});
    setIsDirty(false);
    setDraftSavedAt(null);
    setActiveSection(null);
  };

  const runSavePatch = async (patch?: Partial<SeekerFormData>): Promise<SaveProfileResult> => {
    if (patch && onSavePatch) {
      return onSavePatch(patch);
    }
    const result = await onSave({ preventDefault: () => undefined });
    if (result && typeof result === 'object' && 'ok' in result) {
      return result;
    }
    return { ok: true };
  };

  const handleSaveSection = async () => {
    setSaveError(null);
    setFieldErrors({});

    if (activeSection === 'social') {
      const linkErrors = validateSocialLinks(draftExtras);
      if (Object.keys(linkErrors).length > 0) {
        const translated: Record<string, string> = {};
        for (const [k, code] of Object.entries(linkErrors)) {
          translated[k] = t(code);
        }
        setFieldErrors(translated);
        setSaveError(t('valUrl'));
        return;
      }
      const savedExtras = writeProfileExtras(userId, draftExtras);
      setExtras(savedExtras);
      setDraftExtras(savedExtras);
      finalizeClose();
      return;
    }

    if (activeSection === 'experience') {
      const errs: Record<string, string> = {};
      if (!draftExp.role.trim()) errs.role = t('valRole');
      if (!draftExp.company.trim()) errs.company = t('valCompany');
      if (Object.keys(errs).length > 0) {
        setFieldErrors(errs);
        setSaveError(Object.values(errs)[0] ?? t('valGeneric'));
        return;
      }
      const currentList = [...(profile.experiences ?? [])];
      const nextEntry: SeekerExperience = { ...draftExp, role: draftExp.role.trim(), company: draftExp.company.trim() };
      if (editingIndex !== null && currentList[editingIndex]) {
        currentList[editingIndex] = nextEntry;
      } else {
        currentList.push(nextEntry);
      }
      setIsSaving(true);
      try {
        updateField('formExperiences', currentList);
        const result = await runSavePatch({ formExperiences: currentList });
        if (!result.ok) {
          if (result.fieldErrors) setFieldErrors(result.fieldErrors);
          setSaveError(result.message || t('saveFailed'));
          return;
        }
        finalizeClose();
      } catch (err) {
        setSaveError(err instanceof Error ? err.message : t('saveFailed'));
      } finally {
        setIsSaving(false);
      }
      return;
    }

    if (activeSection === 'education') {
      const errs: Record<string, string> = {};
      if (!draftEdu.qualification.trim()) errs.qualification = t('valQualification');
      if (!draftEdu.institution.trim()) errs.institution = t('valInstitution');
      if (!isValidOptionalYear(draftEdu.passingYear)) errs.passingYear = t('valYear');
      if (Object.keys(errs).length > 0) {
        setFieldErrors(errs);
        setSaveError(Object.values(errs)[0] ?? t('valGeneric'));
        return;
      }
      if (editingPrimaryEdu) {
        const qual = draftEdu.qualification.trim();
        const inst = draftEdu.institution.trim();
        const yr = (draftEdu.passingYear ?? '').trim();
        const desc = (draftEdu.description ?? '').trim();
        setIsSaving(true);
        try {
          if (desc) {
            // Promote legacy row into educations[] so Markdown description persists & renders cleanly
            const promoted: SeekerEducation = {
              id: makeEntryId('edu'),
              qualification: qual,
              institution: inst,
              passingYear: yr,
              description: desc,
            };
            const nextList = [promoted, ...(profile.educations ?? [])];
            updateField('formQualification', '');
            updateField('formInstitution', '');
            updateField('formGraduationYear', '');
            updateField('formEducations', nextList);
            const result = await runSavePatch({
              formQualification: '',
              formInstitution: '',
              formGraduationYear: '',
              formEducations: nextList,
            });
            if (!result.ok) {
              if (result.fieldErrors) setFieldErrors(result.fieldErrors);
              setSaveError(result.message || t('saveFailed'));
              return;
            }
          } else {
            updateField('formQualification', qual);
            updateField('formInstitution', inst);
            updateField('formGraduationYear', yr);
            const result = await runSavePatch({
              formQualification: qual,
              formInstitution: inst,
              formGraduationYear: yr,
            });
            if (!result.ok) {
              if (result.fieldErrors) setFieldErrors(result.fieldErrors);
              setSaveError(result.message || t('saveFailed'));
              return;
            }
          }
          finalizeClose();
        } catch (err) {
          setSaveError(err instanceof Error ? err.message : t('saveFailed'));
        } finally {
          setIsSaving(false);
        }
        return;
      }
      const currentList = [...(profile.educations ?? [])];
      const nextEntry: SeekerEducation = {
        ...draftEdu,
        qualification: draftEdu.qualification.trim(),
        institution: draftEdu.institution.trim(),
        passingYear: (draftEdu.passingYear ?? '').trim(),
      };
      if (editingIndex !== null && currentList[editingIndex]) {
        currentList[editingIndex] = nextEntry;
      } else {
        currentList.push(nextEntry);
      }
      setIsSaving(true);
      try {
        updateField('formEducations', currentList);
        const result = await runSavePatch({ formEducations: currentList });
        if (!result.ok) {
          if (result.fieldErrors) setFieldErrors(result.fieldErrors);
          setSaveError(result.message || t('saveFailed'));
          return;
        }
        finalizeClose();
      } catch (err) {
        setSaveError(err instanceof Error ? err.message : t('saveFailed'));
      } finally {
        setIsSaving(false);
      }
      return;
    }

    if (activeSection === 'certifications') {
      const errs: Record<string, string> = {};
      if (!draftCert.title.trim()) errs.title = t('valCertTitle');
      if (!draftCert.issuer.trim()) errs.issuer = t('valCertIssuer');
      if (!isValidOptionalYear(draftCert.issueYear)) errs.issueYear = t('valYear');
      if (Object.keys(errs).length > 0) {
        setFieldErrors(errs);
        setSaveError(Object.values(errs)[0] ?? t('valGeneric'));
        return;
      }
      const currentList = [...(profile.certifications ?? [])];
      const nextEntry: SeekerCertification = {
        ...draftCert,
        title: draftCert.title.trim(),
        issuer: draftCert.issuer.trim(),
        issueYear: (draftCert.issueYear ?? '').trim(),
      };
      if (editingIndex !== null && currentList[editingIndex]) {
        currentList[editingIndex] = nextEntry;
      } else {
        currentList.push(nextEntry);
      }
      setIsSaving(true);
      try {
        updateField('formCertifications', currentList);
        const result = await runSavePatch({ formCertifications: currentList });
        if (!result.ok) {
          if (result.fieldErrors) setFieldErrors(result.fieldErrors);
          setSaveError(result.message || t('saveFailed'));
          return;
        }
        finalizeClose();
      } catch (err) {
        setSaveError(err instanceof Error ? err.message : t('saveFailed'));
      } finally {
        setIsSaving(false);
      }
      return;
    }

    setIsSaving(true);
    try {
      const patch: Partial<SeekerFormData> = {};
      if (activeSection === 'hero') {
        patch.formHeadline = draftExtras.headline.trim();
      } else if (activeSection === 'preferences') {
        patch.formEmploymentTypes = draftExtras.employmentTypes;
        patch.formWorkModes = draftExtras.workModes;
        if (draftExtras.noticePeriod) patch.formNoticePeriod = draftExtras.noticePeriod;
      }
      const result = await runSavePatch(Object.keys(patch).length > 0 ? patch : undefined);
      if (!result.ok) {
        if (result.fieldErrors) setFieldErrors(result.fieldErrors);
        setSaveError(result.message || t('saveFailed'));
        return;
      }
      if (activeSection === 'preferences' || activeSection === 'hero') {
        const savedExtras = writeProfileExtras(userId, draftExtras);
        setExtras(savedExtras);
      }
      finalizeClose();
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : t('saveFailed'));
    } finally {
      setIsSaving(false);
    }
  };

  const handleDeleteEntry = async () => {
    if (activeSection === 'education' && editingPrimaryEdu) {
      setSaveError(null);
      setIsSaving(true);
      try {
        updateField('formQualification', '');
        updateField('formInstitution', '');
        updateField('formGraduationYear', '');
        const result = await runSavePatch({
          formQualification: '',
          formInstitution: '',
          formGraduationYear: '',
        });
        if (!result.ok) {
          setSaveError(result.message || t('saveFailed'));
          return;
        }
        finalizeClose();
      } catch (err) {
        setSaveError(err instanceof Error ? err.message : t('saveFailed'));
      } finally {
        setIsSaving(false);
      }
      return;
    }
    if (editingIndex === null) return;
    setSaveError(null);
    setIsSaving(true);
    try {
      if (activeSection === 'experience') {
        const nextList = (profile.experiences ?? []).filter((_, idx) => idx !== editingIndex);
        updateField('formExperiences', nextList);
        const result = await runSavePatch({ formExperiences: nextList });
        if (!result.ok) {
          setSaveError(result.message || t('saveFailed'));
          return;
        }
      } else if (activeSection === 'education') {
        const nextList = (profile.educations ?? []).filter((_, idx) => idx !== editingIndex);
        updateField('formEducations', nextList);
        const result = await runSavePatch({ formEducations: nextList });
        if (!result.ok) {
          setSaveError(result.message || t('saveFailed'));
          return;
        }
      } else if (activeSection === 'certifications') {
        const nextList = (profile.certifications ?? []).filter((_, idx) => idx !== editingIndex);
        updateField('formCertifications', nextList);
        const result = await runSavePatch({ formCertifications: nextList });
        if (!result.ok) {
          setSaveError(result.message || t('saveFailed'));
          return;
        }
      }
      finalizeClose();
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : t('saveFailed'));
    } finally {
      setIsSaving(false);
    }
  };

  const availabilityLabel =
    availability === 'freelance'
      ? t('v2AvailFreelance')
      : availability === 'not_looking'
        ? t('v2AvailNotLooking')
        : t('v2AvailOpen');

  const collarBadgeLabel =
    collar === 'freelance'
      ? t('v2CollarFreelance')
      : collar === 'white'
        ? t('v2CollarWhite')
        : collar === 'grey'
          ? t('v2CollarGrey')
          : t('v2CollarBlue');

  const nextStepCopy: Record<typeof nextStep.key, string> = {
    'add-photo': t('v2NextStepPhoto'),
    'add-skill': t('v2NextStepSkill'),
    'add-experience': t('v2NextStepExperience'),
    'add-cert': t('v2NextStepCert'),
    'add-bio': t('v2NextStepBio'),
    complete: t('v2NextStepComplete'),
  };

  const sectionBtnClass =
    'inline-flex size-10 shrink-0 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-600 transition-colors hover:border-slate-300 hover:bg-slate-50 hover:text-slate-900 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C2410C]/25';

  const experiences = profile.experiences ?? [];
  const educations = profile.educations ?? [];
  const certifications = profile.certifications ?? [];
  const durationFmt = useMemo(
    () => ({
      year: (count: number) => t('durationYears', { count }),
      month: (count: number) => t('durationMonths', { count }),
    }),
    [t],
  );
  const totalExperienceText = useMemo(
    () => formatDurationWithTranslator(calculateTotalExperience(experiences), durationFmt),
    [experiences, durationFmt],
  );
  const shareExperienceText = totalExperienceText
    ? t('shareExperienceLabel', { duration: totalExperienceText })
    : '';

  const quickLinks = [
    { id: 'section-hero', label: t('navQuickOverview'), done: Boolean(profile.name && profile.avatar) },
    { id: 'section-about', label: t('navQuickAbout'), done: Boolean(profile.bio?.trim()) },
    { id: 'section-projects', label: t('navQuickProjects'), done: projects.length > 0 },
    { id: 'section-experience', label: t('navQuickProof'), done: experiences.length > 0 },
    { id: 'section-education', label: t('navQuickEducation'), done: Boolean(profile.qualification || educations.length > 0) },
    { id: 'section-certifications', label: t('navQuickCerts'), done: certifications.length > 0 },
    { id: 'section-skills', label: t('navQuickSkills'), done: profile.skills.length > 0 },
    { id: 'section-social', label: t('navQuickSocial'), done: hasAnySocialLink(extras) },
    ...(previewAudience === 'employer'
      ? [
          { id: 'section-interests', label: t('navQuickInterests'), done: profile.preferredCategories.length > 0 },
          { id: 'section-locations', label: t('navQuickLocations'), done: profile.preferredLocations.length > 0 || profile.willingToRelocate },
          { id: 'section-preferences', label: t('navQuickWorkPrefs'), done: Boolean(extras.employmentType || extras.workMode || extras.noticePeriod) },
          { id: 'section-privacy', label: t('v2PrivacySectionTitle'), done: Boolean(profile.dpdpConsentGiven) },
        ]
      : []),
  ] as const;

  const modalTitle =
    activeSection === 'experience'
      ? editingIndex !== null
        ? t('editExperienceTitle')
        : t('addExperienceTitle')
      : activeSection === 'education'
        ? editingIndex !== null || editingPrimaryEdu
          ? t('editEducationTitle')
          : t('addEducationTitle')
        : activeSection === 'certifications'
          ? editingIndex !== null
            ? t('editCertificationTitle')
            : t('addCertificationTitle')
          : activeSection
            ? t(SECTION_TITLE_KEYS[activeSection])
            : '';

  const isSingleEntryEdit =
    (editingIndex !== null &&
      (activeSection === 'experience' || activeSection === 'education' || activeSection === 'certifications')) ||
    (activeSection === 'education' && editingPrimaryEdu);

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      {/* Top Preview Audience Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          role="tablist"
          aria-label={t('v2PreviewAsLabel')}
          className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-slate-100 p-1"
        >
          <span className="inline-flex items-center gap-1.5 px-2.5 text-xs font-semibold text-slate-600">
            <Eye className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{t('v2PreviewAsLabel')}</span>
          </span>
          {(
            [
              { id: 'employer' as const, label: t('v2PreviewEmployer') },
              { id: 'public' as const, label: t('v2PreviewPublic') },
            ] as const
          ).map(({ id, label }) => {
            const active = previewAudience === id;
            return (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setPreviewAudience(id)}
                className={`min-h-8 rounded-lg px-3.5 text-xs font-semibold transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C2410C]/25 ${
                  active
                    ? 'bg-white text-slate-900 ring-1 ring-slate-200'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {label}
              </button>
            );
          })}
        </div>

        <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1.5 text-xs font-medium text-emerald-900">
          <Lock className="h-3.5 w-3.5 shrink-0 text-emerald-700" aria-hidden="true" />
          <span>{t('hardInvariant1Notice')}</span>
        </span>
      </div>

      {/* Main Layout */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[232px_minmax(0,1fr)] lg:items-start">
        {/* LEFT STICKY QUICK-JUMP NAVIGATION RAIL */}
        <aside className="lg:sticky lg:top-20">
          <nav
            aria-label={t('navQuickSections')}
            className="space-y-3 rounded-2xl border border-slate-200 bg-white p-3"
          >
            <div className="space-y-2 px-2 pt-1">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-600">
                  {t('navQuickSections')}
                </span>
                <span className="rounded-md bg-orange-50 px-1.5 py-0.5 text-xs font-semibold tabular-nums text-[#C2410C]">
                  {strength}%
                </span>
              </div>
              <div
                role="progressbar"
                aria-valuenow={strength}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-label={t('profileStrengthLabel')}
                className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100"
              >
                <div
                  className="h-full rounded-full bg-[#C2410C] transition-all duration-300 motion-reduce:transition-none"
                  style={{ width: `${strength}%` }}
                />
              </div>
            </div>

            <ul className="flex gap-1 overflow-x-auto pb-1 lg:flex-col lg:gap-0.5 lg:overflow-visible lg:pb-0">
              {quickLinks.map((item) => {
                const isActive = activeNavId === item.id;
                return (
                  <li key={item.id} className="shrink-0 lg:shrink">
                    <a
                      href={`#${item.id}`}
                      onClick={() => setActiveNavId(item.id)}
                      className={`group flex min-h-10 items-center justify-between gap-2.5 rounded-xl px-2.5 text-xs font-medium transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C2410C]/25 ${
                        isActive
                          ? 'bg-slate-100 font-semibold text-slate-900'
                          : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                      }`}
                    >
                      <span className="inline-flex items-center gap-2.5">
                        <span
                          aria-hidden="true"
                          className={`size-2 shrink-0 rounded-full transition-colors ${
                            item.done
                              ? 'bg-emerald-500'
                              : isActive
                                ? 'border-2 border-[#C2410C] bg-white'
                                : 'border border-slate-300 bg-white group-hover:border-slate-400'
                          }`}
                        />
                        <span>{item.label}</span>
                      </span>
                    </a>
                  </li>
                );
              })}
            </ul>

            <div className="hidden space-y-2 border-t border-slate-100 pt-3 lg:block">
              {onOpenCvPreview && (
                <button
                  type="button"
                  onClick={onOpenCvPreview}
                  className="flex min-h-10 w-full items-center justify-between gap-2 rounded-xl bg-slate-50 px-3 text-xs font-semibold text-slate-800 transition-colors hover:bg-slate-100 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C2410C]/25"
                >
                  <span className="inline-flex items-center gap-2">
                    <FileText className="h-3.5 w-3.5 text-[#C2410C]" aria-hidden="true" />
                    <span>{t('digitalCv')}</span>
                  </span>
                  <ArrowRight className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                </button>
              )}
              <div className="flex items-start gap-2 rounded-xl bg-emerald-50 px-2.5 py-2 text-xs leading-snug text-emerald-900">
                <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-700" aria-hidden="true" />
                <span>{t('statPrivacyStatus')}</span>
              </div>
            </div>
          </nav>
        </aside>

        {/* MAIN CONTENT CANVAS */}
        <div className="min-w-0 space-y-5">
          {/* Profile Identity Hero */}
          <section
            id="section-hero"
            className="scroll-mt-24 rounded-3xl border border-slate-200 bg-white"
          >
            <div className="overflow-hidden rounded-t-3xl">
              <ProfileCover url={profile.coverUrl} />
            </div>
            <div className="relative px-5 pb-6 sm:px-8 sm:pb-7">
              <div className="flex flex-wrap items-end justify-between gap-4">
                <div className="-mt-12 grid size-24 shrink-0 place-items-center overflow-hidden rounded-full border-4 border-white bg-orange-50 ring-1 ring-slate-200 sm:-mt-14 sm:size-28">
                  {profile.avatar && !avatarFailed ? (
                    <img
                      ref={avatarImgRef}
                      src={profile.avatar}
                      alt={profile.name}
                      onError={() => setAvatarFailed(true)}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <span className="text-3xl font-bold tracking-tight text-[#C2410C]">{initial}</span>
                  )}
                </div>

                <div className="flex items-center gap-2 pt-3">
                  {isOwnerEditable && (
                    <>
                      <AddProfileSectionDropdown
                        onSelectSection={(section) => openSection(section, null)}
                        completed={{
                          about: Boolean(profile.bio?.trim()),
                          projects: projects.length > 0,
                          experience: experiences.length > 0,
                          education: Boolean(profile.qualification || educations.length > 0),
                          certifications: certifications.length > 0,
                          skills: profile.skills.length > 0,
                          preferences: profile.preferredCategories.length > 0,
                          social: hasAnySocialLink(extras),
                          privacy: Boolean(profile.dpdpConsentGiven),
                        }}
                      />
                      <button
                        type="button"
                        aria-label={t('editProfile')}
                        title={t('editProfile')}
                        onClick={() => openSection('hero')}
                        className={sectionBtnClass}
                      >
                        <Edit3 className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </>
                  )}
                  {isOwnerEditable && (
                    <a
                      href="#section-public-portfolio"
                      onClick={() => setActiveNavId('section-privacy')}
                      title={t('visibilityTitle')}
                      className={`inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-full border px-3 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C2410C]/25 ${
                        portfolioVisibility === 'public'
                          ? 'border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                          : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      {portfolioVisibility === 'public' ? (
                        <Globe className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" />
                      ) : (
                        <Lock className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
                      )}
                      <span>
                        {portfolioVisibility === 'public'
                          ? t('visibilityStatusPublic')
                          : t('visibilityStatusPrivate')}
                      </span>
                    </a>
                  )}
                  <button
                    type="button"
                    aria-label={t('shareProfileBtn')}
                    title={t('shareProfileBtn')}
                    onClick={() => setShareSheetOpen(true)}
                    className={sectionBtnClass}
                  >
                    <Link2 className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              </div>

              <div className="mt-4 min-w-0 space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
                    {profile.name}
                  </h1>
                  {isSystemVerified && (
                    <div className="relative">
                      <button
                        type="button"
                        onClick={() => setShowVerifiedInfo((v) => !v)}
                        aria-expanded={showVerifiedInfo}
                        className="inline-flex min-h-7 items-center gap-1 rounded-full bg-emerald-50 px-2.5 text-xs font-semibold text-emerald-800 transition-colors hover:bg-emerald-100 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600/30"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" />
                        <span>{t('verified')}</span>
                      </button>
                      {showVerifiedInfo && (
                        <div
                          role="tooltip"
                          className="absolute left-0 top-9 z-20 w-64 rounded-2xl border border-slate-200 bg-white p-3.5 text-xs leading-relaxed text-slate-700 shadow-lg"
                        >
                          {t('v2VerifiedExplain')}
                        </div>
                      )}
                    </div>
                  )}
                </div>

                <p className="text-base font-medium text-slate-600">{headline}</p>

                <div className="flex flex-wrap items-center gap-x-3 gap-y-2 pt-1 text-xs text-slate-600">
                  {locationText && (
                    <span className="inline-flex items-center gap-1.5 font-medium">
                      <MapPin className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                      <span>{locationText}</span>
                    </span>
                  )}
                  <div ref={availabilityMenuRef} className="relative">
                    <button
                      type="button"
                      aria-haspopup="menu"
                      aria-expanded={availabilityMenuOpen}
                      aria-label={t('availabilityMenuLabel')}
                      disabled={!isOwnerEditable || availabilitySaving}
                      onClick={() => setAvailabilityMenuOpen((prev) => !prev)}
                      className="inline-flex min-h-9 items-center gap-1.5 rounded-full bg-slate-100 px-3 font-semibold text-slate-800 transition-colors hover:bg-slate-200 disabled:cursor-default disabled:opacity-75 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C2410C]/25"
                    >
                      <span
                        aria-hidden="true"
                        className={`h-2 w-2 rounded-full ${
                          availability === 'open'
                            ? 'bg-emerald-600'
                            : availability === 'freelance'
                              ? 'bg-[#C2410C]'
                              : 'bg-slate-400'
                        }`}
                      />
                      <span>{availabilityLabel}</span>
                    </button>
                    {availabilityMenuOpen && isOwnerEditable && (
                      <div
                        role="menu"
                        aria-label={t('availabilityMenuLabel')}
                        className="absolute left-0 top-11 z-40 w-52 rounded-2xl border border-slate-200 bg-white p-1.5 shadow-lg"
                      >
                        {(
                          [
                            ['open', 'bg-emerald-600', t('v2AvailOpen')],
                            ['freelance', 'bg-[#C2410C]', t('v2AvailFreelance')],
                            ['not_looking', 'bg-slate-400', t('v2AvailNotLooking')],
                          ] as const
                        ).map(([value, dotClass, label]) => (
                          <button
                            key={value}
                            type="button"
                            role="menuitemradio"
                            aria-checked={availability === value}
                            onClick={() => void handleSelectAvailability(value)}
                            className={`flex min-h-11 w-full items-center gap-2.5 rounded-xl px-3 text-left text-xs font-semibold transition-colors cursor-pointer ${
                              availability === value
                                ? 'bg-orange-50 text-[#9A3412]'
                                : 'text-slate-700 hover:bg-slate-100'
                            }`}
                          >
                            <span aria-hidden="true" className={`h-2 w-2 shrink-0 rounded-full ${dotClass}`} />
                            <span>{label}</span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                  {availabilityError && (
                    <span role="alert" className="text-xs font-medium text-red-700">
                      {availabilityError}
                    </span>
                  )}
                </div>

                {hasAnySocialLink(extras) && (
                  <div className="pt-2">
                    <SocialLinksStrip extras={extras} compact />
                  </div>
                )}
              </div>
            </div>
          </section>

          {/* Compact Next Best Step Callout */}
          {isOwnerEditable && nextStep.key !== 'complete' && (
            <section className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 sm:flex-row sm:items-center sm:justify-between sm:px-5">
              <div>
                <p className="text-xs font-semibold text-[#C2410C]">
                  {t('v2NextBestStepHeading')}
                </p>
                <p className="mt-0.5 text-sm font-medium text-slate-700">
                  {nextStepCopy[nextStep.key]}
                </p>
              </div>
              <button
                type="button"
                onClick={() => openSection(nextStep.section, null)}
                className="inline-flex min-h-11 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl bg-slate-900 px-4 text-xs font-semibold text-white transition-colors hover:bg-slate-800 cursor-pointer"
              >
                <span>{t('v2DoNextStepCta')}</span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </section>
          )}

          {/* ABOUT (Standalone card) */}
          <section
            id="section-about"
            className="scroll-mt-24 space-y-3 rounded-3xl border border-slate-200 bg-white p-5 sm:p-7"
          >
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-lg font-semibold tracking-tight text-slate-900">{t('secBio')}</h2>
              {isOwnerEditable && (
                <button
                  type="button"
                  aria-label={t('editProfile')}
                  title={t('editProfile')}
                  onClick={() => openSection('about')}
                  className={sectionBtnClass}
                >
                  <Edit3 className="h-4 w-4" aria-hidden="true" />
                </button>
              )}
            </div>
            {profile.bio ? (
              <SafeMarkdownText content={profile.bio} />
            ) : (
              <p className="text-sm leading-relaxed text-slate-500">{t('previewNoBioYet')}</p>
            )}
          </section>

          {/* WARNING: Public project hidden because profile is private or Projects section is off */}
          {hasPublicProjectHidden && (
            <div
              role="note"
              className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs font-medium text-amber-950"
            >
              <span>
                {portfolioHiddenReason === 'profile_private'
                  ? t('projectPublicProfilePrivateWarning')
                  : t('projectPublicSectionOffWarning')}
              </span>
              <button
                type="button"
                onClick={jumpToVisibilitySection}
                className="inline-flex min-h-9 shrink-0 items-center rounded-full border border-amber-300 bg-white px-3.5 text-xs font-semibold text-amber-900 hover:bg-amber-100 cursor-pointer"
              >
                {t('projectOpenVisibilityCta')}
              </button>
            </div>
          )}

          {/* FEATURED PROJECTS (Right after About, before Experience) */}
          <FeaturedProjectsSection
            items={projects}
            handle={profileHandle}
            editable={isOwnerEditable}
            showVisibilityBadges={isOwnerEditable}
            isLoading={projectsLoading}
            errorMessage={projectsError}
            onRetry={() => void loadProjects(previewAudience)}
            onAdd={() => {
              setEditingProject(null);
              setProjectSaveError(null);
              setProjectDrawerOpen(true);
            }}
            onEdit={(item) => {
              setEditingProject(item);
              setProjectSaveError(null);
              setProjectDrawerOpen(true);
            }}
            onDelete={(item) => void handleDeleteProject(item)}
          />

          {/* PROOF / WORK SHOWCASE (ALWAYS ABOVE EDUCATION & HISTORY) */}
          <section
            id="section-experience"
            className="scroll-mt-24 space-y-4 rounded-3xl border border-slate-200 bg-white p-5 sm:p-7"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-lg font-semibold tracking-tight text-slate-900">{t('v2ProofHeading')}</h2>
                <p className="mt-0.5 text-xs font-medium text-slate-500">
                  {[
                    collarBadgeLabel,
                    totalExperienceText
                      ? t('experienceTotalSuffix', { duration: totalExperienceText })
                      : '',
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </p>
              </div>
              {isOwnerEditable && (
                <button
                  type="button"
                  aria-label={t('addExperienceTitle')}
                  title={t('addExperienceTitle')}
                  onClick={() => openSection('experience', null)}
                  className={sectionBtnClass}
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                </button>
              )}
            </div>

            {experiences.length === 0 ? (
              <div className="space-y-2 py-6 text-center">
                <div className="mx-auto grid size-10 place-items-center rounded-xl bg-slate-100">
                  <Briefcase className="h-5 w-5 text-slate-400" aria-hidden="true" />
                </div>
                <p className="text-sm font-medium text-slate-600">{t('noExperiencesHint')}</p>
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {experiences.map((exp, idx) => (
                  <article
                    key={exp.id || idx}
                    className="flex items-start gap-3.5 py-4 first:pt-1 last:pb-1"
                  >
                    <EntityLogoPlaceholder
                      kind="company"
                      name={exp.company}
                      logoUrl={exp.logoUrl}
                      size="md"
                    />
                    <div className="min-w-0 flex-1">
                      <h3 className="text-sm font-semibold text-slate-900">{exp.role}</h3>
                      <p className="mt-0.5 text-xs font-medium text-slate-600">
                        {[exp.company, exp.location].filter(Boolean).join(', ')}
                      </p>
                      {(exp.startDate || exp.endDate || exp.isCurrent) && (() => {
                        const dateRange = [
                          exp.startDate,
                          exp.isCurrent ? t('presentLabel') : exp.endDate,
                        ]
                          .filter(Boolean)
                          .join(' – ');
                        const roleDuration = formatDurationWithTranslator(
                          calculateRoleDuration(exp),
                          durationFmt,
                        );
                        return (
                          <p className="mt-1 text-xs font-medium tabular-nums text-slate-500">
                            {[dateRange, roleDuration].filter(Boolean).join(' · ')}
                          </p>
                        );
                      })()}
                      {exp.description && (
                        <SafeMarkdownText content={exp.description} className="mt-2 text-xs" />
                      )}
                    </div>
                    {isOwnerEditable && (
                      <button
                        type="button"
                        aria-label={`${t('editExperienceTitle')} ${exp.role}`}
                        title={t('editExperienceTitle')}
                        onClick={() => openSection('experience', idx)}
                        className={sectionBtnClass}
                      >
                        <Edit3 className="h-4 w-4" aria-hidden="true" />
                      </button>
                    )}
                  </article>
                ))}
              </div>
            )}
          </section>

          {/* SKILLS (linked to proof items/certificates) */}
          <section
            id="section-skills"
            className="scroll-mt-24 space-y-4 rounded-3xl border border-slate-200 bg-white p-5 sm:p-7"
          >
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="text-lg font-semibold tracking-tight text-slate-900">{t('secSkills')}</h2>
                <p className="mt-0.5 text-xs font-medium text-slate-500">{t('v2SkillsProofHint')}</p>
              </div>
              {isOwnerEditable && (
                <button
                  type="button"
                  aria-label={t('editProfile')}
                  title={t('editProfile')}
                  onClick={() => openSection('skills')}
                  className={sectionBtnClass}
                >
                  <Edit3 className="h-4 w-4" aria-hidden="true" />
                </button>
              )}
            </div>
            {profile.skills.length > 0 ? (
              <div className="flex flex-wrap gap-2">
                {profile.skills.map((skill) => {
                  const proofCount = findSkillProofCount(skill, profile);
                  return (
                    <span
                      key={skill}
                      className="inline-flex min-h-9 items-center gap-1.5 rounded-xl bg-slate-100 px-3.5 text-xs font-semibold text-slate-800"
                    >
                      <span>{skill}</span>
                      {proofCount > 0 && (
                        <span className="rounded-md bg-orange-100 px-1.5 py-0.5 text-xs font-semibold tabular-nums text-[#9A3412]">
                          {proofCount}
                        </span>
                      )}
                    </span>
                  );
                })}
              </div>
            ) : (
              <p className="text-sm text-slate-500">{t('previewNoSkillsYet')}</p>
            )}
          </section>

          {/* CERTIFICATIONS & TRAINING */}
          <section
            id="section-certifications"
            className="scroll-mt-24 space-y-4 rounded-3xl border border-slate-200 bg-white p-5 sm:p-7"
          >
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-lg font-semibold tracking-tight text-slate-900">{t('certificationsSectionTitle')}</h2>
              {isOwnerEditable && (
                <button
                  type="button"
                  aria-label={t('addCertificationTitle')}
                  title={t('addCertificationTitle')}
                  onClick={() => openSection('certifications', null)}
                  className={sectionBtnClass}
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                </button>
              )}
            </div>
            {certifications.length === 0 ? (
              <p className="text-sm text-slate-500">{t('noCertificationsHint')}</p>
            ) : (
              <ul className="divide-y divide-slate-100">
                {certifications.map((cert, idx) => (
                  <li
                    key={cert.id || idx}
                    className="flex items-start gap-3.5 py-4 first:pt-1 last:pb-1"
                  >
                    <EntityLogoPlaceholder
                      kind="certification"
                      name={cert.issuer}
                      logoUrl={cert.logoUrl}
                      size="md"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold text-slate-900">{cert.title}</p>
                      <p className="mt-0.5 text-xs font-medium tabular-nums text-slate-600">
                        {[cert.issuer, cert.issueYear].filter(Boolean).join(', ')}
                      </p>
                      {cert.description && (
                        <SafeMarkdownText content={cert.description} className="mt-1.5 text-xs" />
                      )}
                    </div>
                    {isOwnerEditable && (
                      <button
                        type="button"
                        aria-label={`${t('editCertificationTitle')} ${cert.title}`}
                        title={t('editCertificationTitle')}
                        onClick={() => openSection('certifications', idx)}
                        className={sectionBtnClass}
                      >
                        <Edit3 className="h-4 w-4" aria-hidden="true" />
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </section>

          {/* EDUCATION (Standalone card, matches Experience & Certifications style) */}
          <section
            id="section-education"
            className="scroll-mt-24 space-y-4 rounded-3xl border border-slate-200 bg-white p-5 sm:p-7"
          >
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-lg font-semibold tracking-tight text-slate-900">{t('secEducation')}</h2>
              {isOwnerEditable && (
                <button
                  type="button"
                  aria-label={t('addEducationTitle')}
                  title={t('addEducationTitle')}
                  onClick={() => openSection('education', null)}
                  className={sectionBtnClass}
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                </button>
              )}
            </div>
            {!(profile.qualification || profile.institution) && educations.length === 0 ? (
              <div className="space-y-2 py-6 text-center">
                <div className="mx-auto grid size-10 place-items-center rounded-xl bg-slate-100">
                  <GraduationCap className="h-5 w-5 text-slate-400" aria-hidden="true" />
                </div>
                <p className="text-sm font-medium text-slate-600">{t('noEducationsHint')}</p>
              </div>
            ) : (
              <ol className="divide-y divide-slate-100">
                {(profile.qualification || profile.institution) && (
                  <li className="flex items-start gap-3.5 py-4 first:pt-1 last:pb-1">
                    <EntityLogoPlaceholder
                      kind="institution"
                      name={profile.institution}
                      size="md"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold text-slate-900">
                        {profile.qualification || t('notProvided')}
                      </p>
                      <p className="mt-0.5 text-xs font-medium tabular-nums text-slate-600">
                        {[profile.institution, profile.graduationYear].filter(Boolean).join(', ')}
                      </p>
                    </div>
                    {isOwnerEditable && (
                      <button
                        type="button"
                        aria-label={`${t('editEducationTitle')} ${profile.qualification || ''}`.trim()}
                        title={t('editEducationTitle')}
                        onClick={openPrimaryEducationEdit}
                        className={sectionBtnClass}
                      >
                        <Edit3 className="h-4 w-4" aria-hidden="true" />
                      </button>
                    )}
                  </li>
                )}
                {educations.map((edu, idx) => (
                  <li key={edu.id || idx} className="flex items-start gap-3.5 py-4 first:pt-1 last:pb-1">
                    <EntityLogoPlaceholder
                      kind="institution"
                      name={edu.institution}
                      logoUrl={edu.logoUrl}
                      size="md"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold text-slate-900">{edu.qualification}</p>
                      <p className="mt-0.5 text-xs font-medium tabular-nums text-slate-600">
                        {[edu.institution, edu.passingYear].filter(Boolean).join(', ')}
                      </p>
                      {edu.description && (
                        <SafeMarkdownText content={edu.description} className="mt-1.5 text-xs" />
                      )}
                    </div>
                    {isOwnerEditable && (
                      <button
                        type="button"
                        aria-label={`${t('editEducationTitle')} ${edu.qualification}`}
                        title={t('editEducationTitle')}
                        onClick={() => openSection('education', idx)}
                        className={sectionBtnClass}
                      >
                        <Edit3 className="h-4 w-4" aria-hidden="true" />
                      </button>
                    )}
                  </li>
                ))}
              </ol>
            )}
          </section>

          {/* SOCIAL LINKS & WEB PRESENCE */}
          <section
            id="section-social"
            className="scroll-mt-24 space-y-3.5 rounded-3xl border border-slate-200 bg-white p-5 sm:p-7"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Link2 className="h-4 w-4 text-slate-500" aria-hidden="true" />
                <h2 className="text-lg font-semibold tracking-tight text-slate-900">{t('socialLinksHeading')}</h2>
              </div>
              {isOwnerEditable && (
                <button
                  type="button"
                  aria-label={hasAnySocialLink(extras) ? t('editProfile') : t('addSocialLinksCta')}
                  title={hasAnySocialLink(extras) ? t('editProfile') : t('addSocialLinksCta')}
                  onClick={() => openSection('social')}
                  className={sectionBtnClass}
                >
                  {hasAnySocialLink(extras) ? (
                    <Edit3 className="h-4 w-4" aria-hidden="true" />
                  ) : (
                    <Plus className="h-4 w-4" aria-hidden="true" />
                  )}
                </button>
              )}
            </div>
            {hasAnySocialLink(extras) ? (
              <SocialLinksStrip extras={extras} variant="cards" />
            ) : (
              <div className="flex flex-col items-start justify-between gap-3 py-2 sm:flex-row sm:items-center">
                <p className="text-sm text-slate-500">{t('socialLinksEmptyHint')}</p>
                {isOwnerEditable && (
                  <button
                    type="button"
                    onClick={() => openSection('social')}
                    className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 text-xs font-semibold text-slate-800 transition-colors hover:bg-slate-50 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C2410C]/25"
                  >
                    <Plus className="h-4 w-4" aria-hidden="true" />
                    <span>{t('addSocialLinksCta')}</span>
                  </button>
                )}
              </div>
            )}
          </section>

          {/* EMPLOYER-ONLY SEPARATED PREFERENCE CARDS & PRIVACY LAST */}
          {previewAudience === 'employer' && (
            <>
              {/* Sectors of interest */}
              <section
                id="section-interests"
                className="scroll-mt-24 space-y-3.5 rounded-3xl border border-slate-200 bg-white p-5 sm:p-7"
              >
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-lg font-semibold tracking-tight text-slate-900">{t('preferredSectors')}</h2>
                  <button
                    type="button"
                    aria-label={t('preferredSectors')}
                    title={t('editProfile')}
                    onClick={() => openSection('interests')}
                    className={sectionBtnClass}
                  >
                    <Edit3 className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
                {profile.preferredCategories.length > 0 ? (
                  <div className="flex flex-wrap gap-2">
                    {profile.preferredCategories.map((cat) => (
                      <span
                        key={cat}
                        className="rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-slate-700"
                      >
                        {categoryT(cat)}
                      </span>
                    ))}
                  </div>
                ) : (
                  <p className="text-sm text-slate-500">{t('noSectorsSelectedHint')}</p>
                )}
              </section>

              {/* Preferred work locations & relocation */}
              <section
                id="section-locations"
                className="scroll-mt-24 space-y-3.5 rounded-3xl border border-slate-200 bg-white p-5 sm:p-7"
              >
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-lg font-semibold tracking-tight text-slate-900">{t('preferredLocationsHeading')}</h2>
                  <button
                    type="button"
                    aria-label={t('preferredLocationsHeading')}
                    title={t('editProfile')}
                    onClick={() => openSection('locations')}
                    className={sectionBtnClass}
                  >
                    <Edit3 className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
                {profile.preferredLocations.length > 0 || profile.willingToRelocate ? (
                  <div className="flex flex-wrap items-center gap-2">
                    {profile.preferredLocations.map((loc) => (
                      <span
                        key={loc}
                        className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-slate-700"
                      >
                        <MapPin className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                        <span>{loc}</span>
                      </span>
                    ))}
                    {profile.willingToRelocate && (
                      <span className="rounded-full bg-orange-50 px-3 py-1 text-xs font-semibold text-[#9A3412]">
                        {t('openToRelocateBadge')}
                      </span>
                    )}
                  </div>
                ) : (
                  <p className="text-sm text-slate-500">{t('noLocationsSelectedHint')}</p>
                )}
              </section>

              {/* Work preferences (Employment type, Work mode, Notice period) */}
              <section
                id="section-preferences"
                className="scroll-mt-24 space-y-3.5 rounded-3xl border border-slate-200 bg-white p-5 sm:p-7"
              >
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-lg font-semibold tracking-tight text-slate-900">{t('workPrefsHeading')}</h2>
                  <button
                    type="button"
                    aria-label={t('workPrefsHeading')}
                    title={t('editProfile')}
                    onClick={() => openSection('preferences')}
                    className={sectionBtnClass}
                  >
                    <Edit3 className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
                {extras.employmentTypes.length > 0 || extras.workModes.length > 0 || extras.employmentType || extras.workMode || extras.noticePeriod ? (
                  <dl className="grid grid-cols-1 gap-4 text-sm sm:grid-cols-3">
                    {(extras.employmentTypes.length > 0 || extras.employmentType) && (
                      <div>
                        <dt className="text-xs text-slate-500">{t('employmentTypeLabel')}</dt>
                        <dd className="mt-1.5 flex flex-wrap gap-1.5">
                          {(extras.employmentTypes.length > 0 ? extras.employmentTypes : [extras.employmentType]).filter(Boolean).map((et) => (
                            <span
                              key={et}
                              className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-800"
                            >
                              {t(
                                et === 'full_time'
                                  ? 'empFullTime'
                                  : et === 'part_time'
                                    ? 'empPartTime'
                                    : et === 'contract'
                                      ? 'empContract'
                                      : et === 'internship'
                                        ? 'empInternship'
                                        : et === 'apprenticeship'
                                          ? 'empApprenticeship'
                                          : 'empFreelance',
                              )}
                            </span>
                          ))}
                        </dd>
                      </div>
                    )}
                    {(extras.workModes.length > 0 || extras.workMode) && (
                      <div>
                        <dt className="text-xs text-slate-500">{t('workModeLabel')}</dt>
                        <dd className="mt-1.5 flex flex-wrap gap-1.5">
                          {(extras.workModes.length > 0 ? extras.workModes : [extras.workMode]).filter(Boolean).map((wm) => (
                            <span
                              key={wm}
                              className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-800"
                            >
                              {t(
                                wm === 'onsite'
                                  ? 'workModeOnsite'
                                  : wm === 'hybrid'
                                    ? 'workModeHybrid'
                                    : 'workModeRemote',
                              )}
                            </span>
                          ))}
                        </dd>
                      </div>
                    )}
                    {extras.noticePeriod && (
                      <div>
                        <dt className="text-xs text-slate-500">{t('noticePeriodLabel')}</dt>
                        <dd className="mt-1.5">
                          <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-800">
                            {t(
                              extras.noticePeriod === 'immediate'
                                ? 'noticeImmediate'
                                : extras.noticePeriod === '15_days'
                                  ? 'notice15Days'
                                  : extras.noticePeriod === '30_days'
                                    ? 'notice30Days'
                                    : extras.noticePeriod === '60_days'
                                      ? 'notice60Days'
                                      : 'noticeServing',
                            )}
                          </span>
                        </dd>
                      </div>
                    )}
                  </dl>
                ) : (
                  <p className="text-sm text-slate-500">{t('noWorkPrefsHint')}</p>
                )}
              </section>

              {/* Privacy & verification — ALWAYS LAST */}
              <section
                id="section-privacy"
                className="scroll-mt-24 rounded-3xl border border-slate-200 bg-white p-5 sm:p-7"
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-start gap-3">
                    <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-emerald-700" aria-hidden="true" />
                    <div>
                      <h2 className="text-lg font-semibold tracking-tight text-slate-900">{t('v2PrivacySectionTitle')}</h2>
                      <p className="mt-0.5 text-xs text-slate-600">{t('privacyModalSubtitle')}</p>
                    </div>
                  </div>
                  <button
                    type="button"
                    aria-label={t('privacyEditBtn')}
                    onClick={() => openSection('privacy')}
                    className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 hover:text-slate-900 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C2410C]/25"
                  >
                    <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{t('privacyEditBtn')}</span>
                  </button>
                </div>

                {/* PUBLIC PORTFOLIO VISIBILITY */}
                <div id="section-public-portfolio" className="mt-5 scroll-mt-24 border-t border-slate-100 pt-5">
                  <VisibilityToggleBar
                    visibility={portfolioVisibility}
                    handle={portfolioHandle}
                    indexable={portfolioIndexable}
                    publicSections={portfolioSections}
                    isEligible={isEligibleForPublic}
                    isSaving={visibilitySaving}
                    saveError={visibilitySaveError}
                    saveSuccess={visibilitySaveSuccess}
                    onChange={handleVisibilityChange}
                    onSave={() => void handleSaveVisibility()}
                  />
                </div>
              </section>
            </>
          )}
        </div>
      </div>

      {/* SECTION EDITOR MODAL */}
      <SectionEditorSheet
        open={activeSection !== null}
        title={modalTitle}
        subtitle={activeSection === 'privacy' ? t('privacyModalSubtitle') : undefined}
        isDirty={isDirty}
        isSaving={isSaving}
        draftSavedAt={draftSavedAt}
        saveError={saveError}
        onDelete={isSingleEntryEdit ? () => void handleDeleteEntry() : undefined}
        deleteLabel={t('deleteEntry')}
        onClose={closeSection}
        onSave={() => void handleSaveSection()}
      >
        {activeSection === 'hero' && (
          <SeekerDemographicsFields
            formData={formData}
            updateField={handleFieldUpdate}
            errors={fieldErrors}
            headline={draftExtras.headline}
            onHeadlineChange={(val) => {
              setIsDirty(true);
              setDraftExtras((prev) => ({ ...prev, headline: val }));
            }}
          />
        )}
        {activeSection === 'experience' && (
          <ExperienceEntryForm
            value={draftExp}
            onChange={(patch) => {
              setIsDirty(true);
              setDraftExp((prev) => ({ ...prev, ...patch }));
            }}
            errors={fieldErrors}
          />
        )}
        {activeSection === 'education' && (
          <EducationEntryForm
            value={draftEdu}
            onChange={(patch) => {
              setIsDirty(true);
              setDraftEdu((prev) => ({ ...prev, ...patch }));
            }}
            errors={fieldErrors}
          />
        )}
        {activeSection === 'certifications' && (
          <CertificationEntryForm
            value={draftCert}
            onChange={(patch) => {
              setIsDirty(true);
              setDraftCert((prev) => ({ ...prev, ...patch }));
            }}
            errors={fieldErrors}
          />
        )}
        {activeSection === 'privacy' && (
          <SeekerKycAndEduFields
            section="privacy"
            formData={formData}
            updateField={handleFieldUpdate}
            errors={fieldErrors}
          />
        )}
        {(activeSection === 'about' || activeSection === 'skills') && (
          <SeekerSummaryFields section={activeSection} formData={formData} updateField={handleFieldUpdate} />
        )}
        {activeSection === 'interests' && (
          <SeekerSkillsAndPrefsFields mode="interests" formData={formData} updateField={handleFieldUpdate} />
        )}
        {activeSection === 'locations' && (
          <SeekerSkillsAndPrefsFields mode="locations" formData={formData} updateField={handleFieldUpdate} />
        )}
        {activeSection === 'preferences' && (
          <LinkedInCareerExtrasFields
            extras={draftExtras}
            onChange={(patch) => {
              setIsDirty(true);
              setDraftExtras((prev) => ({ ...prev, ...patch }));
            }}
          />
        )}
        {activeSection === 'social' && (
          <SocialLinksFields
            extras={draftExtras}
            onChange={(patch) => {
              setIsDirty(true);
              setDraftExtras((prev) => ({ ...prev, ...patch }));
            }}
            errors={fieldErrors}
          />
        )}
      </SectionEditorSheet>

      <ProjectEditorDrawer
        open={projectDrawerOpen}
        userId={userId}
        initialItem={editingProject}
        isSaving={projectSaving}
        saveError={projectSaveError}
        portfolioHiddenReason={portfolioHiddenReason}
        onClose={() => {
          setProjectDrawerOpen(false);
          setEditingProject(null);
          setProjectSaveError(null);
        }}
        onSave={handleSaveProject}
        onDelete={handleDeleteProject}
      />

      <ShareProfileSheet
        open={shareSheetOpen}
        isPublic={portfolioVisibility === 'public' && Boolean(profileHandle)}
        data={{
          fullName: profile.name,
          headline: extras.headline || '',
          role: profile.currentRole || profile.qualification || '',
          city: profile.city || '',
          state: profile.state || '',
          location: locationText,
          totalExperience: shareExperienceText,
          photoUrl: profile.avatar && !avatarFailed ? profile.avatar : undefined,
          topSkills: [...profile.skills].slice(0, 3),
          openToWork: availability === 'open',
          projectsSectionEnabled: portfolioSections.projects !== false,
          featuredProject: (() => {
            const candidate =
              projects.find((p) => p.isFeatured && p.visibility === 'public') ?? null;
            if (!candidate) return null;
            return {
              title: candidate.title,
              summary: candidate.summary,
              visibility: candidate.visibility,
              isFeatured: candidate.isFeatured,
            };
          })(),
          publicUrl:
            getPublicShareUrl(profile, portfolioVisibility, portfolioHandle) ??
            resolveConfiguredPublicUrl(portfolioHandle) ??
            'https://jobsclick.in',
        }}
        onClose={() => setShareSheetOpen(false)}
        onRequestMakePublic={jumpToVisibilitySection}
      />

      {projectToast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-5 right-5 z-50 flex max-w-sm items-center gap-3 rounded-2xl border border-slate-200 bg-slate-900 px-4 py-3 text-xs font-medium text-white shadow-xl"
        >
          <span>{projectToast.message}</span>
          {projectToast.undoProjectId && (
            <button
              type="button"
              onClick={() => {
                const id = projectToast.undoProjectId;
                setProjectToast(null);
                if (id) void handleRestoreProject(id);
              }}
              className="min-h-9 shrink-0 rounded-full bg-[#C2410C] px-3 text-xs font-semibold text-white hover:bg-[#9A3412] cursor-pointer"
            >
              {t('projectUndoCta')}
            </button>
          )}
          <button
            type="button"
            onClick={() => setProjectToast(null)}
            aria-label={t('closeModal')}
            className="min-h-9 px-1 text-slate-300 hover:text-white cursor-pointer"
          >
            ×
          </button>
        </div>
      )}
    </div>
  );
}
