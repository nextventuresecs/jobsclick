'use client';

import React from 'react';
import { useTranslations } from 'next-intl';
import { Button } from '@indian-job-portal/ui';
import { ProfileQrShareCard } from '../../common/ProfileQrShareCard';
import type { CompanyItem } from '../../../data/sampleCompanies';
import { QrCode } from 'lucide-react';

interface WalkInQrCardProps {
  readonly company: CompanyItem;
  readonly onOpenProfileEdit?: () => void;
}

export function WalkInQrCard({ company, onOpenProfileEdit }: WalkInQrCardProps) {
  const t = useTranslations('EmployerWorkspace');
  const tPolish = useTranslations('employerPolish');

  const publicSlug = company.slug?.trim() || '';
  if (!publicSlug) {
    return (
      <div className="mx-auto max-w-xl rounded-2xl border border-dashed border-surface-border bg-white p-6 text-center shadow-card sm:p-8">
        <QrCode className="mx-auto h-10 w-10 text-gray-muted" aria-hidden="true" />
        <h2 className="mt-3 text-base font-bold text-charcoal-dark">{tPolish('qrUnavailableTitle')}</h2>
        <p className="mt-1.5 text-xs leading-relaxed text-gray-muted">{tPolish('qrUnavailableDesc')}</p>
        {onOpenProfileEdit && (
          <Button
            type="button"
            variant="primary"
            size="sm"
            onClick={onOpenProfileEdit}
            className="mt-5 min-h-11"
          >
            {tPolish('qrCompleteProfileCta')}
          </Button>
        )}
      </div>
    );
  }

  const subtitleParts = [
    company.sector,
    company.enterpriseSize ? `${company.enterpriseSize} ${t('enterprise')}` : '',
  ].filter(Boolean);
  const locationParts = [company.address, company.city].filter(Boolean);

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <ProfileQrShareCard
        title={company.name}
        subtitle={subtitleParts.join(` ${tPolish('subtitleSeparator')} `)}
        path={`/company/${publicSlug}`}
        badgeText={tPolish('qrBadgeText')}
        description={tPolish('qrDescription')}
        downloadFileName={`${company.name}-walkin-poster`}
        isMsme={Boolean(company.isMsme)}
        udyamVerified={Boolean(company.udyamVerified ?? (company.verified && company.isMsme))}
        udyamOrAffiliation={company.udyamNumber}
        locationText={locationParts.join(', ')}
      />
    </div>
  );
}
