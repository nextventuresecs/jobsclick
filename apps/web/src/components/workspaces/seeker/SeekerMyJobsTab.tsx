'use client';

import React from 'react';
import Link from 'next/link';
import { useLocale, useTranslations } from 'next-intl';
import type { ApplicationData } from '../../../data/sampleWorkspaces';
import type { JobItem } from '../../../data/sampleJobs';
import { SeekerApplicationsList } from './SeekerApplicationsList';
import { SeekerJobCard } from './SeekerJobCard';
import {
  isInterviewApplication,
  type SavedJobEntry,
} from './seekerWorkspaceHelpers';
import {
  AlertCircle,
  Bookmark,
  Calendar,
  Info,
  RotateCcw,
  Trash2,
} from 'lucide-react';

export type MyJobsSubTab = 'applied' | 'saved' | 'interviews';

interface SeekerMyJobsTabProps {
  readonly onMessage?: (id:string)=>void;
  readonly activeSubTab: MyJobsSubTab;
  readonly onSelectSubTab: (tab: MyJobsSubTab) => void;
  readonly applications: readonly ApplicationData[];
  readonly jobs: readonly JobItem[];
  readonly savedJobIds: readonly string[];
  readonly savedJobStates?: Readonly<Record<string, SavedJobEntry>>;
  readonly onToggleSaveJob: (jobId: string) => void;
  readonly onRetrySavedJob?: (jobId: string) => void;
  readonly isLoadingApplications: boolean;
  readonly applicationsError: boolean;
  readonly onRetryApplications: () => void;
}

export function SeekerMyJobsTab({
  activeSubTab, onMessage,
  onSelectSubTab,
  applications,
  jobs,
  savedJobIds,
  savedJobStates,
  onToggleSaveJob,
  onRetrySavedJob,
  isLoadingApplications,
  applicationsError,
  onRetryApplications,
}: SeekerMyJobsTabProps) {
  const t = useTranslations('SeekerWorkspace');
  const locale = useLocale();
  const jobsPath = locale === 'hi' ? '/hi/jobs' : '/jobs';

  const applicationsUnavailable = isLoadingApplications || applicationsError;
  const interviewApps = applications.filter(isInterviewApplication);
  const renderApplicationsState = (
    items: readonly ApplicationData[],
    emptyContent: React.ReactNode,
  ) => {
    if (isLoadingApplications) {
      return (
        <div className="space-y-3" role="status">
          {[0, 1].map((i) => (
            <div
              key={i}
              className="h-28 animate-pulse rounded-2xl border border-gray-200 bg-white"
            />
          ))}
        </div>
      );
    }
    if (applicationsError) {
      return (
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
      );
    }
    if (items.length === 0) return emptyContent;
    return <SeekerApplicationsList myApplications={items} onMessage={onMessage} />;
  };
  const resolveSavedEntry = (slug: string): SavedJobEntry => {
    const resolved = savedJobStates?.[slug];
    if (resolved) return resolved;
    const fromFeed = jobs.find((job) => (job.slug || job.id) === slug);
    if (fromFeed) return { status: 'loaded', job: fromFeed };
    return { status: 'loading' };
  };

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
            {
              id: 'applied' as const,
              label: applicationsUnavailable
                ? t('myJobsTabApplied')
                : `${t('myJobsTabApplied')} (${applications.length})`,
            },
            { id: 'saved' as const, label: `${t('myJobsTabSaved')} (${savedJobIds.length})` },
            {
              id: 'interviews' as const,
              label: applicationsUnavailable
                ? t('myJobsTabInterviews')
                : `${t('myJobsTabInterviews')} (${interviewApps.length})`,
            },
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
      {activeSubTab === 'applied' &&
        renderApplicationsState(
          applications,
          <div className="rounded-2xl border border-dashed border-gray-300 bg-white p-8 text-center">
            <p className="text-sm font-medium text-gray-600">{t('noRecentApplications')}</p>
            <Link
              href={jobsPath}
              className="mt-4 inline-flex min-h-11 items-center rounded-xl bg-[#C2410C] px-5 text-sm font-semibold text-white hover:bg-[#9A3412]"
            >
              {t('browseAllJobs')}
            </Link>
          </div>,
        )}

      {activeSubTab === 'saved' && (
        <div className="space-y-4">
          {savedJobIds.length > 0 && (
            <p className="flex items-center gap-2 rounded-xl border border-blue-100 bg-blue-50 px-3.5 py-2.5 text-xs text-blue-900">
              <Info className="h-4 w-4 shrink-0 text-blue-600" aria-hidden="true" />
              <span>{t('savedLocallyNotice')}</span>
            </p>
          )}
          {savedJobIds.length === 0 ? (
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
              {savedJobIds.map((slug) => {
                const entry = resolveSavedEntry(slug);
                if (entry.status === 'loaded') {
                  return (
                    <SeekerJobCard
                      key={slug}
                      job={entry.job}
                      isSaved
                      onToggleSave={onToggleSaveJob}
                    />
                  );
                }
                if (entry.status === 'loading') {
                  return (
                    <div
                      key={slug}
                      role="status"
                      className="h-28 animate-pulse rounded-2xl border border-gray-200 bg-white"
                    />
                  );
                }
                if (entry.status === 'unavailable') {
                  return (
                    <div
                      key={slug}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-gray-200 bg-white p-4 sm:p-5"
                    >
                      <div className="min-w-0">
                        <h3 className="text-sm font-bold text-[#111827]">
                          {t('savedJobUnavailableTitle')}
                        </h3>
                        <p className="mt-0.5 text-xs text-gray-600">
                          {t('savedJobUnavailableDesc')}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => onToggleSaveJob(slug)}
                        className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-gray-200 bg-white px-3.5 text-xs font-semibold text-gray-700 hover:bg-gray-50 cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{t('removeSavedJob')}</span>
                      </button>
                    </div>
                  );
                }
                return (
                  <div
                    key={slug}
                    role="alert"
                    className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50/70 p-4 sm:p-5"
                  >
                    <div className="min-w-0">
                      <h3 className="text-sm font-bold text-amber-950">
                        {t('savedJobErrorTitle')}
                      </h3>
                      <p className="mt-0.5 text-xs text-amber-800">
                        {t('savedJobErrorDesc')}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      {onRetrySavedJob && (
                        <button
                          type="button"
                          onClick={() => onRetrySavedJob(slug)}
                          className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-amber-300 bg-white px-3.5 text-xs font-semibold text-amber-900 hover:bg-amber-100 cursor-pointer"
                        >
                          <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>{t('retry')}</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => onToggleSaveJob(slug)}
                        className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-gray-200 bg-white px-3.5 text-xs font-semibold text-gray-700 hover:bg-gray-50 cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{t('removeSavedJob')}</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {activeSubTab === 'interviews' &&
        renderApplicationsState(
          interviewApps,
          <div className="rounded-2xl border border-dashed border-gray-300 bg-white p-8 text-center">
            <Calendar className="mx-auto h-7 w-7 text-gray-400" aria-hidden="true" />
            <h2 className="mt-2 text-base font-bold text-[#111827]">{t('noInterviewsTitle')}</h2>
            <p className="mt-1 text-sm text-gray-600">{t('noInterviewsDesc')}</p>
          </div>,
        )}
    </div>
  );
}
