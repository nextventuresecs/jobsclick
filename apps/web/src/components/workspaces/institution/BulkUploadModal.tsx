'use client';

import React from 'react';
import { useTranslations } from 'next-intl';
import { Button } from '@indian-job-portal/ui';
import { CheckCircle2, AlertCircle, ShieldCheck, Send, ArrowLeft } from 'lucide-react';
import type { BulkUploadState } from './BulkUploadStep1Types';
import { BulkUploadStep1 } from './BulkUploadStep1';

export type { ParsedRow, BulkUploadState } from './BulkUploadStep1Types';

interface BulkUploadModalProps {
  readonly uploadState: BulkUploadState;
  readonly onDownloadTemplate: () => void;
  readonly onDirectFileUpload: (file?: File) => void;
  readonly onParseCsv: () => void;
  readonly onExecuteImport: () => void;
  readonly onScheduleWave: () => void;
  readonly onViewStudents: () => void;
}

export function BulkUploadModal({
  uploadState: s,
  onDownloadTemplate,
  onDirectFileUpload,
  onParseCsv,
  onExecuteImport,
  onScheduleWave,
  onViewStudents,
}: BulkUploadModalProps) {
  const t = useTranslations('InstitutionWorkspace');
  const tp = useTranslations('institutionPolish');
  const bulk = useTranslations('BulkOnboard');

  const isFailed = s.batchStatus === 'failed';

  return (
    <div className="space-y-6 rounded-2xl border border-surface-border bg-white p-4 shadow-card sm:p-8">
      <div className="border-b border-gray-light pb-4">
        <h2 className="text-base font-bold text-charcoal-dark">{t('bulkImportHeading')}</h2>
        <p className="mt-0.5 text-xs text-gray-muted">{t('bulkImportSubheading')}</p>
      </div>

      {/* Stepper bar */}
      <ol className="grid grid-cols-2 gap-2 text-center text-xs font-semibold sm:grid-cols-4">
        {[
          { step: 1, label: t('step1Title') },
          { step: 2, label: t('step2Title') },
          { step: 3, label: t('step3Title') },
          { step: 4, label: t('step4Title') },
        ].map((item) => (
          <li
            key={item.step}
            aria-current={s.importStep === item.step ? 'step' : undefined}
            className={`rounded-xl border px-3 py-2.5 motion-safe:transition-colors ${
              s.importStep >= item.step
                ? 'border-teal-300 bg-teal-50 font-bold text-teal-900'
                : 'border-surface-border bg-gray-surface text-gray-muted'
            }`}
          >
            {item.label}
          </li>
        ))}
      </ol>

      {/* STEP 1: Select or Upload CSV */}
      {s.importStep === 1 && (
        <>
          <BulkUploadStep1
            uploadState={s}
            onDownloadTemplate={onDownloadTemplate}
            onDirectFileUpload={onDirectFileUpload}
            onParseCsv={onParseCsv}
          />
          <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-950 sm:items-center">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 sm:mt-0" aria-hidden="true" />
            <span>
              <strong>{t('inv2BannerTitle')}:</strong> {t('inv2BannerDesc')}
            </span>
          </div>
        </>
      )}

      {/* STEP 2: Review */}
      {s.importStep === 2 && (
        <div className="space-y-4">
          <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
            <div>
              <h3 className="text-sm font-bold text-charcoal-dark">{t('step2Title')}</h3>
              <p className="text-xs tabular-nums text-gray-muted">{s.parsedRows.length} rows</p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => s.setImportStep(1)}
                className="min-h-11 rounded-lg border border-gray-300 px-3.5 py-2 text-xs font-semibold text-gray-text hover:bg-gray-surface focus-visible:outline focus-visible:outline-2 focus-visible:outline-charcoal"
              >
                {t('cancel')}
              </button>
              <Button
                type="button"
                variant="primary"
                size="sm"
                onClick={onExecuteImport}
                disabled={s.isUploading || s.parsedRows.filter((r) => r.isValid).length === 0}
                className="min-h-11"
              >
                {t('btnProceedToQueue')} ({s.parsedRows.filter((r) => r.isValid).length} {t('validRows')})
              </Button>
            </div>
          </div>

          <div className="max-h-80 divide-y divide-gray-100 overflow-y-auto rounded-xl border border-surface-border text-xs">
            {s.parsedRows.map((r) => (
              <div key={r.rowNumber} className="flex flex-col justify-between gap-2 bg-white p-3 sm:flex-row sm:items-center sm:gap-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-bold text-charcoal-dark">{r.studentName}</span>
                    <span className="font-mono text-gray-muted">Row {r.rowNumber}</span>
                  </div>
                  <p className="mt-0.5 break-words text-gray-muted">
                    {r.rollNumber ? `${tp('rollPrefix')} ${r.rollNumber} • ` : ''}
                    {r.email ? `${r.email} • ` : ''}
                    {r.phone ? `+91 ${r.phone} • ` : ''}
                    {r.stream}
                  </p>
                </div>
                <div className="shrink-0">
                  {r.isValid ? (
                    <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-800">
                      <CheckCircle2 className="h-3 w-3 text-emerald-600" aria-hidden="true" />
                      <span>{t('validRows')}</span>
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 rounded-full border border-red-200 bg-red-50 px-2.5 py-0.5 text-[11px] font-semibold text-red-800">
                      <AlertCircle className="h-3 w-3 text-red-600" aria-hidden="true" />
                      <span>{r.errors.join(', ')}</span>
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* STEP 3: Queued & Cost Preview */}
      {s.importStep === 3 && (
        <div
          role={isFailed ? 'alert' : 'status'}
          aria-live="polite"
          className={`space-y-4 rounded-2xl border p-5 sm:p-6 ${
            isFailed ? 'border-red-200 bg-red-50' : 'border-teal-200 bg-teal-50'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <div className={`flex items-center gap-2 ${isFailed ? 'text-red-900' : 'text-teal-900'}`}>
              {isFailed ? (
                <AlertCircle className="h-5 w-5 shrink-0 text-red-600" aria-hidden="true" />
              ) : (
                <CheckCircle2 className="h-5 w-5 shrink-0 text-teal-600" aria-hidden="true" />
              )}
              <h3 className="text-base font-bold">
                {s.batchStatus === 'completed'
                  ? t('batchSuccessTitle')
                  : s.batchStatus === 'failed'
                  ? t('rosterImportFailure')
                  : s.batchStatus === 'processing'
                  ? t('rosterProcessing')
                  : t('rosterQueued')}
              </h3>
            </div>
          </div>

          {s.batchStatus === 'completed' && (
            <p className="text-xs text-teal-800">{t('batchSuccessDesc')}</p>
          )}
          {s.batchMetrics.totalRows > 0 && (
            <p className={`text-xs tabular-nums ${isFailed ? 'text-red-800' : 'text-teal-800'}`}>
              {t('rosterRowCounts', {
                total: s.batchMetrics.totalRows,
                valid: s.batchMetrics.validRows,
                invalid: s.batchMetrics.errorRows,
              })}
            </p>
          )}
          {s.activeBatchId && s.batchStatus === 'completed' && s.batchMetrics.errorRows > 0 && (
            <a
              href={`/api/bulk/batches/${encodeURIComponent(s.activeBatchId)}/error-report`}
              className="inline-flex min-h-11 items-center text-xs font-semibold text-teal-900 underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-charcoal"
              download
            >
              {bulk('downloadCsv')}
            </a>
          )}

          {s.batchStatus === 'completed' && (
            <div className="space-y-3 rounded-xl border border-teal-200 bg-white p-4 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className="font-bold text-charcoal-dark">{t('waveHeading')}</h4>
                <div className="flex gap-2" role="group" aria-label={t('waveHeading')}>
                  {(['sms', 'email'] as const).map((channel) => {
                    const selected = (s.inviteChannel ?? 'sms') === channel;
                    return (
                      <button
                        key={channel}
                        type="button"
                        aria-pressed={selected}
                        onClick={() => void s.handleSelectInviteChannel?.(channel)}
                        className={`min-h-11 rounded-lg border px-3 text-xs font-semibold ${
                          selected
                            ? 'border-teal-600 bg-teal-50 text-teal-900'
                            : 'border-surface-border bg-white text-gray-muted hover:bg-gray-soft'
                        }`}
                      >
                        {bulk(channel === 'email' ? 'channelEmailOnly' : 'channelSms')}
                      </button>
                    );
                  })}
                </div>
              </div>
              {s.invitePreview && (
                <>
                  <p className="tabular-nums">
                    {t('maximumWaveRecipients', { count: s.invitePreview.waveSize })}
                  </p>
                  <p className="tabular-nums">
                    {t('maximumWaveCost', { cost: s.invitePreview.totalCostInr.toFixed(2) })}
                  </p>
                </>
              )}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => s.setImportStep(1)}
              className="inline-flex min-h-11 items-center gap-1.5"
            >
              <ArrowLeft className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{tp('backToUpload')}</span>
            </Button>

            {!isFailed && (
              <Button
                type="button"
                variant="primary"
                size="sm"
                onClick={onScheduleWave}
                disabled={!s.invitePreview || s.batchStatus !== 'completed' || s.isSchedulingWave}
                className="inline-flex min-h-11 items-center gap-1.5"
              >
                <Send className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{t('btnDispatchWave')}</span>
              </Button>
            )}
          </div>
        </div>
      )}

      {/* STEP 4: Success */}
      {s.importStep === 4 && (
        <div role="status" className="space-y-3 rounded-2xl border border-emerald-200 bg-emerald-50 p-6 text-center">
          <CheckCircle2 className="mx-auto h-10 w-10 text-emerald-600" aria-hidden="true" />
          <h3 className="text-base font-bold text-emerald-950">{t('waveScheduleSuccess')}</h3>
          <p className="mx-auto max-w-md text-xs text-emerald-800">{t('waveSubheading')}</p>
          <div className="pt-3">
            <Button type="button" variant="outline" size="sm" onClick={onViewStudents} className="min-h-11">
              {t('tabStudents')}
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
