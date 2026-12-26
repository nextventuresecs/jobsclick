'use client';

import React from 'react';
import { useTranslations } from 'next-intl';
import type { SeekerProfileData } from '../../../data/sampleWorkspaces';
import {
  ArrowRight,
  Bookmark,
  Briefcase,
  Calendar,
  ChevronRight,
} from 'lucide-react';

interface SeekerHomeSidebarProps {
  readonly profile: SeekerProfileData;
  readonly applicationsCount: number;
  readonly savedJobsCount: number;
  readonly interviewsCount: number;
  readonly isOnboardingComplete: boolean;
  readonly canEditProfile?: boolean;
  readonly applicationsUnavailable?: boolean;
  readonly onOpenProfile: (step?: 0 | 1 | 2) => void;
  readonly onOpenActivity: (section: 'applied' | 'saved' | 'interviews') => void;
}

export function SeekerHomeSidebar({
  profile,
  applicationsCount,
  savedJobsCount,
  interviewsCount,
  isOnboardingComplete,
  canEditProfile = true,
  applicationsUnavailable = false,
  onOpenProfile,
  onOpenActivity,
}: SeekerHomeSidebarProps) {
  const t = useTranslations('SeekerWorkspace');
  const clampedStrength = Math.max(0, Math.min(100, profile.completionPercentage || 0));
  const initial = (profile.name?.trim().charAt(0) || 'U').toUpperCase();

  return (
    <aside className="space-y-4">
      {/* Profile Strength Card */}
      <div className="rounded-2xl border border-gray-200 bg-white p-5">
        <div className="flex items-center gap-3.5">
          <div className="grid size-14 shrink-0 place-items-center overflow-hidden rounded-full border border-gray-200 bg-[#FFF0E5]">
            {profile.avatar ? (
              <img
                src={profile.avatar}
                alt={profile.name}
                className="h-full w-full object-cover"
              />
            ) : (
              <span className="text-lg font-bold text-[#C2410C]">{initial}</span>
            )}
          </div>
          <div className="min-w-0">
            <h2 className="truncate text-base font-bold text-[#111827]">
              {profile.name || t('defaultRole')}
            </h2>
            <p className="truncate text-sm text-gray-600">
              {profile.currentRole || t('roleFresher')}
            </p>
            {(profile.city || profile.state) && (
              <p className="truncate text-xs text-gray-500">
                {[profile.city, profile.state].filter(Boolean).join(', ')}
              </p>
            )}
          </div>
        </div>

        <div className="mt-5">
          <div className="flex items-center justify-between text-xs font-semibold">
            <span className="text-gray-700">{t('profileStrengthLabel')}</span>
            <span className="text-[#C2410C]">{clampedStrength}%</span>
          </div>
          <div
            role="progressbar"
            aria-valuenow={clampedStrength}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label={t('profileStrengthLabel')}
            className="mt-2 h-2 w-full overflow-hidden rounded-full bg-gray-100"
          >
            <div
              className="h-full rounded-full bg-[#C2410C] transition-all duration-300"
              style={{ width: `${clampedStrength}%` }}
            />
          </div>
        </div>

        {canEditProfile && !profile.skills.length && (
          <button type="button" onClick={() => onOpenProfile(2)}
            className="mt-1 min-h-11 text-left text-sm font-medium text-[#C2410C] hover:underline">
            {t('addSkillsPrompt')}
          </button>
        )}
        <button
          type="button"
          onClick={() => onOpenProfile()}
          disabled={!canEditProfile}
          aria-disabled={!canEditProfile}
          className="mt-4 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-gray-200 bg-white px-4 text-sm font-semibold text-[#C2410C] transition-colors hover:border-[#C2410C]/40 hover:bg-orange-50/50 cursor-pointer disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-charcoal"
        >
          <span>{isOnboardingComplete ? t('editProfileCta') : t('completeProfileCta')}</span>
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      {/* My Activity Card */}
      <div className="rounded-2xl border border-gray-200 bg-white p-5">
        <h2 className="text-base font-bold text-[#111827]">{t('myActivityHeading')}</h2>
        <div className="mt-2 divide-y divide-gray-100">
          {(
            [
              {
                key: 'applied' as const,
                label: t('activityApplications'),
                count: applicationsUnavailable ? '—' : applicationsCount,
                Icon: Briefcase,
              },
              {
                key: 'saved' as const,
                label: t('activitySavedJobs'),
                count: savedJobsCount,
                Icon: Bookmark,
              },
              {
                key: 'interviews' as const,
                label: t('activityInterviews'),
                count: applicationsUnavailable ? '—' : interviewsCount,
                Icon: Calendar,
              },
            ] as const
          ).map(({ key, label, count, Icon }) => (
            <button
              key={key}
              type="button"
              onClick={() => onOpenActivity(key)}
              className="flex min-h-12 w-full items-center justify-between gap-3 py-2.5 text-left text-sm text-gray-700 transition-colors hover:text-[#111827] cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-charcoal"
            >
              <span className="flex items-center gap-3">
                <Icon className="h-4 w-4 text-gray-500" aria-hidden="true" />
                <span className="font-medium">{label}</span>
              </span>
              <span className="flex items-center gap-1.5 font-bold text-[#111827]">
                <span>{count}</span>
                <ChevronRight className="h-4 w-4 text-gray-400" aria-hidden="true" />
              </span>
            </button>
          ))}
        </div>
      </div>
    </aside>
  );
}
