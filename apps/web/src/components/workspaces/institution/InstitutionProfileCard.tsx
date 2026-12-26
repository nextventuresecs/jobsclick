'use client';

import React from 'react';
import { useTranslations } from 'next-intl';
import { Button } from '@indian-job-portal/ui';
import { safeHttpUrl } from '../../../lib/safe-url';
import type { InstitutionProfileData } from '../../../data/sampleWorkspaces';
import {
  Award,
  Briefcase,
  MapPin,
  BookOpen,
  Edit3,
  ExternalLink,
  Download,
} from 'lucide-react';

interface InstitutionProfileCardProps {
  readonly institution: InstitutionProfileData;
  readonly onEdit: () => void;
}

export function InstitutionProfileCard({ institution, onEdit }: InstitutionProfileCardProps) {
  const t = useTranslations('InstitutionWorkspace');
  const tp = useTranslations('institutionPolish');

  const safeWebsite = safeHttpUrl(institution.website);
  const safeBrochure = safeHttpUrl(institution.placementBrochureUrl);

  return (
    <div className="space-y-5 sm:space-y-6">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h2 className="text-base font-bold text-charcoal-dark">{t('profileHeading')}</h2>
          <p className="text-xs text-gray-muted">{t('profileSubheading')}</p>
        </div>
        <Button
          type="button"
          variant="primary"
          size="sm"
          onClick={onEdit}
          className="inline-flex min-h-11 items-center gap-1.5 self-start sm:self-auto"
        >
          <Edit3 className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{t('editProfile')}</span>
        </Button>
      </div>

      {/* 1. Identity & Accreditation Card */}
      <section className="space-y-4 rounded-2xl border border-surface-border bg-white p-5 shadow-card sm:p-6">
        <h3 className="flex items-center gap-1.5 border-b border-gray-100 pb-2 text-xs font-bold uppercase tracking-wider text-teal-700">
          <Award className="h-4 w-4 shrink-0 text-teal-600" aria-hidden="true" />
          <span>{tp('sectionIdentity')}</span>
        </h3>
        <dl className="grid grid-cols-1 gap-4 text-xs sm:grid-cols-3">
          <div>
            <dt className="text-gray-muted">{t('labelInstName')}</dt>
            <dd className="mt-0.5 text-sm font-bold text-charcoal-dark">{institution.institutionName || '—'}</dd>
          </div>
          <div>
            <dt className="text-gray-muted">{t('labelInstType')}</dt>
            <dd className="mt-0.5 font-bold uppercase tracking-wide text-charcoal-dark">{institution.institutionType}</dd>
          </div>
          <div>
            <dt className="text-gray-muted">{t('labelAffiliation')}</dt>
            <dd className="mt-0.5 font-bold text-teal-700">{institution.affiliation || '—'}</dd>
          </div>
          <div>
            <dt className="text-gray-muted">{t('labelAffiliationCode')}</dt>
            <dd className="mt-0.5 font-mono font-bold text-charcoal-dark">{institution.affiliationCode || '—'}</dd>
          </div>
          <div>
            <dt className="text-gray-muted">{t('labelEstYear')}</dt>
            <dd className="mt-0.5 font-mono tabular-nums text-charcoal-dark">{institution.establishmentYear || '—'}</dd>
          </div>
          <div>
            <dt className="text-gray-muted">{t('labelPrincipal')}</dt>
            <dd className="mt-0.5 font-bold text-charcoal-dark">{institution.principalName || '—'}</dd>
          </div>
        </dl>
      </section>

      {/* 2. Training & Placement Cell Card */}
      <section className="space-y-4 rounded-2xl border border-surface-border bg-white p-5 shadow-card sm:p-6">
        <h3 className="flex items-center gap-1.5 border-b border-gray-100 pb-2 text-xs font-bold uppercase tracking-wider text-teal-700">
          <Briefcase className="h-4 w-4 shrink-0 text-teal-600" aria-hidden="true" />
          <span>{tp('sectionTpo')}</span>
        </h3>
        <dl className="grid grid-cols-1 gap-4 text-xs sm:grid-cols-3">
          <div>
            <dt className="text-gray-muted">{t('labelContactPerson')}</dt>
            <dd className="mt-0.5 text-sm font-bold text-charcoal-dark">{institution.contactPerson || '—'}</dd>
          </div>
          <div>
            <dt className="text-gray-muted">{t('labelContactDesignation')}</dt>
            <dd className="mt-0.5 font-bold text-charcoal-dark">{institution.contactDesignation || '—'}</dd>
          </div>
          <div>
            <dt className="text-gray-muted">{t('labelContactEmail')}</dt>
            <dd className="mt-0.5 break-all font-mono text-charcoal-dark">{institution.contactEmail || '—'}</dd>
          </div>
          <div>
            <dt className="text-gray-muted">{t('labelContactPhone')}</dt>
            <dd className="mt-0.5 font-mono text-charcoal-dark">{institution.contactPhone || '—'}</dd>
          </div>
          <div>
            <dt className="text-gray-muted">{tp('officialWebsite')}</dt>
            <dd className="mt-0.5">
              {safeWebsite ? (
                <a
                  href={safeWebsite}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 break-all font-medium text-teal-700 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-charcoal"
                >
                  <span>{institution.website}</span>
                  <ExternalLink className="h-3 w-3 shrink-0" aria-hidden="true" />
                </a>
              ) : institution.website ? (
                <span className="font-medium text-gray-muted">{institution.website}</span>
              ) : (
                <span className="text-gray-muted">—</span>
              )}
            </dd>
          </div>
          <div>
            <dt className="text-gray-muted">{tp('placementBrochure')}</dt>
            <dd className="mt-0.5">
              {safeBrochure ? (
                <a
                  href={safeBrochure}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 font-medium text-teal-700 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-charcoal"
                >
                  <span>{tp('downloadBrochure')}</span>
                  <Download className="h-3 w-3 shrink-0" aria-hidden="true" />
                </a>
              ) : (
                <span className="text-gray-muted">—</span>
              )}
            </dd>
          </div>
        </dl>
      </section>

      {/* 3. Campus Location & Infrastructure */}
      <section className="space-y-4 rounded-2xl border border-surface-border bg-white p-5 shadow-card sm:p-6">
        <h3 className="flex items-center gap-1.5 border-b border-gray-100 pb-2 text-xs font-bold uppercase tracking-wider text-teal-700">
          <MapPin className="h-4 w-4 shrink-0 text-teal-600" aria-hidden="true" />
          <span>{tp('sectionLocation')}</span>
        </h3>
        <dl className="grid grid-cols-1 gap-4 text-xs sm:grid-cols-4">
          <div className="sm:col-span-2">
            <dt className="text-gray-muted">{tp('campusAddress')}</dt>
            <dd className="mt-0.5 font-bold text-charcoal-dark">{institution.address || '—'}</dd>
          </div>
          <div>
            <dt className="text-gray-muted">{tp('cityDistrict')}</dt>
            <dd className="mt-0.5 font-bold text-charcoal-dark">
              {[institution.city, institution.district].filter(Boolean).join(', ') || '—'}
            </dd>
          </div>
          <div>
            <dt className="text-gray-muted">{tp('statePincode')}</dt>
            <dd className="mt-0.5 font-bold text-charcoal-dark">
              {[institution.state, institution.pincode].filter(Boolean).join(' - ') || '—'}
            </dd>
          </div>
          <div>
            <dt className="text-gray-muted">{t('labelAnnualCapacity')}</dt>
            <dd className="mt-0.5 font-bold tabular-nums text-charcoal-dark">
              {institution.annualCapacity} {t('studentsPerYr')}
            </dd>
          </div>
        </dl>
      </section>

      {/* 4. Vocational Trades & Specializations */}
      <section className="space-y-4 rounded-2xl border border-surface-border bg-white p-5 shadow-card sm:p-6">
        <h3 className="flex items-center gap-1.5 border-b border-gray-100 pb-2 text-xs font-bold uppercase tracking-wider text-teal-700">
          <BookOpen className="h-4 w-4 shrink-0 text-teal-600" aria-hidden="true" />
          <span>{t('labelTradesOffered')}</span>
        </h3>
        <div className="space-y-3">
          {institution.tradesOffered.length === 0 ? (
            <p className="text-xs text-gray-muted">{tp('noTradesListed')}</p>
          ) : (
            <div className="flex flex-wrap gap-2">
              {institution.tradesOffered.map((trade, idx) => (
                <span
                  key={`${trade}-${idx}`}
                  className="rounded-lg border border-teal-200 bg-teal-50 px-3 py-1 text-xs font-semibold text-teal-900"
                >
                  {trade}
                </span>
              ))}
            </div>
          )}

          <div className="pt-2 text-xs">
            <span className="font-semibold text-gray-muted">{t('labelAbout')}:</span>
            <p className="mt-1 leading-relaxed text-gray-text">{institution.about || '—'}</p>
          </div>
        </div>
      </section>
    </div>
  );
}
