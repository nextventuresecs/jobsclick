'use client';

import React from 'react';
import { useTranslations } from 'next-intl';
import { Button } from '@indian-job-portal/ui';
import type { SeekerProfileData } from '../../../data/sampleWorkspaces';
import {
  CheckCircle2,
  GraduationCap,
  MapPin,
  Printer,
  AlertCircle,
} from 'lucide-react';

interface SeekerHeaderProps {
  readonly profile: SeekerProfileData;
  readonly isOnboardingComplete: boolean;
  readonly onOpenCvPreview: () => void;
  readonly onCompleteProfile: () => void;
}

export function SeekerHeader({
  profile,
  isOnboardingComplete,
  onOpenCvPreview,
  onCompleteProfile,
}: SeekerHeaderProps) {
  const t = useTranslations('SeekerWorkspace');

  return (
    <div className="space-y-4">
      {/* Candidate Banner */}
      <div className="rounded-2xl border border-surface-border bg-white p-5 shadow-card sm:p-6 flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-4">
          <div className="h-16 w-16 shrink-0 overflow-hidden rounded-2xl border-2 border-brand-orange-light bg-gray-soft">
            {profile.avatar ? (
              <img
                src={profile.avatar}
                alt={profile.name}
                className="h-full w-full object-cover"
              />
            ) : (
              <div className="flex h-full w-full items-center justify-center bg-brand-orange-light text-xl font-bold text-brand-orange">
                {profile.name.charAt(0)}
              </div>
            )}
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-xl font-bold text-charcoal-dark sm:text-2xl">{profile.name}</h1>
              {profile.isVerified || profile.aadhaarVerified ? (
                <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-800">
                  <CheckCircle2 className="h-3 w-3 text-emerald-600" aria-hidden="true" />
                  <span>{t('verifiedCandidate')}</span>
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800">
                  <span>Unverified</span>
                </span>
              )}
              {profile.enrolledViaInstitution && (
                <span className="inline-flex items-center gap-1 rounded-full border border-teal-200 bg-teal-50 px-2.5 py-0.5 text-[11px] font-medium text-teal-800">
                  <GraduationCap className="h-3 w-3 text-teal-600" aria-hidden="true" />
                  <span>{t('enrolledVia')} {profile.enrolledViaInstitution}</span>
                </span>
              )}
              {profile.isSponsored && (
                <span
                  data-testid="seeker-sponsored-badge"
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 rounded-full"
                >
                  <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                  <span>{t('sponsoredBadge')}</span>
                </span>
              )}
            </div>
            <p className="mt-1 flex flex-wrap items-center gap-2 text-xs text-gray-muted">
              <span className="font-medium text-gray-text">{profile.currentRole || t('defaultRole')}</span>
              <span aria-hidden="true">•</span>
              <span className="flex items-center gap-1">
                <MapPin className="h-3.5 w-3.5 text-gray-muted" aria-hidden="true" />
                {profile.city}, {profile.state}
              </span>
              <span aria-hidden="true">•</span>
              <span className="font-mono text-gray-muted">ID: {profile.id}</span>
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4 sm:justify-end">
          <div className="sm:text-right">
            <span className="text-xs font-semibold text-gray-muted">{t('profileReadiness')}</span>
            <div className="mt-1 flex items-center gap-2">
              <div className="h-2.5 w-28 overflow-hidden rounded-full bg-gray-soft">
                <div
                  className="h-full rounded-full bg-emerald-600 transition-all duration-300"
                  style={{ width: `${profile.completionPercentage}%` }}
                />
              </div>
              <span className="text-xs font-bold text-charcoal-dark">{profile.completionPercentage}%</span>
            </div>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onOpenCvPreview}
            className="min-h-11 inline-flex items-center gap-1.5"
          >
            <Printer className="h-4 w-4 text-gray-text" aria-hidden="true" />
            <span>{t('digitalCv')}</span>
          </Button>
        </div>
      </div>

      {/* Onboarding Incomplete Alert Banner */}
      {!isOnboardingComplete && (
        <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-amber-950">
          <div className="flex items-center gap-3">
            <AlertCircle className="w-5 h-5 text-amber-600 shrink-0" />
            <div>
              <p className="text-xs font-bold">{t('onboardingIncompleteTitle')}</p>
              <p className="text-[11px] text-amber-800 mt-0.5">
                {t('onboardingIncompleteDesc')}
              </p>
            </div>
          </div>
          <Button
            type="button"
            variant="primary"
            size="sm"
            onClick={onCompleteProfile}
            className="shrink-0"
          >
            {t('completeProfileNow')}
          </Button>
        </div>
      )}
    </div>
  );
}
