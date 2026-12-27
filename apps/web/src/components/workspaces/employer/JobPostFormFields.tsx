'use client';

import React from 'react';
import { useTranslations } from 'next-intl';
import type { JobPostFormData } from './JobPostForm';
import { employmentTypeValues, experienceLevelValues } from '@indian-job-portal/validation';
import type { IndustryCategory, EmploymentType, ExperienceLevel } from '@indian-job-portal/validation';
import { StateDistrictPicker } from '../../common/StateDistrictPicker';

const inputClass =
  'min-h-11 w-full rounded-xl border border-surface-border bg-white px-3 py-2.5 text-sm text-charcoal-dark placeholder:text-gray-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-orange';

const labelClass = 'mb-1 block text-xs font-semibold text-charcoal';

export function JobPostFormFields({ formData: d }: { readonly formData: JobPostFormData }) {
  const t = useTranslations('EmployerWorkspace');
  const tPolish = useTranslations('employerPolish');

  return (
    <>
      <fieldset className="space-y-4">
        <legend className="text-xs font-bold uppercase tracking-wider text-brand-orange">
          1. {tPolish('sectionJobRole')}
        </legend>

        <div>
          <label htmlFor="employer-job-title" className={labelClass}>
            {t('labelJobTitle')} *
          </label>
          <input
            id="employer-job-title"
            type="text"
            value={d.title}
            onChange={(e) => d.setTitle(e.target.value)}
            placeholder={tPolish('placeholderJobTitle')}
            className={inputClass}
            required
          />
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="employer-job-category" className={labelClass}>
              {t('labelCategory')} *
            </label>
            <select
              id="employer-job-category"
              value={d.category}
              onChange={(e) => d.setCategory(e.target.value as IndustryCategory)}
              className={inputClass}
            >
              <option value="manufacturing">{tPolish('catManufacturing')}</option>
              <option value="technology">{tPolish('catTechnology')}</option>
              <option value="sales_operations">{tPolish('catSalesOperations')}</option>
              <option value="logistics_supply">{tPolish('catLogisticsSupply')}</option>
              <option value="creative_services">{tPolish('catCreativeServices')}</option>
              <option value="healthcare_services">{tPolish('catHealthcareServices')}</option>
            </select>
          </div>

          <div>
            <label htmlFor="employer-job-employment-type" className={labelClass}>
              {t('labelEmploymentType')} *
            </label>
            <select
              id="employer-job-employment-type"
              value={d.employmentType}
              onChange={(e) => d.setEmploymentType(e.target.value as EmploymentType)}
              className={inputClass}
            >
              {employmentTypeValues.map((type) => (
                <option key={type} value={type}>{type}</option>
              ))}
            </select>
          </div>
        </div>
      </fieldset>

      <fieldset className="space-y-4 border-t border-surface-border pt-5">
        <legend className="text-xs font-bold uppercase tracking-wider text-brand-orange">
          2. {tPolish('sectionJobRequirements')}
        </legend>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div>
            <label htmlFor="employer-job-experience" className={labelClass}>
              {t('labelExperienceLevel')}
            </label>
            <select
              id="employer-job-experience"
              value={d.experienceLevel}
              onChange={(e) => d.setExperienceLevel(e.target.value as ExperienceLevel)}
              className={inputClass}
            >
              {experienceLevelValues.map((lvl) => (
                <option key={lvl} value={lvl}>{lvl}</option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="employer-job-shift" className={labelClass}>
              {t('labelWorkShift')}
            </label>
            <select
              id="employer-job-shift"
              value={d.workShift}
              onChange={(e) => d.setWorkShift(e.target.value)}
              className={inputClass}
            >
              <option value="Rotational">{tPolish('shiftRotational')}</option>
              <option value="Day Shift">{tPolish('shiftDay')}</option>
              <option value="Night Shift">{tPolish('shiftNight')}</option>
              <option value="General Shift">{tPolish('shiftGeneral')}</option>
            </select>
          </div>

          <div>
            <label htmlFor="employer-job-qualification" className={labelClass}>
              {t('labelQualification')}
            </label>
            <select
              id="employer-job-qualification"
              value={d.qualification}
              onChange={(e) => d.setQualification(e.target.value)}
              className={inputClass}
            >
              <option value="ITI / Trade Certificate">{tPolish('qualIti')}</option>
              <option value="Diploma / Polytechnic">{tPolish('qualDiploma')}</option>
              <option value="Graduate / Degree">{tPolish('qualGraduate')}</option>
              <option value="10th / 12th Pass">{tPolish('qual1012')}</option>
              <option value="Any Qualification">{tPolish('qualAny')}</option>
            </select>
          </div>
        </div>
      </fieldset>

      <fieldset className="space-y-4 border-t border-surface-border pt-5">
        <legend className="text-xs font-bold uppercase tracking-wider text-brand-orange">
          3. {tPolish('sectionJobLocation')}
        </legend>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="employer-job-plant" className={labelClass}>
              {t('labelPlantLocation')} ({tPolish('labelOptional')})
            </label>
            <input
              id="employer-job-plant"
              type="text"
              value={d.plantLocation}
              onChange={(e) => d.setPlantLocation(e.target.value)}
              placeholder={tPolish('placeholderPlantLocation')}
              className={inputClass}
            />
          </div>
          <div>
            <label htmlFor="employer-job-city" className={labelClass}>
              {t('labelJobCity')} *
            </label>
            <input
              id="employer-job-city"
              type="text"
              value={d.jobCity}
              onChange={(e) => d.setJobCity(e.target.value)}
              placeholder={tPolish('placeholderCity')}
              className={inputClass}
              required
            />
          </div>
          <div className="sm:col-span-2">
            <StateDistrictPicker
              entityType="job"
              stateCode={d.jobStateCode}
              districtId={d.jobDistrictId}
              stateName={d.jobState}
              districtName={d.jobDistrict}
              showPincode={false}
              required
              onChange={(loc) => {
                d.setJobStateCode(loc.stateCode);
                d.setJobDistrictId(loc.districtId);
                d.setJobState(loc.stateName);
                d.setJobDistrict(loc.districtName);
              }}
            />
          </div>
        </div>
      </fieldset>

      <fieldset className="space-y-4 border-t border-surface-border pt-5">
        <legend className="text-xs font-bold uppercase tracking-wider text-brand-orange">
          4. {tPolish('sectionJobCompensation')}
        </legend>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div>
            <label htmlFor="employer-job-salary-min" className={labelClass}>
              {t('labelSalaryMin')} *
            </label>
            <input
              id="employer-job-salary-min"
              type="number"
              min={0}
              inputMode="numeric"
              value={d.salaryMin}
              onChange={(e) => d.setSalaryMin(Number(e.target.value))}
              className={`${inputClass} font-mono tabular-nums`}
              required
            />
          </div>
          <div>
            <label htmlFor="employer-job-salary-max" className={labelClass}>
              {t('labelSalaryMax')} *
            </label>
            <input
              id="employer-job-salary-max"
              type="number"
              min={0}
              inputMode="numeric"
              value={d.salaryMax}
              onChange={(e) => d.setSalaryMax(Number(e.target.value))}
              className={`${inputClass} font-mono tabular-nums`}
              required
            />
          </div>
          <div>
            <label htmlFor="employer-job-openings" className={labelClass}>
              {t('labelOpenings')} *
            </label>
            <input
              id="employer-job-openings"
              type="number"
              min={1}
              inputMode="numeric"
              value={d.openings}
              onChange={(e) => d.setOpenings(Number(e.target.value))}
              className={`${inputClass} font-mono tabular-nums`}
              required
            />
          </div>
        </div>
      </fieldset>

      <fieldset className="space-y-4 border-t border-surface-border pt-5">
        <legend className="text-xs font-bold uppercase tracking-wider text-brand-orange">
          5. {tPolish('sectionJobDescription')}
        </legend>

        <div>
          <label htmlFor="employer-job-skills" className={labelClass}>
            {t('labelSkills')} *
          </label>
          <input
            id="employer-job-skills"
            type="text"
            value={d.skillsInput}
            onChange={(e) => d.setSkillsInput(e.target.value)}
            placeholder={tPolish('placeholderSkills')}
            aria-describedby="employer-job-skills-hint"
            className={inputClass}
            required
          />
          <p id="employer-job-skills-hint" className="mt-1 text-[11px] text-gray-muted">
            {tPolish('skillsHint')}
          </p>
        </div>

        <div>
          <label htmlFor="employer-job-description" className={labelClass}>
            {t('labelJobDesc')} *
          </label>
          <textarea
            id="employer-job-description"
            rows={4}
            value={d.description}
            onChange={(e) => d.setDescription(e.target.value)}
            placeholder={tPolish('placeholderJobDesc')}
            className={inputClass}
            required
          />
        </div>
      </fieldset>
    </>
  );
}
