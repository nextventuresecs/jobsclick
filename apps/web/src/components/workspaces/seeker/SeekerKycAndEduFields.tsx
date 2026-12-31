'use client';

import React, { useId } from 'react';
import { useTranslations } from 'next-intl';
import type { SeekerFormData } from './seekerFormTypes';
import { InlineFieldError } from './InlineFieldError';

interface SeekerKycAndEduFieldsProps {
  section?: 'education' | 'privacy';
  formData: SeekerFormData;
  updateField: <K extends keyof SeekerFormData>(key: K, value: SeekerFormData[K]) => void;
  errors?: Record<string, string>;
}

export function SeekerKycAndEduFields({ formData, updateField, section, errors }: SeekerKycAndEduFieldsProps) {
  const t = useTranslations('SeekerWorkspace');
  const id = useId();
  const inputClass =
    'min-h-11 min-w-0 w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 transition-colors placeholder:text-slate-400 hover:border-slate-300 focus:border-[#C2410C] focus:outline-none focus:ring-2 focus:ring-[#C2410C]/20';
  const errorBorderClass = 'border-red-400 focus:border-red-500 focus:ring-red-500/20';
  const labelClass = 'mb-1.5 block text-xs font-semibold text-slate-700';

  const dpdpErrorId = `${id}-dpdp-err`;
  const aadhaarErrorId = `${id}-aadhaar-err`;
  const apaarErrorId = `${id}-apaar-err`;
  const gradYearErrorId = `${id}-gradYear-err`;

  return (
    <>
      {(!section || section === 'privacy') && (
        <div className="space-y-4">
          <h4 className="border-b border-slate-100 pb-2.5 text-sm font-semibold tracking-tight text-slate-900">
            {t('secDpdp')}
          </h4>

          <div className="space-y-2 rounded-xl border border-emerald-200 bg-emerald-50/50 p-4 text-xs text-emerald-950">
            <div className="flex items-start gap-3">
              <input
                type="checkbox"
                id="dpdp-consent-checkbox"
                required={Boolean(formData.formAadhaarLastFour || formData.formApaarId)}
                checked={formData.formDpdpConsent}
                onChange={(e) => updateField('formDpdpConsent', e.target.checked)}
                aria-invalid={Boolean(errors?.dpdpConsentGiven)}
                aria-describedby={errors?.dpdpConsentGiven ? dpdpErrorId : undefined}
                className="mt-0.5 h-5 w-5 shrink-0 cursor-pointer rounded border-emerald-300 text-[#C2410C] focus:ring-[#C2410C]"
              />
              <label htmlFor="dpdp-consent-checkbox" className="cursor-pointer font-medium leading-relaxed">
                {t('labelDpdpCheckbox')}
              </label>
            </div>
            <InlineFieldError id={dpdpErrorId} message={errors?.dpdpConsentGiven} />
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
                aria-invalid={Boolean(errors?.aadhaarLastFour)}
                aria-describedby={errors?.aadhaarLastFour ? aadhaarErrorId : undefined}
                className={`${inputClass} font-mono tracking-widest ${errors?.aadhaarLastFour ? errorBorderClass : ''}`}
              />
              <InlineFieldError id={aadhaarErrorId} message={errors?.aadhaarLastFour} />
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
                aria-invalid={Boolean(errors?.apaarId)}
                aria-describedby={errors?.apaarId ? apaarErrorId : undefined}
                className={`${inputClass} font-mono ${errors?.apaarId ? errorBorderClass : ''}`}
              />
              <InlineFieldError id={apaarErrorId} message={errors?.apaarId} />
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
                aria-invalid={Boolean(errors?.graduationYear)}
                aria-describedby={errors?.graduationYear ? gradYearErrorId : undefined}
                className={`${inputClass} font-mono tabular-nums ${errors?.graduationYear ? errorBorderClass : ''}`}
              />
              <InlineFieldError id={gradYearErrorId} message={errors?.graduationYear} />
            </div>
          </div>
        </div>
      )}
    </>
  );
}
