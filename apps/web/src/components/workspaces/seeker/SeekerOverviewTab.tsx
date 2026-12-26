'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { CategoryBadge, StatusBadge, getCategoryCardBorderClass } from '@indian-job-portal/ui';
import type { ApplicationData } from '../../../data/sampleWorkspaces';
import type { JobItem } from '../../../data/sampleJobs';
import { useWalletBalance } from '../../wallet/useWalletBalance';
import { RechargeModal } from '../../wallet/RechargeModal';
import {
  ShieldCheck,
  Building2,
  Calendar,
  MapPin,
  ArrowRight,
  CreditCard,
  AlertCircle,
  GraduationCap,
  CheckCircle2,
} from 'lucide-react';

interface SeekerOverviewTabProps {
  readonly myApplications: readonly ApplicationData[];
  readonly recommendationsFailed?: boolean;
  readonly recommendedJobs: readonly JobItem[];
  readonly onNavigateToApplications: () => void;
  readonly isSponsored?: boolean;
  readonly sponsoredByInstitution?: string | null;
  readonly sponsorshipExpiresAt?: string | null;
}

export function SeekerOverviewTab({
  myApplications,
  recommendedJobs,
  recommendationsFailed,
  onNavigateToApplications,
  isSponsored = false,
  sponsoredByInstitution = null,
  sponsorshipExpiresAt = null,
}: SeekerOverviewTabProps) {
  const t = useTranslations('SeekerWorkspace');
  const tWallet = useTranslations('wallet');
  const [isRechargeOpen, setIsRechargeOpen] = useState(false);
  const { balance, isLoading: isBalanceLoading } = useWalletBalance();

  const shortlistedCount = myApplications.filter(
    (a) => a.status === 'shortlisted' || a.status === 'under_review'
  ).length;

  const [checkoutAvailable, setCheckoutAvailable] = useState(false);
  React.useEffect(() => {
    const controller = new AbortController();
    fetch('/api/wallet/packs', { cache: 'no-store', signal: controller.signal })
      .then(res => res.ok ? res.json() : null)
      .then(packs => {
        if (!controller.signal.aborted) setCheckoutAvailable(Array.isArray(packs) && packs.length > 0);
      })
      .catch(() => { /* Keep checkout hidden when availability is unknown. */ });
    return () => controller.abort();
  }, []);
  const freeAppsExhausted = checkoutAvailable && !isSponsored && myApplications.length >= 10 && balance === 0;
  const formattedExpiry = sponsorshipExpiresAt
    ? new Date(sponsorshipExpiresAt).toLocaleDateString()
    : null;

  return (
    <div className="space-y-6">
      {/* Institutional Sponsorship Banner */}
      {isSponsored && (
        <div
          data-testid="seeker-sponsorship-card"
          className="p-4 bg-emerald-50 border border-emerald-200 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-4"
        >
          <div className="flex items-start gap-3">
            <GraduationCap className="w-5 h-5 text-emerald-700 shrink-0 mt-0.5" />
            <div>
              <h2 className="text-sm font-bold text-emerald-950">{t('sponsoredCardTitle')}</h2>
              <p className="text-xs text-emerald-800 mt-0.5">
                {t('sponsoredCardDesc', {
                  institution: sponsoredByInstitution || t('typeStudent'),
                })}
              </p>
              {formattedExpiry && (
                <p className="text-[11px] font-medium text-emerald-700 mt-1">
                  {t('sponsoredValidUntil', { date: formattedExpiry })}
                </p>
              )}
            </div>
          </div>
          <span className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white border border-emerald-200 text-emerald-800 text-xs font-bold rounded-xl shrink-0">
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
            <span>{t('sponsoredZeroCreditBadge')}</span>
          </span>
        </div>
      )}

      {/* 10 Free Applications Exhausted Alert */}
      {freeAppsExhausted && (
        <div className="p-4 bg-orange-50 border border-orange-200 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-4 animate-in fade-in">
          <div className="flex items-start gap-3">
            <AlertCircle className="w-5 h-5 text-brand-orange shrink-0 mt-0.5" />
            <div>
              <h2 className="text-sm font-bold text-orange-950">
                {tWallet('freeApplicationsUsed')}
              </h2>
              <p className="text-xs text-orange-800 mt-0.5">
                {tWallet('zeroBalancePrompt')}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setIsRechargeOpen(true)}
            className="px-4 py-2 bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold rounded-xl transition shadow-xs shrink-0 cursor-pointer"
          >
            {tWallet('rechargeButton')}
          </button>
        </div>
      )}

      {/* Quick Metrics */}
      <div className={checkoutAvailable ? "grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4" : "grid grid-cols-1 gap-4 sm:grid-cols-3"}>
        <div className="rounded-2xl border border-surface-border bg-white p-5 shadow-card">
          <span className="text-xs font-semibold text-gray-muted">{t('statActiveApplications')}</span>
          <p className="mt-1.5 text-2xl font-bold text-charcoal-dark">{myApplications.length}</p>
          <p className="mt-1 text-xs text-gray-muted">{t('statActiveApplicationsDesc')}</p>
        </div>
        <div className="rounded-2xl border border-surface-border bg-white p-5 shadow-card">
          <span className="text-xs font-semibold text-gray-muted">{t('statShortlisted')}</span>
          <p className="mt-1.5 text-2xl font-bold text-blue-700">{shortlistedCount}</p>
          <p className="mt-1 text-xs text-gray-muted">{t('statShortlistedDesc')}</p>
        </div>
        <div className="rounded-2xl border border-surface-border bg-white p-5 shadow-card">
          <span className="text-xs font-semibold text-gray-muted">{t('statPrivacyStatus')}</span>
          <div className="mt-2 flex items-center gap-1.5">
            <ShieldCheck className="h-5 w-5 text-emerald-600" aria-hidden="true" />
            <span className="text-sm font-bold text-emerald-700">{t('statPrivacyStatusVal')}</span>
          </div>
          <p className="mt-1 text-xs text-gray-muted">{t('statPrivacyStatusDesc')}</p>
        </div>
        {checkoutAvailable && <div className="flex flex-col justify-between rounded-2xl border border-surface-border bg-white p-5 shadow-card">
          <div>
            <span className="text-xs font-semibold text-gray-muted">{tWallet('currentBalance')}</span>
            <div className="mt-1.5 flex items-center gap-2">
              <CreditCard className="h-5 w-5 text-sky-600" aria-hidden="true" />
              <p className="text-2xl font-bold text-sky-700">
                {isBalanceLoading ? '...' : `${balance ?? '—'}`}
              </p>
            </div>
            {isSponsored && (
              <p className="text-[11px] font-semibold text-emerald-700 mt-1">
                {t('sponsoredZeroCreditBadge')}
              </p>
            )}
          </div>
          {!isSponsored && (
            <button
              type="button"
              onClick={() => setIsRechargeOpen(true)}
              className="mt-2 min-h-12 text-left text-xs font-bold text-sky-700 hover:text-sky-800 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500/40 rounded"
            >
              + {tWallet('rechargeButton')}
            </button>
          )}
        </div>}
      </div>

      {/* Active Applications preview */}
      <div className="rounded-2xl border border-surface-border bg-white p-5 shadow-card sm:p-6">
        <div className="mb-4 flex items-center justify-between gap-3">
          <h2 className="text-sm font-bold text-charcoal-dark">{t('pipelineHeading')}</h2>
          <button
            type="button"
            onClick={onNavigateToApplications}
            className="text-xs font-semibold text-brand-orange hover:underline cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-orange/40 rounded px-1 py-0.5"
          >
            {t('viewAll')} ({myApplications.length})
          </button>
        </div>

        {myApplications.length === 0 ? (
          <div className="rounded-xl border border-dashed border-gray-light bg-gray-surface py-8 text-center">
            <p className="text-xs font-medium text-gray-muted">{t('noRecentApplications')}</p>
          </div>
        ) : (
          <div className="space-y-3">
            {myApplications.map((app) => (
              <div
                key={app.id}
                className="flex flex-col justify-between gap-3 rounded-xl border border-gray-light/70 bg-gray-surface/70 p-4 transition-colors duration-150 hover:bg-gray-surface sm:flex-row sm:items-center"
              >
                <div>
                  <h3 className="text-sm font-bold text-charcoal-dark">{app.jobTitle || t('jobUnavailable')}</h3>
                  <p className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-gray-muted">
                    <Building2 className="h-3.5 w-3.5 text-gray-muted" aria-hidden="true" />
                    <span>{app.companyName || t('notProvided')}</span>
                    <span aria-hidden="true">•</span>
                    <span>{t('appliedOn')} {app.appliedDate}</span>
                  </p>
                  {app.interviewDate && (
                    <p className="mt-1.5 flex w-fit items-center gap-1 rounded-md bg-blue-50 px-2.5 py-1 text-xs font-semibold text-blue-700">
                      <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{t('interviewScheduled')} {app.interviewDate}</span>
                    </p>
                  )}
                </div>
                <div className="shrink-0">
                  <StatusBadge status={app.status} />
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Recommended Jobs */}
      <div className="rounded-2xl border border-surface-border bg-white p-5 shadow-card sm:p-6">
        <div className="mb-4 flex items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-bold text-charcoal-dark">{t('recommendedJobsHeading')}</h2>
            <p className="text-xs text-gray-muted">{t('recommendedJobsDesc')}</p>
          </div>
          <Link
            href="/jobs"
            className="inline-flex items-center gap-1 text-xs font-semibold text-brand-orange hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-orange/40 rounded px-1 py-0.5"
          >
            <span>{t('browseAllJobs')}</span>
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        </div>

        {recommendedJobs.length === 0 ? (
          <div className="rounded-xl border border-dashed border-gray-light bg-gray-surface py-8 text-center">
            <p className="text-sm font-medium text-gray-muted">{t(recommendationsFailed ? 'jobsFailed' : 'emptyFeaturedDesc')}</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            {recommendedJobs.map((job) => (
              <div
                key={job.id}
                className={`flex flex-col justify-between rounded-xl border border-surface-border bg-white p-4 shadow-xs transition-all duration-150 hover:shadow-card-hover ${getCategoryCardBorderClass(
                  job.category
                )}`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <CategoryBadge category={job.category} />
                    <span className="text-xs font-bold text-gray-900">
                      ₹{(job.salaryMin / 1000).toFixed(0)}k - ₹{(job.salaryMax / 1000).toFixed(0)}k/mo
                    </span>
                  </div>
                  <h3 className="text-sm font-bold text-gray-900 line-clamp-1">{job.title}</h3>
                  <p className="text-xs text-gray-500 mt-0.5">{job.companyName}</p>
                  <p className="text-xs text-gray-400 mt-1 flex items-center gap-1">
                    <MapPin className="w-3 h-3" />
                    <span>{job.location}</span>
                  </p>
                </div>
                <Link
                  href={`/jobs/${job.slug || job.id}`}
                  className="mt-4 block text-center py-2 px-3 rounded-lg text-xs font-semibold text-[#F97316] bg-orange-50 hover:bg-orange-100 transition-colors"
                >
                  {t('viewDetailsApply')}
                </Link>
              </div>
            ))}
          </div>
        )}
      </div>

      {checkoutAvailable && <RechargeModal
        isOpen={isRechargeOpen}
        onClose={() => setIsRechargeOpen(false)}
        currentBalance={balance ?? 0}
      />}
    </div>
  );
}
