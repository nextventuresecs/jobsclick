'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { Button, JobStatusBadge } from '@indian-job-portal/ui';
import type { JobItem } from '../../../data/sampleJobs';
import { MapPin, Eye, PlusCircle } from 'lucide-react';
import { PromoteJobModal } from './PromoteJobModal';
import { createJobSchema, isUuid } from '@indian-job-portal/validation';
import { closeEmployerJob, updateEmployerJob } from './employerApi';

const vacancyDetailsSchema = createJobSchema.pick({ title: true, description: true });

interface EmployerJobListProps {
  readonly jobs: readonly JobItem[];
  readonly onPostNewJob: () => void;
  readonly onReviewApplicants: (jobId?: string) => void;
  readonly onJobChange: (id: string, changes: Partial<JobItem>) => void;
}

export function EmployerJobList({
  jobs,
  onPostNewJob,
  onReviewApplicants,
  onJobChange,
}: EmployerJobListProps) {
  const t = useTranslations('EmployerWorkspace');
  const [action, setAction] = useState<{ id: string; mode: 'edit' | 'close' }>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!action || busy) return;
    const fields = new FormData(event.currentTarget);
    setError('');
    setBusy(true);
    try {
      if (action.mode === 'close') {
        await closeEmployerJob(action.id);
        onJobChange(action.id, { status: 'closed' });
      } else {
        const details = vacancyDetailsSchema.safeParse({
          title: String(fields.get('title') ?? '').trim(),
          description: String(fields.get('description') ?? '').trim(),
        });
        if (!details.success) {
          setError(t('vacancyInvalid'));
          return;
        }
        onJobChange(action.id, await updateEmployerJob(action.id, details.data));
      }
      setAction(undefined);
    } catch {
      setError(t('vacancyUpdateFailed'));
    } finally {
      setBusy(false);
    }
  }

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
            className={`flex justify-between gap-4 rounded-2xl border border-surface-border bg-white p-5 shadow-card transition-shadow duration-150 hover:shadow-card-hover sm:p-6 ${action?.id === job.id ? 'flex-wrap md:items-center' : 'flex-col md:flex-row md:items-center'}`}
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
              {job.slug && <Link
                href={`/jobs/${job.slug}`}
                className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-xl border border-surface-border text-gray-muted transition-colors duration-150 hover:bg-gray-surface hover:text-charcoal-dark focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-orange/40"
                title="View public posting"
                aria-label={`View public posting for ${job.title}`}
              >
                <Eye className="h-4 w-4" aria-hidden="true" />
              </Link>}
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => onReviewApplicants(job.id)}
                className="min-h-11"
              >
                {t('reviewApplicants')} ({job.applicantCount})
              </Button>
              {isUuid(job.id) && job.status !== 'closed' && <>
                <Button type="button" size="sm" variant="outline" disabled={busy}
                  onClick={() => { setError(''); setAction({ id: job.id, mode: 'edit' }); }}>
                  {t('editVacancy')}
                </Button>
                <Button type="button" size="sm" variant="outline" disabled={busy}
                  onClick={() => { setError(''); setAction({ id: job.id, mode: 'close' }); }}>
                  {t('closeVacancy')}
                </Button>
              </>}
              {job.status !== 'closed' && <PromoteJobModal
                jobId={job.id}
                jobTitle={job.title}
                isPromoted={job.isPromoted}
                featuredUntil={job.featuredUntil}
              />}
            </div>
            {action?.id === job.id && (
              <form key={action.mode} onSubmit={submit} className="w-full space-y-3 border-t border-surface-border pt-4">
                {action.mode === 'edit' ? <>
                  <label className="block">{t('labelJobTitle')}
                    <input name="title" required minLength={3} defaultValue={job.title} className="block w-full rounded border p-2" />
                  </label>
                  <label className="block">{t('labelJobDesc')}
                    <textarea name="description" required minLength={10} defaultValue={job.description} className="block w-full rounded border p-2" />
                  </label>
                </> : <p>{t('confirmCloseVacancy')}</p>}
                {error && <p role="alert" className="text-red-700">{error}</p>}
                <div className="flex gap-2">
                  <Button type="submit" size="sm" variant="primary" disabled={busy}>
                    {t(action.mode === 'edit' ? 'saveVacancy' : 'closeVacancy')}
                  </Button>
                  <Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => setAction(undefined)}>{t('cancel')}</Button>
                </div>
              </form>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
