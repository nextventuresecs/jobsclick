'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { Button } from '@indian-job-portal/ui';
import type { CompanyItem } from '../../../data/sampleCompanies';
import { useWalletBalance } from '../../wallet/useWalletBalance';
import { RechargeModal } from '../../wallet/RechargeModal';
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
  const tWallet = useTranslations('wallet');
  const { balance, isLoading: isBalanceLoading } = useWalletBalance();
  const [isRechargeOpen, setIsRechargeOpen] = useState(false);

  return (
    <div className="space-y-4">
      {!isOnboardingComplete && (
        <div className="p-4 bg-orange-50 border border-orange-200 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-4 animate-in fade-in">
          <div className="flex items-start gap-3">
            <AlertCircle className="w-5 h-5 text-brand-orange shrink-0 mt-0.5" />
            <div>
              <h2 className="text-sm font-bold text-orange-950">
                {t('onboardingIncompleteTitle')}
              </h2>
              <p className="text-xs text-orange-800 mt-0.5">
                {t('onboardingIncompleteDesc')}
              </p>
            </div>
          </div>
          <Button
            variant="primary"
            size="sm"
            onClick={onOpenProfileEdit}
            className="shrink-0"
          >
            {t('completeOnboardingNow')}
          </Button>
        </div>
      )}

      <div className="flex flex-col justify-between gap-5 rounded-2xl border border-surface-border bg-white p-5 shadow-card sm:flex-row sm:items-center sm:p-6">
        <div className="flex items-center gap-4">
          <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl border-2 border-brand-orange-light bg-brand-orange-subtle">
            <Building2 className="h-8 w-8 text-brand-orange" aria-hidden="true" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-xl font-bold text-charcoal-dark sm:text-2xl">{company.name}</h1>
              {company.udyamVerified ?? (company.verified && company.isMsme) ? (
                <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full">
                  <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                  <span>{t('verifiedMsmeBadge')}</span>
                </span>
              ) : company.isMsme ? (
                <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-800 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded-full">
                  <span>Unverified</span>
                </span>
              ) : null}
              {company.isDpiitStartup && (
                <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-blue-800 bg-blue-50 border border-blue-200 px-2 py-0.5 rounded-full">
                  <Award className="w-3 h-3 text-blue-600" />
                  <span>{t('dpiitBadge')}</span>
                </span>
              )}
            </div>
            <p className="text-xs text-gray-500 mt-1 flex flex-wrap items-center gap-2">
              {company.udyamNumber && (
                <span className="font-mono text-gray-700 font-semibold">{company.udyamNumber}</span>
              )}
              <span>•</span>
              <span>{company.enterpriseSize} {t('enterprise')}</span>
              <span>•</span>
              <span>{company.ownershipType}</span>
              <span>•</span>
              <span>{company.city}, {company.state}</span>
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {/* Wallet Balance Badge & Recharge */}
          <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-sky-50 dark:bg-sky-950/40 border border-sky-200 dark:border-sky-800">
            <CreditCard className="w-4 h-4 text-sky-600 dark:text-sky-400" />
            <span className="text-xs font-semibold text-sky-900 dark:text-sky-200">
              {isBalanceLoading ? '...' : `${balance ?? 0} ${tWallet('credits')}`}
            </span>
            <button
              type="button"
              onClick={() => setIsRechargeOpen(true)}
              className="text-[11px] font-bold px-2 py-0.5 rounded-md bg-sky-600 hover:bg-sky-700 text-white transition-colors cursor-pointer"
            >
              {tWallet('rechargeButton')}
            </button>
          </div>

          <Link
            href={`/company/${company.slug || company.id}`}
            target="_blank"
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-gray-200 text-xs font-semibold text-gray-700 hover:bg-gray-50 transition-colors"
          >
            <ExternalLink className="w-3.5 h-3.5 text-gray-500" />
            <span>{t('viewPublicProfile')}</span>
          </Link>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onOpenProfileEdit}
            className="inline-flex items-center gap-1.5"
          >
            <Edit3 className="w-4 h-4 text-gray-600" />
            <span>{t('editProfile')}</span>
          </Button>
          <Button
            type="button"
            variant="primary"
            size="sm"
            onClick={onOpenPostJob}
            className="inline-flex items-center gap-1.5"
          >
            <PlusCircle className="w-4 h-4" />
            <span>{t('postVacancy')}</span>
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onOpenQrPoster}
            className="inline-flex items-center gap-1.5"
          >
            <QrCode className="w-4 h-4" />
            <span>{t('walkinQr')}</span>
          </Button>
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
