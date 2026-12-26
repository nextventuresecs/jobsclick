'use client';

import React, { useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';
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
  Sparkles,
} from 'lucide-react';
import { ProfileCover } from './ProfileCover';
import { ShareProfileDropdown } from './ShareProfileDropdown';
import { EntityLogoPlaceholder } from './PremiumFieldControls';
import { SectionEditorSheet } from './SectionEditorSheet';
import {
  EMPTY_PROFILE_EXTRAS,
  hasAnySocialLink,
  readProfileExtras,
  writeProfileExtras,
  type SeekerProfileExtras,
} from './profileExtras';
import { SocialLinksFields, SocialLinksStrip } from './SocialLinksEditor';

interface SeekerProfileCardProps {
  readonly profile: SeekerProfileData;
  readonly onEdit: (sectionStep?: 0 | 1 | 2) => void;
  readonly onOpenCvPreview?: () => void;
}

interface CompletionItem {
  readonly key: string;
  readonly label: string;
  readonly done: boolean;
  readonly step: 0 | 1 | 2;
}

export function SeekerProfileCard({
  profile,
  onEdit,
  onOpenCvPreview,
}: SeekerProfileCardProps) {
  const t = useTranslations('SeekerWorkspace');
  const categoryT = useTranslations('Categories');
  const [extras, setExtras] = useState<SeekerProfileExtras>(EMPTY_PROFILE_EXTRAS);
  const [draftExtras, setDraftExtras] = useState<SeekerProfileExtras>(EMPTY_PROFILE_EXTRAS);
  const [socialModalOpen, setSocialModalOpen] = useState(false);
  const [socialDirty, setSocialDirty] = useState(false);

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

  const editBtnClass =
    'inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-xl border border-slate-200/90 bg-white px-3 text-xs font-semibold text-slate-700 shadow-xs transition-all duration-150 hover:border-slate-300 hover:bg-slate-50 hover:text-slate-900 cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-charcoal';

  const checklist: CompletionItem[] = [
    {
      key: 'bio',
      label: t('secBio'),
      done: Boolean(profile.bio?.trim()),
      step: 2,
    },
    {
      key: 'education',
      label: t('secEducation'),
      done: Boolean(profile.qualification?.trim()),
      step: 1,
    },
    {
      key: 'skills',
      label: t('labelTradeSkills'),
      done: profile.skills.length > 0,
      step: 2,
    },
    {
      key: 'sectors',
      label: t('preferredSectors'),
      done: profile.preferredCategories.length > 0,
      step: 2,
    },
    {
      key: 'locations',
      label: t('preferredLocationsHeading'),
      done: profile.preferredLocations.length > 0,
      step: 2,
    },
  ];
  const pendingItems = checklist.filter((item) => !item.done);

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      {/* Identity Hero Card */}
      <section className="overflow-hidden rounded-3xl border border-slate-200/80 bg-white shadow-card">
        <ProfileCover url={profile.coverUrl} />

        <div className="px-5 pb-6 sm:px-8 sm:pb-7">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            {/* Overlapping Avatar */}
            <div className="-mt-14 flex items-end gap-4 sm:-mt-16">
              <div className="grid size-24 shrink-0 place-items-center overflow-hidden rounded-full border-4 border-white bg-gradient-to-br from-orange-50 to-orange-100 shadow-md ring-1 ring-slate-900/5 sm:size-28">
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

            {/* Primary Actions */}
            <div className="flex flex-wrap items-center gap-2.5 sm:pt-3">
              {onOpenCvPreview && (
                <button
                  type="button"
                  onClick={onOpenCvPreview}
                  className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-slate-200/90 bg-white px-4 text-xs font-semibold text-slate-800 shadow-xs transition-all duration-150 hover:border-slate-300 hover:bg-slate-50 cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-charcoal"
                >
                  <FileText className="h-4 w-4 text-slate-500" aria-hidden="true" />
                  <span>{t('digitalCv')}</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => onEdit(0)}
                className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-[#C2410C] px-4.5 text-xs font-semibold text-white shadow-xs transition-all duration-150 hover:bg-[#9A3412] active:scale-[0.99] cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-charcoal"
              >
                <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{t('editProfile')}</span>
              </button>
              <ShareProfileDropdown
                profileName={profile.name}
                profileTitle={extras.headline || profile.currentRole || profile.qualification}
              />
            </div>
          </div>

          {/* Identity Copy */}
          <div className="mt-4">
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
                {profile.name || t('notProvided')}
              </h1>
              {isVerified && (
                <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-800">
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
        {/* LEFT COLUMN */}
        <div className="min-w-0 space-y-5">
          {/* About Me */}
          <section className="rounded-3xl border border-slate-200/80 bg-white p-5 shadow-card sm:p-7">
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

          {/* Experience & Education Timeline */}
          <section className="rounded-3xl border border-slate-200/80 bg-white p-5 shadow-card sm:p-7">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-lg font-semibold tracking-tight text-slate-900">{t('careerEducationHeading')}</h2>
              <button type="button" onClick={() => onEdit(1)} className={editBtnClass}>
                <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{t('editProfile')}</span>
              </button>
            </div>

            <ol className="mt-5 space-y-5 border-l-2 border-slate-100 pl-5">
              {/* Role & Experience Node */}
              <li className="relative">
                <span
                  aria-hidden="true"
                  className="absolute -left-[29px] top-0.5 grid size-5 place-items-center rounded-full bg-orange-50 text-[#C2410C] ring-4 ring-white"
                >
                  <Briefcase className="h-3 w-3" />
                </span>
                <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">
                  {t('experienceHeading')}
                </p>
                <p className="mt-0.5 text-sm font-bold text-[#111827]">
                  {profile.currentRole || t('roleFresher')}
                </p>
                <p className="mt-0.5 text-xs text-gray-600">
                  {profile.experienceYears} {t('yearsExp')}
                </p>
              </li>

              {/* Multiple Experience Entries */}
              {(profile.experiences ?? []).map((exp, idx) => (
                <li key={exp.id || `exp-${idx}`} className="relative flex items-start gap-3">
                  <span
                    aria-hidden="true"
                    className="absolute -left-[29px] top-0.5 grid size-5 place-items-center rounded-full bg-orange-50 text-[#C2410C] ring-4 ring-white"
                  >
                    <Briefcase className="h-3 w-3" />
                  </span>
                  <EntityLogoPlaceholder
                    kind="company"
                    name={exp.company}
                    logoUrl={exp.logoUrl}
                    size="sm"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-bold text-[#111827]">{exp.role}</p>
                    <p className="mt-0.5 text-xs font-medium text-gray-700">
                      {[exp.company, exp.location].filter(Boolean).join(' · ')}
                    </p>
                    {(exp.startDate || exp.endDate || exp.isCurrent) && (
                      <p className="mt-0.5 text-xs text-gray-500">
                        {[exp.startDate, exp.isCurrent ? t('presentLabel') : exp.endDate]
                          .filter(Boolean)
                          .join(' – ')}
                      </p>
                    )}
                    {exp.description && (
                      <p className="mt-1.5 text-xs leading-relaxed text-gray-600">{exp.description}</p>
                    )}
                  </div>
                </li>
              ))}

              {/* Education Node */}
              <li className="relative">
                <span
                  aria-hidden="true"
                  className="absolute -left-[29px] top-0.5 grid size-5 place-items-center rounded-full bg-sky-50 text-sky-700 ring-4 ring-white"
                >
                  <GraduationCap className="h-3 w-3" />
                </span>
                <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">
                  {t('secEducation')}
                </p>
                <p className="mt-0.5 text-sm font-bold text-[#111827]">
                  {profile.qualification || t('notProvided')}
                </p>
                {(profile.institution || profile.graduationYear) && (
                  <p className="mt-0.5 text-xs text-gray-600">
                    {[
                      profile.institution,
                      profile.graduationYear ? `${t('labelPassingYear')}: ${profile.graduationYear}` : '',
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </p>
                )}
              </li>

              {/* Additional Education Entries */}
              {(profile.educations ?? []).map((edu, idx) => (
                <li key={edu.id || `edu-${idx}`} className="relative flex items-start gap-3">
                  <span
                    aria-hidden="true"
                    className="absolute -left-[29px] top-0.5 grid size-5 place-items-center rounded-full bg-sky-50 text-sky-700 ring-4 ring-white"
                  >
                    <GraduationCap className="h-3 w-3" />
                  </span>
                  <EntityLogoPlaceholder
                    kind="institution"
                    name={edu.institution}
                    logoUrl={edu.logoUrl}
                    size="sm"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-bold text-[#111827]">{edu.qualification}</p>
                    <p className="mt-0.5 text-xs font-medium text-gray-700">{edu.institution}</p>
                    {edu.passingYear && (
                      <p className="mt-0.5 text-xs text-gray-500">
                        {t('labelPassingYear')}: {edu.passingYear}
                      </p>
                    )}
                    {edu.description && (
                      <p className="mt-1.5 text-xs leading-relaxed text-gray-600">{edu.description}</p>
                    )}
                  </div>
                </li>
              ))}
            </ol>
          </section>

          {/* Certifications & Training */}
          {(profile.certifications ?? []).length > 0 && (
            <section className="rounded-3xl border border-slate-200/80 bg-white p-5 shadow-card sm:p-7">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-lg font-semibold tracking-tight text-slate-900">{t('certificationsSectionTitle')}</h2>
                <button type="button" onClick={() => onEdit(1)} className={editBtnClass}>
                  <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{t('editProfile')}</span>
                </button>
              </div>
              <ul className="mt-4 space-y-4">
                {(profile.certifications ?? []).map((cert, idx) => (
                  <li
                    key={cert.id || `cert-${idx}`}
                    className="flex items-start gap-3 border-b border-gray-100 pb-4 last:border-b-0 last:pb-0"
                  >
                    <EntityLogoPlaceholder
                      kind="certification"
                      name={cert.issuer}
                      logoUrl={cert.logoUrl}
                      size="sm"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-bold text-[#111827]">{cert.title}</p>
                      <p className="mt-0.5 text-xs font-medium text-gray-700">{cert.issuer}</p>
                      {cert.issueYear && (
                        <p className="mt-0.5 text-xs text-gray-500">{cert.issueYear}</p>
                      )}
                      {cert.description && (
                        <p className="mt-1.5 text-xs leading-relaxed text-gray-600">{cert.description}</p>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {/* Key Skills & Languages */}
          <section className="rounded-3xl border border-slate-200/80 bg-white p-5 shadow-card sm:p-7">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-lg font-semibold tracking-tight text-slate-900">{t('secSkills')}</h2>
              <button type="button" onClick={() => onEdit(2)} className={editBtnClass}>
                <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{t('editProfile')}</span>
              </button>
            </div>
            <div className="mt-4 space-y-4">
              <div>
                <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-gray-500">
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
                  <p className="text-sm italic text-gray-400">{t('previewNoSkillsYet')}</p>
                )}
              </div>

              <div className="border-t border-gray-100 pt-3">
                <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-gray-500">
                  {t('labelLanguages')}
                </p>
                {profile.languages.length > 0 ? (
                  <div className="flex flex-wrap gap-2">
                    {profile.languages.map((lang) => (
                      <span
                        key={lang}
                        className="rounded-lg bg-gray-100 px-3 py-1 text-xs font-medium text-gray-800"
                      >
                        {lang}
                      </span>
                    ))}
                  </div>
                ) : (
                  <p className="text-sm text-gray-500">{t('notProvided')}</p>
                )}
              </div>
            </div>
          </section>

          {/* Job Preferences */}
          <section className="rounded-3xl border border-slate-200/80 bg-white p-5 shadow-card sm:p-7">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-lg font-semibold tracking-tight text-slate-900">{t('previewSectorsLabel')}</h2>
              <button type="button" onClick={() => onEdit(2)} className={editBtnClass}>
                <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{t('editProfile')}</span>
              </button>
            </div>

            <dl className="mt-4 grid grid-cols-1 gap-4 text-sm sm:grid-cols-2">
              <div className="sm:col-span-2">
                <dt className="text-xs font-semibold uppercase tracking-wide text-gray-500">
                  {t('preferredSectors')}
                </dt>
                <dd className="mt-2">
                  {profile.preferredCategories.length > 0 ? (
                    <div className="flex flex-wrap gap-1.5">
                      {profile.preferredCategories.map((cat) => (
                        <span
                          key={cat}
                          className="rounded-full border border-gray-200 bg-gray-50 px-3 py-1 text-xs font-semibold text-gray-800"
                        >
                          {categoryT(cat)}
                        </span>
                      ))}
                    </div>
                  ) : (
                    <span className="text-sm text-gray-500">{t('notProvided')}</span>
                  )}
                </dd>
              </div>
              <div>
                <dt className="text-xs font-semibold uppercase tracking-wide text-gray-500">
                  {t('preferredLocationsHeading')}
                </dt>
                <dd className="mt-1 font-semibold text-[#111827]">
                  {profile.preferredLocations.length > 0
                    ? profile.preferredLocations.join(', ')
                    : t('previewNoLocationsYet')}
                </dd>
              </div>
              <div>
                <dt className="text-xs font-semibold uppercase tracking-wide text-gray-500">
                  {t('labelRelocate')}
                </dt>
                <dd className="mt-1 font-semibold text-[#111827]">
                  {profile.willingToRelocate ? t('yes') : t('no')}
                </dd>
              </div>
            </dl>
          </section>

          {/* Social Links & Web Presence */}
          <section className="rounded-3xl border border-slate-200/80 bg-white p-5 shadow-card sm:p-7">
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
          <section className="rounded-3xl border border-slate-200/80 bg-white p-5 shadow-card sm:p-7">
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
                <dt className="text-xs text-gray-500">{t('labelAadhaarLastFour')}</dt>
                <dd className="mt-1 flex flex-wrap items-center gap-2">
                  <span className="font-mono font-semibold text-[#111827]">
                    {profile.aadhaarLastFour ? `•••• •••• ${profile.aadhaarLastFour}` : t('notProvided')}
                  </span>
                  {profile.aadhaarLastFour && (
                    profile.aadhaarVerified ? (
                      <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-800">
                        <CheckCircle2 className="h-3 w-3 text-emerald-600" aria-hidden="true" />
                        <span>{t('verified')}</span>
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-800">
                        <span>{t('unverified')}</span>
                      </span>
                    )
                  )}
                </dd>
                <p className="mt-1 text-[11px] text-gray-500">{t('aadhaarNotice')}</p>
              </div>

              <div>
                <dt className="text-xs text-gray-500">{t('labelApaarId')}</dt>
                <dd className="mt-1 font-mono font-semibold text-[#111827]">
                  {profile.apaarId || t('optionalNotProvided')}
                </dd>
              </div>

              <div>
                <dt className="text-xs text-gray-500">{t('labelDpdpConsent')}</dt>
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
                <p className="mt-1 text-[11px] text-gray-500">{t('dpdpGuidelines')}</p>
              </div>
            </dl>
          </section>
        </div>

        {/* RIGHT STICKY SIDEBAR */}
        <aside className="space-y-4 lg:sticky lg:top-20">
          {/* Profile Strength & Next Steps */}
          <div className="rounded-3xl border border-slate-200/80 bg-white p-5 shadow-card">
            <div className="flex items-center justify-between gap-2">
              <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                <span className="grid size-7 place-items-center rounded-lg bg-orange-50 text-[#C2410C]">
                  <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                </span>
                <span>{t('profileStrengthLabel')}</span>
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
                className="h-full rounded-full bg-gradient-to-r from-[#EA580C] to-[#C2410C] transition-all duration-300"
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

          {/* Resume / Digital CV Card */}
          {onOpenCvPreview && (
            <div className="rounded-3xl border border-slate-200/80 bg-white p-5 shadow-card">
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

          {/* Privacy Shield Card (Hard Invariant #1) */}
          <div className="rounded-2xl border border-emerald-200/80 bg-emerald-50/70 p-4">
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

      <SectionEditorSheet
        open={socialModalOpen}
        title={t('socialLinksHeading')}
        subtitle={t('socialLinksHint')}
        isDirty={socialDirty}
        isSaving={false}
        onClose={() => {
          setSocialModalOpen(false);
          setSocialDirty(false);
        }}
        onSave={() => {
          const saved = writeProfileExtras(profile.id, draftExtras);
          setExtras(saved);
          setDraftExtras(saved);
          setSocialDirty(false);
          setSocialModalOpen(false);
        }}
      >
        <SocialLinksFields
          extras={draftExtras}
          onChange={(patch) => {
            setSocialDirty(true);
            setDraftExtras((prev) => ({ ...prev, ...patch }));
          }}
        />
      </SectionEditorSheet>
    </div>
  );
}
