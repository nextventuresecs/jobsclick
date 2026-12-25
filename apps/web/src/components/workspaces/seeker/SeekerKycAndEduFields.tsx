'use client';

import React, { useId } from 'react';
import { useTranslations } from 'next-intl';
import type { SeekerFormData } from './seekerFormTypes';

interface SeekerKycAndEduFieldsProps {
  section?: 'education' | 'privacy';
  formData: SeekerFormData;
  updateField: <K extends keyof SeekerFormData>(key: K, value: SeekerFormData[K]) => void;
}

export function SeekerKycAndEduFields({ formData, updateField, section }: SeekerKycAndEduFieldsProps) {
  const t = useTranslations('SeekerWorkspace');
  const id = useId();
  const inputClass =
    'min-h-11 min-w-0 w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 shadow-xs transition-all placeholder:text-slate-400 hover:border-slate-300 focus:border-[#C2410C] focus:outline-none focus:ring-2 focus:ring-[#C2410C]/20';
  const labelClass = 'mb-1.5 block text-xs font-semibold text-slate-700';

  return (
    <>
      {(!section || section === 'privacy') && (
        <div className="space-y-4">
          <h4 className="border-b border-slate-100 pb-2.5 text-sm font-semibold tracking-tight text-slate-900">
            {t('secDpdp')}
          </h4>

          <div className="space-y-2 rounded-2xl border border-emerald-200/80 bg-emerald-50/50 p-4 text-xs text-emerald-950">
            <div className="flex items-start gap-3">
              <input
                type="checkbox"
                id="dpdp-consent-checkbox"
                required={Boolean(formData.formAadhaarLastFour || formData.formApaarId)}
                checked={formData.formDpdpConsent}
                onChange={(e) => updateField('formDpdpConsent', e.target.checked)}
                className="mt-0.5 h-5 w-5 shrink-0 cursor-pointer rounded border-emerald-300 text-[#C2410C] focus:ring-[#C2410C]"
              />
              <label htmlFor="dpdp-consent-checkbox" className="cursor-pointer font-medium leading-relaxed">
                {t('labelDpdpCheckbox')}
              </label>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor={`${id}-formAadhaarLastFour`} className={labelClass}>
                {t('labelAadhaarInput')}
              </label>
              <input
                id={`${id}-formAadhaarLastFour`}
                inputMode="numeric"
                type="text"
                maxLength={4}
                pattern="[0-9]{4}"
                value={formData.formAadhaarLastFour}
                onChange={(e) => updateField('formAadhaarLastFour', e.target.value.replace(/\D/g, ''))}
                className={`${inputClass} font-mono tracking-widest`}
              />
              <p className="mt-1.5 text-[11px] text-slate-500">
                {t('labelAadhaarHelp')}
              </p>
            </div>

            <div>
              <label htmlFor={`${id}-formApaarId`} className={labelClass}>
                {t('labelApaarInput')}
              </label>
              <input
                id={`${id}-formApaarId`}
                type="text"
                value={formData.formApaarId}
                onChange={(e) => updateField('formApaarId', e.target.value)}
                className={`${inputClass} font-mono`}
              />
            </div>
          </div>
        </div>
      )}

      {(!section || section === 'education') && (
        <div className="space-y-4">
          <h4 className="border-b border-slate-100 pb-2.5 text-sm font-semibold tracking-tight text-slate-900">
            {t('secEducation')}
          </h4>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label htmlFor={`${id}-formQualification`} className={labelClass}>
                {t('labelHighestQual')}
              </label>
              <input
                id={`${id}-formQualification`}
                type="text"
                value={formData.formQualification}
                onChange={(e) => updateField('formQualification', e.target.value)}
                className={inputClass}
              />
            </div>

            <div>
              <label htmlFor={`${id}-formInstitution`} className={labelClass}>
                {t('labelTrainingInstitute')}
              </label>
              <input
                id={`${id}-formInstitution`}
                type="text"
                value={formData.formInstitution}
                onChange={(e) => updateField('formInstitution', e.target.value)}
                className={inputClass}
              />
            </div>

            <div>
              <label htmlFor={`${id}-formGraduationYear`} className={labelClass}>
                {t('labelPassingYear')}
              </label>
              <input
                id={`${id}-formGraduationYear`}
                inputMode="numeric"
                type="text"
                value={formData.formGraduationYear}
                onChange={(e) => updateField('formGraduationYear', e.target.value)}
                className={`${inputClass} font-mono tabular-nums`}
              />
            </div>
          </div>
        </div>
      )}
    </>
  );
}
