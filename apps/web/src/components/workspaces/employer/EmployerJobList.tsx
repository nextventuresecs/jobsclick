'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { Button, JobStatusBadge } from '@indian-job-portal/ui';
import type { JobItem } from '../../../data/sampleJobs';
import { MapPin, Eye, PlusCircle, Briefcase, Users, Edit3, XCircle } from 'lucide-react';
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
  const tPolish = useTranslations('employerPolish');
  const [action, setAction] = useState<{ id: string; mode: 'edit' | 'close' }>();
  const [statusView, setStatusView] = useState<'all' | 'active' | 'expired' | 'closed'>('all');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const activeCount = jobs.filter((j) => j.status === 'active').length;
  const expiredCount = jobs.filter((j) => j.status === 'expired').length;
  const closedCount = jobs.filter((j) => j.status === 'closed').length;
  const visibleJobs = jobs.filter((j) => {
    if (statusView === 'active') return j.status === 'active';
    if (statusView === 'expired') return j.status === 'expired';
    if (statusView === 'closed') return j.status === 'closed';
    return true;
  });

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
    <div className="space-y-5">
      <div className="flex flex-col gap-3 rounded-2xl border border-surface-border bg-white p-4 shadow-card sm:flex-row sm:items-center sm:justify-between sm:p-5">
        <div className="space-y-1">
          <h2 className="text-base font-bold text-charcoal-dark">
            {t('manageJobsHeading')} ({jobs.length})
          </h2>
          {jobs.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 pt-1" role="group" aria-label={t('manageJobsHeading')}>
              {(
                [
                  { id: 'all', label: `${tPolish('filterStatusAll')} (${jobs.length})` },
                  { id: 'active', label: `${tPolish('filterStatusActive')} (${activeCount})` },
                  { id: 'expired', label: `${tPolish('filterStatusExpired')} (${expiredCount})` },
                  { id: 'closed', label: `${tPolish('filterStatusClosed')} (${closedCount})` },
                ] as const
              ).map((pill) => (
                <button
                  key={pill.id}
                  type="button"
                  aria-pressed={statusView === pill.id}
                  onClick={() => setStatusView(pill.id)}
                  className={`min-h-9 rounded-full border px-3 py-1 text-xs font-semibold tabular-nums transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-orange/40 cursor-pointer ${
                    statusView === pill.id
                      ? 'border-brand-orange bg-brand-orange-subtle text-brand-orange'
                      : 'border-surface-border bg-gray-surface text-gray-text hover:bg-gray-soft'
                  }`}
                >
                  {pill.label}
                </button>
              ))}
            </div>
          )}
        </div>

        <Button
          type="button"
          variant="primary"
          size="sm"
          onClick={onPostNewJob}
          className="min-h-11 w-full justify-center gap-1.5 sm:w-auto"
        >
          <PlusCircle className="h-4 w-4" aria-hidden="true" />
          <span>{t('postNewVacancy')}</span>
        </Button>
      </div>

      {jobs.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-surface-border bg-white px-6 py-12 text-center shadow-card">
          <Briefcase className="mx-auto h-8 w-8 text-gray-muted" aria-hidden="true" />
          <p className="mt-3 text-sm font-bold text-charcoal-dark">{tPolish('emptyJobsTitle')}</p>
          <p className="mx-auto mt-1 max-w-md text-xs text-gray-muted">{tPolish('emptyJobsDesc')}</p>
          <Button
            type="button"
            variant="primary"
            size="sm"
            onClick={onPostNewJob}
            className="mt-5 min-h-11 gap-1.5"
          >
            <PlusCircle className="h-4 w-4" aria-hidden="true" />
            <span>{t('postNewVacancy')}</span>
          </Button>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4">
          {visibleJobs.map((job) => {
            const hasSalary = job.salaryMin > 0 || job.salaryMax > 0;
            const titleId = `edit-vacancy-title-${job.id}`;
            const descId = `edit-vacancy-desc-${job.id}`;

            return (
              <article
                key={job.id}
                className={`rounded-2xl border border-surface-border bg-white p-4 shadow-card transition-shadow duration-150 hover:shadow-card-hover sm:p-5 ${
                  job.status === 'closed' ? 'opacity-90' : ''
                }`}
              >
                <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
                  <div className="min-w-0 space-y-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-base font-bold text-charcoal-dark">{job.title}</h3>
                      <JobStatusBadge status={job.status ?? 'active'} />
                    </div>
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-gray-muted">
                      {job.location && (
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="h-3.5 w-3.5 shrink-0 text-gray-muted" aria-hidden="true" />
                          <span>{job.location}</span>
                        </span>
                      )}
                      {job.location && <span aria-hidden="true">•</span>}
                      <span className="font-semibold text-gray-text">
                        {hasSalary
                          ? `₹${job.salaryMin.toLocaleString('en-IN')} – ₹${job.salaryMax.toLocaleString('en-IN')}${t('perMonth')}`
                          : tPolish('salaryNotSpecified')}
                      </span>
                      <span aria-hidden="true">•</span>
                      <span className="tabular-nums">{job.openings} {t('openingsCount')}</span>
                      {job.postedDate && (
                        <>
                          <span aria-hidden="true">•</span>
                          <span>{t('appliedOn')} {job.postedDate}</span>
                        </>
                      )}
                    </div>
                    {job.skills.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 pt-0.5">
                        {job.skills.map((skill, sIdx) => (
                          <span
                            key={`${skill}-${sIdx}`}
                            className="rounded-md bg-gray-soft px-2.5 py-0.5 text-[11px] font-medium text-gray-text"
                          >
                            {skill}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0 border-t border-surface-border pt-3 lg:border-t-0 lg:pt-0">
                    {job.slug && (
                      <Link
                        href={`/jobs/${job.slug}`}
                        className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-xl border border-surface-border text-gray-muted transition-colors duration-150 hover:bg-gray-surface hover:text-charcoal-dark focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-orange/40"
                        title={tPolish('viewPublicPosting')}
                        aria-label={tPolish('viewPublicPostingFor', { title: job.title })}
                      >
                        <Eye className="h-4 w-4" aria-hidden="true" />
                      </Link>
                    )}
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => onReviewApplicants(job.id)}
                      className="min-h-11 gap-1.5 tabular-nums"
                    >
                      <Users className="h-3.5 w-3.5 text-gray-muted" aria-hidden="true" />
                      <span>{t('reviewApplicants')} ({job.applicantCount})</span>
                    </Button>
                    {isUuid(job.id) && job.status === 'active' && (
                      <>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={busy}
                          onClick={() => { setError(''); setAction({ id: job.id, mode: 'edit' }); }}
                          className="min-h-11 gap-1.5"
                        >
                          <Edit3 className="h-3.5 w-3.5 text-gray-muted" aria-hidden="true" />
                          <span>{t('editVacancy')}</span>
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={busy}
                          onClick={() => { setError(''); setAction({ id: job.id, mode: 'close' }); }}
                          className="min-h-11 gap-1.5 text-error hover:bg-red-50"
                        >
                          <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>{t('closeVacancy')}</span>
                        </Button>
                      </>
                    )}
                    {job.status === 'active' && (
                      <PromoteJobModal
                        jobId={job.id}
                        jobTitle={job.title}
                        isPromoted={job.isPromoted}
                        featuredUntil={job.featuredUntil}
                        onPromoted={(promotedId, durationDays) => {
                          const featuredUntil = new Date(Date.now() + durationDays * 24 * 60 * 60 * 1000).toISOString();
                          onJobChange(promotedId, { isPromoted: true, featuredUntil });
                        }}
                      />
                    )}
                  </div>
                </div>

                {action?.id === job.id && (
                  <form
                    key={action.mode}
                    onSubmit={submit}
                    className="mt-4 space-y-3 rounded-xl border border-surface-border bg-gray-surface p-4"
                  >
                    {action.mode === 'edit' ? (
                      <>
                        <div>
                          <label htmlFor={titleId} className="mb-1 block text-xs font-semibold text-charcoal">
                            {t('labelJobTitle')}
                          </label>
                          <input
                            id={titleId}
                            name="title"
                            required
                            minLength={3}
                            defaultValue={job.title}
                            className="min-h-11 w-full rounded-xl border border-surface-border bg-white px-3 py-2 text-sm text-charcoal-dark focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-orange"
                          />
                        </div>
                        <div>
                          <label htmlFor={descId} className="mb-1 block text-xs font-semibold text-charcoal">
                            {t('labelJobDesc')}
                          </label>
                          <textarea
                            id={descId}
                            name="description"
                            rows={3}
                            required
                            minLength={10}
                            defaultValue={job.description}
                            className="min-h-11 w-full rounded-xl border border-surface-border bg-white px-3 py-2 text-sm text-charcoal-dark focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-orange"
                          />
                        </div>
                      </>
                    ) : (
                      <p className="text-xs font-medium text-charcoal">{t('confirmCloseVacancy')}</p>
                    )}
                    {error && (
                      <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-error">
                        {error}
                      </p>
                    )}
                    <div className="flex flex-wrap items-center gap-2">
                      <Button
                        type="submit"
                        size="sm"
                        variant={action.mode === 'close' ? 'outline' : 'primary'}
                        disabled={busy}
                        className={`min-h-11 ${action.mode === 'close' ? 'border-red-200 bg-red-50 text-error hover:bg-red-100' : ''}`}
                      >
                        {t(action.mode === 'edit' ? 'saveVacancy' : 'closeVacancy')}
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={busy}
                        onClick={() => setAction(undefined)}
                        className="min-h-11"
                      >
                        {t('cancel')}
                      </Button>
                    </div>
                  </form>
                )}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
