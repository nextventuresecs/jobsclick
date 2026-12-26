'use client';

import React, { useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';
import { Button, JobsClickLogo } from '@indian-job-portal/ui';
import type { SeekerProfileData } from '../../../data/sampleWorkspaces';
import {
  Award,
  Briefcase,
  CheckCircle2,
  Download,
  GraduationCap,
  Lock,
  MapPin,
  Printer,
  ShieldCheck,
} from 'lucide-react';
import {
  EMPTY_PROFILE_EXTRAS,
  readProfileExtras,
  type SeekerProfileExtras,
} from './profileExtras';
import { EntityLogoPlaceholder } from './PremiumFieldControls';
import { SocialLinksStrip } from './SocialLinksEditor';

interface SeekerDigitalCvPreviewProps {
  readonly profile: SeekerProfileData;
  readonly onPrint: () => void;
  readonly onDownloadPdf?: () => void;
  readonly isDownloadingPdf?: boolean;
}

export function SeekerDigitalCvPreview({
  profile,
  onPrint,
  onDownloadPdf,
  isDownloadingPdf,
}: SeekerDigitalCvPreviewProps) {
  const t = useTranslations('SeekerWorkspace');
  const [extras, setExtras] = useState<SeekerProfileExtras>(EMPTY_PROFILE_EXTRAS);

  useEffect(() => {
    setExtras(readProfileExtras(profile.id));
  }, [profile.id]);

  const isVerified = Boolean(profile.isVerified || profile.aadhaarVerified);
  const locationLine = [profile.city, profile.state].filter(Boolean).join(', ');
  const headline = extras.headline || profile.currentRole || profile.qualification || t('roleFresher');
  const experiences = profile.experiences ?? [];
  const educations = profile.educations ?? [];
  const certifications = profile.certifications ?? [];

  const workModeLabels: Record<string, string> = {
    onsite: t('workModeOnsite'),
    hybrid: t('workModeHybrid'),
    remote: t('workModeRemote'),
  };
  const empTypeLabels: Record<string, string> = {
    full_time: t('empFullTime'),
    part_time: t('empPartTime'),
    contract: t('empContract'),
    internship: t('empInternship'),
    apprenticeship: t('empApprenticeship'),
    freelance: t('empFreelance'),
  };
  const noticeLabels: Record<string, string> = {
    immediate: t('noticeImmediate'),
    '15_days': t('notice15Days'),
    '30_days': t('notice30Days'),
    '60_days': t('notice60Days'),
    serving: t('noticeServing'),
  };

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      {/* Floating Studio Action Bar */}
      <div className="flex flex-col gap-4 rounded-2xl border border-slate-200/80 bg-white/90 p-4 shadow-card backdrop-blur-md sm:flex-row sm:items-center sm:justify-between sm:p-5 print:hidden">
        <div className="min-w-0">
          <h2 className="text-lg font-semibold tracking-tight text-slate-900">{t('cvHeading')}</h2>
          <p className="mt-0.5 flex items-center gap-1.5 text-xs text-slate-500">
            <Lock className="h-3.5 w-3.5 shrink-0 text-emerald-600" aria-hidden="true" />
            <span>{t('statPrivacyStatusDesc')}</span>
          </p>
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-2.5">
          {onDownloadPdf && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={isDownloadingPdf}
              isLoading={isDownloadingPdf}
              onClick={onDownloadPdf}
              className="inline-flex min-h-10 items-center gap-1.5 rounded-xl"
            >
              <Download className="h-4 w-4 text-slate-600" aria-hidden="true" />
              <span>{isDownloadingPdf ? '...' : t('downloadPdf')}</span>
            </Button>
          )}
          <Button
            type="button"
            variant="primary"
            size="sm"
            onClick={onPrint}
            className="inline-flex min-h-10 items-center gap-1.5 rounded-xl"
          >
            <Printer className="h-4 w-4" aria-hidden="true" />
            <span>{t('printResume')}</span>
          </Button>
        </div>
      </div>

      {/* Printable Editorial CV Sheet */}
      <article
        id="candidate-cv-sheet"
        className="overflow-hidden rounded-3xl border border-slate-200/90 border-t-4 border-t-[#C2410C] bg-white shadow-[0_12px_40px_-16px_rgba(15,23,42,0.12)] print:rounded-none print:border-none print:shadow-none"
      >
        {/* Masthead */}
        <header className="border-b border-slate-200/80 bg-gradient-to-b from-slate-50/70 to-white px-6 py-7 sm:px-10 sm:py-9 print:bg-white print:px-0 print:pt-0">
          <div className="flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between">
            <div className="min-w-0 space-y-3">
              <JobsClickLogo variant="full" size="sm" />
              <div>
                <h1 className="text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">
                  {profile.name}
                </h1>
                <p className="mt-1.5 text-base font-medium text-slate-600">
                  {headline}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs font-medium text-slate-600">
                {locationLine && (
                  <span className="inline-flex items-center gap-1.5">
                    <MapPin className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                    <span>{locationLine}</span>
                  </span>
                )}
                <span className="inline-flex items-center gap-1.5 tabular-nums">
                  <Briefcase className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                  <span>
                    {profile.experienceYears ?? 0} {t('yearsExp')}
                  </span>
                </span>
                {profile.enrolledViaInstitution && (
                  <span className="inline-flex items-center gap-1.5 text-teal-800">
                    <GraduationCap className="h-3.5 w-3.5 text-teal-600" aria-hidden="true" />
                    <span>
                      {t('enrolledVia')} {profile.enrolledViaInstitution}
                    </span>
                  </span>
                )}
              </div>
              <div className="pt-1">
                <SocialLinksStrip extras={extras} compact />
              </div>
            </div>

            <div className="shrink-0">
              {isVerified ? (
                <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-800">
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                  <span>{t('verifiedCandidate')}</span>
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-800">
                  <span>{t('unverified')}</span>
                </span>
              )}
            </div>
          </div>
        </header>

        {/* Two-Column Editorial Body */}
        <div className="grid grid-cols-1 gap-8 px-6 py-8 sm:px-10 sm:py-9 md:grid-cols-[minmax(0,1.55fr)_minmax(220px,0.85fr)] print:px-0">
          {/* Primary Column */}
          <div className="min-w-0 space-y-7">
            {profile.bio && (
              <section className="space-y-2">
                <h2 className="text-[11px] font-bold uppercase tracking-[0.12em] text-[#C2410C]">
                  {t('secBio')}
                </h2>
                <p className="text-sm leading-relaxed text-slate-700">{profile.bio}</p>
              </section>
            )}

            {experiences.length > 0 && (
              <section className="space-y-4">
                <h2 className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.12em] text-[#C2410C]">
                  <Briefcase className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{t('experiencesSectionTitle')}</span>
                </h2>
                <ol className="space-y-5 border-l-2 border-slate-200/80 pl-5">
                  {experiences.map((exp, idx) => (
                    <li key={exp.id || idx} className="relative flex items-start gap-3">
                      <span
                        aria-hidden="true"
                        className="absolute -left-[27px] top-2 size-2.5 rounded-full bg-[#C2410C] ring-4 ring-white"
                      />
                      <EntityLogoPlaceholder
                        kind="company"
                        name={exp.company}
                        logoUrl={exp.logoUrl}
                        size="sm"
                      />
                      <div className="min-w-0 flex-1 space-y-0.5">
                        <h3 className="text-sm font-bold text-slate-900">
                          {exp.role}
                          <span className="font-medium text-slate-600"> — {exp.company}</span>
                        </h3>
                        <p className="text-xs font-medium tabular-nums text-slate-500">
                          {[
                            exp.location,
                            [exp.startDate, exp.isCurrent ? t('presentLabel') : exp.endDate]
                              .filter(Boolean)
                              .join(' – '),
                          ]
                            .filter(Boolean)
                            .join(' · ')}
                        </p>
                        {exp.description && (
                          <p className="pt-0.5 text-xs leading-relaxed text-slate-700">
                            {exp.description}
                          </p>
                        )}
                      </div>
                    </li>
                  ))}
                </ol>
              </section>
            )}

            {certifications.length > 0 && (
              <section className="space-y-3.5">
                <h2 className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.12em] text-[#C2410C]">
                  <Award className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{t('certificationsSectionTitle')}</span>
                </h2>
                <ul className="space-y-3">
                  {certifications.map((cert, idx) => (
                    <li
                      key={cert.id || idx}
                      className="rounded-xl border border-slate-200/80 bg-slate-50/50 p-3.5 print:border-slate-300 print:bg-white"
                    >
                      <p className="text-sm font-semibold text-slate-900">{cert.title}</p>
                      <p className="mt-0.5 text-xs font-medium tabular-nums text-slate-600">
                        {[cert.issuer, cert.issueYear].filter(Boolean).join(' · ')}
                      </p>
                      {cert.description && (
                        <p className="mt-1 text-xs leading-relaxed text-slate-600">
                          {cert.description}
                        </p>
                      )}
                    </li>
                  ))}
                </ul>
              </section>
            )}

            {(profile.qualification || profile.institution || educations.length > 0) && (
              <section className="space-y-3.5">
                <h2 className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.12em] text-[#C2410C]">
                  <GraduationCap className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{t('secEducation')}</span>
                </h2>
                <ul className="space-y-3">
                  {(profile.qualification || profile.institution || profile.graduationYear) && (
                    <li>
                      <p className="text-sm font-semibold text-slate-900">{profile.qualification}</p>
                      <p className="text-xs text-slate-600">{profile.institution}</p>
                      {profile.graduationYear && (
                        <p className="mt-0.5 text-xs tabular-nums text-slate-500">
                          {t('labelPassingYear')}: {profile.graduationYear}
                        </p>
                      )}
                    </li>
                  )}
                  {educations.map((edu, idx) => (
                    <li key={edu.id || idx} className="border-t border-slate-100 pt-3">
                      <p className="text-sm font-semibold text-slate-900">{edu.qualification}</p>
                      <p className="text-xs text-slate-600">{edu.institution}</p>
                      {edu.passingYear && (
                        <p className="mt-0.5 text-xs tabular-nums text-slate-500">
                          {t('labelPassingYear')}: {edu.passingYear}
                        </p>
                      )}
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </div>

          {/* Summary Side Rail */}
          <aside className="space-y-6 border-t border-slate-100 pt-6 md:border-l md:border-t-0 md:pl-7 md:pt-0">
            <section className="space-y-2.5">
              <h2 className="text-[11px] font-bold uppercase tracking-[0.12em] text-[#C2410C]">
                {t('experienceHeading')}
              </h2>
              <dl className="space-y-2 text-xs">
                <div>
                  <dt className="text-slate-500">{t('labelExpYears')}</dt>
                  <dd className="mt-0.5 font-semibold tabular-nums text-slate-900">
                    {profile.experienceYears ?? 0} {t('yearsExp')}
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-500">{t('labelCurrentRole')}</dt>
                  <dd className="mt-0.5 font-semibold text-slate-900">
                    {profile.currentRole || t('roleFresher')}
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-500">{t('labelRelocate')}</dt>
                  <dd className="mt-0.5 font-semibold text-slate-900">
                    {profile.willingToRelocate ? t('yes') : t('no')}
                  </dd>
                </div>
                {extras.workMode && workModeLabels[extras.workMode] && (
                  <div>
                    <dt className="text-slate-500">{t('workModeLabel')}</dt>
                    <dd className="mt-0.5 font-semibold text-slate-900">
                      {workModeLabels[extras.workMode]}
                    </dd>
                  </div>
                )}
                {extras.employmentType && empTypeLabels[extras.employmentType] && (
                  <div>
                    <dt className="text-slate-500">{t('employmentTypeLabel')}</dt>
                    <dd className="mt-0.5 font-semibold text-slate-900">
                      {empTypeLabels[extras.employmentType]}
                    </dd>
                  </div>
                )}
                {extras.noticePeriod && noticeLabels[extras.noticePeriod] && (
                  <div>
                    <dt className="text-slate-500">{t('noticePeriodLabel')}</dt>
                    <dd className="mt-0.5 font-semibold text-slate-900">
                      {noticeLabels[extras.noticePeriod]}
                    </dd>
                  </div>
                )}
              </dl>
            </section>

            {profile.skills.length > 0 && (
              <section className="space-y-2.5 border-t border-slate-100 pt-5">
                <h2 className="text-[11px] font-bold uppercase tracking-[0.12em] text-[#C2410C]">
                  {t('labelTradeSkills')}
                </h2>
                <div className="flex flex-wrap gap-1.5">
                  {profile.skills.map((skill, idx) => (
                    <span
                      key={`${skill}-${idx}`}
                      className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-800 print:border-slate-300 print:bg-white"
                    >
                      {skill}
                    </span>
                  ))}
                </div>
              </section>
            )}

            {profile.languages.length > 0 && (
              <section className="space-y-2.5 border-t border-slate-100 pt-5">
                <h2 className="text-[11px] font-bold uppercase tracking-[0.12em] text-[#C2410C]">
                  {t('labelLanguages')}
                </h2>
                <div className="flex flex-wrap gap-1.5">
                  {profile.languages.map((lang, idx) => (
                    <span
                      key={`${lang}-${idx}`}
                      className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700"
                    >
                      {lang}
                    </span>
                  ))}
                </div>
              </section>
            )}

            {/* Privacy Shield Footer */}
            <div className="rounded-xl border border-emerald-200/80 bg-emerald-50/60 p-3.5 text-[11px] leading-relaxed text-emerald-950 print:border-slate-200 print:bg-slate-50 print:text-slate-700">
              <div className="flex items-center gap-1.5 font-semibold">
                <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-emerald-700" aria-hidden="true" />
                <span>{t('hardInvariant1Notice')}</span>
              </div>
              <p className="mt-1 text-emerald-900/85 print:text-slate-600">
                {t('statPrivacyStatusDesc')}
              </p>
            </div>
          </aside>
        </div>
      </article>
    </div>
  );
}
