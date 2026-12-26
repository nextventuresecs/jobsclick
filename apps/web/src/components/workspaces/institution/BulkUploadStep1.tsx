'use client';

import React from 'react';
import { useTranslations } from 'next-intl';
import { Button } from '@indian-job-portal/ui';
import { Download, Upload } from 'lucide-react';
import type { BulkUploadState } from './BulkUploadStep1Types';

interface BulkUploadStep1Props {
  readonly uploadState: BulkUploadState;
  readonly onDownloadTemplate: () => void;
  readonly onDirectFileUpload: (file?: File) => void;
  readonly onParseCsv: () => void;
}

export function BulkUploadStep1({
  uploadState: s,
  onDownloadTemplate,
  onDirectFileUpload,
  onParseCsv,
}: BulkUploadStep1Props) {
  const t = useTranslations('InstitutionWorkspace');
  const tp = useTranslations('institutionPolish');

  return (
    <div className="space-y-5">
      <div className="space-y-4 rounded-2xl border-2 border-dashed border-teal-300 bg-teal-50/30 p-6 text-center sm:p-8">
        <div>
          <h3 className="text-sm font-bold text-charcoal-dark">{t('labelUploadCsvFile')}</h3>
          <p className="mx-auto mt-1 max-w-md text-xs text-gray-muted">
            {t('colStudentName')}, {t('colRollNumber')}, {t('colPhone')}, {t('colStream')}, {t('colPassingYear')}
          </p>
          <p className="mx-auto mt-1 max-w-md text-[11px] text-gray-muted">{tp('uploadHint')}</p>
        </div>
        <div className="flex flex-wrap items-center justify-center gap-3">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onDownloadTemplate}
            className="inline-flex min-h-11 items-center gap-1.5"
          >
            <Download className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{t('btnDownloadTemplate')}</span>
          </Button>

          <div className="relative">
            <input
              type="file"
              accept=".csv,.xlsx"
              disabled={s.isUploading}
              id="csv-file-picker"
              className="peer sr-only"
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = '';
                if (file) {
                  s.setSelectedFile(file);
                  onDirectFileUpload(file);
                }
              }}
            />
            <label
              htmlFor="csv-file-picker"
              className={`inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-lg bg-teal-600 px-4 py-2 text-xs font-semibold text-white shadow-xs motion-safe:transition-colors hover:bg-teal-700 peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-charcoal ${
                s.isUploading ? 'pointer-events-none opacity-60' : ''
              }`}
            >
              <Upload className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{t('btnBulkUploadCsv')}</span>
            </label>
          </div>

          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onParseCsv}
            disabled={!s.rawCsvText.trim() || s.isUploading}
            className="inline-flex min-h-11 items-center gap-1.5"
          >
            <span>{t('btnParseValidate')}</span>
          </Button>
        </div>
      </div>

      <details className="pt-1 text-xs text-gray-muted">
        <summary className="inline-flex min-h-11 cursor-pointer items-center font-semibold text-gray-text hover:text-teal-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-charcoal">
          {t('orPasteCsv')}
        </summary>
        <div className="mt-2 space-y-2">
          <label htmlFor="bulk-raw-csv-textarea" className="block text-xs font-semibold text-gray-text">
            {tp('pasteCsvLabel')}
          </label>
          <textarea
            id="bulk-raw-csv-textarea"
            rows={6}
            value={s.rawCsvText}
            onChange={(e) => s.setRawCsvText(e.target.value)}
            className="w-full rounded-xl border border-gray-300 bg-gray-50 p-3 font-mono text-xs text-charcoal-dark focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600"
          />
        </div>
      </details>
    </div>
  );
}
