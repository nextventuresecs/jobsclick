'use client';

import React, { useId } from 'react';
import { useTranslations } from 'next-intl';
import type { SeekerFormData } from './seekerFormTypes';
import type { SeekerProfileData } from '../../../data/sampleWorkspaces';
import { StateDistrictPicker } from '../../common/StateDistrictPicker';
import { ProfileImageUploadField } from './ProfileImageUploadField';
import { PremiumDateField, PremiumSelect } from './PremiumFieldControls';

interface SeekerDemographicsFieldsProps {
  formData: SeekerFormData;
  updateField: <K extends keyof SeekerFormData>(key: K, value: SeekerFormData[K]) => void;
}

export function SeekerDemographicsFields({ formData, updateField }: SeekerDemographicsFieldsProps) {
  const t = useTranslations('SeekerWorkspace');
  const id = useId();
  const inputClass =
    'min-h-11 min-w-0 w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 shadow-xs transition-all placeholder:text-slate-400 hover:border-slate-300 focus:border-[#C2410C] focus:outline-none focus:ring-2 focus:ring-[#C2410C]/20';
  const labelClass = 'mb-1.5 block text-xs font-semibold text-slate-700';

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between border-b border-slate-100 pb-3">
        <h4 className="text-sm font-semibold tracking-tight text-slate-900">
          {t('secPersonalInfo')}
        </h4>
      </div>

      <div className="grid min-w-0 grid-cols-1 gap-5 rounded-2xl border border-slate-200/80 bg-slate-50/70 p-4 sm:p-5">
        <ProfileImageUploadField
          label={t('profilePhotoLabel')}
          hint={t('mediaPhotoHint')}
          kind="photo"
          shape="circle"
          value={formData.formPhotoUrl}
          onChange={(url) => updateField('formPhotoUrl', url)}
        />
        <ProfileImageUploadField
          label={t('coverImageLabel')}
          hint={t('mediaCoverHint')}
          kind="cover"
          shape="banner"
          value={formData.formCoverUrl}
          onChange={(url) => updateField('formCoverUrl', url)}
        />
      </div>

      <div className="grid min-w-0 grid-cols-1 gap-x-5 gap-y-5 sm:grid-cols-2">
        <div>
          <label htmlFor={`${id}-formName`} className={labelClass}>
            {t('labelFullName')} <span className="text-red-500">*</span>
          </label>
          <input
            id={`${id}-formName`}
            autoComplete="name"
            type="text"
            value={formData.formName}
            onChange={(e) => updateField('formName', e.target.value)}
            className={inputClass}
            minLength={2}
            required
          />
        </div>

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

        <PremiumDateField
          id={`${id}-formDob`}
          label={t('labelDob')}
          type="date"
          autoComplete="bday"
          value={formData.formDob}
          onChange={(val) => updateField('formDob', val)}
        />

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
            {t('labelCity')} <span className="text-red-500">*</span>
          </label>
          <input
            id={`${id}-formCity`}
            autoComplete="address-level2"
            type="text"
            value={formData.formCity}
            onChange={(e) => updateField('formCity', e.target.value)}
            className={inputClass}
            minLength={2}
            required
          />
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
              updateField('formStateCode', loc.stateCode);
              updateField('formDistrictId', loc.districtId);
              updateField('formState', loc.stateName);
              updateField('formDistrict', loc.districtName);
              if (loc.pincode !== undefined) {
                updateField('formPincode', loc.pincode);
              }
            }}
          />
        </div>
      </div>
    </div>
  );
}
