'use client';

import React, { useMemo, useState } from 'react';
import { useTranslations } from 'next-intl';
import { Button, JobsClickLogo } from '@indian-job-portal/ui';
import type { SeekerProfileData } from '../../../data/sampleWorkspaces';
import type { SeekerFormData } from './seekerFormTypes';
import {
  Award,
  Briefcase,
  CheckCircle2,
  Download,
  FileText,
  GraduationCap,
  Lock,
  MapPin,
  Printer,
  ShieldCheck,
  Sparkles,
  UserRound,
} from 'lucide-react';

export type PreviewMode = 'profile' | 'resume';

interface SeekerProfileLivePreviewProps {
  readonly formData: SeekerFormData;
  readonly baseProfile: SeekerProfileData;
  readonly hasSavedProfile: boolean;
  readonly onDownloadPdf?: () => void;
  readonly isDownloadingPdf?: boolean;
  readonly onPrint?: () => void;
  readonly defaultMode?: PreviewMode;
}

function splitTags(input: string): string[] {
  return input
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
}

export function computeLiveProfileStrength(formData: SeekerFormData): number {
  let score = 0;
  if (formData.formName.trim().length >= 2) score += 20;
  if (formData.formCity.trim().length >= 2) score += 10;
  if (formData.formState.trim().length > 0 || formData.formDistrict.trim().length > 0) score += 10;
  if (formData.formQualification.trim().length > 0) score += 15;
  if (formData.formInstitution.trim().length > 0) score += 5;
  if (splitTags(formData.formSkillsInput).length > 0) score += 15;
  if (splitTags(formData.formLanguagesInput).length > 0) score += 5;
  if (formData.formBio.trim().length >= 10) score += 10;
  if ((formData.formCategories?.length ?? 0) > 0 || splitTags(formData.formLocationsInput).length > 0) {
    score += 10;
  }
  return Math.min(100, score);
}

export function SeekerProfileLivePreview({
  formData,
  baseProfile,
  hasSavedProfile,
  onDownloadPdf,
  isDownloadingPdf,
  onPrint,
  defaultMode = 'profile',
}: SeekerProfileLivePreviewProps) {
  const t = useTranslations('SeekerWorkspace');
  const categoryT = useTranslations('Categories');
  const [mode, setMode] = useState<PreviewMode>(defaultMode);

  const skills = useMemo(() => splitTags(formData.formSkillsInput), [formData.formSkillsInput]);
  const languages = useMemo(
    () => splitTags(formData.formLanguagesInput),
    [formData.formLanguagesInput],
  );
  const locations = useMemo(
    () => splitTags(formData.formLocationsInput),
    [formData.formLocationsInput],
  );
  const categories = formData.formCategories ?? [];
  const strength = useMemo(() => computeLiveProfileStrength(formData), [formData]);

  const displayName = formData.formName.trim() || t('previewNamePlaceholder');
  const initial = (formData.formName.trim().charAt(0) || 'J').toUpperCase();
  const locationLine = [formData.formCity.trim(), formData.formState.trim()]
    .filter(Boolean)
    .join(', ');
  const headline =
    formData.formCurrentRole.trim() ||
    formData.formQualification.trim() ||
    t('roleFresher');
  const isVerified = Boolean(baseProfile.isVerified || baseProfile.aadhaarVerified);
  const experienceYears = Number.isFinite(Number(formData.formExperienceYears))
    ? Number(formData.formExperienceYears)
    : 0;

  return (
    <aside
      aria-label={t('livePreviewTitle')}
      className="space-y-4 rounded-3xl border border-slate-200/80 bg-white p-4 shadow-card sm:p-5"
    >
      {/* Preview Header & Mode Switcher */}
      <div className="flex flex-col gap-3.5 border-b border-slate-100 pb-4">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="grid size-6 shrink-0 place-items-center rounded-lg bg-orange-50 text-[#C2410C]">
                <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              </span>
              <h2 className="text-sm font-semibold text-slate-900">{t('livePreviewTitle')}</h2>
            </div>
            <p className="mt-0.5 text-xs text-slate-500">{t('livePreviewSubtitle')}</p>
          </div>
          <span className="inline-flex shrink-0 items-center rounded-full border border-emerald-200/80 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-800">
            {t('livePreviewBadge')}
          </span>
        </div>

        <div
          role="tablist"
          aria-label={t('livePreviewTitle')}
          className="grid grid-cols-2 gap-1 rounded-xl bg-slate-100/90 p-1"
        >
          {(
            [
              { id: 'profile' as const, label: t('previewTabProfile'), Icon: UserRound },
              { id: 'resume' as const, label: t('previewTabResume'), Icon: FileText },
            ] as const
          ).map(({ id, label, Icon }) => {
            const active = mode === id;
            return (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setMode(id)}
                className={`inline-flex min-h-9 items-center justify-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition-all duration-150 cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-charcoal ${
                  active
                    ? 'bg-white text-slate-900 shadow-xs ring-1 ring-slate-200/70'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{label}</span>
              </button>
            );
          })}
        </div>

        {/* Live Profile Strength */}
        <div>
          <div className="flex items-center justify-between text-xs font-semibold">
            <span className="text-slate-600">{t('profileStrengthLabel')}</span>
            <span className="tabular-nums text-[#C2410C]">{strength}%</span>
          </div>
          <div
            role="progressbar"
            aria-valuenow={strength}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label={t('profileStrengthLabel')}
            className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-slate-100"
          >
            <div
              className="h-full rounded-full bg-gradient-to-r from-[#EA580C] to-[#C2410C] transition-all duration-300"
              style={{ width: `${strength}%` }}
            />
          </div>
        </div>
      </div>

      {/* PROFILE CARD LIVE PREVIEW */}
      {mode === 'profile' && (
        <div className="space-y-4">
          <div className="overflow-hidden rounded-xl border border-gray-200 bg-white">
            {/* Cover Banner */}
            <div className="relative h-20 w-full bg-gradient-to-r from-[#FFF4EC] via-[#FFE6D4] to-[#FFD5B4]">
              {formData.formCoverUrl && (
                <img
                  src={formData.formCoverUrl}
                  alt={t('coverImageLabel')}
                  className="h-full w-full object-cover"
                />
              )}
            </div>

            <div className="px-4 pb-4">
              <div className="-mt-8 flex items-end gap-3">
                <div className="grid size-16 shrink-0 place-items-center overflow-hidden rounded-full border-4 border-white bg-[#FFF0E5] shadow-xs">
                  {formData.formPhotoUrl || baseProfile.avatar ? (
                    <img
                      src={formData.formPhotoUrl || baseProfile.avatar}
                      alt={displayName}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <span className="text-lg font-bold text-[#C2410C]">{initial}</span>
                  )}
                </div>
              </div>
              <div className="mt-2 min-w-0">
                <div className="flex flex-wrap items-center gap-1.5">
                  <h3
                    className={`truncate text-base font-bold ${
                      formData.formName.trim() ? 'text-[#111827]' : 'text-gray-400'
                    }`}
                  >
                    {displayName}
                  </h3>
                  {isVerified && (
                    <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-800">
                      <CheckCircle2 className="h-3 w-3 text-emerald-600" aria-hidden="true" />
                      <span>{t('verified')}</span>
                    </span>
                  )}
                </div>
                <p className="mt-0.5 truncate text-sm font-medium text-gray-700">{headline}</p>
                <div className="mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-gray-500">
                  {locationLine && (
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="h-3.5 w-3.5 text-gray-400" aria-hidden="true" />
                      <span>{locationLine}</span>
                    </span>
                  )}
                  <span>
                    {experienceYears} {t('yearsExp')}
                  </span>
                </div>
              </div>

              {baseProfile.enrolledViaInstitution && (
                <p className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-teal-50 px-2.5 py-1 text-xs font-medium text-teal-800">
                  <GraduationCap className="h-3.5 w-3.5 text-teal-600" aria-hidden="true" />
                  <span>{baseProfile.enrolledViaInstitution}</span>
                </p>
              )}
            </div>
          </div>

          {/* About */}
          <div className="space-y-1 border-b border-gray-100 pb-3">
            <h4 className="text-[11px] font-bold uppercase tracking-wider text-gray-500">
              {t('secBio')}
            </h4>
            <p
              className={`text-sm leading-relaxed ${
                formData.formBio.trim() ? 'text-gray-700' : 'italic text-gray-400'
              }`}
            >
              {formData.formBio.trim() || t('previewNoBioYet')}
            </p>
          </div>

          {/* Skills & Languages */}
          <div className="space-y-2 border-b border-gray-100 pb-3">
            <h4 className="text-[11px] font-bold uppercase tracking-wider text-gray-500">
              {t('secSkills')}
            </h4>
            {skills.length > 0 || languages.length > 0 ? (
              <div className="flex flex-wrap gap-1.5">
                {skills.map((skill) => (
                  <span
                    key={`s-${skill}`}
                    className="rounded-lg bg-orange-50 px-2.5 py-1 text-xs font-semibold text-[#9A3412]"
                  >
                    {skill}
                  </span>
                ))}
                {languages.map((lang) => (
                  <span
                    key={`l-${lang}`}
                    className="rounded-lg bg-gray-100 px-2.5 py-1 text-xs font-medium text-gray-700"
                  >
                    {lang}
                  </span>
                ))}
              </div>
            ) : (
              <p className="text-xs italic text-gray-400">{t('previewNoSkillsYet')}</p>
            )}
          </div>

          {/* Experience entries preview */}
          {formData.formExperiences.length > 0 && (
            <div className="space-y-2 border-b border-gray-100 pb-3">
              <h4 className="text-[11px] font-bold uppercase tracking-wider text-gray-500">
                {t('experiencesSectionTitle')}
              </h4>
              <div className="space-y-2.5">
                {formData.formExperiences.map((exp, idx) => (
                  <div key={exp.id || idx} className="flex items-start gap-2.5">
                    <div className="grid size-8 shrink-0 place-items-center overflow-hidden rounded-lg border border-gray-200 bg-orange-50 text-[#C2410C]">
                      {exp.logoUrl ? (
                        <img src={exp.logoUrl} alt={exp.company} className="h-full w-full object-cover" />
                      ) : (
                        <Briefcase className="h-3.5 w-3.5" aria-hidden="true" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-[#111827]">{exp.role || t('expTitleLabel')}</p>
                      <p className="text-[11px] text-gray-600">
                        {[exp.company, exp.location].filter(Boolean).join(' · ')}
                      </p>
                      {exp.description && (
                        <p className="mt-0.5 line-clamp-2 text-[11px] text-gray-500">{exp.description}</p>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Education */}
          <div className="space-y-2 border-b border-gray-100 pb-3">
            <h4 className="text-[11px] font-bold uppercase tracking-wider text-gray-500">
              {t('secEducation')}
            </h4>
            {formData.formQualification.trim() || formData.formInstitution.trim() ? (
              <div>
                {formData.formQualification.trim() && (
                  <p className="text-sm font-semibold text-[#111827]">
                    {formData.formQualification.trim()}
                  </p>
                )}
                {(formData.formInstitution.trim() || formData.formGraduationYear.trim()) && (
                  <p className="text-xs text-gray-600">
                    {[formData.formInstitution.trim(), formData.formGraduationYear.trim()]
                      .filter(Boolean)
                      .join(' · ')}
                  </p>
                )}
              </div>
            ) : formData.formEducations.length === 0 ? (
              <p className="text-xs italic text-gray-400">{t('previewNoEducationYet')}</p>
            ) : null}
            {formData.formEducations.map((edu, idx) => (
              <div key={edu.id || idx} className="flex items-start gap-2.5 pt-1">
                <div className="grid size-8 shrink-0 place-items-center overflow-hidden rounded-lg border border-gray-200 bg-sky-50 text-sky-700">
                  {edu.logoUrl ? (
                    <img src={edu.logoUrl} alt={edu.institution} className="h-full w-full object-cover" />
                  ) : (
                    <GraduationCap className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-bold text-[#111827]">{edu.qualification}</p>
                  <p className="text-[11px] text-gray-600">
                    {[edu.institution, edu.passingYear].filter(Boolean).join(' · ')}
                  </p>
                  {edu.description && (
                    <p className="mt-0.5 line-clamp-2 text-[11px] text-gray-500">{edu.description}</p>
                  )}
                </div>
              </div>
            ))}
          </div>

          {/* Certifications */}
          {formData.formCertifications.length > 0 && (
            <div className="space-y-2 border-b border-gray-100 pb-3">
              <h4 className="text-[11px] font-bold uppercase tracking-wider text-gray-500">
                {t('certificationsSectionTitle')}
              </h4>
              <div className="space-y-2">
                {formData.formCertifications.map((cert, idx) => (
                  <div key={cert.id || idx} className="flex items-start gap-2.5">
                    <div className="grid size-8 shrink-0 place-items-center overflow-hidden rounded-lg border border-gray-200 bg-emerald-50 text-emerald-700">
                      {cert.logoUrl ? (
                        <img src={cert.logoUrl} alt={cert.issuer} className="h-full w-full object-cover" />
                      ) : (
                        <Award className="h-3.5 w-3.5" aria-hidden="true" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-[#111827]">{cert.title}</p>
                      <p className="text-[11px] text-gray-600">
                        {[cert.issuer, cert.issueYear].filter(Boolean).join(' · ')}
                      </p>
                      {cert.description && (
                        <p className="mt-0.5 line-clamp-2 text-[11px] text-gray-500">{cert.description}</p>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Preferences */}
          <div className="space-y-2">
            <h4 className="text-[11px] font-bold uppercase tracking-wider text-gray-500">
              {t('previewSectorsLabel')}
            </h4>
            {categories.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {categories.map((cat) => (
                  <span
                    key={cat}
                    className="rounded-md border border-gray-200 bg-white px-2 py-0.5 text-[11px] font-medium text-gray-700"
                  >
                    {categoryT(cat)}
                  </span>
                ))}
              </div>
            )}
            <p className="text-xs text-gray-600">
              {locations.length > 0 ? locations.join(', ') : t('previewNoLocationsYet')}
              {formData.formWillingToRelocate ? ` · ${t('labelRelocate')}: ${t('yes')}` : ''}
            </p>
          </div>
        </div>
      )}

      {/* RESUME (CV) LIVE PREVIEW */}
      {mode === 'resume' && (
        <div className="space-y-3">
          <div
            id="candidate-live-cv-sheet"
            className="space-y-4 rounded-xl border border-gray-300 bg-white p-5 shadow-sm print:border-none print:p-0 print:shadow-none"
          >
            {/* Accent Header */}
            <div className="flex items-start justify-between gap-3 border-b-2 border-[#C2410C] pb-4">
              <div className="min-w-0">
                <JobsClickLogo variant="full" size="sm" />
                <h3
                  className={`mt-3 text-lg font-bold leading-tight ${
                    formData.formName.trim() ? 'text-[#111827]' : 'text-gray-400'
                  }`}
                >
                  {displayName}
                </h3>
                <p className="mt-0.5 text-xs font-medium text-gray-600">
                  {[headline, formData.formCity.trim(), formData.formState.trim()]
                    .filter(Boolean)
                    .join(' • ')}
                </p>
              </div>
              <span
                className={`inline-flex shrink-0 items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-bold ${
                  isVerified
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                    : 'border-amber-200 bg-amber-50 text-amber-800'
                }`}
              >
                {isVerified && <ShieldCheck className="h-3 w-3 text-emerald-600" aria-hidden="true" />}
                <span>{isVerified ? t('verifiedCandidate') : t('unverified')}</span>
              </span>
            </div>

            {/* Summary */}
            <div className="space-y-1">
              <h4 className="text-[10px] font-bold uppercase tracking-wider text-[#C2410C]">
                {t('secBio')}
              </h4>
              <p
                className={`text-xs leading-relaxed ${
                  formData.formBio.trim() ? 'text-gray-700' : 'italic text-gray-400'
                }`}
              >
                {formData.formBio.trim() || t('previewNoBioYet')}
              </p>
            </div>

            {/* Education & Experience */}
            <div className="grid grid-cols-1 gap-3 border-t border-gray-100 pt-3 sm:grid-cols-2">
              <div>
                <h4 className="text-[10px] font-bold uppercase tracking-wider text-[#C2410C]">
                  {t('secEducation')}
                </h4>
                <p className="mt-1 text-xs font-semibold text-[#111827]">
                  {formData.formQualification.trim() || t('previewNoEducationYet')}
                </p>
                {formData.formInstitution.trim() && (
                  <p className="text-[11px] text-gray-600">{formData.formInstitution.trim()}</p>
                )}
                {formData.formGraduationYear.trim() && (
                  <p className="text-[11px] text-gray-500">
                    {t('labelPassingYear')}: {formData.formGraduationYear.trim()}
                  </p>
                )}
              </div>
              <div>
                <h4 className="text-[10px] font-bold uppercase tracking-wider text-[#C2410C]">
                  {t('experienceHeading')}
                </h4>
                <p className="mt-1 text-xs font-semibold text-[#111827]">
                  {experienceYears} {t('yearsExp')}
                </p>
                <p className="text-[11px] text-gray-600">
                  {formData.formCurrentRole.trim() || t('roleFresher')}
                </p>
                <p className="text-[11px] text-gray-500">
                  {t('labelRelocate')}: {formData.formWillingToRelocate ? t('yes') : t('no')}
                </p>
              </div>
            </div>

            {/* Skills */}
            <div className="space-y-1.5 border-t border-gray-100 pt-3">
              <h4 className="text-[10px] font-bold uppercase tracking-wider text-[#C2410C]">
                {t('secSkills')}
              </h4>
              {skills.length > 0 || languages.length > 0 ? (
                <div className="flex flex-wrap gap-1">
                  {[...skills, ...languages].map((tag, idx) => (
                    <span
                      key={`${tag}-${idx}`}
                      className="rounded border border-gray-200 bg-gray-50 px-2 py-0.5 text-[11px] font-medium text-gray-800"
                    >
                      {tag}
                    </span>
                  ))}
                </div>
              ) : (
                <p className="text-[11px] italic text-gray-400">{t('previewNoSkillsYet')}</p>
              )}
            </div>

            {/* Privacy Footer */}
            <div className="flex items-center gap-1.5 rounded-lg border border-gray-200 bg-gray-50 px-2.5 py-2 text-[11px] text-gray-600">
              <Lock className="h-3.5 w-3.5 shrink-0 text-emerald-600" aria-hidden="true" />
              <span>{t('hardInvariant1Notice')}</span>
            </div>
          </div>

          {/* Resume Actions */}
          <div className="flex flex-wrap items-center gap-2">
            {onDownloadPdf && (
              <Button
                type="button"
                variant="primary"
                size="sm"
                disabled={!hasSavedProfile || isDownloadingPdf}
                isLoading={isDownloadingPdf}
                onClick={onDownloadPdf}
                className="flex-1 justify-center"
              >
                <Download className="h-4 w-4" aria-hidden="true" />
                <span>{t('downloadPdf')}</span>
              </Button>
            )}
            {onPrint && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={onPrint}
                className="justify-center"
              >
                <Printer className="h-4 w-4" aria-hidden="true" />
                <span>{t('printResume')}</span>
              </Button>
            )}
          </div>
          {!hasSavedProfile && (
            <p className="text-center text-[11px] text-gray-500">{t('previewSaveToDownload')}</p>
          )}
        </div>
      )}

      {/* Privacy Reassurance Footer */}
      <p className="flex items-center gap-2 rounded-xl border border-emerald-100 bg-emerald-50/60 px-3 py-2 text-[11px] text-emerald-900">
        <Lock className="h-3.5 w-3.5 shrink-0 text-emerald-600" aria-hidden="true" />
        <span>{t('hardInvariant1Notice')}</span>
      </p>
    </aside>
  );
}
