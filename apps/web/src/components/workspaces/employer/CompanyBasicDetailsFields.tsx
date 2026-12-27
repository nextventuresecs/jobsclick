'use client';

import React from 'react';
import { useTranslations } from 'next-intl';
import type { CompanyEditFormData } from './CompanyProfileForm';
import type { CompanyItem } from '../../../data/sampleCompanies';
import { StateDistrictPicker } from '../../common/StateDistrictPicker';

interface CompanyBasicDetailsFieldsProps {
  readonly formData: CompanyEditFormData;
}

const inputClass =
  'min-h-11 w-full rounded-xl border border-surface-border bg-white px-3 py-2.5 text-sm text-charcoal-dark placeholder:text-gray-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-orange';

const labelClass = 'mb-1 block text-xs font-semibold text-charcoal';

export function CompanyBasicDetailsFields({ formData: d }: CompanyBasicDetailsFieldsProps) {
  const t = useTranslations('EmployerWorkspace');
  const tPolish = useTranslations('employerPolish');

  return (
    <>
      {/* Section 1: Organization Details */}
      <fieldset className="space-y-4">
        <legend className="text-xs font-bold uppercase tracking-wider text-brand-orange">
          1. {tPolish('editFormSectionOrg')}
        </legend>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <div>
            <label htmlFor="employer-company-name" className={labelClass}>
              {t('labelCompanyName')} *
            </label>
            <input
              id="employer-company-name"
              type="text"
              value={d.formOrgName}
              onChange={(e) => d.setFormOrgName(e.target.value)}
              className={inputClass}
              required
            />
          </div>
          <div>
            <label htmlFor="employer-company-ownership" className={labelClass}>
              {t('labelOwnershipType')} *
            </label>
            <select
              id="employer-company-ownership"
              value={d.formOwnership}
              onChange={(e) => d.setFormOwnership(e.target.value as CompanyItem['ownershipType'])}
              className={inputClass}
              required
            >
              <option value="Proprietorship">{tPolish('ownershipProprietorship')}</option>
              <option value="Private Limited">{tPolish('ownershipPrivateLimited')}</option>
              <option value="LLP">{tPolish('ownershipLlp')}</option>
              <option value="Public Limited">{tPolish('ownershipPublicLimited')}</option>
              <option value="Registered">{tPolish('ownershipRegistered')}</option>
              <option value="Unregistered">{tPolish('ownershipUnregistered')}</option>
            </select>
          </div>
          <div>
            <label htmlFor="employer-company-sector" className={labelClass}>
              {t('labelSector')} *
            </label>
            <input
              id="employer-company-sector"
              type="text"
              value={d.formSector}
              onChange={(e) => d.setFormSector(e.target.value)}
              placeholder={tPolish('placeholderSector')}
              className={inputClass}
              required
            />
          </div>
          <div>
            <label htmlFor="employer-company-year-reg" className={labelClass}>
              {tPolish('labelYearRegistration')} *
            </label>
            <input
              id="employer-company-year-reg"
              type="text"
              inputMode="numeric"
              value={d.formYearReg}
              onChange={(e) => d.setFormYearReg(e.target.value)}
              className={`${inputClass} font-mono`}
              required
            />
          </div>
          <div>
            <label htmlFor="employer-company-commence-year" className={labelClass}>
              {tPolish('labelCommencementYear')} *
            </label>
            <input
              id="employer-company-commence-year"
              type="text"
              inputMode="numeric"
              value={d.formCommenceYear}
              onChange={(e) => d.setFormCommenceYear(e.target.value)}
              className={`${inputClass} font-mono`}
              required
            />
          </div>
          <div>
            <label htmlFor="employer-company-website" className={labelClass}>
              {tPolish('labelWebsite')} ({tPolish('labelOptional')})
            </label>
            <input
              id="employer-company-website"
              type="url"
              value={d.formWebsite}
              onChange={(e) => d.setFormWebsite(e.target.value)}
              placeholder={tPolish('placeholderWebsite')}
              className={inputClass}
            />
          </div>
        </div>
      </fieldset>

      {/* Section 2: Leadership & Direct Contact */}
      <fieldset className="space-y-4 border-t border-surface-border pt-5">
        <legend className="text-xs font-bold uppercase tracking-wider text-brand-orange">
          2. {tPolish('editFormSectionLeadership')}
        </legend>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <div>
            <label htmlFor="employer-founder-name" className={labelClass}>
              {tPolish('labelFounderDirectorName')} *
            </label>
            <input
              id="employer-founder-name"
              type="text"
              value={d.formFounder}
              onChange={(e) => d.setFormFounder(e.target.value)}
              className={inputClass}
              required
            />
          </div>
          <div>
            <label htmlFor="employer-founder-designation" className={labelClass}>
              {tPolish('labelDesignation')} *
            </label>
            <input
              id="employer-founder-designation"
              type="text"
              value={d.formDesignation}
              onChange={(e) => d.setFormDesignation(e.target.value)}
              className={inputClass}
              required
            />
          </div>
          <div>
            <label htmlFor="employer-director-photo" className={labelClass}>
              {tPolish('labelDirectorPhotoUrl')} ({tPolish('labelOptional')})
            </label>
            <input
              id="employer-director-photo"
              type="url"
              value={d.formDirectorPhoto}
              onChange={(e) => d.setFormDirectorPhoto(e.target.value)}
              placeholder={tPolish('placeholderWebsite')}
              className={inputClass}
            />
          </div>
          <div>
            <label htmlFor="employer-company-phone" className={labelClass}>
              {t('contactMobile')} *
            </label>
            <div className="flex overflow-hidden rounded-xl border border-surface-border bg-white focus-within:ring-2 focus-within:ring-brand-orange">
              <span className="inline-flex items-center border-r border-surface-border bg-gray-surface px-3 text-xs font-semibold text-gray-text">
                +91
              </span>
              <input
                id="employer-company-phone"
                type="tel"
                inputMode="numeric"
                pattern="[0-9]{10}"
                maxLength={10}
                value={d.formPhone}
                onChange={(e) => d.setFormPhone(e.target.value)}
                className="min-h-11 w-full px-3 py-2.5 font-mono text-sm text-charcoal-dark focus:outline-hidden"
                required
              />
            </div>
          </div>
          <div className="sm:col-span-2">
            <label htmlFor="employer-company-email" className={labelClass}>
              {t('emailAddress')} ({tPolish('labelOptional')})
            </label>
            <input
              id="employer-company-email"
              type="email"
              value={d.formEmail}
              onChange={(e) => d.setFormEmail(e.target.value)}
              placeholder={tPolish('placeholderEmail')}
              className={inputClass}
            />
          </div>
        </div>
      </fieldset>

      {/* Section 3: Business Offerings */}
      <fieldset className="space-y-4 border-t border-surface-border pt-5">
        <legend className="text-xs font-bold uppercase tracking-wider text-brand-orange">
          3. {tPolish('editFormSectionOfferings')}
        </legend>
        <div className="space-y-4">
          <div>
            <label htmlFor="employer-know-business" className={labelClass}>
              {tPolish('labelKnowMyBusinessDesc')} ({tPolish('labelOptional')})
            </label>
            <textarea
              id="employer-know-business"
              rows={3}
              value={d.formKnowMyBusiness}
              onChange={(e) => d.setFormKnowMyBusiness(e.target.value)}
              className={inputClass}
            />
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="employer-products-brief" className={labelClass}>
                {tPolish('labelProductsBrief')} ({tPolish('labelOptional')})
              </label>
              <input
                id="employer-products-brief"
                type="text"
                value={d.formProductsBrief}
                onChange={(e) => d.setFormProductsBrief(e.target.value)}
                placeholder={tPolish('placeholderProducts')}
                className={inputClass}
              />
            </div>
            <div>
              <label htmlFor="employer-services-brief" className={labelClass}>
                {tPolish('labelServicesBrief')} ({tPolish('labelOptional')})
              </label>
              <input
                id="employer-services-brief"
                type="text"
                value={d.formServicesBrief}
                onChange={(e) => d.setFormServicesBrief(e.target.value)}
                placeholder={tPolish('placeholderServices')}
                className={inputClass}
              />
            </div>
          </div>
        </div>
      </fieldset>

      {/* Section 4: Physical Location & Scale */}
      <fieldset className="space-y-4 border-t border-surface-border pt-5">
        <legend className="text-xs font-bold uppercase tracking-wider text-brand-orange">
          4. {tPolish('editFormSectionLocation')}
        </legend>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <div className="lg:col-span-2">
            <label htmlFor="employer-plant-location" className={labelClass}>
              {t('labelPlantLocation')} *
            </label>
            <input
              id="employer-plant-location"
              type="text"
              value={d.formAddress}
              onChange={(e) => d.setFormAddress(e.target.value)}
              className={inputClass}
              required
            />
          </div>
          <div>
            <label htmlFor="employer-company-city" className={labelClass}>
              {t('labelJobCity')} *
            </label>
            <input
              id="employer-company-city"
              type="text"
              value={d.formCity}
              onChange={(e) => d.setFormCity(e.target.value)}
              className={inputClass}
              required
            />
          </div>
          <div className="sm:col-span-2 lg:col-span-2">
            <StateDistrictPicker
              entityType="business_profile"
              stateCode={d.formStateCode}
              districtId={d.formDistrictId}
              stateName={d.formState}
              districtName={d.formDistrict}
              pincode={d.formPincode}
              showPincode
              required
              onChange={(loc) => {
                d.setFormStateCode(loc.stateCode);
                d.setFormDistrictId(loc.districtId);
                d.setFormState(loc.stateName);
                d.setFormDistrict(loc.districtName);
                if (loc.pincode !== undefined) {
                  d.setFormPincode(loc.pincode);
                }
              }}
            />
          </div>
          <div>
            <label htmlFor="employer-company-size" className={labelClass}>
              {t('labelEnterpriseSize')} *
            </label>
            <select
              id="employer-company-size"
              value={d.formCompanySize}
              onChange={(e) => d.setFormCompanySize(e.target.value as CompanyItem['enterpriseSize'])}
              className={inputClass}
              required
            >
              <option value="Micro">{tPolish('sizeMicro')}</option>
              <option value="Small">{tPolish('sizeSmall')}</option>
              <option value="Medium">{tPolish('sizeMedium')}</option>
            </select>
          </div>
        </div>
      </fieldset>
    </>
  );
}
