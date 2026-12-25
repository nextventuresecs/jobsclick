'use client';

import React from 'react';
import { useTranslations } from 'next-intl';
import { Button } from '@indian-job-portal/ui';
import { useProfileSave } from '../useProfileSave';

export interface QuickAddStudentFormData {
  quickStudentName: string;
  setQuickStudentName: (val: string) => void;
  quickRollNumber: string;
  setQuickRollNumber: (val: string) => void;
  quickPhone: string;
  setQuickPhone: (val: string) => void;
  quickStream: string;
  setQuickStream: (val: string) => void;
  quickPassingYear: string;
  setQuickPassingYear: (val: string) => void;
}

interface QuickAddStudentFormProps {
  readonly formData: QuickAddStudentFormData;
  readonly onSubmit: (e: React.FormEvent) => Promise<void>;
  readonly onCancel: () => void;
}

const inputClass =
  'min-h-11 w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-xs text-charcoal-dark focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600';

export function QuickAddStudentForm({
  formData: d,
  onSubmit,
  onCancel,
}: QuickAddStudentFormProps) {
  const t = useTranslations('InstitutionWorkspace');
  const tp = useTranslations('institutionPolish');
  const { saving, submit } = useProfileSave(onSubmit);

  return (
    <form
      onSubmit={submit}
      aria-busy={saving}
      className="space-y-4 rounded-xl border border-teal-200 bg-teal-50/50 p-4 sm:p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-xs font-bold uppercase tracking-wider text-teal-800">
          {t('btnAddStudent')}
        </h3>
        <span className="text-[11px] font-medium text-teal-700">{t('inv2BannerTitle')}</span>
      </div>

      <div className="grid grid-cols-1 gap-3 text-xs sm:grid-cols-2 lg:grid-cols-5">
        <div>
          <label htmlFor="quick-student-name" className="mb-1 block font-semibold text-gray-text">
            {t('colStudentName')} *
          </label>
          <input
            id="quick-student-name"
            type="text"
            value={d.quickStudentName}
            onChange={(e) => d.setQuickStudentName(e.target.value)}
            placeholder="e.g. Rahul Sharma"
            className={inputClass}
            required
          />
        </div>

        <div>
          <label htmlFor="quick-student-roll" className="mb-1 block font-semibold text-gray-text">
            {t('colRollNumber')} *
          </label>
          <input
            id="quick-student-roll"
            type="text"
            value={d.quickRollNumber}
            onChange={(e) => d.setQuickRollNumber(e.target.value)}
            placeholder="0801ME221199"
            className={`${inputClass} font-mono`}
            required
          />
        </div>

        <div>
          <label htmlFor="quick-student-phone" className="mb-1 block font-semibold text-gray-text">
            {t('colPhone')} *
          </label>
          <input
            id="quick-student-phone"
            type="tel"
            inputMode="tel"
            autoComplete="tel"
            maxLength={10}
            value={d.quickPhone}
            onChange={(e) => d.setQuickPhone(e.target.value)}
            placeholder="9876543210"
            className={`${inputClass} font-mono`}
            required
          />
        </div>

        <div>
          <label htmlFor="quick-student-stream" className="mb-1 block font-semibold text-gray-text">
            {t('colStream')}
          </label>
          <input
            id="quick-student-stream"
            type="text"
            value={d.quickStream}
            onChange={(e) => d.setQuickStream(e.target.value)}
            placeholder="Mechanical (Diploma)"
            className={inputClass}
          />
        </div>

        <div>
          <label htmlFor="quick-student-year" className="mb-1 block font-semibold text-gray-text">
            {t('colPassingYear')}
          </label>
          <input
            id="quick-student-year"
            type="text"
            inputMode="numeric"
            value={d.quickPassingYear}
            onChange={(e) => d.setQuickPassingYear(e.target.value)}
            placeholder="2026"
            className={`${inputClass} font-mono`}
          />
        </div>
      </div>

      <div className="flex flex-wrap justify-end gap-2 pt-2">
        <button
          type="button"
          disabled={saving}
          onClick={onCancel}
          className="min-h-11 rounded-xl border border-gray-300 bg-white px-4 py-2 text-xs font-semibold text-gray-text hover:bg-gray-surface focus-visible:outline focus-visible:outline-2 focus-visible:outline-charcoal disabled:opacity-50"
        >
          {t('cancel')}
        </button>
        <Button type="submit" disabled={saving} variant="primary" size="sm" className="min-h-11">
          {saving ? tp('savingStudent') : t('saveStudent')}
        </Button>
      </div>
    </form>
  );
}
