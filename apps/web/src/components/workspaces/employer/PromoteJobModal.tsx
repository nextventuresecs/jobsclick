'use client';

import React, { useEffect, useState } from 'react';
import * as Sentry from '@sentry/nextjs';
import { useTranslations } from 'next-intl';
import { useApp } from '../../../context/AppContext';
import { Button } from '@indian-job-portal/ui';
import { Sparkles, CheckCircle, AlertCircle, X, Clock } from 'lucide-react';
import { RechargeModal } from '../../wallet/RechargeModal';

type PromotionDuration = 7 | 14 | 30;
type PromotionCosts = Partial<Record<PromotionDuration, number>>;

interface PromoteJobModalProps {
  readonly jobId: string;
  readonly jobTitle: string;
  readonly isPromoted?: boolean;
  readonly featuredUntil?: string;
  readonly onPromoted?: (jobId: string, durationDays: number) => void;
}

export function PromoteJobModal({
  jobId,
  jobTitle,
  isPromoted = false,
  featuredUntil,
  onPromoted,
}: PromoteJobModalProps) {
  const t = useTranslations('EmployerWorkspace');
  const tPolish = useTranslations('employerPolish');
  const { user } = useApp();
  const [isOpen, setIsOpen] = useState(false);
  const [isRechargeOpen, setIsRechargeOpen] = useState(false);
  const [durationDays, setDurationDays] = useState<PromotionDuration>(7);
  const [status, setStatus] = useState<'idle' | 'loading' | 'success' | 'error'>('idle');
  const [errorMsg, setErrorMsg] = useState('');
  const [isInsufficientCredits, setIsInsufficientCredits] = useState(false);
  const [costs, setCosts] = useState<PromotionCosts>({});
  const [costsState, setCostsState] = useState<'idle' | 'loading' | 'ready' | 'error'>('idle');

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setIsOpen(false);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;
    setCostsState('loading');
    fetch('/api/bff/wallet/costs', { credentials: 'include' })
      .then(async (res) => {
        if (!res.ok) throw new Error('Failed to load costs');
        const data = (await res.json()) as Record<string, unknown>;
        const parsed: PromotionCosts = {};
        for (const days of [7, 14, 30] as const) {
          const val = Number(data[`feature_job_${days}d`]);
          if (Number.isInteger(val) && val > 0) {
            parsed[days] = val;
          }
        }
        if (parsed[7] === undefined || parsed[14] === undefined || parsed[30] === undefined) {
          throw new Error('Incomplete promotion costs');
        }
        if (!cancelled) {
          setCosts(parsed);
          setCostsState('ready');
        }
      })
      .catch(() => {
        if (!cancelled) {
          setCosts({});
          setCostsState('error');
        }
      });
    return () => {
      cancelled = true;
    };
  }, [isOpen]);

  const handlePromote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (status === 'loading') return;
    setStatus('loading');
    setErrorMsg('');
    setIsInsufficientCredits(false);

    try {
      const res = await fetch(`/api/bff/jobs/${encodeURIComponent(jobId)}/promote`, {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ durationDays }),
      });

      if (!res.ok) {
        const errorData = await res.json().catch(() => ({}));
        if (errorData?.code === 'INSUFFICIENT_CREDITS' || errorData?.statusCode === 402 || res.status === 402) {
          setIsInsufficientCredits(true);
          throw new Error(t('insufficientCredits'));
        }
        throw new Error(errorData?.message || errorData?.error || t('vacancyUpdateFailed'));
      }

      setStatus('success');
      onPromoted?.(jobId, durationDays);
      setTimeout(() => {
        setIsOpen(false);
        setStatus('idle');
      }, 1500);
    } catch (err) {
      Sentry.captureException(err);
      const msg = err instanceof Error ? err.message : t('insufficientCredits');
      setErrorMsg(msg);
      setStatus('error');
    }
  };

  return (
    <>
      {isPromoted ? (
        <span
          className="inline-flex min-h-9 items-center gap-1.5 rounded-full border border-amber-300 bg-amber-50 px-2.5 py-1 text-[11px] font-semibold text-amber-800 shadow-2xs"
          title={featuredUntil ? `${t('featuredUntil')}: ${new Date(featuredUntil).toLocaleDateString()}` : undefined}
        >
          <Sparkles className="h-3 w-3 fill-amber-500 text-amber-500" aria-hidden="true" />
          <span>{t('promotedBadge')}</span>
        </span>
      ) : (
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => setIsOpen(true)}
          className="min-h-11 inline-flex items-center gap-1.5 border-amber-200 bg-amber-50 text-xs font-semibold text-amber-800 hover:bg-amber-100"
        >
          <Sparkles className="h-3.5 w-3.5 text-amber-600" aria-hidden="true" />
          <span>{t('btnPromoteJob')}</span>
        </Button>
      )}

      {isOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="promote-job-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) setIsOpen(false);
          }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
        >
          <div className="relative max-h-[90vh] w-full max-w-md space-y-4 overflow-y-auto rounded-2xl border border-surface-border bg-white p-5 shadow-xl sm:p-6">
            <button
              type="button"
              onClick={() => setIsOpen(false)}
              className="absolute right-3 top-3 flex min-h-11 min-w-11 items-center justify-center rounded-xl text-gray-muted transition-colors duration-150 hover:bg-gray-surface hover:text-charcoal-dark focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-orange/40 cursor-pointer"
              aria-label={t('promoteClose')}
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>

            <div className="pr-10">
              <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-full bg-amber-50 text-amber-600">
                <Sparkles className="h-5 w-5" aria-hidden="true" />
              </div>
              <h2 id="promote-job-title" className="text-lg font-bold text-charcoal-dark">
                {t('promoteModalTitle')}
              </h2>
              <p className="mt-1 text-xs leading-relaxed text-gray-muted">{t('promoteModalDesc')}</p>
            </div>

            <div className="rounded-xl border border-surface-border bg-gray-surface p-3 text-xs text-gray-text">
              <span className="block font-semibold text-charcoal-dark">{jobTitle}</span>
              <span className="font-mono text-[11px] text-gray-muted">
                {tPolish('vacancyIdLabel')}: {jobId}
              </span>
            </div>

            {status === 'success' ? (
              <div role="status" className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-xs font-medium text-emerald-800">
                <CheckCircle className="h-4 w-4 shrink-0 text-emerald-600" aria-hidden="true" />
                <span>{t('promoteSuccessToast')}</span>
              </div>
            ) : (
              <form onSubmit={handlePromote} className="space-y-4">
                {status === 'error' && (
                  <div role="alert" className="space-y-2 rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-error">
                    <div className="flex items-center gap-2">
                      <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                      <span>{errorMsg}</span>
                    </div>
                    {isInsufficientCredits && (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => setIsRechargeOpen(true)}
                        className="min-h-10 border-amber-300 bg-amber-50 text-xs font-semibold text-amber-800 hover:bg-amber-100"
                      >
                        {t('promoteRechargeCredits')}
                      </Button>
                    )}
                  </div>
                )}

                <fieldset>
                  <legend className="mb-2 block text-xs font-semibold text-charcoal">
                    {t('promoteDurationLabel')}
                  </legend>
                  {costsState === 'loading' && (
                    <div className="rounded-xl border border-surface-border bg-gray-surface p-3 text-xs text-gray-text">
                      {t('promoteLoadingCosts')}
                    </div>
                  )}
                  {costsState === 'error' && (
                    <div role="alert" className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-error">
                      <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                      <span>{t('promoteCostsError')}</span>
                    </div>
                  )}
                  {costsState === 'ready' && (
                    <div className="space-y-2">
                      {[
                        { days: 7 as const, label: t('promote7Days'), credits: costs[7]! },
                        { days: 14 as const, label: t('promote14Days'), credits: costs[14]! },
                        { days: 30 as const, label: t('promote30Days'), credits: costs[30]! },
                      ].map((pack) => (
                        <label
                          key={pack.days}
                          className={`flex min-h-11 cursor-pointer items-center justify-between gap-3 rounded-xl border p-3 transition-colors ${
                            durationDays === pack.days
                              ? 'border-amber-500 bg-amber-50/40 ring-1 ring-amber-400'
                              : 'border-surface-border hover:bg-gray-surface'
                          }`}
                        >
                          <span className="flex items-center gap-2.5">
                            <input
                              type="radio"
                              name="duration"
                              value={pack.days}
                              checked={durationDays === pack.days}
                              onChange={() => setDurationDays(pack.days)}
                              className="h-4 w-4 accent-amber-600"
                            />
                            <span className="text-xs font-medium text-charcoal-dark">{pack.label}</span>
                          </span>
                          <span className="shrink-0 text-xs font-bold tabular-nums text-amber-800">
                            {t('promoteCreditsUnit', { count: pack.credits })}
                          </span>
                        </label>
                      ))}
                    </div>
                  )}
                </fieldset>

                <div className="space-y-1 rounded-xl border border-amber-200/60 bg-amber-50/50 p-3 text-[11px] text-amber-900">
                  <div className="flex items-center gap-1.5 font-semibold">
                    <Clock className="h-3.5 w-3.5 text-amber-600" aria-hidden="true" />
                    <span>{t('promoteLedgerTitle')}</span>
                  </div>
                  <p className="leading-relaxed">{t('promoteLedgerDesc')}</p>
                </div>

                <div className="flex flex-wrap items-center justify-end gap-2 pt-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setIsOpen(false)}
                    className="min-h-11 text-xs"
                  >
                    {t('promoteCancel')}
                  </Button>
                  <Button
                    type="submit"
                    variant="primary"
                    size="sm"
                    disabled={status === 'loading' || costsState !== 'ready'}
                    className="min-h-11 bg-amber-600 text-xs font-semibold text-white hover:bg-amber-700"
                  >
                    {status === 'loading' ? t('promoteProcessing') : t('btnConfirmPromote')}
                  </Button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      <RechargeModal
        isOpen={isRechargeOpen}
        onClose={() => setIsRechargeOpen(false)}
        user={user ? { id: user.id } : undefined}
      />
    </>
  );
}
