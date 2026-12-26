'use client';

import React from 'react';
import Link from 'next/link';
import { useLocale, useTranslations } from 'next-intl';
import type { ApplicationData, SeekerProfileData } from '../../../data/sampleWorkspaces';
import type { JobItem } from '../../../data/sampleJobs';
import { isInterviewApplication } from './seekerWorkspaceHelpers';
import type { JobFeedFilter } from './useSeekerWorkspace';
import { SeekerHeroSearchBanner } from './SeekerHeroSearchBanner';
import { SeekerJobCard } from './SeekerJobCard';
import { SeekerHomeSidebar } from './SeekerHomeSidebar';
import { AlertCircle, ArrowRight, GraduationCap, RotateCcw } from 'lucide-react';

interface SeekerHomeTabProps {
  readonly profile: SeekerProfileData;
  readonly applications: readonly ApplicationData[];
  readonly jobs: readonly JobItem[];
  readonly savedJobIds: readonly string[];
  readonly onToggleSaveJob: (jobId: string) => void;
  readonly feedFilter: JobFeedFilter;
  readonly onSelectFeedFilter: (filter: JobFeedFilter) => void;
  readonly isOnboardingComplete: boolean;
  readonly canEditProfile?: boolean;
  readonly isLoadingApplications?: boolean;
  readonly applicationsError?: boolean;
  readonly isLoadingJobs: boolean;
  readonly jobsError: boolean;
  readonly onRetryJobs: () => void;
  readonly profileError: boolean;
  readonly onRetryProfile: () => void;
  readonly onOpenProfile: (step?: 0 | 1 | 2) => void;
  readonly onOpenActivity: (section: 'applied' | 'saved' | 'interviews') => void;
  readonly isSponsored?: boolean;
  readonly sponsoredByInstitution?: string | null;
  readonly sponsorshipExpiresAt?: string | null;
}

export function SeekerHomeTab({
  profile,
  applications,
  jobs,
  savedJobIds,
  onToggleSaveJob,
  feedFilter,
  onSelectFeedFilter,
  isOnboardingComplete,
  canEditProfile = true,
  isLoadingApplications = false,
  applicationsError = false,
  isLoadingJobs,
  jobsError,
  onRetryJobs,
  profileError,
  onRetryProfile,
  onOpenProfile,
  onOpenActivity,
  isSponsored,
  sponsoredByInstitution,
  sponsorshipExpiresAt,
}: SeekerHomeTabProps) {
  const t = useTranslations('SeekerWorkspace');
  const locale = useLocale();
  const jobsPath = locale === 'hi' ? '/hi/jobs' : '/jobs';

  const interviewsCount = applications.filter(isInterviewApplication).length;
  const formattedExpiry = sponsorshipExpiresAt
    ? new Intl.DateTimeFormat(`${locale}-IN`, { dateStyle: 'medium' }).format(
        new Date(sponsorshipExpiresAt),
      )
    : null;

  return (
    <div className="space-y-4">
      {/* Top Hero Search Banner */}
      <SeekerHeroSearchBanner fullName={profile.name} defaultCity={profile.city} />

      {/* Active Institutional Sponsorship Card (#182) */}
      {isSponsored && (
        <div className="flex flex-col gap-3 rounded-2xl border border-teal-200 bg-teal-50/80 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <div className="grid size-10 shrink-0 place-items-center rounded-xl bg-teal-100 text-teal-700">
              <GraduationCap className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-teal-950">{t('sponsoredCardTitle')}</h2>
              <p className="mt-0.5 text-xs text-teal-800">
                {t('sponsoredCardDesc', {
                  institution: sponsoredByInstitution || '',
                })}
                {formattedExpiry ? ` · ${t('sponsoredValidUntil', { date: formattedExpiry })}` : ''}
              </p>
            </div>
          </div>
          <span className="inline-flex w-fit shrink-0 items-center rounded-full border border-teal-300 bg-white px-3 py-1 text-xs font-semibold text-teal-900">
            {t('sponsoredZeroCreditBadge')}
          </span>
        </div>
      )}

      {/* Independent non-blocking profile error banner */}
      {profileError && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-950"
        >
          <div className="flex items-center gap-2.5">
            <AlertCircle className="h-4 w-4 shrink-0 text-amber-700" aria-hidden="true" />
            <div>
              <p className="font-semibold">{t('profileLoadErrorTitle')}</p>
              <p className="text-xs text-amber-800">{t('profileLoadErrorDesc')}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onRetryProfile}
            className="inline-flex min-h-12 items-center gap-1.5 rounded-lg border border-amber-300 bg-white px-3 text-xs font-semibold text-amber-900 hover:bg-amber-100 cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{t('retry')}</span>
          </button>
        </div>
      )}

      {/* Main Two-Column Prototype Layout */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_320px] lg:items-start">
        {/* Left: Recommended Jobs Feed */}
        <section aria-labelledby="seeker-rec-heading" className="min-w-0 space-y-2">
          <div className="flex items-center justify-between gap-3">
            <h2
              id="seeker-rec-heading"
              className="text-xl font-bold tracking-tight text-[#111827]"
            >
              {t('recHeading')}
            </h2>
            <Link
              href={jobsPath}
              className="inline-flex min-h-10 items-center gap-1 text-sm font-semibold text-[#C2410C] hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-charcoal"
            >
              <span>{t('recViewAll')}</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>

          {/* Filter Pills */}
          <div
            role="tablist"
            aria-label={t('recHeading')}
            className="flex items-center gap-2 overflow-x-auto pb-1"
          >
            {(
              [
                { id: 'for-you' as const, label: t('filterForYou') },
                { id: 'latest' as const, label: t('filterLatest') },
                { id: 'nearby' as const, label: t('filterNearby') },
              ] as const
            ).map((pill) => {
              const active = feedFilter === pill.id;
              return (
                <button
                  key={pill.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => onSelectFeedFilter(pill.id)}
                  className={`inline-flex min-h-12 shrink-0 items-center rounded-full px-4 text-sm font-semibold transition-colors cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-charcoal ${
                    active
                      ? 'bg-[#111827] text-white'
                      : 'border border-gray-200 bg-white text-gray-700 hover:border-gray-300 hover:text-gray-900'
                  }`}
                >
                  {pill.label}
                </button>
              );
            })}
          </div>

          {/* Feed States */}
          {isLoadingJobs ? (
            <div className="space-y-3" role="status" aria-label={t('recHeading')}>
              {[0, 1, 2].map((i) => (
                <div
                  key={i}
                  className="h-36 animate-pulse rounded-2xl border border-gray-200 bg-white p-5"
                />
              ))}
            </div>
          ) : jobsError ? (
            <div
              role="alert"
              className="rounded-2xl border border-gray-200 bg-white p-6 text-center"
            >
              <AlertCircle className="mx-auto h-6 w-6 text-amber-600" aria-hidden="true" />
              <h3 className="mt-2 text-base font-bold text-[#111827]">{t('recErrorTitle')}</h3>
              <p className="mt-1 text-sm text-gray-600">{t('recErrorDesc')}</p>
              <button
                type="button"
                onClick={onRetryJobs}
                className="mt-4 inline-flex min-h-11 items-center gap-2 rounded-xl border border-gray-200 bg-white px-4 text-sm font-semibold text-[#111827] hover:bg-gray-50 cursor-pointer"
              >
                <RotateCcw className="h-4 w-4" aria-hidden="true" />
                <span>{t('retry')}</span>
              </button>
            </div>
          ) : jobs.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-gray-300 bg-white p-8 text-center">
              <h3 className="text-base font-bold text-[#111827]">{t('recEmptyTitle')}</h3>
              <p className="mt-1 text-sm text-gray-600">{t('recEmptyDesc')}</p>
              <Link
                href={jobsPath}
                className="mt-4 inline-flex min-h-11 items-center gap-2 rounded-xl bg-[#C2410C] px-5 text-sm font-semibold text-white hover:bg-[#9A3412]"
              >
                <span>{t('browseAllJobs')}</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </div>
          ) : (
            <div className="space-y-3">
              {jobs.map((job) => {
                const key = job.slug || job.id;
                return (
                  <SeekerJobCard
                    key={key}
                    job={job}
                    isSaved={savedJobIds.includes(key)}
                    onToggleSave={onToggleSaveJob}
                  />
                );
              })}
            </div>
          )}
        </section>

        {/* Right: Profile Strength & My Activity Rail */}
        <div className="min-w-0">
          <SeekerHomeSidebar
            profile={profile}
            applicationsCount={applications.length}
            savedJobsCount={savedJobIds.length}
            interviewsCount={interviewsCount}
            isOnboardingComplete={isOnboardingComplete}
            canEditProfile={canEditProfile}
            applicationsUnavailable={isLoadingApplications || applicationsError}
            onOpenProfile={onOpenProfile}
            onOpenActivity={onOpenActivity}
          />
        </div>
      </div>
    </div>
  );
}
