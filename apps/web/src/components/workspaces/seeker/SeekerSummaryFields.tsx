'use client';

import React, { useId } from 'react';
import { useTranslations } from 'next-intl';
import type { SeekerFormData } from './seekerFormTypes';
import { MarkdownEditorField } from './MarkdownEditorField';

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

  const bioValue = formData.formBio ?? '';
  const skillsValue = formData.formSkillsInput ?? '';
  const languagesValue = formData.formLanguagesInput ?? '';

  if (section === 'about') {
    return (
      <MarkdownEditorField
        id={id}
        label={t('secBio')}
        value={bioValue}
        onChange={(next) => updateField('formBio', next)}
        maxLength={5000}
        rows={7}
        placeholder={t('previewNoBioYet')}
      />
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
          value={skillsValue}
          onChange={(event) => updateField('formSkillsInput', event.target.value)}
          className={inputClass}
        />
        {skillsValue.trim() && (
          <div className="flex flex-wrap gap-1.5 pt-1">
            {skillsValue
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
          value={languagesValue}
          onChange={(event) => updateField('formLanguagesInput', event.target.value)}
          className={inputClass}
        />
      </div>
    </div>
  );
}
