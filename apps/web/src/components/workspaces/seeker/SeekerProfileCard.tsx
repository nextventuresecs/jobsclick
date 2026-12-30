'use client';

import React, { useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';
import type {
  SeekerCertification,
  SeekerEducation,
  SeekerExperience,
} from '@indian-job-portal/validation';
import type { SeekerProfileData } from '../../../data/sampleWorkspaces';
import {
  Briefcase,
  CheckCircle2,
  ChevronRight,
  Compass,
  Edit3,
  FileText,
  GraduationCap,
  Link2,
  Lock,
  MapPin,
  Plus,
  ShieldCheck,
} from 'lucide-react';
import { ProfileCover } from './ProfileCover';
import { ShareProfileDropdown } from './ShareProfileDropdown';
import { EntityLogoPlaceholder } from './PremiumFieldControls';
import { SectionEditorSheet } from './SectionEditorSheet';
import {
  CertificationEntryForm,
  EducationEntryForm,
  ExperienceEntryForm,
} from './SingleEntryModalForms';
import {
  EMPTY_PROFILE_EXTRAS,
  hasAnySocialLink,
  readProfileExtras,
  validateSocialLinks,
  writeProfileExtras,
  type SeekerProfileExtras,
} from './profileExtras';
import { SocialLinksFields, SocialLinksStrip } from './SocialLinksEditor';
import type { SeekerFormData } from './seekerFormTypes';
import type { SaveProfileResult } from './useSeekerWorkspace';

interface SeekerProfileCardProps {
  readonly profile: SeekerProfileData;
  readonly onEdit: (sectionStep?: 0 | 1 | 2) => void;
  readonly onOpenCvPreview?: () => void;
  readonly onSavePatch?: (patch: Partial<SeekerFormData>) => Promise<SaveProfileResult>;
}

interface CompletionItem {
  readonly key: string;
  readonly label: string;
  readonly done: boolean;
  readonly step: 0 | 1 | 2;
}

type CardEntryModal =
  | { kind: 'experience'; index: number | null }
  | { kind: 'education'; index: number | null }
  | { kind: 'certification'; index: number | null }
  | null;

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

function getPublicShareUrl(profile: SeekerProfileData): string | undefined {
  const handle = profile.handle?.trim().toLowerCase();
  if (profile.visibility !== 'public' || !handle) return undefined;
  const origin = typeof window !== 'undefined' ? window.location.origin : 'https://jobsclick.in';
  return `${origin}/p/${encodeURIComponent(handle)}`;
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

export function SeekerProfileCard({
  profile,
  onEdit,
  onOpenCvPreview,
  onSavePatch,
}: SeekerProfileCardProps) {
  const t = useTranslations('SeekerWorkspace');
  const categoryT = useTranslations('Categories');
  const [extras, setExtras] = useState<SeekerProfileExtras>(EMPTY_PROFILE_EXTRAS);
  const [draftExtras, setDraftExtras] = useState<SeekerProfileExtras>(EMPTY_PROFILE_EXTRAS);
  const [socialModalOpen, setSocialModalOpen] = useState(false);
  const [socialDirty, setSocialDirty] = useState(false);
  const [socialErrors, setSocialErrors] = useState<Record<string, string>>({});
  const [socialSaveError, setSocialSaveError] = useState<string | null>(null);

  const [entryModal, setEntryModal] = useState<CardEntryModal>(null);
  const [draftExp, setDraftExp] = useState<SeekerExperience>(() => createBlankExperience());
  const [draftEdu, setDraftEdu] = useState<SeekerEducation>(() => createBlankEducation());
  const [draftCert, setDraftCert] = useState<SeekerCertification>(() => createBlankCertification());
  const [entryDirty, setEntryDirty] = useState(false);
  const [entrySaving, setEntrySaving] = useState(false);
  const [entryErrors, setEntryErrors] = useState<Record<string, string>>({});
  const [entrySaveError, setEntrySaveError] = useState<string | null>(null);

  useEffect(() => {
    const loaded = readProfileExtras(profile.id);
    setExtras(loaded);
    setDraftExtras(loaded);
  }, [profile.id]);

  const clampedStrength = Math.max(0, Math.min(100, profile.completionPercentage || 0));
  const initial = (profile.name?.trim().charAt(0) || 'U').toUpperCase();
  const isVerified = Boolean(profile.isVerified || profile.aadhaarVerified);
  const locationText = [profile.city, profile.district !== profile.city ? profile.district : '', profile.state]
    .filter(Boolean)
    .join(', ');
  const shareUrl = getPublicShareUrl(profile);

  const editBtnClass =
    'inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 hover:text-slate-900 cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-charcoal';

  const iconBtnClass =
    'inline-flex size-10 shrink-0 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-600 transition-colors hover:bg-slate-50 hover:text-slate-900 cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-charcoal';

  const openEntryModal = (kind: 'experience' | 'education' | 'certification', index: number | null) => {
    if (!onSavePatch) {
      onEdit(1);
      return;
    }
    setEntryErrors({});
    setEntrySaveError(null);
    setEntryDirty(false);
    if (kind === 'experience') {
      const list = profile.experiences ?? [];
      setDraftExp(index !== null && list[index] ? { ...list[index] } : createBlankExperience());
    } else if (kind === 'education') {
      const list = profile.educations ?? [];
      setDraftEdu(index !== null && list[index] ? { ...list[index] } : createBlankEducation());
    } else {
      const list = profile.certifications ?? [];
      setDraftCert(index !== null && list[index] ? { ...list[index] } : createBlankCertification());
    }
    setEntryModal({ kind, index });
  };

  const closeEntryModal = () => {
    setEntryModal(null);
    setEntryDirty(false);
    setEntryErrors({});
    setEntrySaveError(null);
  };

  const handleSaveEntry = async () => {
    if (!entryModal || !onSavePatch) return;
    setEntryErrors({});
    setEntrySaveError(null);

    if (entryModal.kind === 'experience') {
      const errs: Record<string, string> = {};
      if (!draftExp.role.trim()) errs.role = t('valRole');
      if (!draftExp.company.trim()) errs.company = t('valCompany');
      if (Object.keys(errs).length > 0) {
        setEntryErrors(errs);
        setEntrySaveError(Object.values(errs)[0] ?? t('valGeneric'));
        return;
      }
      const next = [...(profile.experiences ?? [])];
      const entry = { ...draftExp, role: draftExp.role.trim(), company: draftExp.company.trim() };
      if (entryModal.index !== null && next[entryModal.index]) next[entryModal.index] = entry;
      else next.push(entry);
      setEntrySaving(true);
      try {
        const res = await onSavePatch({ formExperiences: next });
        if (!res.ok) {
          if (res.fieldErrors) setEntryErrors(res.fieldErrors);
          setEntrySaveError(res.message || t('saveFailed'));
          return;
        }
        closeEntryModal();
      } finally {
        setEntrySaving(false);
      }
      return;
    }

    if (entryModal.kind === 'education') {
      const errs: Record<string, string> = {};
      if (!draftEdu.qualification.trim()) errs.qualification = t('valQualification');
      if (!draftEdu.institution.trim()) errs.institution = t('valInstitution');
      if (!isValidOptionalYear(draftEdu.passingYear)) errs.passingYear = t('valYear');
      if (Object.keys(errs).length > 0) {
        setEntryErrors(errs);
        setEntrySaveError(Object.values(errs)[0] ?? t('valGeneric'));
        return;
      }
      const next = [...(profile.educations ?? [])];
      const entry = {
        ...draftEdu,
        qualification: draftEdu.qualification.trim(),
        institution: draftEdu.institution.trim(),
        passingYear: (draftEdu.passingYear ?? '').trim(),
      };
      if (entryModal.index !== null && next[entryModal.index]) next[entryModal.index] = entry;
      else next.push(entry);
      setEntrySaving(true);
      try {
        const res = await onSavePatch({ formEducations: next });
        if (!res.ok) {
          if (res.fieldErrors) setEntryErrors(res.fieldErrors);
          setEntrySaveError(res.message || t('saveFailed'));
          return;
        }
        closeEntryModal();
      } finally {
        setEntrySaving(false);
      }
      return;
    }

    const errs: Record<string, string> = {};
    if (!draftCert.title.trim()) errs.title = t('valCertTitle');
    if (!draftCert.issuer.trim()) errs.issuer = t('valCertIssuer');
    if (!isValidOptionalYear(draftCert.issueYear)) errs.issueYear = t('valYear');
    if (Object.keys(errs).length > 0) {
      setEntryErrors(errs);
      setEntrySaveError(Object.values(errs)[0] ?? t('valGeneric'));
      return;
    }
    const next = [...(profile.certifications ?? [])];
    const entry = {
      ...draftCert,
      title: draftCert.title.trim(),
      issuer: draftCert.issuer.trim(),
      issueYear: (draftCert.issueYear ?? '').trim(),
    };
    if (entryModal.index !== null && next[entryModal.index]) next[entryModal.index] = entry;
    else next.push(entry);
    setEntrySaving(true);
    try {
      const res = await onSavePatch({ formCertifications: next });
      if (!res.ok) {
        if (res.fieldErrors) setEntryErrors(res.fieldErrors);
        setEntrySaveError(res.message || t('saveFailed'));
        return;
      }
      closeEntryModal();
    } finally {
      setEntrySaving(false);
    }
  };

  const handleDeleteEntry = async () => {
    if (!entryModal || entryModal.index === null || !onSavePatch) return;
    setEntrySaving(true);
    setEntrySaveError(null);
    try {
      const patch: Partial<SeekerFormData> =
        entryModal.kind === 'experience'
          ? { formExperiences: (profile.experiences ?? []).filter((_, idx) => idx !== entryModal.index) }
          : entryModal.kind === 'education'
            ? { formEducations: (profile.educations ?? []).filter((_, idx) => idx !== entryModal.index) }
            : { formCertifications: (profile.certifications ?? []).filter((_, idx) => idx !== entryModal.index) };
      const res = await onSavePatch(patch);
      if (!res.ok) {
        setEntrySaveError(res.message || t('saveFailed'));
        return;
      }
      closeEntryModal();
    } finally {
      setEntrySaving(false);
    }
  };

  const entryModalTitle = !entryModal
    ? ''
    : entryModal.kind === 'experience'
      ? entryModal.index !== null
        ? t('editExperienceTitle')
        : t('addExperienceTitle')
      : entryModal.kind === 'education'
        ? entryModal.index !== null
          ? t('editEducationTitle')
          : t('addEducationTitle')
        : entryModal.index !== null
          ? t('editCertificationTitle')
          : t('addCertificationTitle');

  const checklist: CompletionItem[] = [
    { key: 'bio', label: t('secBio'), done: Boolean(profile.bio?.trim()), step: 2 },
    { key: 'education', label: t('secEducation'), done: Boolean(profile.qualification?.trim()), step: 1 },
    { key: 'skills', label: t('labelTradeSkills'), done: profile.skills.length > 0, step: 2 },
    { key: 'sectors', label: t('preferredSectors'), done: profile.preferredCategories.length > 0, step: 2 },
    { key: 'locations', label: t('preferredLocationsHeading'), done: profile.preferredLocations.length > 0, step: 2 },
  ];
  const pendingItems = checklist.filter((item) => !item.done);

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      {/* Identity Hero Card */}
      <section className="overflow-hidden rounded-3xl border border-slate-200 bg-white">
        <ProfileCover url={profile.coverUrl} />

        <div className="px-5 pb-6 sm:px-8 sm:pb-7">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            <div className="-mt-14 flex items-end gap-4 sm:-mt-16">
              <div className="grid size-24 shrink-0 place-items-center overflow-hidden rounded-full border-4 border-white bg-orange-50 ring-1 ring-slate-200 sm:size-28">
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
            </div>

            <div className="flex flex-wrap items-center gap-2.5 sm:pt-3">
              {onOpenCvPreview && (
                <button
                  type="button"
                  onClick={onOpenCvPreview}
                  className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 text-xs font-semibold text-slate-800 transition-colors hover:bg-slate-50 cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-charcoal"
                >
                  <FileText className="h-4 w-4 text-slate-500" aria-hidden="true" />
                  <span>{t('digitalCv')}</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => onEdit(0)}
                className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-[#C2410C] px-4.5 text-xs font-semibold text-white transition-colors hover:bg-[#9A3412] cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-charcoal"
              >
                <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{t('editProfile')}</span>
              </button>
              <ShareProfileDropdown
                profileName={profile.name}
                profileTitle={extras.headline || profile.currentRole || profile.qualification}
                shareUrl={shareUrl}
              />
            </div>
          </div>

          <div className="mt-4">
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
                {profile.name || t('notProvided')}
              </h1>
              {isVerified && (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-800">
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                  <span>{t('verified')}</span>
                </span>
              )}
            </div>

            <p className="mt-1 text-base font-medium text-slate-600">
              {extras.headline || profile.currentRole || profile.qualification || t('roleFresher')}
            </p>
            {hasAnySocialLink(extras) && (
              <div className="mt-2.5">
                <SocialLinksStrip extras={extras} compact />
              </div>
            )}

            <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-slate-600 sm:text-sm">
              {locationText && (
                <span className="inline-flex items-center gap-1.5 font-medium">
                  <MapPin className="h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
                  <span>{locationText}</span>
                </span>
              )}
              <span className="inline-flex items-center gap-1.5 font-medium tabular-nums">
                <Briefcase className="h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
                <span>
                  {profile.experienceYears} {t('yearsExp')}
                </span>
              </span>
              {profile.enrolledViaInstitution && (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-teal-50 px-2.5 py-0.5 text-xs font-medium text-teal-800">
                  <GraduationCap className="h-3.5 w-3.5 shrink-0 text-teal-600" aria-hidden="true" />
                  <span>{profile.enrolledViaInstitution}</span>
                </span>
              )}
              {profile.willingToRelocate && (
                <span className="inline-flex items-center gap-1 rounded-full bg-orange-50 px-2.5 py-0.5 text-xs font-semibold text-[#9A3412]">
                  <Compass className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{t('openToRelocateBadge')}</span>
                </span>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Main Two-Column Content */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_316px] lg:items-start">
        <div className="min-w-0 space-y-5">
          {/* About Me */}
          <section className="rounded-3xl border border-slate-200 bg-white p-5 sm:p-7">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-lg font-semibold tracking-tight text-slate-900">{t('secBio')}</h2>
              <button type="button" onClick={() => onEdit(2)} className={editBtnClass}>
                <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{t('editProfile')}</span>
              </button>
            </div>
            <p
              className={`mt-3 text-sm leading-relaxed ${
                profile.bio ? 'text-slate-700' : 'italic text-slate-400'
              }`}
            >
              {profile.bio || t('previewNoBioYet')}
            </p>
          </section>

          {/* Experience */}
          <section className="rounded-3xl border border-slate-200 bg-white p-5 sm:p-7">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-lg font-semibold tracking-tight text-slate-900">{t('experienceHeading')}</h2>
              <button
                type="button"
                aria-label={t('addExperienceTitle')}
                onClick={() => openEntryModal('experience', null)}
                className={iconBtnClass}
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <div className="mt-3 divide-y divide-slate-100">
              <div className="flex items-start gap-3 py-3 first:pt-1">
                <Briefcase className="mt-0.5 h-4 w-4 shrink-0 text-slate-500" aria-hidden="true" />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-slate-900">
                    {profile.currentRole || t('roleFresher')}
                  </p>
                  <p className="mt-0.5 text-xs tabular-nums text-slate-600">
                    {profile.experienceYears} {t('yearsExp')}
                  </p>
                </div>
              </div>

              {(profile.experiences ?? []).map((exp, idx) => (
                <div key={exp.id || `exp-${idx}`} className="flex items-start gap-3 py-3">
                  <EntityLogoPlaceholder
                    kind="company"
                    name={exp.company}
                    logoUrl={exp.logoUrl}
                    size="sm"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold text-slate-900">{exp.role}</p>
                    <p className="mt-0.5 text-xs font-medium text-slate-700">
                      {[exp.company, exp.location].filter(Boolean).join(', ')}
                    </p>
                    {(exp.startDate || exp.endDate || exp.isCurrent) && (
                      <p className="mt-0.5 text-xs tabular-nums text-slate-500">
                        {[exp.startDate, exp.isCurrent ? t('presentLabel') : exp.endDate]
                          .filter(Boolean)
                          .join(' – ')}
                      </p>
                    )}
                    {exp.description && (
                      <p className="mt-1.5 text-xs leading-relaxed text-slate-600">{exp.description}</p>
                    )}
                  </div>
                  <button
                    type="button"
                    aria-label={`${t('editExperienceTitle')} ${exp.role}`}
                    onClick={() => openEntryModal('experience', idx)}
                    className={iconBtnClass}
                  >
                    <Edit3 className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              ))}
            </div>
          </section>

          {/* Education */}
          <section className="rounded-3xl border border-slate-200 bg-white p-5 sm:p-7">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-lg font-semibold tracking-tight text-slate-900">{t('secEducation')}</h2>
              <button
                type="button"
                aria-label={t('addEducationTitle')}
                onClick={() => openEntryModal('education', null)}
                className={iconBtnClass}
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <div className="mt-3 divide-y divide-slate-100">
              <div className="flex items-start gap-3 py-3 first:pt-1">
                <GraduationCap className="mt-0.5 h-4 w-4 shrink-0 text-slate-500" aria-hidden="true" />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-slate-900">
                    {profile.qualification || t('notProvided')}
                  </p>
                  {(profile.institution || profile.graduationYear) && (
                    <p className="mt-0.5 text-xs tabular-nums text-slate-600">
                      {[
                        profile.institution,
                        profile.graduationYear ? `${t('labelPassingYear')}: ${profile.graduationYear}` : '',
                      ]
                        .filter(Boolean)
                        .join(', ')}
                    </p>
                  )}
                </div>
              </div>

              {(profile.educations ?? []).map((edu, idx) => (
                <div key={edu.id || `edu-${idx}`} className="flex items-start gap-3 py-3">
                  <EntityLogoPlaceholder
                    kind="institution"
                    name={edu.institution}
                    logoUrl={edu.logoUrl}
                    size="sm"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold text-slate-900">{edu.qualification}</p>
                    <p className="mt-0.5 text-xs font-medium text-slate-700">{edu.institution}</p>
                    {edu.passingYear && (
                      <p className="mt-0.5 text-xs tabular-nums text-slate-500">
                        {t('labelPassingYear')}: {edu.passingYear}
                      </p>
                    )}
                    {edu.description && (
                      <p className="mt-1.5 text-xs leading-relaxed text-slate-600">{edu.description}</p>
                    )}
                  </div>
                  <button
                    type="button"
                    aria-label={`${t('editEducationTitle')} ${edu.qualification}`}
                    onClick={() => openEntryModal('education', idx)}
                    className={iconBtnClass}
                  >
                    <Edit3 className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              ))}
            </div>
          </section>

          {/* Certifications & Training */}
          <section className="rounded-3xl border border-slate-200 bg-white p-5 sm:p-7">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-lg font-semibold tracking-tight text-slate-900">{t('certificationsSectionTitle')}</h2>
              <button
                type="button"
                aria-label={t('addCertificationTitle')}
                onClick={() => openEntryModal('certification', null)}
                className={iconBtnClass}
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
            {(profile.certifications ?? []).length === 0 ? (
              <p className="mt-3 text-sm text-slate-500">{t('noCertificationsHint')}</p>
            ) : (
              <ul className="mt-3 divide-y divide-slate-100">
                {(profile.certifications ?? []).map((cert, idx) => (
                  <li key={cert.id || `cert-${idx}`} className="flex items-start gap-3 py-3 first:pt-1 last:pb-1">
                    <EntityLogoPlaceholder
                      kind="certification"
                      name={cert.issuer}
                      logoUrl={cert.logoUrl}
                      size="sm"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold text-slate-900">{cert.title}</p>
                      <p className="mt-0.5 text-xs font-medium text-slate-700">{cert.issuer}</p>
                      {cert.issueYear && (
                        <p className="mt-0.5 text-xs tabular-nums text-slate-500">{cert.issueYear}</p>
                      )}
                      {cert.description && (
                        <p className="mt-1.5 text-xs leading-relaxed text-slate-600">{cert.description}</p>
                      )}
                    </div>
                    <button
                      type="button"
                      aria-label={`${t('editCertificationTitle')} ${cert.title}`}
                      onClick={() => openEntryModal('certification', idx)}
                      className={iconBtnClass}
                    >
                      <Edit3 className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {/* Key Skills & Languages */}
          <section className="rounded-3xl border border-slate-200 bg-white p-5 sm:p-7">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-lg font-semibold tracking-tight text-slate-900">{t('secSkills')}</h2>
              <button type="button" onClick={() => onEdit(2)} className={editBtnClass}>
                <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{t('editProfile')}</span>
              </button>
            </div>
            <div className="mt-4 space-y-4">
              <div>
                <p className="mb-2 text-xs font-semibold text-slate-600">
                  {t('labelTradeSkills')}
                </p>
                {profile.skills.length > 0 ? (
                  <div className="flex flex-wrap gap-2">
                    {profile.skills.map((skill) => (
                      <span
                        key={skill}
                        className="rounded-lg bg-orange-50 px-3 py-1 text-xs font-semibold text-[#9A3412]"
                      >
                        {skill}
                      </span>
                    ))}
                  </div>
                ) : (
                  <p className="text-sm italic text-slate-400">{t('previewNoSkillsYet')}</p>
                )}
              </div>

              <div className="border-t border-slate-100 pt-3">
                <p className="mb-2 text-xs font-semibold text-slate-600">
                  {t('labelLanguages')}
                </p>
                {profile.languages.length > 0 ? (
                  <div className="flex flex-wrap gap-2">
                    {profile.languages.map((lang) => (
                      <span
                        key={lang}
                        className="rounded-lg bg-slate-100 px-3 py-1 text-xs font-medium text-slate-800"
                      >
                        {lang}
                      </span>
                    ))}
                  </div>
                ) : (
                  <p className="text-sm text-slate-500">{t('notProvided')}</p>
                )}
              </div>
            </div>
          </section>

          {/* Job Preferences */}
          <section className="rounded-3xl border border-slate-200 bg-white p-5 sm:p-7">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-lg font-semibold tracking-tight text-slate-900">{t('previewSectorsLabel')}</h2>
              <button type="button" onClick={() => onEdit(2)} className={editBtnClass}>
                <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{t('editProfile')}</span>
              </button>
            </div>

            <dl className="mt-4 grid grid-cols-1 gap-4 text-sm sm:grid-cols-2">
              <div className="sm:col-span-2">
                <dt className="text-xs font-semibold text-slate-600">
                  {t('preferredSectors')}
                </dt>
                <dd className="mt-2">
                  {profile.preferredCategories.length > 0 ? (
                    <div className="flex flex-wrap gap-1.5">
                      {profile.preferredCategories.map((cat) => (
                        <span
                          key={cat}
                          className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-800"
                        >
                          {categoryT(cat)}
                        </span>
                      ))}
                    </div>
                  ) : (
                    <span className="text-sm text-slate-500">{t('notProvided')}</span>
                  )}
                </dd>
              </div>
              <div>
                <dt className="text-xs font-semibold text-slate-600">
                  {t('preferredLocationsHeading')}
                </dt>
                <dd className="mt-1 font-semibold text-slate-900">
                  {profile.preferredLocations.length > 0
                    ? profile.preferredLocations.join(', ')
                    : t('previewNoLocationsYet')}
                </dd>
              </div>
              <div>
                <dt className="text-xs font-semibold text-slate-600">
                  {t('labelRelocate')}
                </dt>
                <dd className="mt-1 font-semibold text-slate-900">
                  {profile.willingToRelocate ? t('yes') : t('no')}
                </dd>
              </div>
            </dl>
          </section>

          {/* Social Links & Web Presence */}
          <section className="rounded-3xl border border-slate-200 bg-white p-5 sm:p-7">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Link2 className="h-4 w-4 text-slate-500" aria-hidden="true" />
                <h2 className="text-lg font-semibold tracking-tight text-slate-900">{t('socialLinksHeading')}</h2>
              </div>
              <button
                type="button"
                onClick={() => {
                  setDraftExtras(extras);
                  setSocialDirty(false);
                  setSocialErrors({});
                  setSocialSaveError(null);
                  setSocialModalOpen(true);
                }}
                className={editBtnClass}
              >
                <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{hasAnySocialLink(extras) ? t('editProfile') : t('addSocialLinksCta')}</span>
              </button>
            </div>
            <div className="mt-3.5">
              {hasAnySocialLink(extras) ? (
                <SocialLinksStrip extras={extras} />
              ) : (
                <p className="text-sm text-slate-500">{t('socialLinksEmptyHint')}</p>
              )}
            </div>
          </section>

          {/* Optional Identity & DPDP Privacy (Hard Invariant #8) */}
          <section className="rounded-3xl border border-slate-200 bg-white p-5 sm:p-7">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 text-emerald-700" aria-hidden="true" />
                <h2 className="text-lg font-semibold tracking-tight text-slate-900">{t('secDpdp')}</h2>
              </div>
              <button type="button" onClick={() => onEdit(1)} className={editBtnClass}>
                <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{t('editProfile')}</span>
              </button>
            </div>

            <dl className="mt-4 grid grid-cols-1 gap-4 text-sm sm:grid-cols-3">
              <div>
                <dt className="text-xs text-slate-500">{t('labelAadhaarLastFour')}</dt>
                <dd className="mt-1 flex flex-wrap items-center gap-2">
                  <span className="font-mono font-semibold text-slate-900">
                    {profile.aadhaarLastFour ? `•••• •••• ${profile.aadhaarLastFour}` : t('notProvided')}
                  </span>
                  {profile.aadhaarLastFour && (
                    profile.aadhaarVerified ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-semibold text-emerald-800">
                        <CheckCircle2 className="h-3 w-3 text-emerald-600" aria-hidden="true" />
                        <span>{t('verified')}</span>
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-xs font-semibold text-amber-800">
                        <span>{t('unverified')}</span>
                      </span>
                    )
                  )}
                </dd>
                <p className="mt-1 text-xs text-slate-500">{t('aadhaarNotice')}</p>
              </div>

              <div>
                <dt className="text-xs text-slate-500">{t('labelApaarId')}</dt>
                <dd className="mt-1 font-mono font-semibold text-slate-900">
                  {profile.apaarId || t('optionalNotProvided')}
                </dd>
              </div>

              <div>
                <dt className="text-xs text-slate-500">{t('labelDpdpConsent')}</dt>
                <dd className="mt-1 inline-flex items-center gap-1.5 font-semibold text-emerald-700">
                  {profile.dpdpConsentGiven ? (
                    <>
                      <CheckCircle2 className="h-4 w-4 text-emerald-600" aria-hidden="true" />
                      <span>{t('consentActive')}</span>
                    </>
                  ) : (
                    <span className="text-amber-800">{t('consentMissing')}</span>
                  )}
                </dd>
                <p className="mt-1 text-xs text-slate-500">{t('dpdpGuidelines')}</p>
              </div>
            </dl>
          </section>
        </div>

        {/* RIGHT STICKY SIDEBAR */}
        <aside className="space-y-4 lg:sticky lg:top-20">
          <div className="rounded-3xl border border-slate-200 bg-white p-5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-slate-900">
                {t('profileStrengthLabel')}
              </h2>
              <span className="text-sm font-bold tabular-nums text-[#C2410C]">
                {clampedStrength}%
              </span>
            </div>

            <div
              role="progressbar"
              aria-valuenow={clampedStrength}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-label={t('profileStrengthLabel')}
              className="mt-3 h-2 w-full overflow-hidden rounded-full bg-slate-100"
            >
              <div
                className="h-full rounded-full bg-[#C2410C] transition-all duration-300"
                style={{ width: `${clampedStrength}%` }}
              />
            </div>

            {pendingItems.length > 0 ? (
              <div className="mt-4 space-y-2">
                <p className="text-xs font-semibold text-slate-500">{t('profileCompleteStepsHeading')}</p>
                <ul className="divide-y divide-slate-100">
                  {pendingItems.map((item) => (
                    <li key={item.key}>
                      <button
                        type="button"
                        onClick={() => onEdit(item.step)}
                        className="flex min-h-10 w-full items-center justify-between gap-2 py-2 text-left text-xs font-semibold text-slate-700 transition-colors hover:text-[#C2410C] cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-charcoal"
                      >
                        <span className="inline-flex items-center gap-2">
                          <Plus className="h-3.5 w-3.5 shrink-0 text-[#C2410C]" aria-hidden="true" />
                          <span>{item.label}</span>
                        </span>
                        <ChevronRight className="h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            ) : (
              <p className="mt-3 flex items-center gap-2 rounded-xl bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-800">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" aria-hidden="true" />
                <span>{t('profileAllSetLabel')}</span>
              </p>
            )}
          </div>

          {onOpenCvPreview && (
            <div className="rounded-3xl border border-slate-200 bg-white p-5">
              <div className="flex items-start gap-3">
                <div className="grid size-10 shrink-0 place-items-center rounded-xl bg-orange-50 text-[#C2410C]">
                  <FileText className="h-5 w-5" aria-hidden="true" />
                </div>
                <div className="min-w-0">
                  <h2 className="text-sm font-semibold text-slate-900">{t('digitalCv')}</h2>
                  <p className="mt-0.5 text-xs leading-relaxed text-slate-600">
                    {t('resumeCardShortcutDesc')}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onOpenCvPreview}
                className="mt-4 inline-flex min-h-11 w-full items-center justify-center gap-1.5 rounded-xl bg-slate-900 px-4 text-xs font-semibold text-white transition-colors hover:bg-slate-800 cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-charcoal"
              >
                <FileText className="h-4 w-4" aria-hidden="true" />
                <span>{t('previewTabResume')}</span>
              </button>
            </div>
          )}

          <div className="rounded-2xl bg-emerald-50 p-4">
            <div className="flex items-start gap-2.5">
              <Lock className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" aria-hidden="true" />
              <div>
                <h2 className="text-xs font-bold text-emerald-950">{t('hardInvariant1Notice')}</h2>
                <p className="mt-1 text-xs leading-relaxed text-emerald-900/90">
                  {t('statPrivacyStatusDesc')}
                </p>
              </div>
            </div>
          </div>
        </aside>
      </div>

      {/* Single-Entry Modal for Experience / Education / Certification */}
      <SectionEditorSheet
        open={entryModal !== null}
        title={entryModalTitle}
        isDirty={entryDirty}
        isSaving={entrySaving}
        saveError={entrySaveError}
        onDelete={entryModal && entryModal.index !== null ? () => void handleDeleteEntry() : undefined}
        deleteLabel={t('deleteEntry')}
        onClose={closeEntryModal}
        onSave={() => void handleSaveEntry()}
      >
        {entryModal?.kind === 'experience' && (
          <ExperienceEntryForm
            value={draftExp}
            onChange={(patch) => {
              setEntryDirty(true);
              setDraftExp((prev) => ({ ...prev, ...patch }));
            }}
            errors={entryErrors}
          />
        )}
        {entryModal?.kind === 'education' && (
          <EducationEntryForm
            value={draftEdu}
            onChange={(patch) => {
              setEntryDirty(true);
              setDraftEdu((prev) => ({ ...prev, ...patch }));
            }}
            errors={entryErrors}
          />
        )}
        {entryModal?.kind === 'certification' && (
          <CertificationEntryForm
            value={draftCert}
            onChange={(patch) => {
              setEntryDirty(true);
              setDraftCert((prev) => ({ ...prev, ...patch }));
            }}
            errors={entryErrors}
          />
        )}
      </SectionEditorSheet>

      {/* Social Links Modal */}
      <SectionEditorSheet
        open={socialModalOpen}
        title={t('socialLinksHeading')}
        subtitle={t('socialLinksHint')}
        isDirty={socialDirty}
        isSaving={false}
        saveError={socialSaveError}
        onClose={() => {
          setSocialModalOpen(false);
          setSocialDirty(false);
          setSocialErrors({});
          setSocialSaveError(null);
        }}
        onSave={() => {
          const linkErrors = validateSocialLinks(draftExtras);
          if (Object.keys(linkErrors).length > 0) {
            const translated: Record<string, string> = {};
            for (const [k, code] of Object.entries(linkErrors)) {
              translated[k] = t(code);
            }
            setSocialErrors(translated);
            setSocialSaveError(t('valUrl'));
            return;
          }
          const saved = writeProfileExtras(profile.id, draftExtras);
          setExtras(saved);
          setDraftExtras(saved);
          setSocialDirty(false);
          setSocialErrors({});
          setSocialSaveError(null);
          setSocialModalOpen(false);
        }}
      >
        <SocialLinksFields
          extras={draftExtras}
          onChange={(patch) => {
            setSocialDirty(true);
            setDraftExtras((prev) => ({ ...prev, ...patch }));
          }}
          errors={socialErrors}
        />
      </SectionEditorSheet>
    </div>
  );
}
