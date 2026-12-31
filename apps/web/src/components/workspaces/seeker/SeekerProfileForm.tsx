'use client';

import React, { useEffect, useRef, useState } from 'react';
import { useTranslations } from 'next-intl';
import { Button } from '@indian-job-portal/ui';
import { jobSeekerProfileSchema } from '@indian-job-portal/validation';
import { useProfileSave } from '../useProfileSave';
import { ArrowLeft, ArrowRight, Check, Save, Download } from 'lucide-react';
import type { SeekerFormData } from './seekerFormTypes';
import { mapZodIssueToErrorKey } from './useSeekerWorkspace';
import { SeekerDemographicsFields } from './SeekerDemographicsFields';
import { SeekerKycAndEduFields } from './SeekerKycAndEduFields';
import { SeekerExperienceAndCertFields } from './SeekerExperienceAndCertFields';
import { SeekerSkillsAndPrefsFields } from './SeekerSkillsAndPrefsFields';

interface SeekerProfileFormProps {
  formData: SeekerFormData;
  updateField: <K extends keyof SeekerFormData>(key: K, value: SeekerFormData[K]) => void;
  onSubmit: (e: React.FormEvent) => Promise<void>;
  onCancel: () => void;
  onDownloadPdf?: () => void;
  isDownloadingPdf?: boolean;
  initialStep?: 0 | 1 | 2;
  fullWidth?: boolean;
  showCancel?: boolean;
}

const STEP_FIELDS: Record<0 | 1 | 2, ReadonlySet<string>> = {
  0: new Set(['fullName', 'photoUrl', 'coverUrl', 'seekerType', 'gender', 'dob', 'city', 'district', 'state', 'stateCode', 'districtId', 'pincode']),
  1: new Set([
    'aadhaarLastFour',
    'apaarId',
    'dpdpConsentGiven',
    'qualification',
    'institution',
    'graduationYear',
    'experienceYears',
    'currentRole',
    'experiences',
    'educations',
    'certifications',
  ]),
  2: new Set(['bio', 'skills', 'languages', 'preferredCategories', 'preferredLocations', 'willingToRelocate']),
};

function fieldToStep(rootField: string): 0 | 1 | 2 {
  if (STEP_FIELDS[0].has(rootField)) return 0;
  if (STEP_FIELDS[1].has(rootField)) return 1;
  return 2;
}

function buildPayloadFromFormData(formData: SeekerFormData) {
  return {
    fullName: formData.formName,
    photoUrl: formData.formPhotoUrl || '',
    coverUrl: formData.formCoverUrl || '',
    seekerType: formData.formSeekerType,
    gender: formData.formGender || undefined,
    dob: formData.formDob,
    city: formData.formCity,
    district: formData.formDistrict,
    state: formData.formState,
    stateCode: formData.formStateCode,
    districtId: formData.formDistrictId,
    pincode: formData.formPincode || undefined,
    qualification: formData.formQualification,
    institution: formData.formInstitution,
    graduationYear: formData.formGraduationYear,
    experienceYears: Number(formData.formExperienceYears),
    currentRole: formData.formCurrentRole,
    experiences: formData.formExperiences,
    educations: formData.formEducations,
    certifications: formData.formCertifications,
    skills: formData.formSkillsInput.split(',').map((s) => s.trim()).filter(Boolean),
    languages: formData.formLanguagesInput.split(',').map((l) => l.trim()).filter(Boolean),
    preferredCategories: formData.formCategories ?? [],
    preferredLocations: formData.formLocationsInput.split(',').map((loc) => loc.trim()).filter(Boolean),
    willingToRelocate: formData.formWillingToRelocate,
    bio: formData.formBio,
    aadhaarLastFour: formData.formAadhaarLastFour || undefined,
    apaarId: formData.formApaarId || undefined,
    dpdpConsentGiven: formData.formDpdpConsent,
  };
}

function deepEqualValue(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (Array.isArray(a) && Array.isArray(b)) {
    if (a.length !== b.length) return false;
    return a.every((item, idx) => deepEqualValue(item, b[idx]));
  }
  if (
    a &&
    b &&
    typeof a === 'object' &&
    typeof b === 'object' &&
    !Array.isArray(a) &&
    !Array.isArray(b)
  ) {
    const aKeys = Object.keys(a);
    const bKeys = Object.keys(b);
    if (aKeys.length !== bKeys.length) return false;
    return aKeys.every((k) =>
      Object.prototype.hasOwnProperty.call(b, k) &&
      deepEqualValue(
        (a as Record<string, unknown>)[k],
        (b as Record<string, unknown>)[k],
      ),
    );
  }
  return false;
}

export function hasSeekerFormChanges(
  initial: SeekerFormData,
  current: SeekerFormData,
): boolean {
  return (Object.keys(initial) as Array<keyof SeekerFormData>).some(
    (key) => !deepEqualValue(initial[key], current[key]),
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
  fullWidth = false,
  showCancel = true,
}: SeekerProfileFormProps) {
  const t = useTranslations('SeekerWorkspace');
  const tSave = useTranslations('ProfileForm');
  const { saving, submit } = useProfileSave(onSubmit);
  const [step, setStep] = useState<number>(initialStep);
  const [confirmingDiscard, setConfirmingDiscard] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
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

  function validateStep(targetStep: 0 | 1 | 2): { valid: boolean; errors: Record<string, string> } {
    const parsed = jobSeekerProfileSchema.safeParse(buildPayloadFromFormData(formData));
    if (parsed.success) return { valid: true, errors: {} };
    const stepErrors: Record<string, string> = {};
    for (const issue of parsed.error.issues) {
      const root = String(issue.path[0] ?? '');
      if (STEP_FIELDS[targetStep].has(root)) {
        const key = String(issue.path[issue.path.length - 1] ?? root);
        if (!stepErrors[key]) {
          stepErrors[key] = t(mapZodIssueToErrorKey(issue.path));
        }
      }
    }
    return { valid: Object.keys(stepErrors).length === 0, errors: stepErrors };
  }

  function goToStep(nextStep: number) {
    if (nextStep > step) {
      const check = validateStep(step as 0 | 1 | 2);
      if (!check.valid) {
        setFieldErrors(check.errors);
        return;
      }
    }
    setFieldErrors({});
    focusStep.current = true;
    setStep(nextStep);
  }

  function submitStep(event: React.FormEvent<HTMLFormElement>) {
    if (step === lastStep) {
      const parsed = jobSeekerProfileSchema.safeParse(buildPayloadFromFormData(formData));
      if (!parsed.success) {
        event.preventDefault();
        const allErrors: Record<string, string> = {};
        let earliestStep: 0 | 1 | 2 = 2;
        for (const issue of parsed.error.issues) {
          const root = String(issue.path[0] ?? '');
          const issueStep = fieldToStep(root);
          if (issueStep < earliestStep) earliestStep = issueStep;
          const key = String(issue.path[issue.path.length - 1] ?? root);
          if (!allErrors[key]) {
            allErrors[key] = t(mapZodIssueToErrorKey(issue.path));
          }
        }
        setFieldErrors(allErrors);
        focusStep.current = true;
        setStep(earliestStep);
        return;
      }
      setFieldErrors({});
      void submit(event);
      return;
    }
    event.preventDefault();
    goToStep(step + 1);
  }

  const steps = [
    { idx: 0, label: t('profileStepDetails') },
    { idx: 1, label: t('profileStepEducation') },
    { idx: 2, label: t('profileStepPreferences') },
  ] as const;

  return (
    <form
      noValidate
      onSubmit={submitStep}
      aria-busy={saving}
      className={`${fullWidth ? 'w-full' : 'mx-auto max-w-3xl'} overflow-hidden rounded-3xl border border-slate-200/80 bg-white shadow-card`}
    >
      {/* Header & Stepper */}
      <div className="space-y-6 border-b border-slate-200 bg-slate-50 px-5 py-6 sm:px-8 sm:py-7">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <h2 className="text-2xl font-bold tracking-tight text-slate-900">
              {t('formEditHeading')}
            </h2>
            <p className="mt-1 text-sm leading-relaxed text-slate-600">{t('formEditSubheading')}</p>
          </div>
          <span className="inline-flex w-fit shrink-0 items-center rounded-full border border-orange-200/80 bg-orange-50 px-3 py-1 text-xs font-semibold tabular-nums text-[#C2410C]">
            {t('profileStep', { step: step + 1, total: lastStep + 1 })}
          </span>
        </div>

        <div
          role="tablist"
          aria-label={t('formEditHeading')}
          className="grid grid-cols-3 gap-3 sm:gap-5"
        >
          {steps.map((item) => {
            const active = step === item.idx;
            const completed = item.idx < step;
            return (
              <button
                key={item.idx}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => goToStep(item.idx)}
                className="group flex flex-col gap-2.5 rounded-xl text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-charcoal cursor-pointer"
              >
                <span
                  aria-hidden="true"
                  className={`h-1.5 w-full rounded-full transition-all duration-200 ${
                    active
                      ? 'bg-[#C2410C]'
                      : completed
                        ? 'bg-emerald-500'
                        : 'bg-slate-200 group-hover:bg-slate-300'
                  }`}
                />
                <span className="flex items-center gap-2">
                  <span
                    className={`grid size-6 shrink-0 place-items-center rounded-full text-xs font-bold tabular-nums transition-colors ${
                      active
                        ? 'bg-[#C2410C] text-white shadow-xs'
                        : completed
                          ? 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200'
                          : 'bg-white text-slate-500 ring-1 ring-slate-200 group-hover:ring-slate-300'
                    }`}
                  >
                    {completed ? <Check aria-hidden="true" className="size-3.5" /> : item.idx + 1}
                  </span>
                  <span
                    className={`break-words text-xs font-semibold sm:text-sm ${
                      active ? 'text-slate-900' : completed ? 'text-slate-700' : 'text-slate-500'
                    }`}
                  >
                    {item.label}
                  </span>
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Step Content */}
      <div className="space-y-7 px-5 py-6 sm:px-8 sm:py-8">
        <h3
          ref={stepHeading}
          tabIndex={-1}
          className="rounded text-lg font-semibold tracking-tight text-slate-900 outline-offset-4 sm:text-xl"
        >
          {steps[step]?.label}
        </h3>
        {Object.keys(fieldErrors).length > 0 && (
          <p
            role="alert"
            className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm font-medium text-red-700"
          >
            {Object.values(fieldErrors)[0]}
          </p>
        )}
        {step === 0 && (
          <SeekerDemographicsFields formData={formData} updateField={updateField} errors={fieldErrors} />
        )}
        {step === 1 && (
          <>
            <SeekerKycAndEduFields formData={formData} updateField={updateField} errors={fieldErrors} />
            <SeekerExperienceAndCertFields formData={formData} updateField={updateField} />
          </>
        )}
        {step === 2 && <SeekerSkillsAndPrefsFields formData={formData} updateField={updateField} />}

        {confirmingDiscard && (
          <div
            role="alertdialog"
            aria-labelledby="seeker-discard-title"
            aria-describedby="seeker-discard-desc"
            className="flex flex-col gap-3 rounded-2xl border border-amber-200/90 bg-amber-50/90 p-4 sm:flex-row sm:items-center sm:justify-between"
          >
            <div className="min-w-0">
              <h4 id="seeker-discard-title" className="text-sm font-semibold text-amber-950">
                {t('discardChangesTitle')}
              </h4>
              <p id="seeker-discard-desc" className="mt-0.5 text-sm text-amber-900/85">
                {t('discardChangesDesc')}
              </p>
            </div>
            <div className="flex shrink-0 flex-wrap gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setConfirmingDiscard(false)}
              >
                {t('keepEditing')}
              </Button>
              <Button
                type="button"
                variant="primary"
                size="sm"
                onClick={onCancel}
              >
                {t('discardChangesConfirm')}
              </Button>
            </div>
          </div>
        )}
      </div>

      {/* Footer Action Bar */}
      <div className="flex flex-col-reverse gap-3 border-t border-slate-200/80 bg-slate-50/80 px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-8">
        <div className="flex flex-wrap items-center gap-2">
          {showCancel && (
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
          )}
          {onDownloadPdf && (
            <Button
              type="button"
              variant="ghost"
              size="md"
              isLoading={isDownloadingPdf}
              onClick={onDownloadPdf}
            >
              <Download aria-hidden="true" className="h-4 w-4" />
              {t('downloadPdf')}
            </Button>
          )}
        </div>

        <div className="flex items-center justify-end gap-2">
          {step > 0 && (
            <Button type="button" variant="outline" disabled={saving} onClick={() => goToStep(step - 1)}>
              <ArrowLeft aria-hidden="true" className="h-4 w-4" />
              {t('profileBack')}
            </Button>
          )}
          <Button type="submit" disabled={saving} isLoading={saving} className="min-w-28 justify-center">
            {step === lastStep ? (
              <>
                <Save aria-hidden="true" className="h-4 w-4" />
                {saving ? tSave('saving') : t('saveProfile')}
              </>
            ) : (
              <>
                {t('profileNext')}
                <ArrowRight aria-hidden="true" className="h-4 w-4" />
              </>
            )}
          </Button>
        </div>
      </div>
    </form>
  );
}
