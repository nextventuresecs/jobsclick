'use client';

import React from 'react';
import { useTranslations } from 'next-intl';
import { Button } from '@indian-job-portal/ui';
import { useProfileSave } from '../useProfileSave';
import type { InstitutionProfileData } from '../../../data/sampleWorkspaces';
import { Save } from 'lucide-react';
import { InstitutionGovernanceFields } from './InstitutionGovernanceFields';
import { StateDistrictPicker } from '../../common/StateDistrictPicker';

export interface InstitutionEditFormData {
  formInstName: string;
  setFormInstName: (val: string) => void;
  formInstType: InstitutionProfileData['institutionType'];
  setFormInstType: (val: InstitutionProfileData['institutionType']) => void;
  formAffiliation: string;
  setFormAffiliation: (val: string) => void;
  formAffiliationCode: string;
  setFormAffiliationCode: (val: string) => void;
  formEstablishmentYear: number;
  setFormEstablishmentYear: (val: number) => void;
  formPrincipalName: string;
  setFormPrincipalName: (val: string) => void;
  formContactPerson: string;
  setFormContactPerson: (val: string) => void;
  formContactDesignation: string;
  setFormContactDesignation: (val: string) => void;
  formContactEmail: string;
  setFormContactEmail: (val: string) => void;
  formContactPhone: string;
  setFormContactPhone: (val: string) => void;
  formWebsite: string;
  setFormWebsite: (val: string) => void;
  formAddress: string;
  setFormAddress: (val: string) => void;
  formCity: string;
  setFormCity: (val: string) => void;
  formDistrict: string;
  setFormDistrict: (val: string) => void;
  formState: string;
  setFormState: (val: string) => void;
  formStateCode: number | null;
  setFormStateCode: (val: number | null) => void;
  formDistrictId: string | null;
  setFormDistrictId: (val: string | null) => void;
  formPincode: string;
  setFormPincode: (val: string) => void;
  formTradesInput: string;
  setFormTradesInput: (val: string) => void;
  formAnnualCapacity: number;
  setFormAnnualCapacity: (val: number) => void;
  formBrochureUrl: string;
  setFormBrochureUrl: (val: string) => void;
  formAbout: string;
  setFormAbout: (val: string) => void;
}

interface InstitutionProfileFormProps {
  readonly formData: InstitutionEditFormData;
  readonly onSubmit: (e: React.FormEvent) => Promise<void>;
  readonly onCancel: () => void;
}

const inputClass =
  'min-h-11 w-full rounded-xl border border-gray-300 bg-white px-3 py-2.5 text-sm text-charcoal-dark focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600';

export function InstitutionProfileForm({ formData: d, onSubmit, onCancel }: InstitutionProfileFormProps) {
  const t = useTranslations('InstitutionWorkspace');
  const tp = useTranslations('institutionPolish');
  const tSave = useTranslations('ProfileForm');
  const { saving, submit } = useProfileSave(onSubmit);

  return (
    <form
      onSubmit={submit}
      aria-busy={saving}
      className="space-y-6 rounded-2xl border border-surface-border bg-white p-5 shadow-card sm:p-8"
    >
      <div className="flex flex-col justify-between gap-3 border-b border-gray-200 pb-4 sm:flex-row sm:items-center">
        <div>
          <h2 className="text-base font-bold text-charcoal-dark">{t('profileHeading')}</h2>
          <p className="text-xs text-gray-muted">{t('profileSubheading')}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={saving}
            onClick={onCancel}
            className="min-h-11 rounded-xl border border-gray-300 px-3.5 py-2 text-xs font-semibold text-gray-text hover:bg-gray-surface focus-visible:outline focus-visible:outline-2 focus-visible:outline-charcoal-dark disabled:opacity-50"
          >
            {t('cancel')}
          </button>
          <Button type="submit" disabled={saving} variant="primary" size="sm" className="inline-flex min-h-11 items-center gap-1.5">
            <Save aria-hidden="true" className="h-4 w-4 shrink-0" />
            <span>{saving ? tSave('saving') : t('saveInstituteProfile')}</span>
          </Button>
        </div>
      </div>

      <InstitutionGovernanceFields formData={d} />

      {/* TPO */}
      <fieldset className="space-y-4">
        <legend className="w-full border-b border-gray-100 pb-2 text-xs font-bold uppercase tracking-wider text-teal-700">
          {tp('sectionTpo')}
        </legend>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div>
            <label htmlFor="inst-contact-person" className="mb-1 block text-xs font-semibold text-gray-text">
              {t('labelContactPerson')} *
            </label>
            <input
              id="inst-contact-person"
              type="text"
              value={d.formContactPerson}
              onChange={(e) => d.setFormContactPerson(e.target.value)}
              className={inputClass}
              required
            />
          </div>
          <div>
            <label htmlFor="inst-contact-designation" className="mb-1 block text-xs font-semibold text-gray-text">
              {t('labelContactDesignation')} *
            </label>
            <input
              id="inst-contact-designation"
              type="text"
              value={d.formContactDesignation}
              onChange={(e) => d.setFormContactDesignation(e.target.value)}
              className={inputClass}
              required
            />
          </div>
          <div>
            <label htmlFor="inst-contact-email" className="mb-1 block text-xs font-semibold text-gray-text">
              {t('labelContactEmail')}
            </label>
            <input
              id="inst-contact-email"
              type="email"
              autoComplete="email"
              value={d.formContactEmail}
              onChange={(e) => d.setFormContactEmail(e.target.value)}
              className={inputClass}
            />
          </div>
          <div>
            <label htmlFor="inst-contact-phone" className="mb-1 block text-xs font-semibold text-gray-text">
              {t('labelContactPhone')} *
            </label>
            <input
              id="inst-contact-phone"
              type="tel"
              inputMode="tel"
              autoComplete="tel"
              value={d.formContactPhone}
              onChange={(e) => d.setFormContactPhone(e.target.value)}
              className={`${inputClass} font-mono`}
              required
            />
          </div>
          <div>
            <label htmlFor="inst-website" className="mb-1 block text-xs font-semibold text-gray-text">
              {tp('officialWebsite')}
            </label>
            <input
              id="inst-website"
              type="url"
              value={d.formWebsite}
              onChange={(e) => d.setFormWebsite(e.target.value)}
              placeholder="https://iti.edu.in"
              className={inputClass}
            />
          </div>
          <div>
            <label htmlFor="inst-brochure-url" className="mb-1 block text-xs font-semibold text-gray-text">
              {tp('brochureUrl')}
            </label>
            <input
              id="inst-brochure-url"
              type="url"
              value={d.formBrochureUrl}
              onChange={(e) => d.setFormBrochureUrl(e.target.value)}
              placeholder="https://iti.edu.in/brochure.pdf"
              className={inputClass}
            />
          </div>
        </div>
      </fieldset>

      {/* Location & Trades */}
      <fieldset className="space-y-4">
        <legend className="w-full border-b border-gray-100 pb-2 text-xs font-bold uppercase tracking-wider text-teal-700">
          {tp('sectionLocationTrades')}
        </legend>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
          <div className="sm:col-span-2">
            <label htmlFor="inst-address" className="mb-1 block text-xs font-semibold text-gray-text">
              {tp('campusAddress')} *
            </label>
            <input
              id="inst-address"
              type="text"
              value={d.formAddress}
              onChange={(e) => d.setFormAddress(e.target.value)}
              className={inputClass}
              required
            />
          </div>
          <div className="sm:col-span-2">
            <label htmlFor="inst-city" className="mb-1 block text-xs font-semibold text-gray-text">
              {tp('cityLabel')} *
            </label>
            <input
              id="inst-city"
              type="text"
              value={d.formCity}
              onChange={(e) => d.setFormCity(e.target.value)}
              className={inputClass}
              required
            />
          </div>
          <div className="sm:col-span-4">
            <StateDistrictPicker
              entityType="institution_profile"
              stateCode={d.formStateCode}
              districtId={d.formDistrictId}
              stateName={d.formState}
              districtName={d.formDistrict}
              pincode={d.formPincode}
              showPincode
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
          <div className="sm:col-span-3">
            <label htmlFor="inst-trades" className="mb-1 block text-xs font-semibold text-gray-text">
              {t('labelTradesOffered')}
            </label>
            <input
              id="inst-trades"
              type="text"
              value={d.formTradesInput}
              onChange={(e) => d.setFormTradesInput(e.target.value)}
              placeholder="CNC Machinist, Fitter, Welder"
              className={inputClass}
            />
          </div>
          <div>
            <label htmlFor="inst-capacity" className="mb-1 block text-xs font-semibold text-gray-text">
              {t('labelAnnualCapacity')}
            </label>
            <input
              id="inst-capacity"
              type="number"
              min={0}
              value={d.formAnnualCapacity}
              onChange={(e) => d.setFormAnnualCapacity(Math.max(0, Number(e.target.value)))}
              className={`${inputClass} font-mono tabular-nums`}
            />
          </div>
          <div className="sm:col-span-4">
            <label htmlFor="inst-about" className="mb-1 block text-xs font-semibold text-gray-text">
              {t('labelAbout')}
            </label>
            <textarea
              id="inst-about"
              rows={3}
              value={d.formAbout}
              onChange={(e) => d.setFormAbout(e.target.value)}
              className={inputClass}
            />
          </div>
        </div>
      </fieldset>

      <div className="flex flex-wrap items-center justify-end gap-3 border-t border-gray-200 pt-4">
        <button
          type="button"
          disabled={saving}
          onClick={onCancel}
          className="min-h-11 rounded-xl border border-gray-300 px-4 py-2.5 text-xs font-semibold text-gray-text hover:bg-gray-surface focus-visible:outline focus-visible:outline-2 focus-visible:outline-charcoal-dark disabled:opacity-50"
        >
          {t('cancel')}
        </button>
        <Button type="submit" disabled={saving} variant="primary" size="md" className="inline-flex items-center gap-1.5 font-semibold">
          <Save aria-hidden="true" className="h-4 w-4 shrink-0" />
          <span>{saving ? tSave('saving') : t('saveInstituteProfile')}</span>
        </Button>
      </div>
    </form>
  );
}
