'use client';

import React, { useId } from 'react';
import { useTranslations } from 'next-intl';
import type { SeekerFormData } from './seekerFormTypes';
import type { SeekerProfileData } from '../../../data/sampleWorkspaces';
import { StateDistrictPicker } from '../../common/StateDistrictPicker';
import { ProfileImageUploadField } from './ProfileImageUploadField';
import { PremiumDateField, PremiumSelect } from './PremiumFieldControls';
import { InlineFieldError } from './InlineFieldError';

interface SeekerDemographicsFieldsProps {
  formData: SeekerFormData;
  updateField: <K extends keyof SeekerFormData>(key: K, value: SeekerFormData[K]) => void;
  errors?: Record<string, string>;
  headline?: string;
  onHeadlineChange?: (value: string) => void;
}

export function shouldClearCityOnLocationChange(
  previous: {
    readonly stateCode: number | null;
    readonly stateName: string;
  },
  next: {
    readonly stateCode: number | null;
    readonly stateName: string;
  },
): boolean {
  if (previous.stateCode !== null && next.stateCode !== previous.stateCode) {
    return true;
  }
  const prevName = previous.stateName.trim().toLowerCase();
  const nextName = next.stateName.trim().toLowerCase();
  if (prevName && nextName && prevName !== nextName) {
    return true;
  }
  return false;
}

export function SeekerDemographicsFields({
  formData,
  updateField,
  errors,
  headline,
  onHeadlineChange,
}: SeekerDemographicsFieldsProps) {
  const t = useTranslations('SeekerWorkspace');
  const id = useId();
  const inputClass =
    'min-h-11 min-w-0 w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 transition-colors placeholder:text-slate-400 hover:border-slate-300 focus:border-[#C2410C] focus:outline-none focus:ring-2 focus:ring-[#C2410C]/20';
  const errorBorderClass = 'border-red-400 focus:border-red-500 focus:ring-red-500/20';
  const labelClass = 'mb-1.5 block text-xs font-semibold text-slate-700';

  const fullNameErrorId = `${id}-fullName-err`;
  const dobErrorId = `${id}-dob-err`;
  const cityErrorId = `${id}-city-err`;
  const pincodeErrorId = `${id}-pincode-err`;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between border-b border-slate-100 pb-3">
        <h4 className="text-sm font-semibold tracking-tight text-slate-900">
          {t('secPersonalInfo')}
        </h4>
      </div>

      <div className="grid min-w-0 grid-cols-1 divide-y divide-slate-100 border-b border-slate-100 pb-5">
        <div className="pb-5">
          <ProfileImageUploadField
            label={t('profilePhotoLabel')}
            hint={t('mediaPhotoHint')}
            kind="photo"
            shape="circle"
            value={formData.formPhotoUrl}
            onChange={(url) => updateField('formPhotoUrl', url)}
          />
        </div>
        <div className="pt-5">
          <ProfileImageUploadField
            label={t('coverImageLabel')}
            hint={t('mediaCoverHint')}
            kind="cover"
            shape="banner"
            value={formData.formCoverUrl}
            onChange={(url) => updateField('formCoverUrl', url)}
          />
        </div>
      </div>

      <div className="grid min-w-0 grid-cols-1 gap-x-5 gap-y-5 sm:grid-cols-2">
        <div>
          <label htmlFor={`${id}-formName`} className={labelClass}>
            {t('labelFullName')} <span className="text-red-600">*</span>
          </label>
          <input
            id={`${id}-formName`}
            autoComplete="name"
            type="text"
            value={formData.formName}
            onChange={(e) => updateField('formName', e.target.value)}
            aria-invalid={Boolean(errors?.fullName)}
            aria-describedby={errors?.fullName ? fullNameErrorId : undefined}
            className={`${inputClass} ${errors?.fullName ? errorBorderClass : ''}`}
            minLength={2}
            required
          />
          <InlineFieldError id={fullNameErrorId} message={errors?.fullName} />
        </div>

        {onHeadlineChange && (
          <div className="sm:col-span-2">
            <label htmlFor={`${id}-headline`} className={labelClass}>
              {t('headlineLabel')}
            </label>
            <input
              id={`${id}-headline`}
              type="text"
              maxLength={140}
              value={headline ?? ''}
              onChange={(e) => onHeadlineChange(e.target.value)}
              placeholder={t('headlinePlaceholder')}
              className={inputClass}
            />
          </div>
        )}

        <PremiumSelect
          id={`${id}-formGender`}
          label={t('labelGender')}
          value={formData.formGender}
          placeholder={t('chooseGender')}
          onChange={(val) => updateField('formGender', val as SeekerProfileData['gender'])}
          options={[
            { value: 'Male', label: t('genderMale') },
            { value: 'Female', label: t('genderFemale') },
            { value: 'Other', label: t('genderOther') },
          ]}
        />

        <div>
          <PremiumDateField
            id={`${id}-formDob`}
            label={t('labelDob')}
            type="date"
            autoComplete="bday"
            value={formData.formDob}
            onChange={(val) => updateField('formDob', val)}
          />
          <InlineFieldError id={dobErrorId} message={errors?.dob} />
        </div>

        <PremiumSelect
          id={`${id}-formSeekerType`}
          label={t('labelCandidateType')}
          value={formData.formSeekerType}
          onChange={(val) => updateField('formSeekerType', val as SeekerProfileData['seekerType'])}
          options={[
            { value: 'student', label: t('typeStudent') },
            { value: 'individual', label: t('typeIndividual') },
          ]}
        />

        <div className="sm:col-span-2">
          <label htmlFor={`${id}-formCity`} className={labelClass}>
            {t('labelCity')} <span className="text-red-600">*</span>
          </label>
          <input
            id={`${id}-formCity`}
            autoComplete="address-level2"
            type="text"
            value={formData.formCity}
            onChange={(e) => updateField('formCity', e.target.value)}
            aria-invalid={Boolean(errors?.city)}
            aria-describedby={errors?.city ? cityErrorId : undefined}
            className={`${inputClass} ${errors?.city ? errorBorderClass : ''}`}
            minLength={2}
            required
          />
          <InlineFieldError id={cityErrorId} message={errors?.city} />
        </div>

        <div className="sm:col-span-2">
          <StateDistrictPicker
            entityType="job_seeker_profile"
            stateCode={formData.formStateCode}
            districtId={formData.formDistrictId}
            stateName={formData.formState}
            districtName={formData.formDistrict}
            pincode={formData.formPincode}
            showPincode
            onChange={(loc) => {
              if (
                shouldClearCityOnLocationChange(
                  { stateCode: formData.formStateCode, stateName: formData.formState },
                  { stateCode: loc.stateCode, stateName: loc.stateName },
                )
              ) {
                updateField('formCity', '');
              }
              updateField('formStateCode', loc.stateCode);
              updateField('formDistrictId', loc.districtId);
              updateField('formState', loc.stateName);
              updateField('formDistrict', loc.districtName);
              if (loc.pincode !== undefined) {
                updateField('formPincode', loc.pincode);
              }
            }}
          />
          <InlineFieldError id={pincodeErrorId} message={errors?.pincode} />
        </div>
      </div>
    </div>
  );
}
