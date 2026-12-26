'use client';

import React from 'react';
import Link from 'next/link';
import { useLocale, useTranslations } from 'next-intl';
import { StatusBadge } from '@indian-job-portal/ui';
import type { ApplicationData } from '../../../data/sampleWorkspaces';
import {
  ArrowRight,
  Briefcase,
  Building2,
  Calendar,
  CheckCircle2,
  ShieldCheck,
} from 'lucide-react';

interface SeekerApplicationsListProps {
  readonly onMessage?: (id:string)=>void;
  readonly myApplications: readonly ApplicationData[];
}

import { isInterviewApplication } from './seekerWorkspaceHelpers';

const STEP_INDEX_BY_STATUS: Partial<Record<ApplicationData['status'], number>> = {
  applied: 0,
  under_review: 1,
  shortlisted: 2,
  interview_scheduled: 2,
  selected: 3,
  hired: 3,
};

function getStepIndex(status: ApplicationData['status']): number {
  return STEP_INDEX_BY_STATUS[status] ?? -1;
}

export function SeekerApplicationsList({ myApplications, onMessage }: SeekerApplicationsListProps) {
  const t = useTranslations('SeekerWorkspace');
  const inboxT=useTranslations('workspaceInbox');
  const locale = useLocale();
  const jobsPath = locale === 'hi' ? '/hi/jobs' : '/jobs';

  const steps = [
    { key: 'applied' as const, label: t('statusStepApplied') },
    { key: 'under_review' as const, label: t('statusStepReview') },
    { key: 'shortlisted' as const, label: t('statusStepShortlisted') },
    { key: 'hired' as const, label: t('statusStepHired') },
  ];

  if (myApplications.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-gray-300 bg-white px-4 py-12 text-center">
        <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-orange-50 text-[#C2410C]">
          <Briefcase className="h-6 w-6" aria-hidden="true" />
        </div>
        <p className="text-sm font-semibold text-charcoal">{t('noRecentApplications')}</p>
        <Link
          href={jobsPath}
          className="mt-3 inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-[#C2410C] px-4 py-2 text-xs font-bold text-white transition-colors hover:bg-[#9A3412]"
        >
          <span>{t('browseAllJobs')}</span>
          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {myApplications.map((app) => {
        const currentIdx = getStepIndex(app.status);
        const showStepper = currentIdx >= 0;
        const jobHref = app.jobId ? `${jobsPath}/${encodeURIComponent(app.jobId)}` : '';

        return (
          <article
            key={app.id}
            className="rounded-2xl border border-gray-200 bg-white p-4 transition-all hover:border-gray-300 sm:p-5"
          >
            {/* Header */}
            <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
              <div className="min-w-0">
                <h3 className="text-base font-bold text-[#111827] sm:text-[17px]">
                  {app.jobTitle || t('jobUnavailable')}
                </h3>
                <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-gray-600">
                  <span className="inline-flex items-center gap-1.5 font-medium">
                    <Building2 className="h-4 w-4 shrink-0 text-gray-400" aria-hidden="true" />
                    <span>{app.companyName || t('notProvided')}</span>
                  </span>
                  {app.appliedDate && (
                    <>
                      <span>•</span>
                      <span>
                        {t('appliedOn')} {app.appliedDate}
                      </span>
                    </>
                  )}
                </p>
              </div>
              <div className="shrink-0">
                <StatusBadge status={app.status} />
              </div>
            </div>

            {/* Honest Status Progress Stepper (derived strictly from real status) */}
            {showStepper && (
              <ol
                aria-label={t('applicationsHeading')}
                className="mt-4 grid grid-cols-4 gap-1.5 border-t border-gray-100 pt-4"
              >
                {steps.map((step, idx) => {
                  const completed = idx <= currentIdx;
                  const isCurrent = idx === currentIdx;
                  return (
                    <li key={step.key} className="min-w-0">
                      <div
                        className={`h-1.5 w-full rounded-full ${
                          completed ? 'bg-[#C2410C]' : 'bg-gray-200'
                        }`}
                      />
                      <span
                        className={`mt-1.5 flex items-center gap-1 text-[11px] leading-tight sm:text-xs ${
                          isCurrent
                            ? 'font-bold text-[#111827]'
                            : completed
                              ? 'font-medium text-gray-700'
                              : 'text-gray-400'
                        }`}
                      >
                        {completed && (
                          <CheckCircle2
                            className="hidden h-3.5 w-3.5 shrink-0 text-[#C2410C] sm:inline"
                            aria-hidden="true"
                          />
                        )}
                        <span className="truncate">{step.label}</span>
                      </span>
                    </li>
                  );
                })}
              </ol>
            )}

            {/* Honest outcome notices for terminal statuses */}
            {app.status === 'selected' && (
              <div className="mt-4 flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-sm text-emerald-950">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" aria-hidden="true" />
                <span>{t('statusSelectedNotice')}</span>
              </div>
            )}

            {app.status === 'rejected' && (
              <div className="mt-4 rounded-xl border border-gray-200 bg-gray-50 px-3.5 py-2.5 text-sm text-gray-700">
                <span>{t('statusRejectedNotice')}</span>
              </div>
            )}

            {/* Recruiter Notes (only if returned by API) */}
            {app.notes && (
              <div className="mt-4 rounded-xl border border-orange-200 bg-orange-50 px-3.5 py-2.5 text-sm text-orange-950">
                <span className="font-semibold">{t('recruiterNote')}</span> {app.notes}
              </div>
            )}

            {/* Interview Schedule (status or date returned by API) */}
            {isInterviewApplication(app) && (
              <div className="mt-3 flex items-center gap-2 rounded-xl border border-blue-200 bg-blue-50 px-3.5 py-2.5 text-sm text-blue-950">
                <Calendar className="h-4 w-4 shrink-0 text-blue-600" aria-hidden="true" />
                <span>
                  {app.interviewDate ? (
                    <>
                      <strong className="font-semibold">{t('interviewScheduled')}</strong>{' '}
                      {app.interviewDate}
                    </>
                  ) : (
                    t('interviewDatePending')
                  )}
                </span>
              </div>
            )}

            {/* Footer */}
            <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-gray-100 pt-3 text-xs text-gray-500">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono">{t('candidateRef')} {app.candidateId}</span>
                <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 font-semibold text-emerald-800">
                  <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                  <span>{t('hardInvariant1Notice')}</span>
                </span>
              </div>

              {onMessage && <button type="button" className="min-h-11 font-semibold text-[#C2410C]" onClick={()=>onMessage(app.id)}>{inboxT('open')}</button>}
              {jobHref && (
                <Link
                  href={jobHref}
                  className="inline-flex min-h-9 items-center gap-1 font-semibold text-[#C2410C] hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-charcoal"
                >
                  <span>{t('viewJobLink')}</span>
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              )}
            </div>
          </article>
        );
      })}
    </div>
  );
}
