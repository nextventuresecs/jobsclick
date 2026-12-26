'use client';

import React from 'react';
import { useTranslations } from 'next-intl';
import { Button } from '@indian-job-portal/ui';
import { safeHttpUrl } from '../../../lib/safe-url';
import type { CompanyItem } from '../../../data/sampleCompanies';
import { Edit3, CheckCircle2, Award, ExternalLink, Clock } from 'lucide-react';

interface CompanyProfileCardProps {
  readonly company: CompanyItem;
  readonly onEdit: () => void;
}

export function CompanyProfileCard({ company, onEdit }: CompanyProfileCardProps) {
  const t = useTranslations('EmployerWorkspace');
  const tPolish = useTranslations('employerPolish');

  const isUdyamVerified = Boolean(company.udyamVerified ?? (company.verified && company.isMsme));
  const websiteHref = safeHttpUrl(company.website);
  const locationParts = [company.city, company.district, company.state].filter(Boolean);

  const socialItems = [
    { key: 'instagram', label: tPolish('labelInstagram'), value: company.socialMedia?.instagram },
    { key: 'facebook', label: tPolish('labelFacebook'), value: company.socialMedia?.facebook },
    { key: 'youtube', label: tPolish('labelYoutube'), value: company.socialMedia?.youtube },
    { key: 'other', label: tPolish('labelOtherSocial'), value: company.socialMedia?.other },
  ];

  const dash = <span className="text-gray-muted">—</span>;

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 rounded-2xl border border-surface-border bg-white p-4 shadow-card sm:flex-row sm:items-center sm:justify-between sm:p-5">
        <div>
          <h2 className="text-base font-bold text-charcoal-dark">{t('profileHeading')}</h2>
          <p className="mt-0.5 text-xs text-gray-muted">{t('profileSubheading')}</p>
        </div>
        <Button
          type="button"
          variant="primary"
          size="sm"
          onClick={onEdit}
          className="min-h-11 w-full justify-center gap-1.5 sm:w-auto"
        >
          <Edit3 className="h-4 w-4" aria-hidden="true" />
          <span>{t('editProfile')}</span>
        </Button>
      </div>

      {/* 1. Organization & Leadership Identity */}
      <section className="space-y-4 rounded-2xl border border-surface-border bg-white p-5 shadow-card sm:p-6">
        <h3 className="border-b border-surface-border pb-2 text-xs font-bold uppercase tracking-wider text-brand-orange">
          1. {tPolish('sectionOrgIdentity')}
        </h3>
        <dl className="grid grid-cols-1 gap-4 text-xs sm:grid-cols-2 lg:grid-cols-3">
          <div>
            <dt className="text-gray-muted">{t('labelCompanyName')}</dt>
            <dd className="mt-0.5 text-sm font-bold text-charcoal-dark">{company.name || dash}</dd>
          </div>
          <div>
            <dt className="text-gray-muted">{t('labelOwnershipType')}</dt>
            <dd className="mt-0.5 font-semibold text-charcoal-dark">{company.ownershipType || dash}</dd>
          </div>
          <div>
            <dt className="text-gray-muted">{t('labelSector')}</dt>
            <dd className="mt-0.5 font-semibold text-charcoal-dark">{company.sector || dash}</dd>
          </div>
          <div>
            <dt className="text-gray-muted">{tPolish('labelFounderDirector')}</dt>
            <dd className="mt-0.5 font-semibold text-charcoal-dark">{company.founderOrDirector || dash}</dd>
          </div>
          <div>
            <dt className="text-gray-muted">{tPolish('labelDesignation')}</dt>
            <dd className="mt-0.5 font-semibold text-charcoal-dark">{company.designation || dash}</dd>
          </div>
          <div>
            <dt className="text-gray-muted">{t('labelEnterpriseSize')}</dt>
            <dd className="mt-0.5 font-semibold text-charcoal-dark">
              {company.enterpriseSize ? `${company.enterpriseSize} ${t('enterprise')}` : dash}
            </dd>
          </div>
          <div>
            <dt className="text-gray-muted">{tPolish('labelYearRegistration')}</dt>
            <dd className="mt-0.5 font-mono text-charcoal-dark">{company.yearOfRegistration || dash}</dd>
          </div>
          <div>
            <dt className="text-gray-muted">{tPolish('labelCommencementYear')}</dt>
            <dd className="mt-0.5 font-mono text-charcoal-dark">{company.commencementYear || dash}</dd>
          </div>
          <div>
            <dt className="text-gray-muted">{tPolish('labelWebsite')}</dt>
            <dd className="mt-0.5 break-all">
              {websiteHref ? (
                <a
                  href={websiteHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 font-medium text-brand-orange hover:underline"
                >
                  <span>{company.website}</span>
                  <ExternalLink className="h-3 w-3 shrink-0" aria-hidden="true" />
                </a>
              ) : company.website ? (
                <span className="font-medium text-gray-muted">{company.website}</span>
              ) : (
                dash
              )}
            </dd>
          </div>
        </dl>
      </section>

      {/* 2. Operating Premise & Contact Channels */}
      <section className="space-y-4 rounded-2xl border border-surface-border bg-white p-5 shadow-card sm:p-6">
        <h3 className="border-b border-surface-border pb-2 text-xs font-bold uppercase tracking-wider text-brand-orange">
          2. {tPolish('sectionPremiseContact')}
        </h3>
        <dl className="grid grid-cols-1 gap-4 text-xs sm:grid-cols-2 lg:grid-cols-3">
          <div className="lg:col-span-2">
            <dt className="text-gray-muted">{t('labelPlantLocation')}</dt>
            <dd className="mt-0.5 font-medium text-charcoal-dark">{company.address || dash}</dd>
          </div>
          <div>
            <dt className="text-gray-muted">
              {t('labelJobCity')} / {t('labelJobDistrict')}
            </dt>
            <dd className="mt-0.5 font-medium text-charcoal-dark">
              {locationParts.length > 0 ? locationParts.join(', ') : dash}
            </dd>
          </div>
          <div>
            <dt className="text-gray-muted">{t('contactMobile')}</dt>
            <dd className="mt-0.5 font-mono font-bold text-charcoal-dark">
              {company.phone?.trim() ? `+91 ${company.phone.trim()}` : dash}
            </dd>
          </div>
          <div className="sm:col-span-2">
            <dt className="text-gray-muted">{t('emailAddress')}</dt>
            <dd className="mt-0.5 break-all font-medium text-charcoal-dark">
              {company.email?.trim() || dash}
            </dd>
          </div>
        </dl>
      </section>

      {/* 3. Business Profile & Offerings */}
      <section className="space-y-4 rounded-2xl border border-surface-border bg-white p-5 shadow-card sm:p-6">
        <h3 className="border-b border-surface-border pb-2 text-xs font-bold uppercase tracking-wider text-brand-orange">
          3. {tPolish('sectionBusinessProfile')}
        </h3>
        <div className="space-y-3 text-xs">
          <div>
            <span className="font-semibold text-gray-muted">{tPolish('labelKnowMyBusiness')}</span>
            <p className="mt-1 rounded-xl border border-surface-border bg-gray-surface p-3 leading-relaxed text-charcoal">
              {company.knowMyBusiness?.trim() || company.description?.trim() || tPolish('notProvided')}
            </p>
          </div>
          <div className="grid grid-cols-1 gap-4 pt-1 sm:grid-cols-2">
            <div>
              <span className="font-semibold text-gray-muted">{tPolish('labelProducts')}</span>
              <p className="mt-1 rounded-xl border border-surface-border bg-gray-surface p-3 text-charcoal">
                {company.productsBrief?.trim() || tPolish('notProvided')}
              </p>
            </div>
            <div>
              <span className="font-semibold text-gray-muted">{tPolish('labelServices')}</span>
              <p className="mt-1 rounded-xl border border-surface-border bg-gray-surface p-3 text-charcoal">
                {company.servicesBrief?.trim() || tPolish('notProvided')}
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* 4 & 5. Government Registrations & Social Media */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <section className="space-y-4 rounded-2xl border border-surface-border bg-white p-5 shadow-card sm:p-6">
          <h3 className="border-b border-surface-border pb-2 text-xs font-bold uppercase tracking-wider text-brand-orange">
            4. {tPolish('sectionGovRegistrations')}
          </h3>
          <div className="space-y-3 text-xs">
            <div
              className={`flex items-center justify-between gap-3 rounded-xl border p-3.5 ${
                isUdyamVerified
                  ? 'border-emerald-200 bg-emerald-50/60'
                  : company.isMsme || company.udyamNumber
                    ? 'border-amber-200 bg-amber-50/60'
                    : 'border-surface-border bg-gray-surface'
              }`}
            >
              <div className="min-w-0">
                <span className="font-bold text-charcoal-dark">{t('labelUdyamNumber')}</span>
                <p className="mt-0.5 break-all font-mono text-charcoal">
                  {company.udyamNumber?.trim() || tPolish('notProvided')}
                </p>
                <span
                  className={`mt-1 inline-block text-[11px] font-semibold ${
                    isUdyamVerified
                      ? 'text-emerald-800'
                      : company.isMsme || company.udyamNumber
                        ? 'text-amber-800'
                        : 'text-gray-muted'
                  }`}
                >
                  {isUdyamVerified
                    ? tPolish('badgeVerifiedActive')
                    : company.isMsme || company.udyamNumber
                      ? tPolish('badgePendingVerification')
                      : tPolish('badgeNotRegistered')}
                </span>
              </div>
              {isUdyamVerified ? (
                <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600" aria-hidden="true" />
              ) : company.isMsme || company.udyamNumber ? (
                <Clock className="h-5 w-5 shrink-0 text-amber-600" aria-hidden="true" />
              ) : null}
            </div>

            <div
              className={`flex items-center justify-between gap-3 rounded-xl border p-3.5 ${
                company.isDpiitStartup && company.dpiitNumber
                  ? 'border-blue-200 bg-blue-50/60'
                  : 'border-surface-border bg-gray-surface'
              }`}
            >
              <div className="min-w-0">
                <span className="font-bold text-charcoal-dark">{t('labelDpiitNumber')}</span>
                <p className="mt-0.5 break-all font-mono text-charcoal">
                  {company.dpiitNumber?.trim() || tPolish('notProvided')}
                </p>
              </div>
              {company.isDpiitStartup && company.dpiitNumber && (
                <Award className="h-5 w-5 shrink-0 text-blue-600" aria-hidden="true" />
              )}
            </div>
          </div>
        </section>

        <section className="space-y-4 rounded-2xl border border-surface-border bg-white p-5 shadow-card sm:p-6">
          <h3 className="border-b border-surface-border pb-2 text-xs font-bold uppercase tracking-wider text-brand-orange">
            5. {tPolish('sectionSocialPresence')}
          </h3>
          <dl className="divide-y divide-gray-100 text-xs">
            {socialItems.map((item) => {
              const href = safeHttpUrl(item.value);
              return (
                <div key={item.key} className="flex items-center justify-between gap-3 py-2.5">
                  <dt className="shrink-0 font-medium text-gray-muted">{item.label}</dt>
                  <dd className="min-w-0 truncate font-mono text-charcoal-dark">
                    {href ? (
                      <a
                        href={href}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label={tPolish('socialLinkLabel', { platform: item.label })}
                        className="inline-flex max-w-[220px] items-center gap-1 truncate font-medium text-brand-orange hover:underline"
                      >
                        <span className="truncate">{item.value}</span>
                        <ExternalLink className="h-3 w-3 shrink-0" aria-hidden="true" />
                      </a>
                    ) : item.value?.trim() ? (
                      <span className="text-gray-muted">{item.value}</span>
                    ) : (
                      dash
                    )}
                  </dd>
                </div>
              );
            })}
          </dl>
        </section>
      </div>
    </div>
  );
}
