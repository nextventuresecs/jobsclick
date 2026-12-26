'use client';

import React from 'react';
import { useTranslations } from 'next-intl';
import { Button, JobStatusBadge } from '@indian-job-portal/ui';
import type { CompanyItem } from '../../../data/sampleCompanies';
import type { JobItem } from '../../../data/sampleJobs';
import type { ApplicationData } from '../../../data/sampleWorkspaces';
import {
  Briefcase,
  CheckCircle2,
  Clock,
  MapPin,
  PlusCircle,
  ShieldCheck,
  Users,
  ArrowRight,
  Building2,
} from 'lucide-react';

interface EmployerOverviewTabProps {
  readonly company: CompanyItem;
  readonly companyJobs: readonly JobItem[];
  readonly applicants: readonly ApplicationData[];
  readonly onManageJobs: () => void;
  readonly onPostJob?: () => void;
  readonly onOpenApplicants?: (jobId?: string) => void;
  readonly onOpenProfile?: () => void;
}

export function EmployerOverviewTab({
  company,
  companyJobs,
  applicants,
  onManageJobs,
  onPostJob,
  onOpenApplicants,
  onOpenProfile,
}: EmployerOverviewTabProps) {
  const t = useTranslations('EmployerWorkspace');
  const tPolish = useTranslations('employerPolish');

  const activeJobsCount = companyJobs.filter((j) => j.status === 'active').length;
  const pendingReviewCount = applicants.filter(
    (a) => a.status === 'applied' || a.status === 'under_review',
  ).length;
  const shortlistedCount = applicants.filter(
    (a) => a.status === 'shortlisted' || a.status === 'interview_scheduled' || a.status === 'selected',
  ).length;

  const isUdyamVerified = Boolean(company.udyamVerified ?? (company.verified && company.isMsme));
  const hasUdyamNumber = Boolean(company.udyamNumber?.trim());

  const applicantCountByJob = new Map<string, number>();
  for (const app of applicants) {
    applicantCountByJob.set(app.jobId, (applicantCountByJob.get(app.jobId) ?? 0) + 1);
  }

  return (
    <div className="space-y-5">
      {/* KPI Metrics Strip */}
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <div className="rounded-2xl border border-surface-border bg-white p-4 shadow-card sm:p-5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-gray-muted">{t('livePostings')}</span>
            <Briefcase className="h-4 w-4 shrink-0 text-brand-orange" aria-hidden="true" />
          </div>
          <p className="mt-2 text-2xl font-bold tabular-nums text-charcoal-dark">{activeJobsCount}</p>
          <p className="mt-1 text-[11px] leading-snug text-gray-muted">{tPolish('activePostingsDesc')}</p>
        </div>

        <div className="rounded-2xl border border-surface-border bg-white p-4 shadow-card sm:p-5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-gray-muted">{t('statTotalApplicants')}</span>
            <Users className="h-4 w-4 shrink-0 text-blue-600" aria-hidden="true" />
          </div>
          <p className="mt-2 text-2xl font-bold tabular-nums text-blue-700">{applicants.length}</p>
          <p className="mt-1 text-[11px] leading-snug text-gray-muted">
            {pendingReviewCount} · {tPolish('pendingReviewDesc')}
          </p>
        </div>

        <div className="rounded-2xl border border-surface-border bg-white p-4 shadow-card sm:p-5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-gray-muted">{tPolish('statShortlistedLabel')}</span>
            <Clock className="h-4 w-4 shrink-0 text-amber-600" aria-hidden="true" />
          </div>
          <p className="mt-2 text-2xl font-bold tabular-nums text-charcoal-dark">{shortlistedCount}</p>
          <p className="mt-1 text-[11px] leading-snug text-gray-muted">{tPolish('statShortlistedSub')}</p>
        </div>

        <div className="rounded-2xl border border-surface-border bg-white p-4 shadow-card sm:p-5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-gray-muted">{t('udyamReg')}</span>
            <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-600" aria-hidden="true" />
          </div>
          <div className="mt-2.5 flex items-center gap-1.5">
            {isUdyamVerified ? (
              <>
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" aria-hidden="true" />
                <span className="text-xs font-bold text-emerald-800">{tPolish('badgeVerifiedActive')}</span>
              </>
            ) : company.isMsme || hasUdyamNumber ? (
              <span className="inline-flex items-center rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[11px] font-bold text-amber-800">
                {tPolish('badgePendingVerification')}
              </span>
            ) : (
              <span className="inline-flex items-center rounded-full border border-surface-border bg-gray-soft px-2 py-0.5 text-[11px] font-semibold text-gray-text">
                {tPolish('badgeNotRegistered')}
              </span>
            )}
          </div>
          <p className="mt-1.5 text-[11px] leading-snug text-gray-muted">
            {isUdyamVerified
              ? t('registryValidated')
              : company.isMsme || hasUdyamNumber
                ? tPolish('udyamPendingDesc')
                : tPolish('udyamMissingDesc')}
          </p>
        </div>
      </div>

      {/* Main Content Split */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        {/* Recent Vacancies */}
        <section
          aria-labelledby="overview-vacancies-heading"
          className="rounded-2xl border border-surface-border bg-white p-4 shadow-card sm:p-6 lg:col-span-2"
        >
          <div className="mb-4 flex items-center justify-between gap-3 border-b border-surface-border pb-3">
            <h2 id="overview-vacancies-heading" className="text-sm font-bold text-charcoal-dark">
              {t('currentVacancies')}
            </h2>
            {companyJobs.length > 0 && (
              <button
                type="button"
                onClick={onManageJobs}
                className="inline-flex min-h-12 items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold text-brand-orange transition-colors hover:bg-brand-orange-subtle focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-orange/40 cursor-pointer"
              >
                <span>{t('manageAll')}</span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            )}
          </div>

          {companyJobs.length === 0 ? (
            <div className="rounded-xl border border-dashed border-surface-border bg-gray-surface px-4 py-10 text-center">
              <Briefcase className="mx-auto h-7 w-7 text-gray-muted" aria-hidden="true" />
              <p className="mt-2 text-sm font-semibold text-charcoal-dark">{tPolish('emptyJobsTitle')}</p>
              <p className="mx-auto mt-1 max-w-sm text-xs text-gray-muted">{tPolish('emptyJobsDesc')}</p>
              {onPostJob && (
                <Button
                  type="button"
                  variant="primary"
                  size="sm"
                  onClick={onPostJob}
                  className="mt-4 min-h-11 gap-1.5"
                >
                  <PlusCircle className="h-4 w-4" aria-hidden="true" />
                  <span>{tPolish('actionPostJob')}</span>
                </Button>
              )}
            </div>
          ) : (
            <div className="divide-y divide-gray-100">
              {companyJobs.slice(0, 6).map((job) => {
                const count = applicantCountByJob.get(job.id) ?? job.applicantCount;
                const hasSalary = job.salaryMin > 0 || job.salaryMax > 0;
                return (
                  <div
                    key={job.id}
                    className="flex flex-col gap-3 py-3.5 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="truncate text-sm font-bold text-charcoal-dark">{job.title}</h3>
                        <JobStatusBadge status={job.status ?? 'active'} />
                      </div>
                      <p className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-gray-muted">
                        {job.location && (
                          <span className="inline-flex items-center gap-1">
                            <MapPin className="h-3 w-3 shrink-0" aria-hidden="true" />
                            <span>{job.location}</span>
                          </span>
                        )}
                        <span aria-hidden="true">•</span>
                        <span>
                          {hasSalary
                            ? `₹${job.salaryMin.toLocaleString('en-IN')} – ₹${job.salaryMax.toLocaleString('en-IN')}${t('perMonth')}`
                            : tPolish('salaryNotSpecified')}
                        </span>
                        <span aria-hidden="true">•</span>
                        <span className="tabular-nums">{job.openings} {t('openingsCount')}</span>
                      </p>
                    </div>
                    <div className="flex items-center justify-between gap-3 sm:justify-end">
                      <button
                        type="button"
                        onClick={() => (onOpenApplicants ? onOpenApplicants(job.id) : onManageJobs())}
                        className="inline-flex min-h-10 items-center gap-1 rounded-lg border border-surface-border bg-gray-surface px-3 py-1.5 text-xs font-semibold tabular-nums text-charcoal transition-colors hover:bg-gray-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-orange/40 cursor-pointer"
                      >
                        <strong className="text-charcoal-dark">{count}</strong>
                        <span className="text-gray-muted">{t('applicantsCount')}</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Right Rail: Privacy Invariant & Quick Actions */}
        <aside className="space-y-4">
          <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4 sm:p-5">
            <div className="flex items-start gap-2.5">
              <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-emerald-700" aria-hidden="true" />
              <div>
                <h2 className="text-xs font-bold uppercase tracking-wider text-emerald-900">
                  {t('candidatePrivacy')}
                </h2>
                <p className="mt-1 text-xs font-semibold text-emerald-800">{t('maskedByDefault')}</p>
                <p className="mt-1 text-xs leading-relaxed text-emerald-800/90">
                  {t('hardInvariant1Active')}
                </p>
              </div>
            </div>
          </div>

          <div className="rounded-2xl border border-surface-border bg-white p-4 shadow-card sm:p-5">
            <h2 className="text-xs font-bold uppercase tracking-wider text-charcoal-dark">
              {tPolish('quickActions')}
            </h2>
            <div className="mt-3 grid grid-cols-1 gap-2">
              {onOpenApplicants && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => onOpenApplicants()}
                  className="min-h-11 w-full justify-between"
                >
                  <span>{tPolish('actionReviewApplicants')}</span>
                  <Users className="h-4 w-4 text-gray-muted" aria-hidden="true" />
                </Button>
              )}
              {onOpenProfile && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={onOpenProfile}
                  className="min-h-11 w-full justify-between"
                >
                  <span>{tPolish('actionCompleteProfile')}</span>
                  <Building2 className="h-4 w-4 text-gray-muted" aria-hidden="true" />
                </Button>
              )}
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
