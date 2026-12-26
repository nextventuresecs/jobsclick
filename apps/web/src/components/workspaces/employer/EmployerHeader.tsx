'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { Button } from '@indian-job-portal/ui';
import type { CompanyItem } from '../../../data/sampleCompanies';
import { useWalletBalance } from '../../wallet/useWalletBalance';
import { RechargeModal } from '../../wallet/RechargeModal';
import {
  formatFallbackEnumLabel,
  getEnterpriseSizeKey,
  getOwnershipTypeKey,
} from '../../../lib/job-enum-labels';
import {
  Building2,
  CheckCircle2,
  Award,
  ExternalLink,
  Edit3,
  PlusCircle,
  QrCode,
  AlertCircle,
  CreditCard,
  MapPin,
} from 'lucide-react';

interface EmployerHeaderProps {
  readonly company: CompanyItem;
  readonly isOnboardingComplete: boolean;
  readonly onOpenProfileEdit: () => void;
  readonly onOpenPostJob: () => void;
  readonly onOpenQrPoster: () => void;
}

export function EmployerHeader({
  company,
  isOnboardingComplete,
  onOpenProfileEdit,
  onOpenPostJob,
  onOpenQrPoster,
}: EmployerHeaderProps) {
  const t = useTranslations('EmployerWorkspace');
  const tAdmin = useTranslations('AdminWorkspace');
  const tPolish = useTranslations('employerPolish');
  const tWallet = useTranslations('wallet');
  const { balance, isLoading: isBalanceLoading } = useWalletBalance();
  const [isRechargeOpen, setIsRechargeOpen] = useState(false);

  const isUdyamVerified = Boolean(company.udyamVerified ?? (company.verified && company.isMsme));
  const locationParts = [company.city, company.state].filter(Boolean);
  const locationText = locationParts.join(', ');
  const publicSlug = company.slug?.trim() || '';

  const SIZE_ADMIN_KEYS = {
    micro: 'sizeMicro',
    small: 'sizeSmall',
    medium: 'sizeMedium',
    large: 'sizeLarge',
  } as const;
  const OWNERSHIP_ADMIN_KEYS = {
    proprietorship: 'ownershipProprietorship',
    partnership: 'ownershipPartnership',
    privateLimited: 'ownershipPrivateLimited',
    llp: 'ownershipLlp',
    publicLimited: 'ownershipPublicLimited',
    cooperative: 'ownershipCooperative',
    trust: 'ownershipTrust',
  } as const;
  const sizeKey = getEnterpriseSizeKey(company.enterpriseSize);
  const sizeText = sizeKey ? tAdmin(SIZE_ADMIN_KEYS[sizeKey]) : company.enterpriseSize;
  const sizeLabel = sizeText ? `${sizeText} ${t('enterprise')}` : '';

  const ownershipKey = getOwnershipTypeKey(company.ownershipType);
  const ownershipText = ownershipKey
    ? tAdmin(OWNERSHIP_ADMIN_KEYS[ownershipKey])
    : company.ownershipType
      ? formatFallbackEnumLabel(company.ownershipType)
      : '';

  const metadataItems: Array<{ key: string; content: React.ReactNode }> = [];
  if (company.udyamNumber?.trim()) {
    metadataItems.push({
      key: 'udyam',
      content: <span className="font-mono font-semibold text-charcoal">{company.udyamNumber}</span>,
    });
  }
  if (sizeLabel) {
    metadataItems.push({ key: 'size', content: <span>{sizeLabel}</span> });
  }
  if (ownershipText) {
    metadataItems.push({ key: 'ownership', content: <span>{ownershipText}</span> });
  }
  if (locationText) {
    metadataItems.push({
      key: 'location',
      content: (
        <span className="inline-flex items-center gap-1">
          <MapPin className="h-3 w-3 shrink-0 text-gray-muted" aria-hidden="true" />
          <span>{locationText}</span>
        </span>
      ),
    });
  }

  return (
    <div className="space-y-4">
      {!isOnboardingComplete && (
        <div
          role="region"
          aria-label={t('onboardingIncompleteTitle')}
          className="flex flex-col justify-between gap-4 rounded-2xl border border-orange-200 border-l-4 border-l-brand-orange bg-brand-orange-subtle p-4 sm:flex-row sm:items-center sm:px-5"
        >
          <div className="flex items-start gap-3">
            <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-brand-orange" aria-hidden="true" />
            <div className="min-w-0">
              <h2 className="text-sm font-bold text-orange-950">
                {t('onboardingIncompleteTitle')}
              </h2>
              <p className="mt-0.5 text-xs leading-relaxed text-orange-900/90">
                {t('onboardingIncompleteDesc')}
              </p>
            </div>
          </div>
          <Button
            type="button"
            variant="primary"
            size="sm"
            onClick={onOpenProfileEdit}
            className="min-h-11 shrink-0 w-full justify-center sm:w-auto"
          >
            {t('completeOnboardingNow')}
          </Button>
        </div>
      )}

      <div className="rounded-2xl border border-surface-border bg-white shadow-card overflow-hidden">
        <div className="h-1 w-full bg-brand-orange" aria-hidden="true" />
        <div className="flex flex-col gap-5 p-4 sm:p-6 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex min-w-0 items-start gap-3.5 sm:items-center sm:gap-4">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-brand-orange-light bg-brand-orange-subtle sm:h-14 sm:w-14 sm:rounded-2xl">
              <Building2 className="h-6 w-6 text-brand-orange sm:h-7 sm:w-7" aria-hidden="true" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="truncate text-lg font-bold tracking-tight text-charcoal-dark sm:text-2xl">
                  {company.name || t('tabProfile')}
                </h1>
                {isUdyamVerified ? (
                  <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-800">
                    <CheckCircle2 className="h-3 w-3 text-emerald-600" aria-hidden="true" />
                    <span>{t('verifiedMsmeBadge')}</span>
                  </span>
                ) : company.isMsme ? (
                  <span className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800">
                    <span>{tPolish('badgeUnverified')}</span>
                  </span>
                ) : null}
                {company.isDpiitStartup && (
                  <span className="inline-flex items-center gap-1 rounded-full border border-blue-200 bg-blue-50 px-2.5 py-0.5 text-[11px] font-semibold text-blue-800">
                    <Award className="h-3 w-3 text-blue-600" aria-hidden="true" />
                    <span>{t('dpiitBadge')}</span>
                  </span>
                )}
              </div>

              {metadataItems.length > 0 && (
                <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-gray-muted">
                  {metadataItems.map((item, idx) => (
                    <React.Fragment key={item.key}>
                      {idx > 0 && <span aria-hidden="true" className="text-gray-light">•</span>}
                      {item.content}
                    </React.Fragment>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className="flex flex-col gap-2.5 border-t border-surface-border pt-4 lg:items-end lg:border-t-0 lg:pt-0">
            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-sky-200 bg-sky-50 px-3 py-1.5">
                <CreditCard className="h-4 w-4 shrink-0 text-sky-600" aria-hidden="true" />
                <span className="text-xs font-semibold tabular-nums text-sky-900">
                  {isBalanceLoading ? '…' : `${balance ?? 0} ${tWallet('credits')}`}
                </span>
                <button
                  type="button"
                  onClick={() => setIsRechargeOpen(true)}
                  className="inline-flex min-h-12 items-center rounded-lg bg-sky-600 px-3 py-1 text-[11px] font-bold text-white transition-colors hover:bg-sky-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-600 focus-visible:ring-offset-1 cursor-pointer"
                >
                  {tWallet('rechargeButton')}
                </button>
              </div>

              {publicSlug ? (
                <Link
                  href={`/company/${publicSlug}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={tPolish('openPublicProfile')}
                  className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-surface-border bg-white px-3 py-2 text-xs font-semibold text-charcoal transition-colors hover:bg-gray-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-orange/40"
                >
                  <ExternalLink className="h-3.5 w-3.5 text-gray-muted" aria-hidden="true" />
                  <span>{t('viewPublicProfile')}</span>
                </Link>
              ) : (
                <span
                  title={tPolish('publicProfilePending')}
                  className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-dashed border-surface-border bg-gray-surface px-3 py-2 text-xs font-medium text-gray-muted"
                >
                  <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{t('viewPublicProfile')}</span>
                </span>
              )}
            </div>

            <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-center">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={onOpenProfileEdit}
                className="min-h-11 justify-center gap-1.5"
              >
                <Edit3 className="h-4 w-4 text-gray-muted" aria-hidden="true" />
                <span>{t('editProfile')}</span>
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={onOpenQrPoster}
                className="min-h-11 justify-center gap-1.5"
              >
                <QrCode className="h-4 w-4 text-gray-muted" aria-hidden="true" />
                <span>{t('walkinQr')}</span>
              </Button>
              <Button
                type="button"
                variant="primary"
                size="sm"
                onClick={onOpenPostJob}
                className="col-span-2 min-h-11 justify-center gap-1.5 sm:col-span-1"
              >
                <PlusCircle className="h-4 w-4" aria-hidden="true" />
                <span>{t('postVacancy')}</span>
              </Button>
            </div>
          </div>
        </div>
      </div>

      <RechargeModal
        isOpen={isRechargeOpen}
        onClose={() => setIsRechargeOpen(false)}
        currentBalance={balance ?? 0}
        user={{
          id: company.id,
          companyName: company.name,
          phone: company.phone,
          email: company.email,
        }}
      />
    </div>
  );
}
