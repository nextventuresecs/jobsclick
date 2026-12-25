'use client';

import React from 'react';
import { useTranslations } from 'next-intl';
import type { InstitutionProfileData } from '../../../data/sampleWorkspaces';
import type { InstitutionEditFormData } from './InstitutionProfileForm';

const inputClass =
  'min-h-11 w-full rounded-xl border border-gray-300 bg-white px-3 py-2.5 text-sm text-charcoal-dark focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600';

export function InstitutionGovernanceFields({ formData: d }: { readonly formData: InstitutionEditFormData }) {
  const t = useTranslations('InstitutionWorkspace');
  const tp = useTranslations('institutionPolish');

  return (
    <fieldset className="space-y-4">
      <legend className="w-full border-b border-gray-100 pb-2 text-xs font-bold uppercase tracking-wider text-teal-700">
        {tp('sectionGovernance')}
      </legend>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="sm:col-span-2">
          <label htmlFor="inst-name" className="mb-1 block text-xs font-semibold text-gray-text">
            {t('labelInstName')} *
          </label>
          <input
            id="inst-name"
            type="text"
            value={d.formInstName}
            onChange={(e) => d.setFormInstName(e.target.value)}
            className={inputClass}
            required
          />
        </div>
        <div>
          <label htmlFor="inst-type" className="mb-1 block text-xs font-semibold text-gray-text">
            {t('labelInstType')} *
          </label>
          <select
            id="inst-type"
            value={d.formInstType}
            onChange={(e) => d.setFormInstType(e.target.value as InstitutionProfileData['institutionType'])}
            className={inputClass}
            required
          >
            <option value="iti">ITI</option>
            <option value="polytechnic">Polytechnic / Diploma</option>
            <option value="engineering">Engineering College</option>
            <option value="vocational_training">Vocational Training Partner</option>
            <option value="degree_college">Degree College</option>
            <option value="other">Other</option>
          </select>
        </div>
        <div>
          <label htmlFor="inst-affiliation" className="mb-1 block text-xs font-semibold text-gray-text">
            {t('labelAffiliation')} *
          </label>
          <input
            id="inst-affiliation"
            type="text"
            value={d.formAffiliation}
            onChange={(e) => d.setFormAffiliation(e.target.value)}
            className={inputClass}
            required
          />
        </div>
        <div>
          <label htmlFor="inst-affiliation-code" className="mb-1 block text-xs font-semibold text-gray-text">
            {t('labelAffiliationCode')}
          </label>
          <input
            id="inst-affiliation-code"
            type="text"
            value={d.formAffiliationCode}
            onChange={(e) => d.setFormAffiliationCode(e.target.value)}
            className={`${inputClass} font-mono`}
          />
        </div>
        <div>
          <label htmlFor="inst-est-year" className="mb-1 block text-xs font-semibold text-gray-text">
            {t('labelEstYear')} *
          </label>
          <input
            id="inst-est-year"
            type="number"
            min={1900}
            max={2099}
            value={d.formEstablishmentYear || ''}
            onChange={(e) => d.setFormEstablishmentYear(Number(e.target.value))}
            className={`${inputClass} font-mono tabular-nums`}
            required
          />
        </div>
        <div className="sm:col-span-3">
          <label htmlFor="inst-principal" className="mb-1 block text-xs font-semibold text-gray-text">
            {t('labelPrincipal')}
          </label>
          <input
            id="inst-principal"
            type="text"
            value={d.formPrincipalName}
            onChange={(e) => d.setFormPrincipalName(e.target.value)}
            className={inputClass}
          />
        </div>
      </div>
    </fieldset>
  );
}
