'use client';

import React from 'react';
import Link from 'next/link';
import { useLocale, useTranslations } from 'next-intl';
import type { ApplicationData } from '../../../data/sampleWorkspaces';
import type { JobItem } from '../../../data/sampleJobs';
import { SeekerApplicationsList } from './SeekerApplicationsList';
import { SeekerJobCard } from './SeekerJobCard';
import {
  AlertCircle,
  Bookmark,
  Calendar,
  Info,
  RotateCcw,
} from 'lucide-react';

export type MyJobsSubTab = 'applied' | 'saved' | 'interviews';

interface SeekerMyJobsTabProps {
  readonly activeSubTab: MyJobsSubTab;
  readonly onSelectSubTab: (tab: MyJobsSubTab) => void;
  readonly applications: readonly ApplicationData[];
  readonly jobs: readonly JobItem[];
  readonly savedJobIds: readonly string[];
  readonly onToggleSaveJob: (jobId: string) => void;
  readonly isLoadingApplications: boolean;
  readonly applicationsError: boolean;
  readonly onRetryApplications: () => void;
}

export function SeekerMyJobsTab({
  activeSubTab,
  onSelectSubTab,
  applications,
  jobs,
  savedJobIds,
  onToggleSaveJob,
  isLoadingApplications,
  applicationsError,
  onRetryApplications,
}: SeekerMyJobsTabProps) {
  const t = useTranslations('SeekerWorkspace');
  const locale = useLocale();
  const jobsPath = locale === 'hi' ? '/hi/jobs' : '/jobs';

  const savedJobs = jobs.filter((job) => savedJobIds.includes(job.slug || job.id));
  const interviewApps = applications.filter((a) => Boolean(a.interviewDate));

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-[#111827]">
          {t('myJobsHeading')}
        </h1>
        <p className="mt-1 text-sm text-gray-600">{t('myJobsSubheading')}</p>
      </div>

      {/* Sub-tabs */}
      <div
        role="tablist"
        aria-label={t('myJobsHeading')}
        className="flex items-center gap-2 overflow-x-auto pb-1"
      >
        {(
          [
            { id: 'applied' as const, label: `${t('myJobsTabApplied')} (${applications.length})` },
            { id: 'saved' as const, label: `${t('myJobsTabSaved')} (${savedJobIds.length})` },
            { id: 'interviews' as const, label: `${t('myJobsTabInterviews')} (${interviewApps.length})` },
          ] as const
        ).map((tab) => {
          const active = activeSubTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => onSelectSubTab(tab.id)}
              className={`inline-flex min-h-10 shrink-0 items-center rounded-full px-4 text-sm font-semibold transition-colors cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-charcoal ${
                active
                  ? 'bg-[#111827] text-white'
                  : 'border border-gray-200 bg-white text-gray-700 hover:border-gray-300'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Content */}
      {activeSubTab === 'applied' && (
        isLoadingApplications ? (
          <div className="space-y-3" role="status">
            {[0, 1].map((i) => (
              <div
                key={i}
                className="h-28 animate-pulse rounded-2xl border border-gray-200 bg-white"
              />
            ))}
          </div>
        ) : applicationsError ? (
          <div role="alert" className="rounded-2xl border border-gray-200 bg-white p-6 text-center">
            <AlertCircle className="mx-auto h-6 w-6 text-amber-600" aria-hidden="true" />
            <h2 className="mt-2 text-base font-bold text-[#111827]">{t('appsLoadErrorTitle')}</h2>
            <p className="mt-1 text-sm text-gray-600">{t('appsLoadErrorDesc')}</p>
            <button
              type="button"
              onClick={onRetryApplications}
              className="mt-4 inline-flex min-h-11 items-center gap-2 rounded-xl border border-gray-200 bg-white px-4 text-sm font-semibold hover:bg-gray-50 cursor-pointer"
            >
              <RotateCcw className="h-4 w-4" aria-hidden="true" />
              <span>{t('retry')}</span>
            </button>
          </div>
        ) : applications.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-gray-300 bg-white p-8 text-center">
            <p className="text-sm font-medium text-gray-600">{t('noRecentApplications')}</p>
            <Link
              href={jobsPath}
              className="mt-4 inline-flex min-h-11 items-center rounded-xl bg-[#C2410C] px-5 text-sm font-semibold text-white hover:bg-[#9A3412]"
            >
              {t('browseAllJobs')}
            </Link>
          </div>
        ) : (
          <SeekerApplicationsList myApplications={applications} />
        )
      )}

      {activeSubTab === 'saved' && (
        <div className="space-y-4">
          {savedJobIds.length > 0 && (
            <p className="flex items-center gap-2 rounded-xl border border-blue-100 bg-blue-50 px-3.5 py-2.5 text-xs text-blue-900">
              <Info className="h-4 w-4 shrink-0 text-blue-600" aria-hidden="true" />
              <span>{t('savedLocallyNotice')}</span>
            </p>
          )}
          {savedJobs.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-gray-300 bg-white p-8 text-center">
              <Bookmark className="mx-auto h-7 w-7 text-gray-400" aria-hidden="true" />
              <h2 className="mt-2 text-base font-bold text-[#111827]">{t('noSavedJobsTitle')}</h2>
              <p className="mt-1 text-sm text-gray-600">{t('noSavedJobsDesc')}</p>
              <Link
                href={jobsPath}
                className="mt-4 inline-flex min-h-11 items-center rounded-xl bg-[#C2410C] px-5 text-sm font-semibold text-white hover:bg-[#9A3412]"
              >
                {t('browseAllJobs')}
              </Link>
            </div>
          ) : (
            <div className="space-y-3">
              {savedJobs.map((job) => {
                const key = job.slug || job.id;
                return (
                  <SeekerJobCard
                    key={key}
                    job={job}
                    isSaved
                    onToggleSave={onToggleSaveJob}
                  />
                );
              })}
            </div>
          )}
        </div>
      )}

      {activeSubTab === 'interviews' && (
        interviewApps.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-gray-300 bg-white p-8 text-center">
            <Calendar className="mx-auto h-7 w-7 text-gray-400" aria-hidden="true" />
            <h2 className="mt-2 text-base font-bold text-[#111827]">{t('noInterviewsTitle')}</h2>
            <p className="mt-1 text-sm text-gray-600">{t('noInterviewsDesc')}</p>
          </div>
        ) : (
          <SeekerApplicationsList myApplications={interviewApps} />
        )
      )}
    </div>
  );
}
