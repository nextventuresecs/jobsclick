'use client';

import React from 'react';
import { useTranslations } from 'next-intl';
import { Button } from '@indian-job-portal/ui';
import type {
  IndustryCategory,
  EmploymentType,
  ExperienceLevel,
} from '@indian-job-portal/validation';
import { AlertCircle, CheckCircle2, ArrowRight } from 'lucide-react';
import { JobPostFormFields } from './JobPostFormFields';

export interface JobPostFormData {
  title: string;
  setTitle: (val: string) => void;
  category: IndustryCategory;
  setCategory: (val: IndustryCategory) => void;
  employmentType: EmploymentType;
  setEmploymentType: (val: EmploymentType) => void;
  experienceLevel: ExperienceLevel;
  setExperienceLevel: (val: ExperienceLevel) => void;
  workShift: string;
  setWorkShift: (val: string) => void;
  qualification: string;
  setQualification: (val: string) => void;
  plantLocation: string;
  setPlantLocation: (val: string) => void;
  jobCity: string;
  setJobCity: (val: string) => void;
  jobDistrict: string;
  setJobDistrict: (val: string) => void;
  jobState: string;
  setJobState: (val: string) => void;
  jobStateCode: number | null;
  setJobStateCode: (val: number | null) => void;
  jobDistrictId: string | null;
  setJobDistrictId: (val: string | null) => void;
  salaryMin: number;
  setSalaryMin: (val: number) => void;
  salaryMax: number;
  setSalaryMax: (val: number) => void;
  openings: number;
  setOpenings: (val: number) => void;
  skillsInput: string;
  setSkillsInput: (val: string) => void;
  description: string;
  setDescription: (val: string) => void;
}

interface JobPostFormProps {
  readonly formData: JobPostFormData;
  readonly formErrors: readonly string[];
  readonly successNotice: string;
  readonly isOnboardingComplete?: boolean;
  readonly isSubmitting?: boolean;
  readonly onOpenProfileEdit?: () => void;
  readonly onSubmit: (e: React.FormEvent) => void;
}

export function JobPostForm({
  formData: d,
  formErrors,
  successNotice,
  isOnboardingComplete = true,
  isSubmitting = false,
  onOpenProfileEdit,
  onSubmit,
}: JobPostFormProps) {
  const t = useTranslations('EmployerWorkspace');
  const tPolish = useTranslations('employerPolish');

  return (
    <div className="mx-auto max-w-3xl space-y-6 rounded-2xl border border-surface-border bg-white p-4 shadow-card sm:p-8">
      <div className="border-b border-surface-border pb-4">
        <h2 className="text-lg font-bold text-charcoal-dark">{t('postJobHeading')}</h2>
        <p className="mt-0.5 text-xs text-gray-muted">{t('postJobSubheading')}</p>
      </div>

      {!isOnboardingComplete && (
        <div
          role="region"
          aria-label={tPolish('postJobGateTitle')}
          className="flex flex-col justify-between gap-3 rounded-xl border border-orange-200 border-l-4 border-l-brand-orange bg-brand-orange-subtle p-4 sm:flex-row sm:items-center"
        >
          <div className="flex items-start gap-2.5">
            <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-brand-orange" aria-hidden="true" />
            <div className="text-xs leading-relaxed text-orange-950">
              <p className="font-bold">{tPolish('postJobGateTitle')}</p>
              <p className="mt-0.5 text-orange-900/90">{tPolish('postJobGateDesc')}</p>
            </div>
          </div>
          {onOpenProfileEdit && (
            <Button
              type="button"
              variant="primary"
              size="sm"
              onClick={onOpenProfileEdit}
              className="min-h-11 shrink-0 gap-1.5"
            >
              <span>{tPolish('actionCompleteProfile')}</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Button>
          )}
        </div>
      )}

      {formErrors.length > 0 && (
        <div role="alert" className="space-y-1.5 rounded-xl border border-red-200 bg-red-50 p-4 text-xs text-error">
          <div className="flex items-center gap-2 font-bold">
            <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{tPolish('validationErrorsHeading')}</span>
          </div>
          <ul className="list-disc space-y-0.5 pl-5">
            {formErrors.map((err, idx) => (
              <li key={idx}>{err}</li>
            ))}
          </ul>
        </div>
      )}

      {successNotice && (
        <div role="status" className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 text-xs font-medium text-emerald-800">
          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" aria-hidden="true" />
          <span>{successNotice}</span>
        </div>
      )}

      <form onSubmit={onSubmit} aria-busy={isSubmitting} className="space-y-6">
        <JobPostFormFields formData={d} />

        <Button
          type="submit"
          variant="primary"
          size="md"
          disabled={isSubmitting}
          className="min-h-12 w-full justify-center font-semibold"
        >
          {isSubmitting ? tPolish('publishingJob') : t('btnPublishJob')}
        </Button>
      </form>
    </div>
  );
}
