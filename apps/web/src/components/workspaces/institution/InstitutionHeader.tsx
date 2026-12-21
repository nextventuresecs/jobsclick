'use client';

import React from 'react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { Button } from '@indian-job-portal/ui';
import type { InstitutionProfileData } from '../../../data/sampleWorkspaces';
import {
  GraduationCap,
  CheckCircle2,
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

  return (
    <div className="space-y-4">
      {/* Header card */}
      <div className="flex flex-col justify-between gap-5 rounded-2xl border border-surface-border bg-white p-5 shadow-card sm:flex-row sm:items-center sm:p-6">
        <div className="flex items-center gap-4">
          <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl border-2 border-teal-200 bg-teal-50">
            <GraduationCap className="h-8 w-8 text-teal-600" aria-hidden="true" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-xl font-bold text-charcoal-dark sm:text-2xl">
                {institution.institutionName}
              </h1>
              <span className="inline-flex items-center gap-1 rounded-full border border-teal-200 bg-teal-50 px-2.5 py-0.5 text-[11px] font-semibold text-teal-800">
                <CheckCircle2 className="h-3 w-3 text-teal-600" aria-hidden="true" />
                <span>{institution.affiliation}</span>
              </span>
              <span className="rounded border border-gray-light bg-gray-soft px-2 py-0.5 font-mono text-[11px] text-gray-muted">
                Ref: {institution.affiliationCode}
              </span>
            </div>
            <p className="mt-1 flex flex-wrap items-center gap-2 text-xs text-gray-muted">
              <span>{institution.city}, {institution.state}</span>
              <span aria-hidden="true">•</span>
              <span>{t('tpo')} {institution.contactPerson} ({institution.contactDesignation})</span>
              <span aria-hidden="true">•</span>
              <span className="font-semibold text-teal-700">{t('capacityPrefix')} {institution.annualCapacity} {t('studentsPerYr')}</span>
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <Link
            href={`/institution/${institution.slug || institution.id}`}
            target="_blank"
            className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-surface-border px-3.5 py-2 text-xs font-semibold text-gray-text transition-colors duration-150 hover:bg-gray-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-orange/40"
          >
            <ExternalLink className="h-3.5 w-3.5 text-gray-muted" aria-hidden="true" />
            <span>{t('viewPublicProfile')}</span>
          </Link>

          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onOpenQrCode}
            className="inline-flex items-center gap-1.5"
          >
            <QrCode className="w-4 h-4 text-brand-orange" />
            <span>{t('campusQr')}</span>
          </Button>

          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onOpenProfileEdit}
            className="inline-flex items-center gap-1.5"
          >
            <Edit3 className="w-4 h-4" />
            <span>{t('editProfile')}</span>
          </Button>

          <Button
            type="button"
            variant="primary"
            size="sm"
            onClick={onOpenBulkImport}
            className="inline-flex items-center gap-1.5"
          >
            <Upload className="w-4 h-4" />
            <span>{t('bulkStudentOnboarding')}</span>
          </Button>
        </div>
      </div>

      {/* Onboarding Incomplete Alert Banner */}
      {!isOnboardingComplete && (
        <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-amber-950">
          <div className="flex items-center gap-3">
            <AlertCircle className="w-5 h-5 text-amber-600 shrink-0" />
            <div>
              <p className="text-xs font-bold">{t('alertIncompleteTitle')}</p>
              <p className="text-[11px] text-amber-800 mt-0.5">
                {t('alertIncompleteDesc')}
              </p>
            </div>
          </div>
          <Button
            type="button"
            variant="primary"
            size="sm"
            onClick={onOpenProfileEdit}
            className="shrink-0"
          >
            {t('btnCompleteProfileNow')}
          </Button>
        </div>
      )}
    </div>
  );
}
