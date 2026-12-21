'use client';

import React from 'react';
import { useTranslations } from 'next-intl';
import { JobStatusBadge } from '@indian-job-portal/ui';
import type { JobItem } from '../../../data/sampleJobs';
import type { ApplicationData } from '../../../data/sampleWorkspaces';
import { CheckCircle2, ShieldCheck } from 'lucide-react';

interface EmployerOverviewTabProps {
  readonly companyJobs: readonly JobItem[];
  readonly applicants: readonly ApplicationData[];
  readonly onManageJobs: () => void;
}

export function EmployerOverviewTab({
  companyJobs,
  applicants,
  onManageJobs,
}: EmployerOverviewTabProps) {
  const t = useTranslations('EmployerWorkspace');

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-surface-border bg-white p-5 shadow-card">
          <span className="text-xs font-semibold text-gray-muted">{t('livePostings')}</span>
          <p className="mt-1.5 text-2xl font-bold text-charcoal-dark">{companyJobs.length}</p>
          <p className="mt-1 text-xs text-gray-muted">{t('publishedToNational')}</p>
        </div>
        <div className="rounded-2xl border border-surface-border bg-white p-5 shadow-card">
          <span className="text-xs font-semibold text-gray-muted">{t('statTotalApplicants')}</span>
          <p className="mt-1.5 text-2xl font-bold text-blue-700">{applicants.length}</p>
          <p className="mt-1 text-xs text-gray-muted">{t('candidatesAwaiting')}</p>
        </div>
        <div className="rounded-2xl border border-surface-border bg-white p-5 shadow-card">
          <span className="text-xs font-semibold text-gray-muted">{t('udyamReg')}</span>
          <div className="mt-2 flex items-center gap-1.5">
            <CheckCircle2 className="h-4 w-4 text-emerald-600" aria-hidden="true" />
            <span className="text-xs font-bold text-emerald-800">{t('verifiedActive')}</span>
          </div>
          <p className="mt-1 text-xs text-gray-muted">{t('registryValidated')}</p>
        </div>
        <div className="rounded-2xl border border-surface-border bg-white p-5 shadow-card">
          <span className="text-xs font-semibold text-gray-muted">{t('candidatePrivacy')}</span>
          <div className="mt-2 flex items-center gap-1.5 text-xs font-semibold text-emerald-700">
            <ShieldCheck className="h-4 w-4" aria-hidden="true" />
            <span>{t('maskedByDefault')}</span>
          </div>
          <p className="mt-1 text-xs text-gray-muted">{t('hardInvariant1Active')}</p>
        </div>
      </div>

      {/* Quick Active Jobs Table */}
      <div className="rounded-2xl border border-surface-border bg-white p-5 shadow-card sm:p-6">
        <div className="mb-4 flex items-center justify-between gap-3">
          <h2 className="text-sm font-bold text-charcoal-dark">{t('currentVacancies')}</h2>
          <button
            type="button"
            onClick={onManageJobs}
            className="text-xs font-semibold text-brand-orange hover:underline cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-orange/40 rounded px-1 py-0.5"
          >
            {t('manageAll')}
          </button>
        </div>

        <div className="divide-y divide-gray-100">
          {companyJobs.map((job) => (
            <div key={job.id} className="py-3 flex items-center justify-between gap-4">
              <div>
                <h3 className="text-sm font-bold text-gray-900">{job.title}</h3>
                <p className="text-xs text-gray-500 mt-0.5 flex items-center gap-2">
                  <span>{job.location}</span>
                  <span>•</span>
                  <span>₹{job.salaryMin.toLocaleString('en-IN')} - ₹{job.salaryMax.toLocaleString('en-IN')}{t('perMonth')}</span>
                  <span>•</span>
                  <span>{job.openings} {t('openingsCount')}</span>
                </p>
              </div>
              <div className="flex items-center gap-3">
                <span className="text-xs text-gray-500">
                  <strong>{job.applicantCount}</strong> {t('applicantsCount')}
                </span>
                <JobStatusBadge status="active" />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
