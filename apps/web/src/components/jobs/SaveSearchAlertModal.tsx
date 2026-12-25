'use client';

import React, { useState } from 'react';
import * as Sentry from '@sentry/nextjs';
import { useTranslations } from 'next-intl';
import { Button } from '@indian-job-portal/ui';
import { AlertCircle, Bell, CheckCircle2, Loader2, X } from 'lucide-react';
import { useApp } from '../../context/AppContext';

interface SaveSearchAlertModalProps {
  readonly currentKeyword?: string;
  readonly currentCity?: string;
  readonly currentCategory?: string;
}

export function SaveSearchAlertModal({
  currentKeyword = '',
  currentCity = '',
  currentCategory = '',
}: SaveSearchAlertModalProps) {
  const t = useTranslations('JobsPage');
  const { isAuthenticated, openAuthModal } = useApp();
  const [isOpen, setIsOpen] = useState(false);
  const [title, setTitle] = useState(
    currentKeyword || currentCity
      ? `${currentKeyword} ${currentCity ? `in ${currentCity}` : ''}`.trim()
      : 'General Openings Alert',
  );
  const [frequency, setFrequency] = useState<'daily' | 'weekly'>('daily');
  const [status, setStatus] = useState<'idle' | 'loading' | 'success' | 'error'>('idle');
  const [errorMsg, setErrorMsg] = useState('');

  const handleOpen = () => {
    if (!isAuthenticated) {
      openAuthModal('job_seeker');
      return;
    }
    setStatus('idle');
    setErrorMsg('');
    setIsOpen(true);
  };

  const handleClose = () => {
    setStatus('idle');
    setErrorMsg('');
    setIsOpen(false);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAuthenticated) {
      handleClose();
      openAuthModal('job_seeker');
      return;
    }
    if (!title.trim()) {
      setErrorMsg(t('alertTitlePlaceholder'));
      setStatus('error');
      return;
    }

    setStatus('loading');
    setErrorMsg('');

    try {
      const res = await fetch('/api/bff/jobs/alerts', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          title: title.trim(),
          filters: {
            keyword: currentKeyword || undefined,
            city: currentCity || undefined,
            category: currentCategory || undefined,
          },
          frequency,
        }),
      });

      if (res.status === 401) {
        handleClose();
        openAuthModal('job_seeker');
        return;
      }

      if (!res.ok) {
        const errorData = await res.json().catch(() => ({}));
        throw new Error(errorData?.message || 'Failed to save job alert.');
      }

      setStatus('success');
      setTimeout(() => {
        setIsOpen(false);
        setStatus('idle');
        setErrorMsg('');
      }, 1800);
    } catch (err) {
      Sentry.captureException(err);
      const msg = err instanceof Error ? err.message : 'Failed to save search alert.';
      setErrorMsg(msg);
      setStatus('error');
    }
  };

  return (
    <>
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={handleOpen}
        className="inline-flex min-h-11 items-center gap-2 rounded-xl border-surface-border bg-white px-3.5 text-sm font-semibold text-charcoal shadow-xs hover:border-brand-orange/40 hover:text-brand-orange"
      >
        <Bell aria-hidden="true" className="h-4 w-4 shrink-0 text-brand-orange" />
        <span>{t('saveAlert')}</span>
      </Button>

      {isOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="save-alert-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-charcoal-dark/60 p-4 backdrop-blur-sm"
        >
          <div className="relative w-full max-w-md space-y-5 rounded-2xl border border-surface-border bg-white p-6 shadow-xl">
            <button
              type="button"
              onClick={handleClose}
              className="absolute right-3 top-3 inline-flex min-h-11 min-w-11 items-center justify-center rounded-xl text-gray-muted motion-safe:transition-colors hover:bg-gray-soft hover:text-charcoal focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-charcoal"
              aria-label="Close"
            >
              <X aria-hidden="true" className="h-5 w-5" />
            </button>

            <div className="pr-10">
              <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-xl bg-brand-orange-subtle text-brand-orange">
                <Bell aria-hidden="true" className="h-5 w-5" />
              </div>
              <h2 id="save-alert-modal-title" className="text-lg font-bold text-charcoal-dark">
                {t('saveAlertModalTitle')}
              </h2>
              <p className="mt-1 text-sm leading-relaxed text-gray-text">{t('saveAlertModalDesc')}</p>
            </div>

            {status === 'success' ? (
              <div
                role="status"
                className="flex items-center gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm font-medium text-emerald-800"
              >
                <CheckCircle2 aria-hidden="true" className="h-5 w-5 shrink-0 text-emerald-600" />
                <span>{t('alertSavedSuccess')}</span>
              </div>
            ) : (
              <form onSubmit={handleSave} className="space-y-4">
                {status === 'error' && (
                  <div
                    role="alert"
                    className="flex items-center gap-2.5 rounded-xl border border-red-200 bg-red-50 p-3.5 text-sm text-red-700"
                  >
                    <AlertCircle aria-hidden="true" className="h-4 w-4 shrink-0" />
                    <span>{errorMsg || 'Failed to save alert.'}</span>
                  </div>
                )}

                <div>
                  <label htmlFor="alert-title-input" className="mb-1.5 block text-sm font-semibold text-charcoal">
                    {t('alertTitleLabel')}
                  </label>
                  <input
                    id="alert-title-input"
                    type="text"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder={t('alertTitlePlaceholder')}
                    required
                    className="min-h-12 w-full rounded-xl border border-surface-border bg-white px-3.5 text-sm text-charcoal placeholder:text-gray-muted focus-visible:border-brand-orange focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-charcoal"
                  />
                </div>

                <div>
                  <label htmlFor="alert-frequency-select" className="mb-1.5 block text-sm font-semibold text-charcoal">
                    {t('alertFrequencyLabel')}
                  </label>
                  <select
                    id="alert-frequency-select"
                    value={frequency}
                    onChange={(e) => setFrequency(e.target.value as 'daily' | 'weekly')}
                    className="min-h-12 w-full rounded-xl border border-surface-border bg-white px-3.5 text-sm text-charcoal focus-visible:border-brand-orange focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-charcoal"
                  >
                    <option value="daily">{t('frequencyDaily')}</option>
                    <option value="weekly">{t('frequencyWeekly')}</option>
                  </select>
                </div>

                <div className="space-y-1 rounded-xl border border-surface-border bg-surface-muted p-3.5 text-xs text-gray-text">
                  <div className="font-semibold text-charcoal">Captured Filter Criteria</div>
                  <div>Keyword: {currentKeyword || 'All'}</div>
                  <div>Location: {currentCity || 'All India'}</div>
                  {currentCategory && <div>Sector: {currentCategory}</div>}
                </div>

                <div className="flex items-center justify-end gap-2.5 pt-1">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={handleClose}
                    className="min-h-11 rounded-xl px-4 text-sm font-medium"
                  >
                    Cancel
                  </Button>
                  <Button
                    type="submit"
                    variant="primary"
                    size="sm"
                    disabled={status === 'loading'}
                    aria-busy={status === 'loading'}
                    className="min-h-11 rounded-xl px-4 text-sm font-semibold"
                  >
                    {status === 'loading' ? (
                      <>
                        <Loader2 aria-hidden="true" className="h-4 w-4 motion-safe:animate-spin" />
                        <span>Saving...</span>
                      </>
                    ) : (
                      t('btnSaveAlert')
                    )}
                  </Button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </>
  );
}
