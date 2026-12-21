'use client';

import React, { useEffect, useRef, useState } from 'react';
import { useTranslations } from 'next-intl';
import { Button } from '@indian-job-portal/ui';
import { useProfileSave } from '../useProfileSave';
import { ArrowLeft, ArrowRight, Save, Download } from 'lucide-react';
import type { SeekerFormData } from './seekerFormTypes';
import { SeekerDemographicsFields } from './SeekerDemographicsFields';
import { SeekerKycAndEduFields } from './SeekerKycAndEduFields';
import { SeekerSkillsAndPrefsFields } from './SeekerSkillsAndPrefsFields';

interface SeekerProfileFormProps {
  formData: SeekerFormData;
  updateField: <K extends keyof SeekerFormData>(key: K, value: SeekerFormData[K]) => void;
  onSubmit: (e: React.FormEvent) => Promise<void>;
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
  const tSave = useTranslations('ProfileForm');
  const { saving, submit } = useProfileSave(onSubmit);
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
      void submit(event);
      return;
    }
    event.preventDefault();
    goToStep(step + 1);
  }

  return (
    <form onSubmit={submitStep} aria-busy={saving} className="space-y-6 rounded-2xl border border-surface-border bg-white p-5 shadow-card sm:p-8">
      <div className="space-y-3 border-b border-surface-border pb-5">
        <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-xl font-bold text-charcoal-dark">{t('formEditHeading')}</h2>
            <p className="mt-0.5 text-sm text-gray-muted">{t('formEditSubheading')}</p>
          </div>
          <span className="inline-flex w-fit items-center rounded-full bg-brand-orange-subtle px-3 py-1 text-xs font-bold text-brand-orange">
            {t('profileStep', { step: step + 1, total: lastStep + 1 })}
          </span>
        </div>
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
        <div className="grid grid-cols-3 gap-2" aria-hidden="true">
          {[0, 1, 2].map((idx) => (
            <div
              key={idx}
              className={`h-1.5 rounded-full transition-colors duration-200 ${
                idx <= step ? 'bg-brand-orange' : 'bg-gray-light'
              }`}
            />
          ))}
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
          disabled={saving}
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
          <Button type="button" variant="outline" disabled={saving} onClick={() => goToStep(step - 1)}>
            <ArrowLeft aria-hidden="true" className="h-5 w-5" />{t('profileBack')}
          </Button>
        )}
        <Button type="submit" disabled={saving} className="ml-auto">
          {step === lastStep
            ? <><Save aria-hidden="true" className="h-5 w-5" />{saving ? tSave('saving') : t('saveProfile')}</>
            : <>{t('profileNext')}<ArrowRight aria-hidden="true" className="h-5 w-5" /></>}
        </Button>
      </div>
    </form>
  );
}
