'use client';

import React from 'react';
import { useTranslations } from 'next-intl';
import { Button } from '@indian-job-portal/ui';
import { CheckCircle2, AlertCircle, ShieldCheck, Send } from 'lucide-react';
import type { BulkUploadState } from './BulkUploadModal';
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

  return (
    <div className="space-y-6 rounded-2xl border border-surface-border bg-white p-5 shadow-card sm:p-8">
      <div className="border-b border-gray-light pb-4">
        <h2 className="text-base font-bold text-charcoal-dark">{t('bulkImportHeading')}</h2>
        <p className="mt-0.5 text-xs text-gray-muted">{t('bulkImportSubheading')}</p>
      </div>

      {/* Stepper bar */}
      <div className="grid grid-cols-2 gap-2 text-center text-xs font-semibold sm:grid-cols-4">
        {[
          { step: 1, label: t('step1Title') },
          { step: 2, label: t('step2Title') },
          { step: 3, label: t('step3Title') },
          { step: 4, label: t('step4Title') },
        ].map((item) => (
          <div
            key={item.step}
            className={`rounded-xl border px-3 py-2.5 transition-colors duration-150 ${
              s.importStep >= item.step
                ? 'border-teal-300 bg-teal-50 font-bold text-teal-900'
                : 'border-surface-border bg-gray-surface text-gray-muted'
            }`}
          >
            {item.label}
          </div>
        ))}
      </div>

      {/* STEP 1: Select or Upload CSV */}
      {s.importStep === 1 && (
        <>
          <BulkUploadStep1
            uploadState={s}
            onDownloadTemplate={onDownloadTemplate}
            onDirectFileUpload={onDirectFileUpload}
            onParseCsv={onParseCsv}
          />
          <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-950 flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-amber-600 shrink-0" />
            <span><strong>{t('inv2BannerTitle')}:</strong> {t('inv2BannerDesc')}</span>
          </div>
        </>
      )}

      {/* STEP 2: Review */}
      {s.importStep === 2 && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-sm font-bold text-gray-900">{t('step2Title')}</h3>
              <p className="text-xs text-gray-500">{s.parsedRows.length} rows</p>
            </div>
            <div className="flex items-center gap-2">
              <button type="button" onClick={() => s.setImportStep(1)} className="px-3 py-1.5 text-xs font-semibold text-gray-600 hover:text-gray-900 border border-gray-300 rounded-lg">
                {t('cancel')}
              </button>
              <Button type="button" variant="primary" size="sm" onClick={onExecuteImport} disabled={s.isUploading}>
                {t('btnProceedToQueue')} ({s.parsedRows.filter((r) => r.isValid).length} {t('validRows')})
              </Button>
            </div>
          </div>

          <div className="border border-gray-200 rounded-xl overflow-hidden divide-y divide-gray-100 text-xs max-h-80 overflow-y-auto">
            {s.parsedRows.map((r) => (
              <div key={r.rowNumber} className="p-3 flex items-center justify-between gap-3 bg-white">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-gray-900">{r.studentName}</span>
                    <span className="font-mono text-gray-400">Row {r.rowNumber}</span>
                  </div>
                  <p className="text-gray-500 mt-0.5">
                    {r.rollNumber ? `Roll: ${r.rollNumber} • ` : ''}
                    {r.email ? `${r.email} • ` : ''}
                    {r.phone ? `+91 ${r.phone} • ` : ''}
                    {r.stream}
                  </p>
                </div>
                <div>
                  {r.isValid ? (
                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-800 bg-emerald-50 px-2.5 py-0.5 rounded-full border border-emerald-200">
                      <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                      <span>{t('validRows')}</span>
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-red-800 bg-red-50 px-2.5 py-0.5 rounded-full border border-red-200">
                      <AlertCircle className="w-3 h-3 text-red-600" />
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
        <div className="p-6 rounded-2xl bg-teal-50 border border-teal-200 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-teal-900">
              <CheckCircle2 className="w-5 h-5 text-teal-600" />
              <h3 className="text-base font-bold">
                {s.batchStatus === 'completed' ? t('batchSuccessTitle')
                  : s.batchStatus === 'failed' ? t('rosterImportFailure')
                  : s.batchStatus === 'processing' ? t('rosterProcessing')
                  : t('rosterQueued')}
              </h3>
            </div>
          </div>

          {s.batchStatus === 'completed' && <p className="text-xs text-teal-800">{t('batchSuccessDesc')}</p>}
          {s.batchMetrics.totalRows > 0 && <p className="text-xs text-teal-800">{t('rosterRowCounts', {
            total: s.batchMetrics.totalRows,
            valid: s.batchMetrics.validRows,
            invalid: s.batchMetrics.errorRows,
          })}</p>}

          {s.batchStatus === 'completed' && s.batchMetrics.validRows > 0 && (
            <div className="flex flex-wrap gap-2">
              <Button type="button" variant="outline" size="sm" disabled={s.isPreviewingWave || s.isSchedulingWave}
                onClick={() => void s.handlePreviewWave('sms')}>{t('previewSmsWave')}</Button>
              <Button type="button" variant="outline" size="sm" disabled={s.isPreviewingWave || s.isSchedulingWave}
                onClick={() => void s.handlePreviewWave('email')}>{t('previewEmailWave')}</Button>
            </div>
          )}
          {s.invitePreview && <div className="bg-white p-4 rounded-xl border border-teal-200 text-xs space-y-2">
            <h4 className="font-bold text-gray-900">{t(s.invitePreview.channel === 'email' ? 'previewEmailWave' : 'previewSmsWave')}</h4>
            <p>{t('maximumWaveRecipients', { count: s.invitePreview.waveSize })}</p>
            <p>{t('maximumWaveCost', { cost: s.invitePreview.totalCostInr.toFixed(2) })}</p>
          </div>}

          <div className="flex justify-end gap-3 pt-2">
            <Button type="button" variant="primary" size="sm" onClick={onScheduleWave}
              disabled={!s.invitePreview || s.batchStatus !== 'completed' || s.isSchedulingWave} className="inline-flex items-center gap-1.5">
              <Send className="w-4 h-4" />
              <span>{t('btnDispatchWave')}</span>
            </Button>
          </div>
        </div>
      )}

      {/* STEP 4: Success */}
      {s.importStep === 4 && (
        <div className="p-6 rounded-2xl bg-emerald-50 border border-emerald-200 space-y-3 text-center">
          <CheckCircle2 className="w-10 h-10 text-emerald-600 mx-auto" />
          <h3 className="text-base font-bold text-emerald-950">{t('waveScheduleSuccess')}</h3>
          <p className="text-xs text-emerald-800 max-w-md mx-auto">{t('waveSubheading')}</p>
          <div className="flex justify-center gap-2 pt-3">
            <Button type="button" variant="outline" size="sm" onClick={() => s.setImportStep(3)}>
              {t('previewAnotherWave')}
            </Button>
            <Button type="button" variant="outline" size="sm" onClick={onViewStudents}>
              {t('tabStudents')}
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
