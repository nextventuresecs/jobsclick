'use client';

import React from 'react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { Button } from '@indian-job-portal/ui';
import type { InstitutionProfileData } from '../../../data/sampleWorkspaces';
import {
  GraduationCap,
  ExternalLink,
  QrCode,
  Edit3,
  Upload,
  AlertCircle,
} from 'lucide-react';

interface InstitutionHeaderProps {
  readonly institution: InstitutionProfileData;
  readonly isOnboardingComplete: boolean;
  readonly onOpenProfileEdit: () => void;
  readonly onOpenBulkImport: () => void;
  readonly onOpenQrCode: () => void;
}

export function InstitutionHeader({
  institution,
  isOnboardingComplete,
  onOpenProfileEdit,
  onOpenBulkImport,
  onOpenQrCode,
}: InstitutionHeaderProps) {
  const t = useTranslations('InstitutionWorkspace');
  const tp = useTranslations('institutionPolish');
  const locationText = [institution.city, institution.state].filter(Boolean).join(', ');
  const metadataItems: Array<{ key: string; content: React.ReactNode }> = [];
  if (locationText) {
    metadataItems.push({ key: 'location', content: <span>{locationText}</span> });
  }
  if (institution.contactPerson?.trim()) {
    metadataItems.push({
      key: 'tpo',
      content: (
        <span>
          {t('tpo')} {institution.contactPerson}
          {institution.contactDesignation ? ` (${institution.contactDesignation})` : ''}
        </span>
      ),
    });
  }
  if (institution.annualCapacity) {
    metadataItems.push({
      key: 'capacity',
      content: (
        <span className="font-semibold tabular-nums text-teal-700">
          {t('capacityPrefix')} {institution.annualCapacity} {t('studentsPerYr')}
        </span>
      ),
    });
  }

  return (
    <div className="space-y-4">
      {/* Header card */}
      <div className="flex flex-col justify-between gap-4 rounded-2xl border border-surface-border bg-white p-4 shadow-card sm:p-6 lg:flex-row lg:items-center">
        <div className="flex min-w-0 items-start gap-3.5 sm:items-center sm:gap-4">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border-2 border-teal-200 bg-teal-50 sm:h-14 sm:w-14">
            <GraduationCap className="h-6 w-6 text-teal-600 sm:h-7 sm:w-7" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-lg font-bold tracking-tight text-charcoal-dark sm:text-xl lg:text-2xl">
                {institution.institutionName || t('tabProfile')}
              </h1>
              {institution.affiliation && (
                <span className="inline-flex items-center gap-1 rounded-full border border-teal-200 bg-teal-50 px-2.5 py-0.5 text-[11px] font-semibold text-teal-800">
                  <span>{institution.affiliation}</span>
                </span>
              )}
              {institution.affiliationCode && (
                <span className="rounded border border-gray-light bg-gray-soft px-2 py-0.5 font-mono text-[11px] tabular-nums text-gray-muted">
                  {tp('refPrefix')} {institution.affiliationCode}
                </span>
              )}
            </div>
            {isOnboardingComplete && metadataItems.length > 0 && (
              <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-gray-muted">
                {metadataItems.map((item, idx) => (
                  <span key={item.key} className="inline-flex items-center gap-x-2">
                    {idx > 0 && <span aria-hidden="true" className="text-gray-light">•</span>}
                    {item.content}
                  </span>
                ))}
              </p>
            )}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-center lg:shrink-0 lg:justify-end">
          {institution.slug && <Link
            href={`/institution/${institution.slug}`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl border border-surface-border px-3 py-2 text-xs font-semibold text-gray-text motion-safe:transition-colors hover:bg-gray-surface focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-charcoal"
          >
            <ExternalLink className="h-3.5 w-3.5 shrink-0 text-gray-muted" aria-hidden="true" />
            <span>{t('viewPublicProfile')}</span>
          </Link>}

          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={!institution.slug}
            onClick={onOpenQrCode}
            className="inline-flex min-h-11 items-center justify-center gap-1.5"
          >
            <QrCode className="h-4 w-4 shrink-0 text-brand-orange" aria-hidden="true" />
            <span>{t('campusQr')}</span>
          </Button>

          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onOpenProfileEdit}
            className="col-span-2 inline-flex min-h-11 items-center justify-center gap-1.5"
          >
            <Edit3 className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{t('editProfile')}</span>
          </Button>

          <Button
            type="button"
            variant="primary"
            size="sm"
            onClick={onOpenBulkImport}
            className="col-span-2 inline-flex min-h-11 items-center justify-center gap-1.5 sm:col-span-1"
          >
            <Upload className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{t('bulkStudentOnboarding')}</span>
          </Button>
        </div>
      </div>

      {/* Onboarding Incomplete Alert Banner */}
      {!isOnboardingComplete && (
        <div
          role="status"
          className="flex flex-col justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-amber-950 sm:flex-row sm:items-center"
        >
          <div className="flex items-start gap-3 sm:items-center">
            <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600 sm:mt-0" aria-hidden="true" />
            <div>
              <p className="text-xs font-bold">{t('alertIncompleteTitle')}</p>
              <p className="mt-0.5 text-[11px] text-amber-800">
                {t('alertIncompleteDesc')}
              </p>
            </div>
          </div>
          <Button
            type="button"
            variant="primary"
            size="sm"
            onClick={onOpenProfileEdit}
            className="min-h-11 shrink-0"
          >
            {t('btnCompleteProfileNow')}
          </Button>
        </div>
      )}
    </div>
  );
}
