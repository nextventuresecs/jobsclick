'use client';

import React from 'react';
import { useTranslations } from 'next-intl';
import { Button } from '@indian-job-portal/ui';
import { Send, ShieldCheck, Upload } from 'lucide-react';

interface InviteWaveSchedulerProps {
  readonly onOpenBulkImport?: () => void;
}

export function InviteWaveScheduler({ onOpenBulkImport }: InviteWaveSchedulerProps) {
  const t = useTranslations('InstitutionWorkspace');
  const tp = useTranslations('institutionPolish');

  return (
    <section className="space-y-5 rounded-2xl border border-surface-border bg-white p-5 shadow-card sm:p-6">
      <div className="border-b border-gray-100 pb-4">
        <h2 className="text-base font-bold text-charcoal-dark">{t('tabInvitations')}</h2>
        <p className="mt-0.5 text-xs text-gray-muted">{t('waveSubheading')}</p>
      </div>

      <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-gray-light bg-gray-surface px-5 py-10 text-center">
        <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl border border-teal-200 bg-teal-50">
          <Send className="h-5 w-5 text-teal-600" aria-hidden="true" />
        </div>
        <h3 className="text-sm font-bold text-charcoal-dark">{tp('waveEmptyTitle')}</h3>
        <p className="mt-1.5 max-w-md text-xs leading-relaxed text-gray-muted">
          {tp('waveEmptyDesc')}
        </p>

        <ol className="mt-5 grid w-full max-w-2xl grid-cols-1 gap-2.5 text-left text-xs text-gray-text sm:grid-cols-3">
          <li className="rounded-xl border border-surface-border bg-white p-3 font-medium">
            {tp('waveStep1')}
          </li>
          <li className="rounded-xl border border-surface-border bg-white p-3 font-medium">
            {tp('waveStep2')}
          </li>
          <li className="rounded-xl border border-surface-border bg-white p-3 font-medium">
            {tp('waveStep3')}
          </li>
        </ol>

        {onOpenBulkImport && (
          <Button
            type="button"
            variant="primary"
            size="sm"
            onClick={onOpenBulkImport}
            className="mt-5 inline-flex min-h-11 items-center gap-1.5"
          >
            <Upload className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{tp('goToBulkImport')}</span>
          </Button>
        )}
      </div>

      <div className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-950 sm:items-center">
        <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 sm:mt-0" aria-hidden="true" />
        <span>
          <strong>{t('inv2BannerTitle')}:</strong> {t('inv2BannerDesc')}
        </span>
      </div>
    </section>
  );
}
