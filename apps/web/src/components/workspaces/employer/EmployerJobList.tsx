'use client';

import React from 'react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { Button, JobStatusBadge } from '@indian-job-portal/ui';
import type { JobItem } from '../../../data/sampleJobs';
import { MapPin, Eye, PlusCircle } from 'lucide-react';
import { PromoteJobModal } from './PromoteJobModal';

interface EmployerJobListProps {
  readonly jobs: readonly JobItem[];
  readonly onPostNewJob: () => void;
  readonly onReviewApplicants: (jobId?: string) => void;
}

export function EmployerJobList({
  jobs,
  onPostNewJob,
  onReviewApplicants,
}: EmployerJobListProps) {
  const t = useTranslations('EmployerWorkspace');

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h2 className="text-base font-bold text-gray-900">
          {t('manageJobsHeading')} ({jobs.length})
        </h2>
        <Button
          type="button"
          variant="primary"
          size="sm"
          onClick={onPostNewJob}
          className="inline-flex items-center gap-1.5"
        >
          <PlusCircle className="w-4 h-4" />
          <span>{t('postNewVacancy')}</span>
        </Button>
      </div>

      <div className="grid grid-cols-1 gap-4">
        {jobs.map((job) => (
          <div
            key={job.id}
            className="flex flex-col justify-between gap-4 rounded-2xl border border-surface-border bg-white p-5 shadow-card transition-shadow duration-150 hover:shadow-card-hover md:flex-row md:items-center sm:p-6"
          >
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-base font-bold text-charcoal-dark">{job.title}</h3>
                <JobStatusBadge status={job.status ?? 'active'} />
              </div>
              <div className="flex flex-wrap items-center gap-2 text-xs text-gray-muted">
                <span className="flex items-center gap-1">
                  <MapPin className="h-3.5 w-3.5 text-gray-muted" aria-hidden="true" />
                  {job.location}
                </span>
                <span aria-hidden="true">•</span>
                <span className="font-semibold text-gray-text">
                  ₹{job.salaryMin.toLocaleString('en-IN')} - ₹{job.salaryMax.toLocaleString('en-IN')}{t('perMonth')}
                </span>
                <span aria-hidden="true">•</span>
                <span>{job.openings} {t('openingsCount')}</span>
                <span aria-hidden="true">•</span>
                <span>{t('appliedOn')} {job.postedDate}</span>
              </div>
              <div className="flex flex-wrap gap-1.5 pt-1">
                {job.skills.map((skill, sIdx) => (
                  <span
                    key={sIdx}
                    className="rounded-md bg-gray-soft px-2.5 py-0.5 text-[11px] font-medium text-gray-text"
                  >
                    {skill}
                  </span>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              <Link
                href={`/jobs/${job.slug || job.id}`}
                className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-xl border border-surface-border text-gray-muted transition-colors duration-150 hover:bg-gray-surface hover:text-charcoal-dark focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-orange/40"
                title="View public posting"
                aria-label={`View public posting for ${job.title}`}
              >
                <Eye className="h-4 w-4" aria-hidden="true" />
              </Link>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => onReviewApplicants(job.id)}
                className="min-h-11"
              >
                {t('reviewApplicants')} ({job.applicantCount})
              </Button>
              <PromoteJobModal
                jobId={job.id}
                jobTitle={job.title}
                isPromoted={job.isPromoted}
                featuredUntil={job.featuredUntil}
              />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
