'use client';

import { industryCategoryValues } from '@indian-job-portal/validation';
import React, { useId } from 'react';
import { useTranslations } from 'next-intl';
import type { SeekerFormData } from './seekerFormTypes';

interface SeekerSkillsAndPrefsFieldsProps {
  preferencesOnly?: boolean;
  formData: SeekerFormData;
  updateField: <K extends keyof SeekerFormData>(key: K, value: SeekerFormData[K]) => void;
}

export function SeekerSkillsAndPrefsFields({ formData, updateField, preferencesOnly }: SeekerSkillsAndPrefsFieldsProps) {
  const t = useTranslations('SeekerWorkspace');
  const categoryT = useTranslations('Categories');
  const categories = formData.formCategories ?? [];
  const id = useId();

  const inputClass =
    'min-h-11 min-w-0 w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 shadow-xs transition-all placeholder:text-slate-400 hover:border-slate-300 focus:border-[#C2410C] focus:outline-none focus:ring-2 focus:ring-[#C2410C]/20';
  const labelClass = 'mb-1.5 block text-xs font-semibold text-slate-700';

  return (
    <div className="space-y-7">
      <fieldset className="space-y-3">
        <legend className="w-full border-b border-slate-100 pb-2.5 text-sm font-semibold tracking-tight text-slate-900">
          {t('preferredSectors')}
        </legend>
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          {industryCategoryValues.map((category) => {
            const checked = categories.includes(category);
            return (
              <label
                key={category}
                className={`flex min-h-12 cursor-pointer items-center gap-3 rounded-xl border px-3.5 py-2.5 text-sm font-medium transition-all duration-150 ${
                  checked
                    ? 'border-[#C2410C]/50 bg-orange-50/70 text-slate-900 shadow-xs'
                    : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50/60'
                }`}
              >
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={(e) =>
                    updateField(
                      'formCategories',
                      e.target.checked
                        ? [...categories, category]
                        : categories.filter((c) => c !== category),
                    )
                  }
                  className="h-4 w-4 shrink-0 rounded border-slate-300 text-[#C2410C] focus:ring-[#C2410C]"
                />
                <span>{categoryT(category)}</span>
              </label>
            );
          })}
        </div>
      </fieldset>

      {!preferencesOnly && (
        <div className="space-y-4">
          <h4 className="border-b border-slate-100 pb-2.5 text-sm font-semibold tracking-tight text-slate-900">
            {t('secSkills')}
          </h4>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label htmlFor={`${id}-formExperienceYears`} className={labelClass}>
                {t('labelExpYears')}
              </label>
              <input
                id={`${id}-formExperienceYears`}
                type="number"
                min="0"
                step="0.5"
                value={formData.formExperienceYears}
                onChange={(e) => updateField('formExperienceYears', Number(e.target.value))}
                className={`${inputClass} font-mono tabular-nums`}
              />
            </div>

            <div>
              <label htmlFor={`${id}-formCurrentRole`} className={labelClass}>
                {t('labelCurrentRole')}
              </label>
              <input
                id={`${id}-formCurrentRole`}
                type="text"
                value={formData.formCurrentRole}
                onChange={(e) => updateField('formCurrentRole', e.target.value)}
                className={inputClass}
              />
            </div>

            <div>
              <label htmlFor={`${id}-formLanguagesInput`} className={labelClass}>
                {t('labelLanguages')}
              </label>
              <input
                id={`${id}-formLanguagesInput`}
                type="text"
                value={formData.formLanguagesInput}
                onChange={(e) => updateField('formLanguagesInput', e.target.value)}
                className={inputClass}
              />
            </div>

            <div className="sm:col-span-3">
              <label htmlFor={`${id}-formSkillsInput`} className={labelClass}>
                {t('labelTradeSkills')}
              </label>
              <input
                id={`${id}-formSkillsInput`}
                type="text"
                placeholder={t('skillsExample')}
                value={formData.formSkillsInput}
                onChange={(e) => updateField('formSkillsInput', e.target.value)}
                className={inputClass}
              />
            </div>

            <div className="sm:col-span-3">
              <label htmlFor={`${id}-formBio`} className={labelClass}>
                {t('secBio')}
              </label>
              <textarea
                id={`${id}-formBio`}
                rows={4}
                maxLength={2000}
                value={formData.formBio}
                onChange={(e) => updateField('formBio', e.target.value)}
                className={inputClass}
              />
              <p className="mt-1 text-right text-[11px] font-medium tabular-nums text-slate-400">
                {formData.formBio.length}/2000
              </p>
            </div>
          </div>
        </div>
      )}

      <div className="space-y-4">
        <h4 className="border-b border-slate-100 pb-2.5 text-sm font-semibold tracking-tight text-slate-900">
          {t('labelRelocate')}
        </h4>
        <div className="grid grid-cols-1 items-end gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor={`${id}-formLocationsInput`} className={labelClass}>
              {t('labelPreferredLocations')}
            </label>
            <input
              id={`${id}-formLocationsInput`}
              type="text"
              value={formData.formLocationsInput}
              onChange={(e) => updateField('formLocationsInput', e.target.value)}
              className={inputClass}
            />
          </div>

          <label
            htmlFor="relocate-checkbox"
            className={`flex min-h-11 cursor-pointer items-center gap-3 rounded-xl border px-3.5 py-2.5 text-sm font-medium transition-all duration-150 ${
              formData.formWillingToRelocate
                ? 'border-[#C2410C]/50 bg-orange-50/70 text-slate-900'
                : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300'
            }`}
          >
            <input
              type="checkbox"
              id="relocate-checkbox"
              checked={formData.formWillingToRelocate}
              onChange={(e) => updateField('formWillingToRelocate', e.target.checked)}
              className="h-4 w-4 shrink-0 cursor-pointer rounded border-slate-300 text-[#C2410C] focus:ring-[#C2410C]"
            />
            <span>{t('labelRelocateCheckbox')}</span>
          </label>
        </div>
      </div>
    </div>
  );
}
