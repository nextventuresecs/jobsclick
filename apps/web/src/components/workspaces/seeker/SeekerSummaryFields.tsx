'use client';

import React, { useId } from 'react';
import { useTranslations } from 'next-intl';
import type { SeekerFormData } from './seekerFormTypes';

interface SeekerSummaryFieldsProps {
  readonly section: 'about' | 'skills';
  readonly formData: SeekerFormData;
  readonly updateField: <K extends keyof SeekerFormData>(key: K, value: SeekerFormData[K]) => void;
}

export function SeekerSummaryFields({ section, formData, updateField }: SeekerSummaryFieldsProps) {
  const t = useTranslations('SeekerWorkspace');
  const id = useId();
  const inputClass =
    'min-h-11 w-full rounded-xl border border-slate-200 bg-white px-3.5 py-3 text-sm leading-relaxed text-slate-900 shadow-xs transition-all placeholder:text-slate-400 hover:border-slate-300 focus:border-[#C2410C] focus:outline-none focus:ring-2 focus:ring-[#C2410C]/20';
  const labelClass = 'block text-xs font-semibold text-slate-700';

  if (section === 'about') {
    return (
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <label htmlFor={id} className={labelClass}>
            {t('secBio')}
          </label>
          <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-semibold tabular-nums text-slate-500">
            {formData.formBio.length}/2000
          </span>
        </div>
        <textarea
          id={id}
          rows={7}
          maxLength={2000}
          value={formData.formBio}
          onChange={(event) => updateField('formBio', event.target.value)}
          placeholder={t('previewNoBioYet')}
          className={inputClass}
        />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="space-y-2">
        <label htmlFor={`${id}-skills`} className={labelClass}>
          {t('labelTradeSkills')}
        </label>
        <textarea
          id={`${id}-skills`}
          rows={3}
          placeholder={t('skillsExample')}
          value={formData.formSkillsInput}
          onChange={(event) => updateField('formSkillsInput', event.target.value)}
          className={inputClass}
        />
        {formData.formSkillsInput.trim() && (
          <div className="flex flex-wrap gap-1.5 pt-1">
            {formData.formSkillsInput
              .split(',')
              .map((item) => item.trim())
              .filter(Boolean)
              .slice(0, 16)
              .map((skill) => (
                <span
                  key={skill}
                  className="rounded-lg border border-orange-200/70 bg-orange-50 px-2.5 py-1 text-xs font-semibold text-[#9A3412]"
                >
                  {skill}
                </span>
              ))}
          </div>
        )}
      </div>

      <div className="space-y-2 border-t border-slate-100 pt-5">
        <label htmlFor={`${id}-languages`} className={labelClass}>
          {t('labelLanguages')}
        </label>
        <input
          id={`${id}-languages`}
          value={formData.formLanguagesInput}
          onChange={(event) => updateField('formLanguagesInput', event.target.value)}
          className={inputClass}
        />
      </div>
    </div>
  );
}
