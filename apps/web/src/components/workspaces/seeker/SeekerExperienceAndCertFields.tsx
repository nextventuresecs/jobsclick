'use client';

import React, { useId } from 'react';
import { useTranslations } from 'next-intl';
import type {
  SeekerExperience,
  SeekerEducation,
  SeekerCertification,
} from '@indian-job-portal/validation';
import { Award, Briefcase, GraduationCap, Plus, Trash2 } from 'lucide-react';
import type { SeekerFormData } from './seekerFormTypes';
import { EntityLogoPlaceholder, PremiumDateField } from './PremiumFieldControls';

interface SeekerExperienceAndCertFieldsProps {
  readonly section?: 'experience' | 'education' | 'certifications';
  readonly formData: SeekerFormData;
  readonly updateField: <K extends keyof SeekerFormData>(key: K, value: SeekerFormData[K]) => void;
}

const inputClass =
  'min-h-11 min-w-0 w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 shadow-xs transition-all placeholder:text-slate-400 hover:border-slate-300 focus:border-[#C2410C] focus:outline-none focus:ring-2 focus:ring-[#C2410C]/20';
const textareaClass =
  'w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm leading-relaxed text-slate-900 shadow-xs transition-all placeholder:text-slate-400 hover:border-slate-300 focus:border-[#C2410C] focus:outline-none focus:ring-2 focus:ring-[#C2410C]/20';
const labelClass = 'mb-1.5 block text-xs font-semibold text-slate-700';
const removeBtnClass =
  'inline-flex min-h-9 items-center gap-1.5 rounded-xl px-2.5 text-xs font-semibold text-red-600 transition-colors hover:bg-red-50 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500/25';

function makeId(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

export function SeekerExperienceAndCertFields({
  formData,
  updateField,
  section,
}: SeekerExperienceAndCertFieldsProps) {
  const t = useTranslations('SeekerWorkspace');
  const fieldId = useId();

  const experiences = formData.formExperiences;
  const educations = formData.formEducations;
  const certifications = formData.formCertifications;

  const addExperience = () => {
    const next: SeekerExperience = {
      id: makeId('exp'),
      role: '',
      company: '',
      location: '',
      startDate: '',
      endDate: '',
      isCurrent: false,
      logoUrl: '',
      description: '',
    };
    updateField('formExperiences', [...experiences, next]);
  };

  const updateExperience = (idx: number, patch: Partial<SeekerExperience>) => {
    updateField(
      'formExperiences',
      experiences.map((item, i) => (i === idx ? { ...item, ...patch } : item)),
    );
  };

  const removeExperience = (idx: number) => {
    updateField(
      'formExperiences',
      experiences.filter((_, i) => i !== idx),
    );
  };

  const addEducation = () => {
    const next: SeekerEducation = {
      id: makeId('edu'),
      qualification: '',
      institution: '',
      passingYear: '',
      logoUrl: '',
      description: '',
    };
    updateField('formEducations', [...educations, next]);
  };

  const updateEducation = (idx: number, patch: Partial<SeekerEducation>) => {
    updateField(
      'formEducations',
      educations.map((item, i) => (i === idx ? { ...item, ...patch } : item)),
    );
  };

  const removeEducation = (idx: number) => {
    updateField(
      'formEducations',
      educations.filter((_, i) => i !== idx),
    );
  };

  const addCertification = () => {
    const next: SeekerCertification = {
      id: makeId('cert'),
      title: '',
      issuer: '',
      issueYear: '',
      logoUrl: '',
      description: '',
    };
    updateField('formCertifications', [...certifications, next]);
  };

  const updateCertification = (idx: number, patch: Partial<SeekerCertification>) => {
    updateField(
      'formCertifications',
      certifications.map((item, i) => (i === idx ? { ...item, ...patch } : item)),
    );
  };

  const removeCertification = (idx: number) => {
    updateField(
      'formCertifications',
      certifications.filter((_, i) => i !== idx),
    );
  };

  return (
    <div className="space-y-6">
      {/* EXPERIENCE & ROLES */}
      {(!section || section === 'experience') && (
        <section className="space-y-4">
          <div className="flex items-center justify-between gap-3 border-b border-slate-100 pb-3">
            <div className="flex items-center gap-2.5">
              <span className="grid size-8 place-items-center rounded-xl bg-orange-50 text-[#C2410C]">
                <Briefcase className="h-4 w-4" aria-hidden="true" />
              </span>
              <h4 className="text-sm font-semibold tracking-tight text-slate-900">
                {t('experiencesSectionTitle')}
              </h4>
            </div>
            <button
              type="button"
              onClick={addExperience}
              disabled={experiences.length >= 20}
              className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-orange-200 bg-orange-50/70 px-3.5 text-xs font-semibold text-[#C2410C] transition-colors hover:bg-orange-100 disabled:opacity-50 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C2410C]/25"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{t('addExperience')}</span>
            </button>
          </div>

          {experiences.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50/70 px-5 py-6 text-center space-y-2">
              <span className="mx-auto grid size-10 place-items-center rounded-xl bg-white text-slate-400 shadow-xs ring-1 ring-slate-200/80">
                <Briefcase className="h-5 w-5" aria-hidden="true" />
              </span>
              <p className="text-xs leading-relaxed text-slate-500">{t('noExperiencesHint')}</p>
            </div>
          ) : (
            <div className="space-y-4">
              {experiences.map((exp, idx) => (
                <div
                  key={exp.id || `exp-${idx}`}
                  className="min-w-0 space-y-4 rounded-2xl border border-slate-200/80 bg-slate-50/50 p-4 sm:p-5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-3">
                      <EntityLogoPlaceholder
                        kind="company"
                        name={exp.company}
                        logoUrl={exp.logoUrl}
                        size="md"
                      />
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-slate-900">
                          {exp.company || t('experienceEntryLabel', { index: idx + 1 })}
                        </p>
                        <p className="text-[11px] text-slate-500">{t('logoPlaceholderHint')}</p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => removeExperience(idx)}
                      className={removeBtnClass}
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{t('removeEntry')}</span>
                    </button>
                  </div>

                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div>
                      <label htmlFor={`${fieldId}-exp-role-${idx}`} className={labelClass}>
                        {t('expTitleLabel')} <span className="text-red-500">*</span>
                      </label>
                      <input
                        id={`${fieldId}-exp-role-${idx}`}
                        type="text"
                        value={exp.role}
                        onChange={(e) => updateExperience(idx, { role: e.target.value })}
                        placeholder={t('expTitlePlaceholder')}
                        className={inputClass}
                        required
                      />
                    </div>
                    <div>
                      <label htmlFor={`${fieldId}-exp-company-${idx}`} className={labelClass}>
                        {t('expCompanyLabel')} <span className="text-red-500">*</span>
                      </label>
                      <input
                        id={`${fieldId}-exp-company-${idx}`}
                        type="text"
                        value={exp.company}
                        onChange={(e) => updateExperience(idx, { company: e.target.value })}
                        placeholder={t('expCompanyPlaceholder')}
                        className={inputClass}
                        required
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label htmlFor={`${fieldId}-exp-loc-${idx}`} className={labelClass}>
                        {t('expLocationLabel')}
                      </label>
                      <input
                        id={`${fieldId}-exp-loc-${idx}`}
                        type="text"
                        value={exp.location || ''}
                        onChange={(e) => updateExperience(idx, { location: e.target.value })}
                        placeholder={t('expLocationPlaceholder')}
                        className={inputClass}
                      />
                    </div>
                    <PremiumDateField
                      id={`${fieldId}-start-${idx}`}
                      label={t('startDateLabel')}
                      type="month"
                      value={exp.startDate || ''}
                      onChange={(val) => updateExperience(idx, { startDate: val })}
                    />
                    <PremiumDateField
                      id={`${fieldId}-end-${idx}`}
                      label={t('endDateLabel')}
                      type="month"
                      disabled={exp.isCurrent}
                      value={exp.isCurrent ? '' : exp.endDate || ''}
                      onChange={(val) => updateExperience(idx, { endDate: val })}
                    />
                  </div>

                  <label
                    htmlFor={`${fieldId}-exp-curr-${idx}`}
                    className={`flex min-h-11 w-full cursor-pointer items-center gap-3 rounded-xl border px-3.5 py-2 text-xs font-semibold transition-all duration-150 sm:w-fit ${
                      exp.isCurrent
                        ? 'border-[#C2410C]/40 bg-orange-50/70 text-slate-900'
                        : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300'
                    }`}
                  >
                    <input
                      id={`${fieldId}-exp-curr-${idx}`}
                      type="checkbox"
                      checked={Boolean(exp.isCurrent)}
                      onChange={(e) =>
                        updateExperience(idx, {
                          isCurrent: e.target.checked,
                          endDate: e.target.checked ? '' : exp.endDate,
                        })
                      }
                      className="h-4 w-4 shrink-0 rounded border-slate-300 text-[#C2410C] focus:ring-[#C2410C]"
                    />
                    <span>{t('currentlyWorkingHere')}</span>
                  </label>

                  <div>
                    <label htmlFor={`${fieldId}-exp-desc-${idx}`} className={labelClass}>
                      {t('entryDescriptionLabel')}
                    </label>
                    <textarea
                      id={`${fieldId}-exp-desc-${idx}`}
                      rows={3}
                      maxLength={1000}
                      value={exp.description || ''}
                      onChange={(e) => updateExperience(idx, { description: e.target.value })}
                      placeholder={t('expDescriptionPlaceholder')}
                      className={textareaClass}
                    />
                    <p className="mt-1 text-right text-[11px] font-medium tabular-nums text-slate-400">
                      {(exp.description || '').length}/1000
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* ADDITIONAL EDUCATION RECORDS */}
      {(!section || section === 'education') && (
        <section className="space-y-4">
          <div className="flex items-center justify-between gap-3 border-b border-slate-100 pb-3">
            <div className="flex items-center gap-2.5">
              <span className="grid size-8 place-items-center rounded-xl bg-sky-50 text-sky-700">
                <GraduationCap className="h-4 w-4" aria-hidden="true" />
              </span>
              <h4 className="text-sm font-semibold tracking-tight text-slate-900">
                {t('educationsSectionTitle')}
              </h4>
            </div>
            <button
              type="button"
              onClick={addEducation}
              disabled={educations.length >= 20}
              className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-sky-200 bg-sky-50/70 px-3.5 text-xs font-semibold text-sky-800 transition-colors hover:bg-sky-100 disabled:opacity-50 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500/25"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{t('addEducation')}</span>
            </button>
          </div>

          {educations.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50/70 px-5 py-6 text-center space-y-2">
              <span className="mx-auto grid size-10 place-items-center rounded-xl bg-white text-slate-400 shadow-xs ring-1 ring-slate-200/80">
                <GraduationCap className="h-5 w-5" aria-hidden="true" />
              </span>
              <p className="text-xs leading-relaxed text-slate-500">{t('noEducationsHint')}</p>
            </div>
          ) : (
            <div className="space-y-4">
              {educations.map((edu, idx) => (
                <div
                  key={edu.id || `edu-${idx}`}
                  className="min-w-0 space-y-4 rounded-2xl border border-slate-200/80 bg-slate-50/50 p-4 sm:p-5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-3">
                      <EntityLogoPlaceholder
                        kind="institution"
                        name={edu.institution}
                        logoUrl={edu.logoUrl}
                        size="md"
                      />
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-slate-900">
                          {edu.institution || t('educationEntryLabel', { index: idx + 1 })}
                        </p>
                        <p className="text-[11px] text-slate-500">{t('logoPlaceholderHint')}</p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => removeEducation(idx)}
                      className={removeBtnClass}
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{t('removeEntry')}</span>
                    </button>
                  </div>

                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div>
                      <label htmlFor={`${fieldId}-edu-qual-${idx}`} className={labelClass}>
                        {t('eduQualificationLabel')} <span className="text-red-500">*</span>
                      </label>
                      <input
                        id={`${fieldId}-edu-qual-${idx}`}
                        type="text"
                        value={edu.qualification}
                        onChange={(e) => updateEducation(idx, { qualification: e.target.value })}
                        placeholder={t('eduQualificationPlaceholder')}
                        className={inputClass}
                        required
                      />
                    </div>
                    <div>
                      <label htmlFor={`${fieldId}-edu-inst-${idx}`} className={labelClass}>
                        {t('eduInstitutionLabel')} <span className="text-red-500">*</span>
                      </label>
                      <input
                        id={`${fieldId}-edu-inst-${idx}`}
                        type="text"
                        value={edu.institution}
                        onChange={(e) => updateEducation(idx, { institution: e.target.value })}
                        placeholder={t('eduInstitutionPlaceholder')}
                        className={inputClass}
                        required
                      />
                    </div>
                    <div>
                      <label htmlFor={`${fieldId}-edu-year-${idx}`} className={labelClass}>
                        {t('labelPassingYear')}
                      </label>
                      <input
                        id={`${fieldId}-edu-year-${idx}`}
                        type="text"
                        inputMode="numeric"
                        maxLength={16}
                        value={edu.passingYear || ''}
                        onChange={(e) => updateEducation(idx, { passingYear: e.target.value })}
                        placeholder="2022"
                        className={`${inputClass} font-mono tabular-nums`}
                      />
                    </div>
                  </div>

                  <div>
                    <label htmlFor={`${fieldId}-edu-desc-${idx}`} className={labelClass}>
                      {t('entryDescriptionLabel')}
                    </label>
                    <textarea
                      id={`${fieldId}-edu-desc-${idx}`}
                      rows={3}
                      maxLength={1000}
                      value={edu.description || ''}
                      onChange={(e) => updateEducation(idx, { description: e.target.value })}
                      placeholder={t('eduDescriptionPlaceholder')}
                      className={textareaClass}
                    />
                    <p className="mt-1 text-right text-[11px] font-medium tabular-nums text-slate-400">
                      {(edu.description || '').length}/1000
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* CERTIFICATIONS & TRAINING */}
      {(!section || section === 'certifications') && (
        <section className="space-y-4">
          <div className="flex items-center justify-between gap-3 border-b border-slate-100 pb-3">
            <div className="flex items-center gap-2.5">
              <span className="grid size-8 place-items-center rounded-xl bg-emerald-50 text-emerald-700">
                <Award className="h-4 w-4" aria-hidden="true" />
              </span>
              <h4 className="text-sm font-semibold tracking-tight text-slate-900">
                {t('certificationsSectionTitle')}
              </h4>
            </div>
            <button
              type="button"
              onClick={addCertification}
              disabled={certifications.length >= 20}
              className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50/70 px-3.5 text-xs font-semibold text-emerald-800 transition-colors hover:bg-emerald-100 disabled:opacity-50 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/25"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{t('addCertification')}</span>
            </button>
          </div>

          {certifications.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50/70 px-5 py-6 text-center space-y-2">
              <span className="mx-auto grid size-10 place-items-center rounded-xl bg-white text-slate-400 shadow-xs ring-1 ring-slate-200/80">
                <Award className="h-5 w-5" aria-hidden="true" />
              </span>
              <p className="text-xs leading-relaxed text-slate-500">{t('noCertificationsHint')}</p>
            </div>
          ) : (
            <div className="space-y-4">
              {certifications.map((cert, idx) => (
                <div
                  key={cert.id || `cert-${idx}`}
                  className="min-w-0 space-y-4 rounded-2xl border border-slate-200/80 bg-slate-50/50 p-4 sm:p-5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-3">
                      <EntityLogoPlaceholder
                        kind="certification"
                        name={cert.issuer}
                        logoUrl={cert.logoUrl}
                        size="md"
                      />
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-slate-900">
                          {cert.issuer || t('certificationEntryLabel', { index: idx + 1 })}
                        </p>
                        <p className="text-[11px] text-slate-500">{t('logoPlaceholderHint')}</p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => removeCertification(idx)}
                      className={removeBtnClass}
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{t('removeEntry')}</span>
                    </button>
                  </div>

                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div>
                      <label htmlFor={`${fieldId}-cert-title-${idx}`} className={labelClass}>
                        {t('certNameLabel')} <span className="text-red-500">*</span>
                      </label>
                      <input
                        id={`${fieldId}-cert-title-${idx}`}
                        type="text"
                        value={cert.title}
                        onChange={(e) => updateCertification(idx, { title: e.target.value })}
                        placeholder={t('certNamePlaceholder')}
                        className={inputClass}
                        required
                      />
                    </div>
                    <div>
                      <label htmlFor={`${fieldId}-cert-issuer-${idx}`} className={labelClass}>
                        {t('certIssuerLabel')} <span className="text-red-500">*</span>
                      </label>
                      <input
                        id={`${fieldId}-cert-issuer-${idx}`}
                        type="text"
                        value={cert.issuer}
                        onChange={(e) => updateCertification(idx, { issuer: e.target.value })}
                        placeholder={t('certIssuerPlaceholder')}
                        className={inputClass}
                        required
                      />
                    </div>
                    <div>
                      <label htmlFor={`${fieldId}-cert-year-${idx}`} className={labelClass}>
                        {t('issueDateLabel')}
                      </label>
                      <input
                        id={`${fieldId}-cert-year-${idx}`}
                        type="text"
                        inputMode="numeric"
                        maxLength={16}
                        value={cert.issueYear || ''}
                        onChange={(e) => updateCertification(idx, { issueYear: e.target.value })}
                        placeholder="2024"
                        className={`${inputClass} font-mono tabular-nums`}
                      />
                    </div>
                  </div>

                  <div>
                    <label htmlFor={`${fieldId}-cert-desc-${idx}`} className={labelClass}>
                      {t('entryDescriptionLabel')}
                    </label>
                    <textarea
                      id={`${fieldId}-cert-desc-${idx}`}
                      rows={3}
                      maxLength={1000}
                      value={cert.description || ''}
                      onChange={(e) => updateCertification(idx, { description: e.target.value })}
                      placeholder={t('certDescriptionPlaceholder')}
                      className={textareaClass}
                    />
                    <p className="mt-1 text-right text-[11px] font-medium tabular-nums text-slate-400">
                      {(cert.description || '').length}/1000
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
