'use client';

import React from 'react';
import { useTranslations } from 'next-intl';
import { Button } from '@indian-job-portal/ui';
import { useProfileSave } from '../useProfileSave';
import type { CompanyItem } from '../../../data/sampleCompanies';
import { Save } from 'lucide-react';
import { CompanyBasicDetailsFields } from './CompanyBasicDetailsFields';
import { CompanyGovAndSocialFields } from './CompanyGovAndSocialFields';

export interface CompanyEditFormData {
  formOrgName: string;
  setFormOrgName: (val: string) => void;
  formOwnership: CompanyItem['ownershipType'];
  setFormOwnership: (val: CompanyItem['ownershipType']) => void;
  formPhone: string;
  setFormPhone: (val: string) => void;
  formEmail: string;
  setFormEmail: (val: string) => void;
  formWebsite: string;
  setFormWebsite: (val: string) => void;
  formSector: string;
  setFormSector: (val: string) => void;
  formYearReg: string;
  setFormYearReg: (val: string) => void;
  formCommenceYear: string;
  setFormCommenceYear: (val: string) => void;
  formFounder: string;
  setFormFounder: (val: string) => void;
  formDesignation: string;
  setFormDesignation: (val: string) => void;
  formDirectorPhoto: string;
  setFormDirectorPhoto: (val: string) => void;
  formKnowMyBusiness: string;
  setFormKnowMyBusiness: (val: string) => void;
  formProductsBrief: string;
  setFormProductsBrief: (val: string) => void;
  formServicesBrief: string;
  setFormServicesBrief: (val: string) => void;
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
  formCompanySize: CompanyItem['enterpriseSize'];
  setFormCompanySize: (val: CompanyItem['enterpriseSize']) => void;
  formIsMsme: boolean;
  setFormIsMsme: (val: boolean) => void;
  formUdyamNumber: string;
  setFormUdyamNumber: (val: string) => void;
  formIsDpiit: boolean;
  setFormIsDpiit: (val: boolean) => void;
  formDpiitNumber: string;
  setFormDpiitNumber: (val: string) => void;
  formInstagram: string;
  setFormInstagram: (val: string) => void;
  formFacebook: string;
  setFormFacebook: (val: string) => void;
  formYoutube: string;
  setFormYoutube: (val: string) => void;
  formOtherSocial: string;
  setFormOtherSocial: (val: string) => void;
}

interface CompanyProfileFormProps {
  readonly formData: CompanyEditFormData;
  readonly onSubmit: (e: React.FormEvent) => Promise<void>;
  readonly onCancel: () => void;
}

export function CompanyProfileForm({ formData: d, onSubmit, onCancel }: CompanyProfileFormProps) {
  const t = useTranslations('EmployerWorkspace');
  const tPolish = useTranslations('employerPolish');
  const tSave = useTranslations('ProfileForm');
  const { saving, submit } = useProfileSave(onSubmit);

  return (
    <form
      onSubmit={submit}
      aria-busy={saving}
      className="space-y-7 rounded-2xl border border-surface-border bg-white p-4 shadow-card sm:p-8"
    >
      <div className="flex flex-col gap-4 border-b border-surface-border pb-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-lg font-bold text-charcoal-dark">{t('profileHeading')}</h2>
          <p className="mt-0.5 text-xs text-gray-muted">{tPolish('profileEditHint')}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={saving}
            onClick={onCancel}
            className="min-h-11 rounded-xl border border-surface-border px-4 py-2 text-xs font-semibold text-gray-text transition-colors duration-150 hover:bg-gray-surface disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-orange/40 cursor-pointer"
          >
            {t('cancel')}
          </button>
          <Button type="submit" disabled={saving} variant="primary" size="sm" className="min-h-11 gap-1.5">
            <Save className="h-4 w-4" aria-hidden="true" />
            <span>{saving ? tSave('saving') : t('saveBusinessProfile')}</span>
          </Button>
        </div>
      </div>

      <CompanyBasicDetailsFields formData={d} />
      <CompanyGovAndSocialFields formData={d} />

      <div className="flex flex-wrap items-center justify-end gap-3 border-t border-surface-border pt-4">
        <button
          type="button"
          disabled={saving}
          onClick={onCancel}
          className="min-h-11 rounded-xl border border-surface-border px-4 py-2.5 text-xs font-semibold text-gray-text transition-colors duration-150 hover:bg-gray-surface disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-orange/40 cursor-pointer"
        >
          {t('cancel')}
        </button>
        <Button type="submit" disabled={saving} variant="primary" size="md" className="min-h-11 gap-1.5 font-semibold">
          <Save className="h-4 w-4" aria-hidden="true" />
          <span>{saving ? tSave('saving') : t('saveBusinessProfile')}</span>
        </Button>
      </div>
    </form>
  );
}
