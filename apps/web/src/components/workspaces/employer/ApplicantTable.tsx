'use client';

import React from 'react';
import { useTranslations } from 'next-intl';
import { Button, StatusBadge } from '@indian-job-portal/ui';
import type { ApplicationData } from '../../../data/sampleWorkspaces';
import type { JobItem } from '../../../data/sampleJobs';
import { Search, ShieldCheck, X, FilterX, Users } from 'lucide-react';
import type { ApplicationStatus } from '@indian-job-portal/validation';

interface ApplicantTableProps {
  readonly applicants: readonly ApplicationData[];
  readonly totalApplicantCount?: number;
  readonly applicantSearch: string;
  readonly setApplicantSearch: (val: string) => void;
  readonly statusFilter: string;
  readonly setStatusFilter: (val: string) => void;
  readonly jobFilter?: string;
  readonly jobFilterTitle?: string;
  readonly availableJobs?: readonly JobItem[];
  readonly setJobFilter?: (val: string) => void;
  readonly onClearFilters?: () => void;
  readonly onMessage?: (id:string)=>void;
  readonly onViewApplicant: (app: ApplicationData) => void;
  readonly onUpdateStatus: (id: string, status: ApplicationStatus) => void;
}

export function ApplicantTable({
  applicants,
  totalApplicantCount,
  applicantSearch,
  setApplicantSearch,
  statusFilter,
  setStatusFilter,
  jobFilter = 'all',
  jobFilterTitle,
  availableJobs = [],
  setJobFilter,
  onClearFilters,
  onViewApplicant, onMessage,
  onUpdateStatus,
}: ApplicantTableProps) {
  const t = useTranslations('EmployerWorkspace');
  const inboxT=useTranslations('workspaceInbox');
  const tPolish = useTranslations('employerPolish');

  const totalCount = totalApplicantCount ?? applicants.length;
  const hasActiveFilters =
    Boolean(applicantSearch.trim()) || statusFilter !== 'all' || jobFilter !== 'all';

  const handleClear = () => {
    if (onClearFilters) {
      onClearFilters();
    } else {
      setApplicantSearch('');
      setStatusFilter('all');
      setJobFilter?.('all');
    }
  };

  return (
    <div className="space-y-5">
      <div className="space-y-4 rounded-2xl border border-surface-border bg-white p-4 shadow-card sm:p-6">
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base font-bold text-charcoal-dark">
                {t('applicantsHeading')} ({applicants.length})
              </h2>
              {totalCount !== applicants.length && (
                <span className="rounded-full bg-gray-soft px-2.5 py-0.5 text-[11px] font-semibold tabular-nums text-gray-text">
                  {tPolish('totalApplicantsLabel', { count: totalCount })}
                </span>
              )}
            </div>
            <p className="mt-0.5 text-xs text-gray-muted">{t('applicantsSubheading')}</p>
          </div>

          {hasActiveFilters && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleClear}
              className="min-h-10 shrink-0 gap-1.5 self-start"
            >
              <FilterX className="h-3.5 w-3.5 text-gray-muted" aria-hidden="true" />
              <span>{tPolish('clearFilters')}</span>
            </Button>
          )}
        </div>

        <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
          <div className="relative md:col-span-6">
            <label htmlFor="employer-applicant-search" className="sr-only">
              {t('searchApplicantPlaceholder')}
            </label>
            <Search
              className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-muted"
              aria-hidden="true"
            />
            <input
              id="employer-applicant-search"
              type="search"
              value={applicantSearch}
              onChange={(e) => setApplicantSearch(e.target.value)}
              placeholder={t('searchApplicantPlaceholder')}
              className="min-h-11 w-full rounded-xl border border-surface-border bg-gray-surface pl-10 pr-4 py-2 text-sm text-charcoal placeholder:text-gray-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-orange"
            />
          </div>

          <div className="md:col-span-3">
            <label htmlFor="employer-applicant-status-filter" className="sr-only">
              {tPolish('filterByStatusLabel')}
            </label>
            <select
              id="employer-applicant-status-filter"
              aria-label={tPolish('filterByStatusLabel')}
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="min-h-11 w-full rounded-xl border border-surface-border bg-gray-surface px-3.5 py-2 text-xs font-medium text-charcoal focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-orange/40"
            >
              <option value="all">{t('filterAll')}</option>
              <option value="applied">{tPolish('statusApplied')}</option>
              <option value="under_review">{tPolish('statusUnderReview')}</option>
              <option value="shortlisted">{tPolish('statusShortlisted')}</option>
              <option value="interview_scheduled">{tPolish('statusInterviewScheduled')}</option>
              <option value="selected">{tPolish('statusSelected')}</option>
              <option value="hired">{tPolish('statusHired')}</option>
              <option value="rejected">{tPolish('statusRejected')}</option>
            </select>
          </div>

          {setJobFilter && (
            <div className="md:col-span-3">
              <label htmlFor="employer-applicant-job-filter" className="sr-only">
                {tPolish('filterByJobLabel')}
              </label>
              <select
                id="employer-applicant-job-filter"
                aria-label={tPolish('filterByJobLabel')}
                value={jobFilter}
                onChange={(e) => setJobFilter(e.target.value)}
                className="min-h-11 w-full rounded-xl border border-surface-border bg-gray-surface px-3.5 py-2 text-xs font-medium text-charcoal focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-orange/40"
              >
                <option value="all">{tPolish('allJobs')}</option>
                {availableJobs.map((job) => (
                  <option key={job.id} value={job.id}>
                    {job.title}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>

        {jobFilter !== 'all' && (
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-brand-orange-light bg-brand-orange-subtle px-3 py-1 text-xs font-semibold text-charcoal-dark">
              <span>{tPolish('filteringByJob', { title: jobFilterTitle || jobFilter })}</span>
              {setJobFilter && (
                <button
                  type="button"
                  onClick={() => setJobFilter('all')}
                  aria-label={tPolish('clearFilters')}
                  className="inline-flex h-5 w-5 items-center justify-center rounded-full hover:bg-brand-orange-light focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-orange/40 cursor-pointer"
                >
                  <X className="h-3 w-3 text-brand-orange" aria-hidden="true" />
                </button>
              )}
            </span>
          </div>
        )}
      </div>

      {applicants.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-surface-border bg-white px-6 py-12 text-center shadow-card">
          <Users className="mx-auto h-8 w-8 text-gray-muted" aria-hidden="true" />
          <p className="mt-3 text-sm font-bold text-charcoal-dark">
            {hasActiveFilters && totalCount > 0
              ? tPolish('emptyApplicantsFilteredTitle')
              : tPolish('emptyApplicantsTitle')}
          </p>
          <p className="mx-auto mt-1 max-w-md text-xs text-gray-muted">
            {hasActiveFilters && totalCount > 0
              ? tPolish('emptyApplicantsFilteredDesc')
              : tPolish('emptyApplicantsDesc')}
          </p>
          {hasActiveFilters && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleClear}
              className="mt-4 min-h-11 gap-1.5"
            >
              <FilterX className="h-4 w-4" aria-hidden="true" />
              <span>{tPolish('clearFilters')}</span>
            </Button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3.5">
          {applicants.map((app) => (
            <article
              key={app.id}
              className="flex flex-col justify-between gap-4 rounded-2xl border border-surface-border bg-white p-4 shadow-card transition-shadow duration-150 hover:shadow-card-hover sm:p-5 lg:flex-row lg:items-center"
            >
              <div className="min-w-0 space-y-2">
                <div className="flex flex-wrap items-center gap-2">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-brand-orange-subtle text-sm font-bold text-brand-orange">
                    {app.candidateName.trim().charAt(0).toUpperCase() || '?'}
                  </div>
                  <h3 className="text-base font-bold text-charcoal-dark">{app.candidateName}</h3>
                  <StatusBadge status={app.status} />
                </div>
                <p className="text-xs font-medium text-gray-text">
                  {t('appliedFor')} <span className="font-semibold text-charcoal-dark">{app.jobTitle}</span>
                </p>
                <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5 text-xs text-gray-muted">
                  <span className="inline-flex items-center gap-1 rounded-md border border-emerald-200 bg-emerald-50 px-2 py-0.5 font-mono text-[11px] text-emerald-800">
                    <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-emerald-600" aria-hidden="true" />
                    <span>{t('contactMaskedNotice')}</span>
                  </span>
                  <span aria-hidden="true">•</span>
                  <span className="font-mono text-[11px]">{t('candidateRef')} {app.candidateId}</span>
                  <span aria-hidden="true">•</span>
                  <span>{t('appliedOn')} {app.appliedDate}</span>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0 border-t border-surface-border pt-3 lg:border-t-0 lg:pt-0">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => onViewApplicant(app)}
                  className="min-h-11"
                >
                  {t('viewProfile')}
                </Button>
                {onMessage && <Button type="button" variant="outline" size="sm" onClick={()=>onMessage(app.id)}>{inboxT('open')}</Button>}
                {app.status === 'applied' && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => onUpdateStatus(app.id, 'under_review')}
                    className="min-h-11"
                  >
                    {tPolish('markUnderReview')}
                  </Button>
                )}
                {(app.status === 'applied' || app.status === 'under_review') && (
                  <Button
                    type="button"
                    variant="primary"
                    size="sm"
                    onClick={() => onUpdateStatus(app.id, 'shortlisted')}
                    className="min-h-11"
                  >
                    {t('shortlistCandidate')}
                  </Button>
                )}
                {app.status === 'shortlisted' && (
                  <Button
                    type="button"
                    variant="primary"
                    size="sm"
                    onClick={() => onUpdateStatus(app.id, 'interview_scheduled')}
                    className="min-h-11"
                  >
                    {t('scheduleInterview')}
                  </Button>
                )}
                {app.status === 'interview_scheduled' && (
                  <Button
                    type="button"
                    variant="primary"
                    size="sm"
                    onClick={() => onUpdateStatus(app.id, 'selected')}
                    className="min-h-11"
                  >
                    {tPolish('markSelected')}
                  </Button>
                )}
                {app.status === 'selected' && (
                  <Button
                    type="button"
                    variant="primary"
                    size="sm"
                    onClick={() => onUpdateStatus(app.id, 'hired')}
                    className="min-h-11"
                  >
                    {tPolish('markHired')}
                  </Button>
                )}
                {app.status !== 'rejected' && app.status !== 'hired' && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => onUpdateStatus(app.id, 'rejected')}
                    className="min-h-11 text-error hover:bg-red-50"
                  >
                    {t('reject')}
                  </Button>
                )}
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
