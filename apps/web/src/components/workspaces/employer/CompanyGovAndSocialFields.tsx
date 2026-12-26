'use client';

import React from 'react';
import { useTranslations } from 'next-intl';
import type { CompanyEditFormData } from './CompanyProfileForm';
import { CheckCircle2, Award } from 'lucide-react';

const inputClass =
  'min-h-11 w-full rounded-xl border border-surface-border bg-white px-3 py-2.5 text-sm text-charcoal-dark placeholder:text-gray-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-orange';

const labelClass = 'mb-1 block text-xs font-semibold text-charcoal';

export function CompanyGovAndSocialFields({ formData: d }: { readonly formData: CompanyEditFormData }) {
  const t = useTranslations('EmployerWorkspace');
  const tPolish = useTranslations('employerPolish');

  return (
    <>
      <fieldset className="space-y-4 border-t border-surface-border pt-5">
        <legend className="text-xs font-bold uppercase tracking-wider text-brand-orange">
          5. {tPolish('editFormSectionGov')}
        </legend>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="space-y-3 rounded-2xl border border-emerald-200 bg-emerald-50/50 p-4">
            <label
              htmlFor="employer-is-msme"
              className="flex min-h-11 cursor-pointer items-center justify-between gap-3 text-xs font-bold text-emerald-950"
            >
              <span className="flex items-center gap-1.5">
                <CheckCircle2 className="h-4 w-4 text-emerald-600" aria-hidden="true" />
                <span>{tPolish('msmeRegisteredLabel')}</span>
              </span>
              <input
                id="employer-is-msme"
                type="checkbox"
                checked={d.formIsMsme}
                onChange={(e) => d.setFormIsMsme(e.target.checked)}
                className="h-5 w-5 rounded accent-emerald-600"
              />
            </label>
            {d.formIsMsme && (
              <div>
                <label htmlFor="employer-udyam-number" className="mb-1 block text-[11px] font-semibold text-emerald-900">
                  {t('labelUdyamNumber')}
                </label>
                <input
                  id="employer-udyam-number"
                  type="text"
                  value={d.formUdyamNumber}
                  onChange={(e) => d.setFormUdyamNumber(e.target.value.toUpperCase())}
                  placeholder="UDYAM-MH-26-0019482"
                  aria-describedby="employer-udyam-hint"
                  className="min-h-11 w-full rounded-xl border border-emerald-300 bg-white px-3 py-2 font-mono text-xs uppercase text-charcoal-dark focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
                  required={d.formIsMsme}
                />
                <p id="employer-udyam-hint" className="mt-1 text-[11px] text-emerald-800">
                  {tPolish('udyamFormatHint')}
                </p>
              </div>
            )}
          </div>

          <div className="space-y-3 rounded-2xl border border-blue-200 bg-blue-50/50 p-4">
            <label
              htmlFor="employer-is-dpiit"
              className="flex min-h-11 cursor-pointer items-center justify-between gap-3 text-xs font-bold text-blue-950"
            >
              <span className="flex items-center gap-1.5">
                <Award className="h-4 w-4 text-blue-600" aria-hidden="true" />
                <span>{tPolish('dpiitRegisteredLabel')}</span>
              </span>
              <input
                id="employer-is-dpiit"
                type="checkbox"
                checked={d.formIsDpiit}
                onChange={(e) => d.setFormIsDpiit(e.target.checked)}
                className="h-5 w-5 rounded accent-blue-600"
              />
            </label>
            {d.formIsDpiit && (
              <div>
                <label htmlFor="employer-dpiit-number" className="mb-1 block text-[11px] font-semibold text-blue-900">
                  {t('labelDpiitNumber')}
                </label>
                <input
                  id="employer-dpiit-number"
                  type="text"
                  value={d.formDpiitNumber}
                  onChange={(e) => d.setFormDpiitNumber(e.target.value.toUpperCase())}
                  placeholder="DIPP-89102-MH"
                  className="min-h-11 w-full rounded-xl border border-blue-300 bg-white px-3 py-2 font-mono text-xs uppercase text-charcoal-dark focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                  required={d.formIsDpiit}
                />
              </div>
            )}
          </div>
        </div>
      </fieldset>

      <fieldset className="space-y-4 border-t border-surface-border pt-5">
        <legend className="text-xs font-bold uppercase tracking-wider text-brand-orange">
          6. {tPolish('editFormSectionSocial')} ({tPolish('labelOptional')})
        </legend>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label htmlFor="employer-social-instagram" className={labelClass}>
              {tPolish('labelInstagramUrl')}
            </label>
            <input
              id="employer-social-instagram"
              type="url"
              value={d.formInstagram}
              onChange={(e) => d.setFormInstagram(e.target.value)}
              placeholder="https://instagram.com/company"
              className={inputClass}
            />
          </div>
          <div>
            <label htmlFor="employer-social-facebook" className={labelClass}>
              {tPolish('labelFacebookUrl')}
            </label>
            <input
              id="employer-social-facebook"
              type="url"
              value={d.formFacebook}
              onChange={(e) => d.setFormFacebook(e.target.value)}
              placeholder="https://facebook.com/company"
              className={inputClass}
            />
          </div>
          <div>
            <label htmlFor="employer-social-youtube" className={labelClass}>
              {tPolish('labelYoutubeUrl')}
            </label>
            <input
              id="employer-social-youtube"
              type="url"
              value={d.formYoutube}
              onChange={(e) => d.setFormYoutube(e.target.value)}
              placeholder="https://youtube.com/@company"
              className={inputClass}
            />
          </div>
          <div>
            <label htmlFor="employer-social-other" className={labelClass}>
              {tPolish('labelOtherSocialUrl')}
            </label>
            <input
              id="employer-social-other"
              type="url"
              value={d.formOtherSocial}
              onChange={(e) => d.setFormOtherSocial(e.target.value)}
              placeholder="https://linkedin.com/company"
              className={inputClass}
            />
          </div>
        </div>
      </fieldset>
    </>
  );
}
