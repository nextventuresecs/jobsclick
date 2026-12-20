'use client';

import React from 'react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { StatusBadge } from '@indian-job-portal/ui';
import type { ApplicationData } from '../../../data/sampleWorkspaces';
import { Building2, Calendar, ShieldCheck, Briefcase, ArrowRight } from 'lucide-react';

interface SeekerApplicationsListProps {
  readonly myApplications: readonly ApplicationData[];
}

export function SeekerApplicationsList({ myApplications }: SeekerApplicationsListProps) {
  const t = useTranslations('SeekerWorkspace');

  return (
    <div className="space-y-5 rounded-2xl border border-surface-border bg-white p-5 shadow-card sm:p-6">
      <div>
        <h2 className="text-base font-bold text-charcoal-dark">{t('applicationsHeading')}</h2>
        <p className="mt-0.5 text-xs text-gray-muted">
          {t('applicationsSubheading')}
        </p>
      </div>

      {myApplications.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-gray-light bg-gray-surface px-4 py-12 text-center">
          <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-brand-orange-light text-brand-orange">
            <Briefcase className="h-6 w-6" aria-hidden="true" />
          </div>
          <p className="text-sm font-semibold text-charcoal">{t('noRecentApplications')}</p>
          <Link
            href="/jobs"
            className="mt-3 inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-brand-orange px-4 py-2 text-xs font-bold text-white transition-colors duration-150 hover:bg-brand-orange-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-orange/40"
          >
            <span>{t('browseAllJobs')}</span>
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        </div>
      ) : (
        <div className="space-y-3.5">
          {myApplications.map((app) => (
            <div
              key={app.id}
              className="space-y-3 rounded-xl border border-gray-light bg-gray-surface/70 p-4 transition-colors duration-150 hover:bg-white sm:p-5"
            >
              <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                <div>
                  <h3 className="text-base font-bold text-charcoal-dark">{app.jobTitle || t('jobUnavailable')}</h3>
                  <p className="mt-1 flex flex-wrap items-center gap-2 text-xs text-gray-text">
                    <Building2 className="h-3.5 w-3.5 text-gray-muted" aria-hidden="true" />
                    <span className="font-semibold">{app.companyName || t('notProvided')}</span>
                    <span aria-hidden="true">•</span>
                    <span className="text-gray-muted">{t('appliedOn')} {app.appliedDate}</span>
                  </p>
                </div>
                <StatusBadge status={app.status} />
              </div>

              {app.notes && (
                <div className="rounded-lg border border-orange-200 bg-brand-orange-subtle p-3 text-xs text-orange-950">
                  <span className="font-semibold">{t('recruiterNote')}</span> {app.notes}
                </div>
              )}

              {app.interviewDate && (
                <div className="flex items-center gap-2 rounded-lg border border-blue-200 bg-blue-50 p-3 text-xs text-blue-950">
                  <Calendar className="h-4 w-4 shrink-0 text-blue-600" aria-hidden="true" />
                  <span>
                    <strong className="font-semibold">{t('interviewScheduled')}</strong> {app.interviewDate}
                  </span>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-gray-light pt-2.5 text-xs text-gray-muted">
                <span className="font-mono">{t('candidateRef')} {app.candidateId}</span>
                <span className="inline-flex items-center gap-1 rounded border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 font-semibold text-emerald-800">
                  <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                  <span>{t('hardInvariant1Notice')}</span>
                </span>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
