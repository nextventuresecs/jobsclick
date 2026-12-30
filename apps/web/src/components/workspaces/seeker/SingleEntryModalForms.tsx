'use client';

import React, { useId } from 'react';
import { useTranslations } from 'next-intl';
import type {
  SeekerCertification,
  SeekerEducation,
  SeekerExperience,
} from '@indian-job-portal/validation';
import { InlineFieldError } from './InlineFieldError';
import { PremiumDateField } from './PremiumFieldControls';
import { MarkdownEditorField } from './MarkdownEditorField';

const inputClass =
  'min-h-11 min-w-0 w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 transition-colors placeholder:text-slate-400 hover:border-slate-300 focus:border-[#C2410C] focus:outline-none focus:ring-2 focus:ring-[#C2410C]/20';
const errorBorderClass = 'border-red-400 focus:border-red-500 focus:ring-red-500/20';
const labelClass = 'mb-1.5 block text-xs font-semibold text-slate-700';

export interface ExperienceEntryFormProps {
  readonly value: SeekerExperience;
  readonly onChange: (patch: Partial<SeekerExperience>) => void;
  readonly errors?: Record<string, string>;
}

export function ExperienceEntryForm({
  value,
  onChange,
  errors,
}: ExperienceEntryFormProps) {
  const t = useTranslations('SeekerWorkspace');
  const id = useId();
  const roleErrorId = `${id}-role-err`;
  const companyErrorId = `${id}-company-err`;
  const locationErrorId = `${id}-location-err`;
  const startErrorId = `${id}-start-err`;
  const endErrorId = `${id}-end-err`;
  const descErrorId = `${id}-desc-err`;

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor={`${id}-role`} className={labelClass}>
            {t('expTitleLabel')} <span className="text-red-600">*</span>
          </label>
          <input
            id={`${id}-role`}
            type="text"
            value={value.role}
            onChange={(e) => onChange({ role: e.target.value })}
            placeholder={t('expTitlePlaceholder')}
            aria-invalid={Boolean(errors?.role)}
            aria-describedby={errors?.role ? roleErrorId : undefined}
            className={`${inputClass} ${errors?.role ? errorBorderClass : ''}`}
            required
          />
          <InlineFieldError id={roleErrorId} message={errors?.role} />
        </div>

        <div>
          <label htmlFor={`${id}-company`} className={labelClass}>
            {t('expCompanyLabel')} <span className="text-red-600">*</span>
          </label>
          <input
            id={`${id}-company`}
            type="text"
            value={value.company}
            onChange={(e) => onChange({ company: e.target.value })}
            placeholder={t('expCompanyPlaceholder')}
            aria-invalid={Boolean(errors?.company)}
            aria-describedby={errors?.company ? companyErrorId : undefined}
            className={`${inputClass} ${errors?.company ? errorBorderClass : ''}`}
            required
          />
          <InlineFieldError id={companyErrorId} message={errors?.company} />
        </div>

        <div className="sm:col-span-2">
          <label htmlFor={`${id}-location`} className={labelClass}>
            {t('expLocationLabel')}
          </label>
          <input
            id={`${id}-location`}
            type="text"
            value={value.location || ''}
            onChange={(e) => onChange({ location: e.target.value })}
            placeholder={t('expLocationPlaceholder')}
            aria-invalid={Boolean(errors?.location)}
            aria-describedby={errors?.location ? locationErrorId : undefined}
            className={`${inputClass} ${errors?.location ? errorBorderClass : ''}`}
          />
          <InlineFieldError id={locationErrorId} message={errors?.location} />
        </div>

        <div>
          <PremiumDateField
            id={`${id}-start`}
            label={t('startDateLabel')}
            type="month"
            value={value.startDate || ''}
            onChange={(val) => onChange({ startDate: val })}
          />
          <InlineFieldError id={startErrorId} message={errors?.startDate} />
        </div>

        <div>
          <PremiumDateField
            id={`${id}-end`}
            label={t('endDateLabel')}
            type="month"
            disabled={value.isCurrent}
            value={value.isCurrent ? '' : value.endDate || ''}
            onChange={(val) => onChange({ endDate: val })}
          />
          <InlineFieldError id={endErrorId} message={errors?.endDate} />
        </div>
      </div>

      <label
        htmlFor={`${id}-current`}
        className="flex min-h-11 w-full cursor-pointer items-center gap-3 text-sm font-medium text-slate-800 sm:w-fit"
      >
        <input
          id={`${id}-current`}
          type="checkbox"
          checked={Boolean(value.isCurrent)}
          onChange={(e) =>
            onChange({
              isCurrent: e.target.checked,
              endDate: e.target.checked ? '' : value.endDate,
            })
          }
          className="h-5 w-5 shrink-0 cursor-pointer rounded border-slate-300 text-[#C2410C] focus:ring-[#C2410C]"
        />
        <span>{t('currentlyWorkingHere')}</span>
      </label>

      <MarkdownEditorField
        id={`${id}-desc`}
        label={t('entryDescriptionLabel')}
        value={value.description || ''}
        onChange={(next) => onChange({ description: next })}
        maxLength={5000}
        rows={4}
        placeholder={t('expDescriptionPlaceholder')}
        error={errors?.description}
        errorId={descErrorId}
      />
    </div>
  );
}

export interface EducationEntryFormProps {
  readonly value: SeekerEducation;
  readonly onChange: (patch: Partial<SeekerEducation>) => void;
  readonly errors?: Record<string, string>;
}

export function EducationEntryForm({
  value,
  onChange,
  errors,
}: EducationEntryFormProps) {
  const t = useTranslations('SeekerWorkspace');
  const id = useId();
  const qualErrorId = `${id}-qual-err`;
  const instErrorId = `${id}-inst-err`;
  const yearErrorId = `${id}-year-err`;
  const descErrorId = `${id}-desc-err`;

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor={`${id}-qual`} className={labelClass}>
            {t('eduQualificationLabel')} <span className="text-red-600">*</span>
          </label>
          <input
            id={`${id}-qual`}
            type="text"
            value={value.qualification}
            onChange={(e) => onChange({ qualification: e.target.value })}
            placeholder={t('eduQualificationPlaceholder')}
            aria-invalid={Boolean(errors?.qualification)}
            aria-describedby={errors?.qualification ? qualErrorId : undefined}
            className={`${inputClass} ${errors?.qualification ? errorBorderClass : ''}`}
            required
          />
          <InlineFieldError id={qualErrorId} message={errors?.qualification} />
        </div>

        <div>
          <label htmlFor={`${id}-inst`} className={labelClass}>
            {t('eduInstitutionLabel')} <span className="text-red-600">*</span>
          </label>
          <input
            id={`${id}-inst`}
            type="text"
            value={value.institution}
            onChange={(e) => onChange({ institution: e.target.value })}
            placeholder={t('eduInstitutionPlaceholder')}
            aria-invalid={Boolean(errors?.institution)}
            aria-describedby={errors?.institution ? instErrorId : undefined}
            className={`${inputClass} ${errors?.institution ? errorBorderClass : ''}`}
            required
          />
          <InlineFieldError id={instErrorId} message={errors?.institution} />
        </div>

        <div>
          <label htmlFor={`${id}-year`} className={labelClass}>
            {t('labelPassingYear')}
          </label>
          <input
            id={`${id}-year`}
            type="text"
            inputMode="numeric"
            maxLength={16}
            value={value.passingYear || ''}
            onChange={(e) => onChange({ passingYear: e.target.value })}
            placeholder="2022"
            aria-invalid={Boolean(errors?.passingYear)}
            aria-describedby={errors?.passingYear ? yearErrorId : undefined}
            className={`${inputClass} font-mono tabular-nums ${errors?.passingYear ? errorBorderClass : ''}`}
          />
          <InlineFieldError id={yearErrorId} message={errors?.passingYear} />
        </div>
      </div>

      <MarkdownEditorField
        id={`${id}-desc`}
        label={t('entryDescriptionLabel')}
        value={value.description || ''}
        onChange={(next) => onChange({ description: next })}
        maxLength={5000}
        rows={4}
        placeholder={t('eduDescriptionPlaceholder')}
        error={errors?.description}
        errorId={descErrorId}
      />
    </div>
  );
}

export interface CertificationEntryFormProps {
  readonly value: SeekerCertification;
  readonly onChange: (patch: Partial<SeekerCertification>) => void;
  readonly errors?: Record<string, string>;
}

export function CertificationEntryForm({
  value,
  onChange,
  errors,
}: CertificationEntryFormProps) {
  const t = useTranslations('SeekerWorkspace');
  const id = useId();
  const titleErrorId = `${id}-title-err`;
  const issuerErrorId = `${id}-issuer-err`;
  const yearErrorId = `${id}-year-err`;
  const descErrorId = `${id}-desc-err`;

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor={`${id}-title`} className={labelClass}>
            {t('certNameLabel')} <span className="text-red-600">*</span>
          </label>
          <input
            id={`${id}-title`}
            type="text"
            value={value.title}
            onChange={(e) => onChange({ title: e.target.value })}
            placeholder={t('certNamePlaceholder')}
            aria-invalid={Boolean(errors?.title)}
            aria-describedby={errors?.title ? titleErrorId : undefined}
            className={`${inputClass} ${errors?.title ? errorBorderClass : ''}`}
            required
          />
          <InlineFieldError id={titleErrorId} message={errors?.title} />
        </div>

        <div>
          <label htmlFor={`${id}-issuer`} className={labelClass}>
            {t('certIssuerLabel')} <span className="text-red-600">*</span>
          </label>
          <input
            id={`${id}-issuer`}
            type="text"
            value={value.issuer}
            onChange={(e) => onChange({ issuer: e.target.value })}
            placeholder={t('certIssuerPlaceholder')}
            aria-invalid={Boolean(errors?.issuer)}
            aria-describedby={errors?.issuer ? issuerErrorId : undefined}
            className={`${inputClass} ${errors?.issuer ? errorBorderClass : ''}`}
            required
          />
          <InlineFieldError id={issuerErrorId} message={errors?.issuer} />
        </div>

        <div>
          <label htmlFor={`${id}-year`} className={labelClass}>
            {t('issueDateLabel')}
          </label>
          <input
            id={`${id}-year`}
            type="text"
            inputMode="numeric"
            maxLength={16}
            value={value.issueYear || ''}
            onChange={(e) => onChange({ issueYear: e.target.value })}
            placeholder="2024"
            aria-invalid={Boolean(errors?.issueYear)}
            aria-describedby={errors?.issueYear ? yearErrorId : undefined}
            className={`${inputClass} font-mono tabular-nums ${errors?.issueYear ? errorBorderClass : ''}`}
          />
          <InlineFieldError id={yearErrorId} message={errors?.issueYear} />
        </div>
      </div>

      <MarkdownEditorField
        id={`${id}-desc`}
        label={t('entryDescriptionLabel')}
        value={value.description || ''}
        onChange={(next) => onChange({ description: next })}
        maxLength={5000}
        rows={4}
        placeholder={t('certDescriptionPlaceholder')}
        error={errors?.description}
        errorId={descErrorId}
      />
    </div>
  );
}
