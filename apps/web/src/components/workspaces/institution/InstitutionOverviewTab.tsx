'use client';

import React from 'react';
import { useTranslations } from 'next-intl';
import { Button } from '@indian-job-portal/ui';
import type { InstitutionProfileData, StudentRecordData } from '../../../data/sampleWorkspaces';
import { ShieldCheck, Users, Upload } from 'lucide-react';
import { SponsorshipCard } from './SponsorshipCard';

interface InstitutionOverviewTabProps {
  readonly institution: InstitutionProfileData;
  readonly students: readonly StudentRecordData[];
  readonly onViewProfile: () => void;
  readonly onViewStudents: () => void;
  readonly onOpenBulkImport?: () => void;
}

export function InstitutionOverviewTab({
  institution,
  students,
  onViewProfile,
  onViewStudents,
  onOpenBulkImport,
}: InstitutionOverviewTabProps) {
  const t = useTranslations('InstitutionWorkspace');
  const tp = useTranslations('institutionPolish');

  const activeProfilesCount = students.filter((s) => s.profileCompleted).length;
  const placedCount = students.filter((s) => s.placementStatus === 'Placed').length;

  return (
    <div className="space-y-5 sm:space-y-6">
      {/* KPI Strip: 2x2 on mobile, 4-across on desktop */}
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <div className="rounded-2xl border border-surface-border bg-white p-4 shadow-card sm:p-5">
          <span className="text-xs font-semibold text-gray-muted">{t('enrolledStudents')}</span>
          <p className="mt-1 text-2xl font-bold tabular-nums text-charcoal-dark">
            {students.length}
          </p>
          <p className="mt-1 text-[11px] text-gray-muted">{t('acrossTrades')}</p>
        </div>
        <div className="rounded-2xl border border-surface-border bg-white p-4 shadow-card sm:p-5">
          <span className="text-xs font-semibold text-gray-muted">{t('profilesActive')}</span>
          <p className="mt-1 text-2xl font-bold tabular-nums text-teal-600">
            {activeProfilesCount}
          </p>
          <p className="mt-1 text-[11px] text-gray-muted">{t('readyForMsme')}</p>
        </div>
        <div className="rounded-2xl border border-surface-border bg-white p-4 shadow-card sm:p-5">
          <span className="text-xs font-semibold text-gray-muted">{t('jobPlacements')}</span>
          <p className="mt-1 text-2xl font-bold tabular-nums text-emerald-600">{placedCount}</p>
          <p className="mt-1 text-[11px] text-gray-muted">{t('placedInEnterprises')}</p>
        </div>
        <div className="rounded-2xl border border-surface-border bg-white p-4 shadow-card sm:p-5">
          <span className="text-xs font-semibold text-gray-muted">{t('hardInvariant2')}</span>
          <div className="mt-2 flex items-center gap-1.5 text-xs font-semibold text-emerald-700">
            <ShieldCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{t('zeroSmsAtImport')}</span>
          </div>
          <p className="mt-1 text-[11px] text-gray-muted">{t('invitedStateEnforced')}</p>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3 lg:gap-6">
        {/* Quick Profile Summary Card */}
        <section className="space-y-4 rounded-2xl border border-surface-border bg-white p-5 shadow-card sm:p-6">
          <div className="flex items-center justify-between gap-2 border-b border-gray-100 pb-3">
            <h2 className="text-sm font-bold text-charcoal-dark">{tp('campusIdentityTitle')}</h2>
            <button
              type="button"
              onClick={onViewProfile}
              className="inline-flex min-h-11 shrink-0 items-center rounded-lg px-2 text-xs font-semibold text-brand-orange hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-charcoal"
            >
              {tp('viewDetails')}
            </button>
          </div>

          <dl className="space-y-3 text-xs">
            <div>
              <dt className="text-gray-muted">{tp('accreditation')}</dt>
              <dd className="mt-0.5 font-bold text-charcoal-dark">
                {institution.affiliation || '—'}
              </dd>
            </div>
            <div>
              <dt className="text-gray-muted">{tp('affiliationRef')}</dt>
              <dd className="mt-0.5 font-mono font-bold text-charcoal-dark">
                {institution.affiliationCode || '—'}
              </dd>
            </div>
            <div>
              <dt className="text-gray-muted">{tp('tpoHead')}</dt>
              <dd className="mt-0.5 font-bold text-charcoal-dark">
                {institution.contactPerson || '—'}
              </dd>
              {institution.contactDesignation && (
                <dd className="text-[11px] text-gray-muted">{institution.contactDesignation}</dd>
              )}
            </div>
            <div>
              <dt className="text-gray-muted">
                {tp('tradesOfferedCount', { count: institution.tradesOffered.length })}
              </dt>
              <dd className="mt-1.5">
                {institution.tradesOffered.length === 0 ? (
                  <span className="text-gray-muted">{tp('noTradesListed')}</span>
                ) : (
                  <div className="flex flex-wrap gap-1.5">
                    {institution.tradesOffered.slice(0, 4).map((tr, idx) => (
                      <span
                        key={`${tr}-${idx}`}
                        className="rounded-md bg-gray-soft px-2 py-0.5 text-[11px] font-medium text-gray-text"
                      >
                        {tr}
                      </span>
                    ))}
                    {institution.tradesOffered.length > 4 && (
                      <span className="rounded-md bg-gray-soft px-2 py-0.5 text-[11px] text-gray-muted">
                        {tp('moreTrades', { count: institution.tradesOffered.length - 4 })}
                      </span>
                    )}
                  </div>
                )}
              </dd>
            </div>
          </dl>
        </section>

        {/* Recent Registrations */}
        <section className="space-y-4 rounded-2xl border border-surface-border bg-white p-5 shadow-card sm:p-6 lg:col-span-2">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-gray-100 pb-3">
            <div>
              <h2 className="text-sm font-bold text-charcoal-dark">
                {tp('recentEnrollmentsTitle')}
              </h2>
              <p className="text-[11px] text-gray-muted">{tp('recentEnrollmentsDesc')}</p>
            </div>
            {students.length > 0 && (
              <button
                type="button"
                onClick={onViewStudents}
                className="inline-flex min-h-11 shrink-0 items-center rounded-lg px-2 text-xs font-semibold text-brand-orange hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-charcoal"
              >
                {tp('viewFullRoster')}
              </button>
            )}
          </div>

          {students.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-gray-light bg-gray-surface px-4 py-8 text-center">
              <Users className="mb-2 h-8 w-8 text-gray-muted" aria-hidden="true" />
              <h3 className="text-xs font-bold text-charcoal-dark">{tp('emptyStudentsTitle')}</h3>
              <p className="mt-1 max-w-sm text-[11px] text-gray-muted">{tp('emptyStudentsDesc')}</p>
              <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                <Button type="button" variant="outline" size="sm" onClick={onViewStudents}>
                  {tp('viewFullRoster')}
                </Button>
                {onOpenBulkImport && (
                  <Button
                    type="button"
                    variant="primary"
                    size="sm"
                    onClick={onOpenBulkImport}
                    className="inline-flex items-center gap-1.5"
                  >
                    <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{tp('goToBulkImport')}</span>
                  </Button>
                )}
              </div>
            </div>
          ) : (
            <div className="divide-y divide-gray-100">
              {students.slice(0, 5).map((s) => (
                <div
                  key={s.id}
                  className="flex flex-col justify-between gap-2 py-3 sm:flex-row sm:items-center sm:gap-4"
                >
                  <div className="min-w-0">
                    <h3 className="truncate text-xs font-bold text-charcoal-dark">
                      {s.studentName}
                    </h3>
                    <p className="mt-0.5 text-[11px] text-gray-muted">
                      {tp('rollPrefix')}{' '}
                      <span className="font-mono text-gray-text">{s.rollNumber}</span> • {s.stream}{' '}
                      ({s.passingYear})
                    </p>
                  </div>
                  <div className="flex items-center gap-2.5 shrink-0">
                    <span
                      className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                        s.placementStatus === 'Placed'
                          ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                          : s.placementStatus === 'In Process'
                            ? 'border-purple-200 bg-purple-50 text-purple-800'
                            : 'border-blue-200 bg-blue-50 text-blue-800'
                      }`}
                    >
                      {s.placementStatus === 'Placed'
                        ? tp('statusPlaced')
                        : s.placementStatus === 'In Process'
                          ? tp('statusInProcess')
                          : tp('statusAvailable')}
                    </span>
                    <span className="font-mono text-[11px] text-gray-muted">
                      {s.state === 'invited' ? tp('statusInvited') : tp('statusActive')}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* WAL-05 & Section 10.1: Campus Sponsorship & Tier Billing */}
      <SponsorshipCard
        institutionId={institution.id}
        institutionName={institution.institutionName}
        enrolledStudentsCount={students.length}
        isSponsorshipActive={institution.isSponsorshipActive}
        sponsorshipTier={institution.sponsorshipTier}
        sponsorshipExpiresAt={institution.sponsorshipExpiresAt}
        totalSponsoredStudents={institution.totalSponsoredStudents}
      />
    </div>
  );
}
