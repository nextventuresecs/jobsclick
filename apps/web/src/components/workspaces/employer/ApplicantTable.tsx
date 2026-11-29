'use client';

import React from 'react';
import { useTranslations } from 'next-intl';
import { Button, StatusBadge } from '@indian-job-portal/ui';
import type { ApplicationData } from '../../../data/sampleWorkspaces';
import { Search, ShieldCheck } from 'lucide-react';
import type { ApplicationStatus } from '@indian-job-portal/validation';

interface ApplicantTableProps {
  readonly applicants: readonly ApplicationData[];
  readonly applicantSearch: string;
  readonly setApplicantSearch: (val: string) => void;
  readonly statusFilter: string;
  readonly setStatusFilter: (val: string) => void;
  readonly onViewApplicant: (app: ApplicationData) => void;
  readonly onUpdateStatus: (id: string, status: ApplicationStatus) => void;
}

export function ApplicantTable({
  applicants,
  applicantSearch,
  setApplicantSearch,
  statusFilter,
  setStatusFilter,
  onViewApplicant,
  onUpdateStatus,
}: ApplicantTableProps) {
  const t = useTranslations('EmployerWorkspace');

  return (
    <div className="space-y-6">
      <div className="space-y-4 rounded-2xl border border-surface-border bg-white p-5 shadow-card sm:p-6">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <h2 className="text-base font-bold text-charcoal-dark">
              {t('applicantsHeading')} ({applicants.length})
            </h2>
            <p className="text-xs text-gray-muted">{t('applicantsSubheading')}</p>
          </div>

          <div className="flex items-center gap-3">
            <select
              aria-label="Filter applicants by status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="min-h-11 rounded-xl border border-surface-border bg-gray-surface px-3.5 py-2 text-xs font-medium text-charcoal focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-orange/40"
            >
              <option value="all">{t('filterAll')}</option>
              <option value="applied">{t('filterApplied')}</option>
              <option value="shortlisted">{t('filterShortlisted')}</option>
              <option value="interview_scheduled">Interview Scheduled</option>
              <option value="offered">Offered</option>
              <option value="rejected">{t('filterRejected')}</option>
            </select>
          </div>
        </div>

        <div className="relative">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-muted" aria-hidden="true" />
          <input
            type="text"
            value={applicantSearch}
            onChange={(e) => setApplicantSearch(e.target.value)}
            placeholder={t('searchApplicantPlaceholder')}
            className="min-h-11 w-full rounded-xl border border-surface-border bg-gray-surface pl-10 pr-4 py-2 text-sm text-charcoal placeholder:text-gray-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-orange"
          />
        </div>
      </div>

      {applicants.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-gray-light bg-white px-6 py-12 text-center shadow-card">
          <p className="text-sm font-semibold text-charcoal">{t('applicantsHeading')} (0)</p>
          <p className="mt-1 text-xs text-gray-muted">{t('applicantsSubheading')}</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4">
          {applicants.map((app) => (
            <div
              key={app.id}
              className="flex flex-col justify-between gap-4 rounded-2xl border border-surface-border bg-white p-5 shadow-card transition-shadow duration-150 hover:shadow-card-hover md:flex-row md:items-center sm:p-6"
            >
              <div className="space-y-2">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-base font-bold text-charcoal-dark">{app.candidateName}</h3>
                  <StatusBadge status={app.status} />
                </div>
                <p className="text-xs font-medium text-gray-text">{t('appliedFor')} {app.jobTitle}</p>
                <div className="flex flex-wrap items-center gap-3 text-xs text-gray-muted">
                  <span className="inline-flex items-center gap-1 rounded border border-emerald-200 bg-emerald-50 px-2 py-0.5 font-mono text-emerald-700">
                    <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                    {t('contactMaskedNotice')}
                  </span>
                  <span aria-hidden="true">•</span>
                  <span>{t('candidateRef')} {app.candidateId}</span>
                  <span aria-hidden="true">•</span>
                  <span>{t('appliedOn')} {app.appliedDate}</span>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => onViewApplicant(app)}
                  className="min-h-11"
                >
                  {t('viewProfile')}
                </Button>
                {app.status === 'applied' && (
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
                {app.status !== 'rejected' && (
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
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
