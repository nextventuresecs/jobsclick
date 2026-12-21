'use client';

import React from 'react';
import { useTranslations } from 'next-intl';
import type { SeekerProfileData } from '../../../data/sampleWorkspaces';
import {
  CheckCircle2,
  Edit3,
  FileText,
  GraduationCap,
  Lock,
  MapPin,
  ShieldCheck,
} from 'lucide-react';

interface SeekerProfileCardProps {
  readonly profile: SeekerProfileData;
  readonly onEdit: (sectionStep?: 0 | 1 | 2) => void;
  readonly onOpenCvPreview?: () => void;
}

export function SeekerProfileCard({
  profile,
  onEdit,
  onOpenCvPreview,
}: SeekerProfileCardProps) {
  const t = useTranslations('SeekerWorkspace');
  const clampedStrength = Math.max(0, Math.min(100, profile.completionPercentage || 0));
  const initial = (profile.name?.trim().charAt(0) || 'U').toUpperCase();

  const editBtnClass =
    'inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-lg border border-gray-200 bg-white px-3 text-xs font-semibold text-gray-700 transition-colors hover:border-[#C2410C]/40 hover:text-[#C2410C] cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-charcoal';

  return (
    <div className="space-y-4">
      {/* Identity Header Card */}
      <section className="rounded-2xl border border-gray-200 bg-white p-5 sm:p-6">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex items-start gap-4">
            <div className="grid size-16 shrink-0 place-items-center overflow-hidden rounded-full border border-gray-200 bg-[#FFF0E5]">
              {profile.avatar ? (
                <img
                  src={profile.avatar}
                  alt={profile.name}
                  className="h-full w-full object-cover"
                />
              ) : (
                <span className="text-xl font-bold text-[#C2410C]">{initial}</span>
              )}
            </div>

            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-xl font-bold text-[#111827] sm:text-2xl">
                  {profile.name || t('notProvided')}
                </h1>
                {profile.isVerified || profile.aadhaarVerified ? (
                  <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-800">
                    <CheckCircle2 className="h-3 w-3 text-emerald-600" aria-hidden="true" />
                    <span>{t('verified')}</span>
                  </span>
                ) : null}
              </div>

              <p className="mt-0.5 text-sm font-medium text-gray-700">
                {profile.currentRole || t('roleFresher')}
              </p>

              <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-gray-500">
                {(profile.city || profile.state) && (
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="h-3.5 w-3.5 text-gray-400" aria-hidden="true" />
                    <span>{[profile.city, profile.state].filter(Boolean).join(', ')}</span>
                  </span>
                )}
                <span>•</span>
                <span>
                  {profile.experienceYears} {t('yearsExp')}
                </span>
                {profile.enrolledViaInstitution && (
                  <>
                    <span>•</span>
                    <span className="inline-flex items-center gap-1 text-teal-800">
                      <GraduationCap className="h-3.5 w-3.5 text-teal-600" aria-hidden="true" />
                      <span>{profile.enrolledViaInstitution}</span>
                    </span>
                  </>
                )}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {onOpenCvPreview && (
              <button
                type="button"
                onClick={onOpenCvPreview}
                className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-gray-200 bg-white px-3.5 text-xs font-semibold text-gray-800 transition-colors hover:bg-gray-50 cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-charcoal"
              >
                <FileText className="h-4 w-4 text-gray-500" aria-hidden="true" />
                <span>{t('digitalCv')}</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => onEdit(0)}
              className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-[#C2410C] px-4 text-xs font-semibold text-white transition-colors hover:bg-[#9A3412] cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-charcoal"
            >
              <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{t('editProfile')}</span>
            </button>
          </div>
        </div>

        {/* Profile Strength Bar */}
        <div className="mt-5 border-t border-gray-100 pt-4">
          <div className="flex items-center justify-between text-xs font-semibold">
            <span className="text-gray-700">{t('profileStrengthLabel')}</span>
            <span className="text-[#C2410C]">{clampedStrength}%</span>
          </div>
          <div
            role="progressbar"
            aria-valuenow={clampedStrength}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label={t('profileStrengthLabel')}
            className="mt-2 h-2 w-full overflow-hidden rounded-full bg-gray-100"
          >
            <div
              className="h-full rounded-full bg-[#C2410C] transition-all duration-300"
              style={{ width: `${clampedStrength}%` }}
            />
          </div>
        </div>
      </section>

      {/* Independently Editable Profile Sections */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {/* About Me */}
        <section className="rounded-2xl border border-gray-200 bg-white p-5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-bold text-[#111827]">{t('secBio')}</h2>
            <button type="button" onClick={() => onEdit(2)} className={editBtnClass}>
              <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{t('editProfile')}</span>
            </button>
          </div>
          <p className="mt-3 text-sm leading-relaxed text-gray-700">
            {profile.bio || t('notProvided')}
          </p>
        </section>

        {/* Education & Training */}
        <section className="rounded-2xl border border-gray-200 bg-white p-5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-bold text-[#111827]">{t('secEducation')}</h2>
            <button type="button" onClick={() => onEdit(1)} className={editBtnClass}>
              <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{t('editProfile')}</span>
            </button>
          </div>
          <dl className="mt-3 grid grid-cols-1 gap-3 text-sm sm:grid-cols-2">
            <div>
              <dt className="text-xs text-gray-500">{t('labelHighestQual')}</dt>
              <dd className="mt-0.5 font-semibold text-[#111827]">
                {profile.qualification || t('notProvided')}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-gray-500">{t('labelTrainingInstitute')}</dt>
              <dd className="mt-0.5 font-semibold text-[#111827]">
                {profile.institution || t('notProvided')}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-gray-500">{t('labelPassingYear')}</dt>
              <dd className="mt-0.5 font-semibold text-[#111827]">
                {profile.graduationYear || t('notProvided')}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-gray-500">{t('labelExpYears')}</dt>
              <dd className="mt-0.5 font-semibold text-[#111827]">
                {profile.experienceYears} {t('yearsExp')}
              </dd>
            </div>
          </dl>
        </section>

        {/* Key Skills & Languages */}
        <section className="rounded-2xl border border-gray-200 bg-white p-5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-bold text-[#111827]">{t('secSkills')}</h2>
            <button type="button" onClick={() => onEdit(2)} className={editBtnClass}>
              <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{t('editProfile')}</span>
            </button>
          </div>
          <div className="mt-3 space-y-3">
            <div>
              <p className="mb-1.5 text-xs text-gray-500">{t('labelTradeSkills')}</p>
              {profile.skills.length > 0 ? (
                <div className="flex flex-wrap gap-1.5">
                  {profile.skills.map((skill) => (
                    <span
                      key={skill}
                      className="rounded-lg bg-gray-100 px-2.5 py-1 text-xs font-medium text-gray-800"
                    >
                      {skill}
                    </span>
                  ))}
                </div>
              ) : (
                <p className="text-sm text-gray-500">{t('notProvided')}</p>
              )}
            </div>
            <div className="text-sm">
              <span className="text-xs text-gray-500">{t('labelLanguages')}: </span>
              <span className="font-medium text-gray-800">
                {profile.languages.length > 0 ? profile.languages.join(', ') : t('notProvided')}
              </span>
            </div>
          </div>
        </section>

        {/* Job Preferences & Contact Privacy */}
        <section className="rounded-2xl border border-gray-200 bg-white p-5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-bold text-[#111827]">{t('preferredLocationsHeading')}</h2>
            <button type="button" onClick={() => onEdit(2)} className={editBtnClass}>
              <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{t('editProfile')}</span>
            </button>
          </div>
          <dl className="mt-3 space-y-3 text-sm">
            <div>
              <dt className="text-xs text-gray-500">{t('preferredLocationsHeading')}</dt>
              <dd className="mt-0.5 font-semibold text-[#111827]">
                {profile.preferredLocations.length > 0
                  ? profile.preferredLocations.join(', ')
                  : t('notProvided')}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-gray-500">{t('labelRelocate')}</dt>
              <dd className="mt-0.5 font-semibold text-[#111827]">
                {profile.willingToRelocate ? t('yes') : t('no')}
              </dd>
            </div>
            <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-800">
              <Lock className="h-3.5 w-3.5 shrink-0 text-emerald-600" aria-hidden="true" />
              <span>{t('hardInvariant1Notice')}</span>
            </div>
          </dl>
        </section>
      </div>

      {/* Separate Optional Identity & Privacy Section (Hard Invariant #8) */}
      <section className="rounded-2xl border border-gray-200 bg-white p-5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-gray-500" aria-hidden="true" />
            <h2 className="text-base font-bold text-[#111827]">{t('secDpdp')}</h2>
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
  );
}
