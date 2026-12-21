'use client';

import React, { useEffect, useRef, useState } from 'react';
import { useTranslations } from 'next-intl';
import { Button } from '@indian-job-portal/ui';
import { ArrowLeft, ArrowRight, Save, Download } from 'lucide-react';
import type { SeekerFormData } from './seekerFormTypes';
import { SeekerDemographicsFields } from './SeekerDemographicsFields';
import { SeekerKycAndEduFields } from './SeekerKycAndEduFields';
import { SeekerSkillsAndPrefsFields } from './SeekerSkillsAndPrefsFields';

interface SeekerProfileFormProps {
  formData: SeekerFormData;
  updateField: <K extends keyof SeekerFormData>(key: K, value: SeekerFormData[K]) => void;
  onSubmit: (e: React.FormEvent) => void;
  onCancel: () => void;
  onDownloadPdf?: () => void;
  isDownloadingPdf?: boolean;
  initialStep?: 0 | 1 | 2;
}

export function hasSeekerFormChanges(
  initial: SeekerFormData,
  current: SeekerFormData,
): boolean {
  return (Object.keys(initial) as Array<keyof SeekerFormData>).some(
    (key) => initial[key] !== current[key],
  );
}

export function SeekerProfileForm({
  formData,
  updateField,
  onSubmit,
  onCancel,
  onDownloadPdf,
  isDownloadingPdf,
  initialStep = 0,
}: SeekerProfileFormProps) {
  const t = useTranslations('SeekerWorkspace');
  const [step, setStep] = useState<number>(initialStep);
  const [confirmingDiscard, setConfirmingDiscard] = useState(false);
  const initialFormDataRef = useRef<SeekerFormData | null>(null);
  if (initialFormDataRef.current === null) {
    initialFormDataRef.current = { ...formData };
  }
  const isDirty = hasSeekerFormChanges(initialFormDataRef.current, formData);
  const stepHeading = useRef<HTMLHeadingElement>(null);
  const focusStep = useRef(false);
  const lastStep = 2;

  useEffect(() => {
    if (focusStep.current) stepHeading.current?.focus();
  }, [step]);

  function goToStep(nextStep: number) {
    focusStep.current = true;
    setStep(nextStep);
  }

  function submitStep(event: React.FormEvent<HTMLFormElement>) {
    if (step === lastStep) {
      onSubmit(event);
      return;
    }
    event.preventDefault();
    goToStep(step + 1);
  }

  return (
    <form onSubmit={submitStep} className="space-y-6 rounded-xl border border-gray-light bg-white p-4 sm:p-8">
      <div className="space-y-3 border-b border-gray-light pb-4">
        <h2 className="text-xl font-bold text-charcoal">{t('formEditHeading')}</h2>
        <p className="text-sm text-gray-text">{t('formEditSubheading')}</p>
        <p className="text-xs font-semibold text-gray-600">{t('profileStep', { step: step + 1, total: lastStep + 1 })}</p>
        <div role="tablist" aria-label={t('formEditHeading')} className="flex flex-wrap gap-2 pt-1">
          {(
            [
              { idx: 0, label: t('profileStepDetails') },
              { idx: 1, label: t('profileStepEducation') },
              { idx: 2, label: t('profileStepPreferences') },
            ] as const
          ).map((item) => {
            const active = step === item.idx;
            return (
              <button
                key={item.idx}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => goToStep(item.idx)}
                className={`inline-flex min-h-9 items-center rounded-full px-3.5 text-xs font-semibold transition-colors cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-charcoal ${
                  active
                    ? 'bg-[#111827] text-white'
                    : 'border border-gray-200 bg-white text-gray-700 hover:border-gray-300'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </div>
      </div>

      <div className="space-y-4">
        <h3 ref={stepHeading} tabIndex={-1} className="rounded text-lg font-bold outline-offset-4">
          {t(step === 0 ? 'profileStepDetails' : step === 1 ? 'profileStepEducation' : 'profileStepPreferences')}
        </h3>
        {step === 0 && <SeekerDemographicsFields formData={formData} updateField={updateField} />}
        {step === 1 && <SeekerKycAndEduFields formData={formData} updateField={updateField} />}
        {step === 2 && <SeekerSkillsAndPrefsFields formData={formData} updateField={updateField} />}
      </div>

      {confirmingDiscard && (
        <div
          role="alertdialog"
          aria-labelledby="seeker-discard-title"
          aria-describedby="seeker-discard-desc"
          className="space-y-3 rounded-xl border border-amber-300 bg-amber-50 p-4"
        >
          <div>
            <h4 id="seeker-discard-title" className="text-base font-bold text-charcoal">
              {t('discardChangesTitle')}
            </h4>
            <p id="seeker-discard-desc" className="mt-1 text-base text-gray-text">
              {t('discardChangesDesc')}
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <Button
              type="button"
              variant="outline"
              onClick={() => setConfirmingDiscard(false)}
            >
              {t('keepEditing')}
            </Button>
            <Button
              type="button"
              variant="primary"
              onClick={onCancel}
            >
              {t('discardChangesConfirm')}
            </Button>
          </div>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-3 border-t border-gray-light pt-4">
        {onDownloadPdf && (
          <Button
            type="button"
            variant="ghost"
            size="md"
            isLoading={isDownloadingPdf}
            onClick={onDownloadPdf}
          >
            <Download aria-hidden="true" className="h-5 w-5" />
            {t('downloadPdf')}
          </Button>
        )}
        <Button
          type="button"
          variant="ghost"
          onClick={() => {
            if (isDirty) {
              setConfirmingDiscard(true);
            } else {
              onCancel();
            }
          }}
        >
          {t('cancel')}
        </Button>
        {step > 0 && (
          <Button type="button" variant="outline" onClick={() => goToStep(step - 1)}>
            <ArrowLeft aria-hidden="true" className="h-5 w-5" />{t('profileBack')}
          </Button>
        )}
        <Button type="submit" className="ml-auto">
          {step === lastStep
            ? <><Save aria-hidden="true" className="h-5 w-5" />{t('saveProfile')}</>
            : <>{t('profileNext')}<ArrowRight aria-hidden="true" className="h-5 w-5" /></>}
        </Button>
      </div>
    </form>
  );
}
