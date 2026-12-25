'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { useTranslations } from 'next-intl';
import type { SeekerProfileData } from '../../../data/sampleWorkspaces';
import {
  ArrowRight,
  Briefcase,
  CheckCircle2,
  Edit3,
  Eye,
  FileText,
  GraduationCap,
  Link2,
  Lock,
  MapPin,
  Plus,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import type { SeekerFormData } from './seekerFormTypes';
import { SeekerSummaryFields } from './SeekerSummaryFields';
import { SeekerDemographicsFields } from './SeekerDemographicsFields';
import { SeekerKycAndEduFields } from './SeekerKycAndEduFields';
import { SeekerExperienceAndCertFields } from './SeekerExperienceAndCertFields';
import { SeekerSkillsAndPrefsFields } from './SeekerSkillsAndPrefsFields';
import { ProfileCover } from './ProfileCover';
import { SectionEditorSheet } from './SectionEditorSheet';
import { ShareProfileDropdown } from './ShareProfileDropdown';
import { EntityLogoPlaceholder } from './PremiumFieldControls';
import {
  EMPTY_PROFILE_EXTRAS,
  hasAnySocialLink,
  readProfileExtras,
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

interface SeekerProfileV2Props {
  readonly userId: string;
  readonly profile: SeekerProfileData;
  readonly formData: SeekerFormData;
  readonly updateField: <K extends keyof SeekerFormData>(key: K, value: SeekerFormData[K]) => void;
  readonly onResetForm: () => void;
  readonly onSave: (e: Pick<React.FormEvent, 'preventDefault'>) => Promise<void>;
  readonly onOpenCvPreview?: () => void;
}

const SECTION_TITLE_KEYS: Record<EditableProfileSection, string> = {
  hero: 'v2EditHeroTitle',
  about: 'secBio',
  skills: 'secSkills',
  experience: 'experiencesSectionTitle',
  education: 'secEducation',
  certifications: 'certificationsSectionTitle',
  preferences: 'preferredLocationsHeading',
  privacy: 'v2PrivacySectionTitle',
  social: 'socialLinksHeading',
};

export function SeekerProfileV2({
  userId,
  profile,
  formData,
  updateField,
  onResetForm,
  onSave,
  onOpenCvPreview,
}: SeekerProfileV2Props) {
  const t = useTranslations('SeekerWorkspace');
  const categoryT = useTranslations('Categories');

  const [previewAudience, setPreviewAudience] = useState<ProfilePreviewAudience>('employer');
  const isOwnerEditable = previewAudience === 'employer';
  const [availability, setAvailability] = useState<AvailabilityStatus>('open');
  const [activeSection, setActiveSection] = useState<EditableProfileSection | null>(null);
  const [isDirty, setIsDirty] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [draftSavedAt, setDraftSavedAt] = useState<number | null>(null);
  const [showVerifiedInfo, setShowVerifiedInfo] = useState(false);
  const [activeNavId, setActiveNavId] = useState<string>('section-hero');
  const [extras, setExtras] = useState<SeekerProfileExtras>(EMPTY_PROFILE_EXTRAS);
  const [draftExtras, setDraftExtras] = useState<SeekerProfileExtras>(EMPTY_PROFILE_EXTRAS);

  useEffect(() => {
    const loaded = readProfileExtras(userId);
    setExtras(loaded);
    setDraftExtras(loaded);
  }, [userId]);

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

  const openSection = (section: EditableProfileSection) => {
    onResetForm();
    setDraftExtras(extras);
    setSaveError(null);
    setIsDirty(false);
    const existing = userId
      ? readLocalDraft<Partial<SeekerFormData>>(getLocalDraftStorageKey(userId, section))
      : null;
    if (existing) {
      setDraftSavedAt(existing.savedAt);
    } else {
      setDraftSavedAt(null);
    }
    setActiveSection(section);
  };

  const closeSection = () => {
    if (activeSection && userId) {
      clearLocalDraft(getLocalDraftStorageKey(userId, activeSection));
    }
    onResetForm();
    setIsDirty(false);
    setSaveError(null);
    setDraftSavedAt(null);
    setActiveSection(null);
  };

  const handleFieldUpdate = <K extends keyof SeekerFormData>(key: K, value: SeekerFormData[K]) => {
    setIsDirty(true);
    updateField(key, value);
  };

  const handleSaveSection = async () => {
    setSaveError(null);
    setIsSaving(true);
    try {
      if (activeSection === 'social') {
        const savedExtras = writeProfileExtras(userId, draftExtras);
        setExtras(savedExtras);
        setDraftExtras(savedExtras);
        setIsDirty(false);
        setDraftSavedAt(null);
        setActiveSection(null);
        return;
      }
      if (activeSection === 'preferences' || activeSection === 'hero') {
        const savedExtras = writeProfileExtras(userId, draftExtras);
        setExtras(savedExtras);
      }
      await onSave({ preventDefault: () => undefined });
      if (activeSection && userId) {
        clearLocalDraft(getLocalDraftStorageKey(userId, activeSection));
      }
      setIsDirty(false);
      setDraftSavedAt(null);
      setActiveSection(null);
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
    'inline-flex size-10 shrink-0 items-center justify-center rounded-full border border-slate-200/90 bg-white text-slate-600 shadow-xs transition-all duration-150 hover:border-slate-300 hover:bg-slate-50 hover:text-slate-900 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C2410C]/25';

  const experiences = profile.experiences ?? [];
  const educations = profile.educations ?? [];
  const certifications = profile.certifications ?? [];

  const quickLinks = [
    { id: 'section-hero', label: t('navQuickOverview'), done: Boolean(profile.name && profile.avatar) },
    { id: 'section-experience', label: t('navQuickProof'), done: experiences.length > 0 },
    { id: 'section-skills', label: t('navQuickSkills'), done: profile.skills.length > 0 },
    { id: 'section-certifications', label: t('navQuickCerts'), done: certifications.length > 0 },
    { id: 'section-about', label: t('navQuickAbout'), done: Boolean(profile.bio?.trim()) },
    { id: 'section-education', label: t('navQuickEducation'), done: Boolean(profile.qualification || educations.length > 0) },
    ...(previewAudience === 'employer'
      ? [{ id: 'section-preferences', label: t('navQuickPrefs'), done: profile.preferredCategories.length > 0 }]
      : []),
    { id: 'section-social', label: t('navQuickSocial'), done: hasAnySocialLink(extras) },
  ] as const;

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      {/* Top Preview Audience Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          role="tablist"
          aria-label={t('v2PreviewAsLabel')}
          className="inline-flex items-center gap-1 rounded-xl border border-slate-200/80 bg-slate-100/80 p-1 shadow-xs"
        >
          <span className="inline-flex items-center gap-1.5 px-2.5 text-xs font-semibold text-slate-500">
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
                className={`min-h-8 rounded-lg px-3.5 text-xs font-semibold transition-all duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C2410C]/25 ${
                  active
                    ? 'bg-white text-slate-900 shadow-xs ring-1 ring-slate-200/70'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {label}
              </button>
            );
          })}
        </div>

        <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200/80 bg-emerald-50/80 px-3 py-1.5 text-xs font-medium text-emerald-900">
          <Lock className="h-3.5 w-3.5 shrink-0 text-emerald-700" aria-hidden="true" />
          <span>{t('hardInvariant1Notice')}</span>
        </span>
      </div>

      {/* Main Layout: ChatGPT / Antigravity-style Left Quick Nav + Spacious Center Canvas */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[232px_minmax(0,1fr)] lg:items-start">
        {/* LEFT STICKY QUICK-JUMP NAVIGATION RAIL */}
        <aside className="lg:sticky lg:top-20">
          <nav
            aria-label={t('navQuickSections')}
            className="rounded-2xl border border-slate-200/80 bg-white p-3 shadow-card space-y-3"
          >
            {/* Compact Strength Header */}
            <div className="space-y-2 px-2 pt-1">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  {t('navQuickSections')}
                </span>
                <span className="rounded-md bg-orange-50 px-1.5 py-0.5 text-[11px] font-bold tabular-nums text-[#C2410C]">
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
                  className="h-full rounded-full bg-gradient-to-r from-[#EA580C] to-[#C2410C] transition-all duration-300 motion-reduce:transition-none"
                  style={{ width: `${strength}%` }}
                />
              </div>
            </div>

            {/* Section Quick-Jump Items */}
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

            {/* Compact Footer Actions */}
            <div className="hidden space-y-2 border-t border-slate-100 pt-3 lg:block">
              {onOpenCvPreview && (
                <button
                  type="button"
                  onClick={onOpenCvPreview}
                  className="flex min-h-10 w-full items-center justify-between gap-2 rounded-xl border border-slate-200/80 bg-slate-50/70 px-3 text-xs font-semibold text-slate-800 transition-colors hover:border-slate-300 hover:bg-white cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C2410C]/25"
                >
                  <span className="inline-flex items-center gap-2">
                    <FileText className="h-3.5 w-3.5 text-[#C2410C]" aria-hidden="true" />
                    <span>{t('digitalCv')}</span>
                  </span>
                  <ArrowRight className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                </button>
              )}
              <div className="flex items-start gap-2 rounded-xl bg-emerald-50/70 px-2.5 py-2 text-[11px] leading-snug text-emerald-900">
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
            className="scroll-mt-24 overflow-hidden rounded-3xl border border-slate-200/80 bg-white shadow-card"
          >
            <ProfileCover url={profile.coverUrl} />
            <div className="relative px-5 pb-6 sm:px-8 sm:pb-7">
              {/* Row 1: Overlapping Avatar + Non-wrapping Action Bar */}
              <div className="flex flex-wrap items-end justify-between gap-4">
                <div className="-mt-12 grid size-24 shrink-0 place-items-center overflow-hidden rounded-full border-4 border-white bg-gradient-to-br from-orange-50 to-orange-100 shadow-md ring-1 ring-slate-900/5 sm:-mt-14 sm:size-28">
                  {profile.avatar ? (
                    <img
                      src={profile.avatar}
                      alt={profile.name}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <span className="text-3xl font-bold tracking-tight text-[#C2410C]">{initial}</span>
                  )}
                </div>

                <div className="flex items-center gap-2 pt-3">
                  {isOwnerEditable && (
                    <>
                      <button
                        type="button"
                        aria-label={t('v2AddProofCta')}
                        title={t('v2AddProofCta')}
                        onClick={() => openSection('experience')}
                        className="inline-flex size-10 shrink-0 items-center justify-center rounded-full bg-[#C2410C] text-white shadow-xs transition-all duration-150 hover:bg-[#9A3412] active:scale-[0.97] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C2410C]/35"
                      >
                        <Plus className="h-4 w-4" aria-hidden="true" />
                      </button>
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
                  <ShareProfileDropdown
                    profileName={profile.name}
                    profileTitle={headline}
                    iconOnly
                  />
                </div>
              </div>

              {/* Row 2: Full-width Identity Info */}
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
                        className="inline-flex min-h-7 items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 text-[11px] font-semibold text-emerald-800 transition-colors hover:bg-emerald-100 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600/30"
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
                  <button
                    type="button"
                    onClick={() =>
                      setAvailability((prev) =>
                        prev === 'open' ? 'freelance' : prev === 'freelance' ? 'not_looking' : 'open',
                      )
                    }
                    className="inline-flex min-h-7 items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-3 font-semibold text-slate-800 transition-colors hover:border-slate-300 hover:bg-slate-100 cursor-pointer"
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
          {nextStep.key !== 'complete' && (
            <section className="flex flex-col gap-3 rounded-2xl border border-orange-200/70 bg-gradient-to-r from-orange-50/70 via-white to-white p-4 shadow-xs sm:flex-row sm:items-center sm:justify-between sm:px-5">
              <div className="flex items-start gap-3">
                <span className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-xl bg-white text-[#C2410C] shadow-xs ring-1 ring-orange-200/70">
                  <Sparkles className="h-4 w-4" aria-hidden="true" />
                </span>
                <div>
                  <p className="text-xs font-bold uppercase tracking-wider text-[#C2410C]">
                    {t('v2NextBestStepHeading')}
                  </p>
                  <p className="mt-0.5 text-sm font-medium text-slate-700">
                    {nextStepCopy[nextStep.key]}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => openSection(nextStep.section)}
                className="inline-flex min-h-10 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl bg-slate-900 px-4 text-xs font-semibold text-white transition-colors hover:bg-slate-800 cursor-pointer"
              >
                <span>{t('v2DoNextStepCta')}</span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </section>
          )}

          {/* PROOF / WORK SHOWCASE (ALWAYS ABOVE EDUCATION & HISTORY) */}
          <section
            id="section-experience"
            className="scroll-mt-24 rounded-3xl border border-slate-200/80 bg-white p-5 shadow-card sm:p-7 space-y-5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-lg font-semibold tracking-tight text-slate-900">{t('v2ProofHeading')}</h2>
                <p className="mt-0.5 text-xs font-medium text-slate-500">{collarBadgeLabel}</p>
              </div>
              {isOwnerEditable && (
                <button
                  type="button"
                  aria-label={t('addExperience')}
                  title={t('addExperience')}
                  onClick={() => openSection('experience')}
                  className={sectionBtnClass}
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                </button>
              )}
            </div>

            {experiences.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50/70 p-6 text-center space-y-2">
                <div className="mx-auto grid size-10 place-items-center rounded-xl bg-white shadow-xs ring-1 ring-slate-200/80">
                  <Briefcase className="h-5 w-5 text-slate-400" aria-hidden="true" />
                </div>
                <p className="text-sm font-medium text-slate-600">{t('noExperiencesHint')}</p>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                {experiences.map((exp, idx) => (
                  <article
                    key={exp.id || idx}
                    className="group flex items-start gap-3.5 rounded-2xl border border-slate-200/80 bg-slate-50/60 p-4 transition-all duration-150 hover:border-slate-300 hover:bg-white hover:shadow-xs"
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
                        {[exp.company, exp.location].filter(Boolean).join(' · ')}
                      </p>
                      {(exp.startDate || exp.endDate || exp.isCurrent) && (
                        <p className="mt-1 text-[11px] font-medium tabular-nums text-slate-500">
                          {[exp.startDate, exp.isCurrent ? t('presentLabel') : exp.endDate]
                            .filter(Boolean)
                            .join(' – ')}
                        </p>
                      )}
                      {exp.description && (
                        <p className="mt-2 text-xs leading-relaxed text-slate-600">
                          {exp.description}
                        </p>
                      )}
                    </div>
                  </article>
                ))}
              </div>
            )}
          </section>

          {/* SKILLS (linked to proof items/certificates) */}
          <section
            id="section-skills"
            className="scroll-mt-24 rounded-3xl border border-slate-200/80 bg-white p-5 shadow-card sm:p-7 space-y-4"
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
                      className="inline-flex min-h-9 items-center gap-1.5 rounded-xl border border-slate-200/90 bg-slate-50/80 px-3.5 text-xs font-semibold text-slate-800"
                    >
                      <span>{skill}</span>
                      {proofCount > 0 && (
                        <span className="rounded-md bg-orange-100 px-1.5 py-0.5 text-[10px] font-bold tabular-nums text-[#9A3412]">
                          ↗ {proofCount}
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
            className="scroll-mt-24 rounded-3xl border border-slate-200/80 bg-white p-5 shadow-card sm:p-7 space-y-4"
          >
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-lg font-semibold tracking-tight text-slate-900">{t('certificationsSectionTitle')}</h2>
              {isOwnerEditable && (
                <button
                  type="button"
                  aria-label={t('addCertification')}
                  title={t('addCertification')}
                  onClick={() => openSection('certifications')}
                  className={sectionBtnClass}
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                </button>
              )}
            </div>
            {certifications.length === 0 ? (
              <p className="text-sm text-slate-500">{t('noCertificationsHint')}</p>
            ) : (
              <ul className="space-y-3">
                {certifications.map((cert, idx) => (
                  <li
                    key={cert.id || idx}
                    className="flex items-start gap-3.5 rounded-2xl border border-slate-200/80 bg-slate-50/60 p-4 transition-colors hover:bg-white"
                  >
                    <EntityLogoPlaceholder
                      kind="certification"
                      name={cert.issuer}
                      logoUrl={cert.logoUrl}
                      size="md"
                    />
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-900">{cert.title}</p>
                      <p className="mt-0.5 text-xs font-medium text-slate-600 tabular-nums">
                        {[cert.issuer, cert.issueYear].filter(Boolean).join(' · ')}
                      </p>
                      {cert.description && (
                        <p className="mt-1.5 text-xs leading-relaxed text-slate-600">{cert.description}</p>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {/* ABOUT & EDUCATION */}
          <section
            id="section-about"
            className="scroll-mt-24 rounded-3xl border border-slate-200/80 bg-white p-5 shadow-card sm:p-7 space-y-6"
          >
            <div className="space-y-2.5">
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
              <p className="text-sm leading-relaxed text-slate-700">
                {profile.bio || t('previewNoBioYet')}
              </p>
            </div>

            <div id="section-education" className="scroll-mt-24 border-t border-slate-100 pt-6 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-lg font-semibold tracking-tight text-slate-900">{t('secEducation')}</h2>
                {isOwnerEditable && (
                  <button
                    type="button"
                    aria-label={t('addEducation')}
                    title={t('addEducation')}
                    onClick={() => openSection('education')}
                    className={sectionBtnClass}
                  >
                    <Plus className="h-4 w-4" aria-hidden="true" />
                  </button>
                )}
              </div>
              <ol className="space-y-3.5 border-l-2 border-slate-200/80 pl-5">
                {(profile.qualification || profile.institution) && (
                  <li className="relative">
                    <span
                      aria-hidden="true"
                      className="absolute -left-[27px] top-1 size-2.5 rounded-full bg-slate-900 ring-4 ring-white"
                    />
                    <p className="text-sm font-semibold text-slate-900">{profile.qualification || t('notProvided')}</p>
                    <p className="mt-0.5 text-xs font-medium text-slate-500 tabular-nums">
                      {[profile.institution, profile.graduationYear].filter(Boolean).join(' · ')}
                    </p>
                  </li>
                )}
                {educations.map((edu, idx) => (
                  <li key={edu.id || idx} className="relative flex items-start gap-2.5">
                    <span
                      aria-hidden="true"
                      className="absolute -left-[27px] top-1.5 size-2.5 rounded-full bg-sky-600 ring-4 ring-white"
                    />
                    <GraduationCap className="mt-0.5 h-4 w-4 shrink-0 text-sky-700" aria-hidden="true" />
                    <div>
                      <p className="text-sm font-semibold text-slate-900">{edu.qualification}</p>
                      <p className="mt-0.5 text-xs font-medium text-slate-500 tabular-nums">
                        {[edu.institution, edu.passingYear].filter(Boolean).join(' · ')}
                      </p>
                    </div>
                  </li>
                ))}
              </ol>
            </div>
          </section>

          {/* EMPLOYER-ONLY PREFERENCES & PRIVACY (NEVER shown in Public preview mode) */}
          {previewAudience === 'employer' && (
            <section
              id="section-preferences"
              className="scroll-mt-24 rounded-3xl border border-slate-200/80 bg-white p-5 shadow-card sm:p-7 space-y-3.5"
            >
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-lg font-semibold tracking-tight text-slate-900">{t('preferredSectors')}</h2>
                <button
                  type="button"
                  aria-label={t('editProfile')}
                  title={t('editProfile')}
                  onClick={() => openSection('preferences')}
                  className={sectionBtnClass}
                >
                  <Edit3 className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
              <div className="flex flex-wrap gap-2">
                {profile.preferredCategories.map((cat) => (
                  <span
                    key={cat}
                    className="rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-xs font-medium text-slate-700"
                  >
                    {categoryT(cat)}
                  </span>
                ))}
              </div>
            </section>
          )}

          {/* SOCIAL LINKS & WEB PRESENCE */}
          <section
            id="section-social"
            className="scroll-mt-24 rounded-3xl border border-slate-200/80 bg-white p-5 shadow-card sm:p-7 space-y-3.5"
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
              <SocialLinksStrip extras={extras} />
            ) : (
              <p className="text-sm text-slate-500">{t('socialLinksEmptyHint')}</p>
            )}
          </section>
        </div>
      </div>

      {/* SECTION EDITOR SHEET (Bottom sheet on mobile, 480px drawer on desktop) */}
      <SectionEditorSheet
        open={activeSection !== null}
        title={activeSection ? t(SECTION_TITLE_KEYS[activeSection]) : ''}
        isDirty={isDirty}
        isSaving={isSaving}
        draftSavedAt={draftSavedAt}
        saveError={saveError}
        onClose={closeSection}
        onSave={() => void handleSaveSection()}
      >
        {activeSection === 'hero' && (
          <SeekerDemographicsFields formData={formData} updateField={handleFieldUpdate} />
        )}
        {(activeSection === 'experience' || activeSection === 'certifications') && (
          <SeekerExperienceAndCertFields section={activeSection} formData={formData} updateField={handleFieldUpdate} />
        )}
        {(activeSection === 'education' || activeSection === 'privacy') && (
          <SeekerKycAndEduFields section={activeSection} formData={formData} updateField={handleFieldUpdate} />
        )}
        {(activeSection === 'about' || activeSection === 'skills') && (
          <SeekerSummaryFields section={activeSection} formData={formData} updateField={handleFieldUpdate} />
        )}
        {activeSection === 'preferences' && (
          <div className="space-y-7">
            <LinkedInCareerExtrasFields
              extras={draftExtras}
              onChange={(patch) => {
                setIsDirty(true);
                setDraftExtras((prev) => ({ ...prev, ...patch }));
              }}
            />
            <SeekerSkillsAndPrefsFields preferencesOnly formData={formData} updateField={handleFieldUpdate} />
          </div>
        )}
        {activeSection === 'social' && (
          <SocialLinksFields
            extras={draftExtras}
            onChange={(patch) => {
              setIsDirty(true);
              setDraftExtras((prev) => ({ ...prev, ...patch }));
            }}
          />
        )}
      </SectionEditorSheet>
    </div>
  );
}

