'use client';

import React from 'react';
import Link from 'next/link';
import { useLocale, useTranslations } from 'next-intl';
import type { JobItem } from '../../../data/sampleJobs';
import {
  formatFallbackEnumLabel,
  getEmploymentTypeKey,
  getExperienceLevelKey,
} from '../../../lib/job-enum-labels';
import {
  Banknote,
  Bookmark,
  Briefcase,
  Cpu,
  HeartPulse,
  MapPin,
  Palette,
  ShoppingBag,
  Truck,
  Wrench,
} from 'lucide-react';

interface SeekerJobCardProps {
  readonly job: JobItem;
  readonly isSaved?: boolean;
  readonly onToggleSave?: (jobId: string) => void;
}



function getCategoryVisual(category: JobItem['category']) {
  switch (category) {
    case 'technology':
      return { bg: 'bg-blue-50 text-blue-600', Icon: Cpu };
    case 'healthcare_services':
      return { bg: 'bg-rose-50 text-rose-600', Icon: HeartPulse };
    case 'logistics_supply':
      return { bg: 'bg-emerald-50 text-emerald-600', Icon: Truck };
    case 'sales_operations':
      return { bg: 'bg-amber-50 text-amber-600', Icon: ShoppingBag };
    case 'creative_services':
      return { bg: 'bg-purple-50 text-purple-600', Icon: Palette };
    case 'manufacturing':
    default:
      return { bg: 'bg-sky-50 text-sky-600', Icon: Wrench };
  }
}

export function formatRelativePosted(
  postedDate: string,
  t: ReturnType<typeof useTranslations>,
  locale: string
): string {
  const date = new Date(postedDate);
  if (!Number.isFinite(date.valueOf())) return '';
  const diffMs = Date.now() - date.getTime();
  const diffHours = Math.floor(diffMs / 3_600_000);
  if (diffHours < 1) return t('postedJustNow');
  if (diffHours < 24) return t('postedHoursAgo', { hours: diffHours });
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays <= 7) return t('postedDaysAgo', { days: diffDays });
  return new Intl.DateTimeFormat(`${locale}-IN`, {
    day: 'numeric',
    month: 'short',
  }).format(date);
}

export function SeekerJobCard({
  job,
  isSaved = false,
  onToggleSave,
}: SeekerJobCardProps) {
  const t = useTranslations('SeekerWorkspace');
  const jobsT = useTranslations('JobsPage');
  const jobDetailT = useTranslations('JobDetail');
  const locale = useLocale();
  const number = new Intl.NumberFormat(`${locale}-IN`);

  const jobsPath = locale === 'hi' ? '/hi/jobs' : '/jobs';
  const detailHref = `${jobsPath}/${encodeURIComponent(job.slug || job.id)}`;

  const { bg, Icon } = getCategoryVisual(job.category);


  const salaryText =
    job.salaryMin > 0 && job.salaryMax > 0
      ? t('monthlyPayRange', {
          min: number.format(job.salaryMin),
          max: number.format(job.salaryMax),
        })
      : t('monthlyPayUnlisted');

  const expKey = getExperienceLevelKey(job.experienceLevel);
  const experienceText =
    !job.experienceLevel || expKey === 'fresher'
      ? t('experienceFresher')
      : expKey
        ? jobDetailT(expKey)
        : formatFallbackEnumLabel(job.experienceLevel);

  const empKey = getEmploymentTypeKey(job.employmentType);
  const employmentText = empKey
    ? jobsT(empKey)
    : job.employmentType
      ? formatFallbackEnumLabel(job.employmentType)
      : '';

  const postedText = formatRelativePosted(job.postedDate, t, locale);
  const primaryTags = [
    employmentText,
    ...job.skills.slice(0, 2),
  ].filter(Boolean);

  return (
    <article className="group relative rounded-2xl border border-gray-200 bg-white p-3 transition-all hover:border-gray-300 hover:shadow-sm sm:px-4">
      <div className="flex items-start gap-3.5">
        {/* Category / Logo Tile */}
        <div
          aria-hidden="true"
          className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${bg}`}
        >
          <Icon className="h-6 w-6" />
        </div>

        {/* Title & Company */}
        <div className="min-w-0 flex-1">
          <h3 className="break-words text-[16px] font-bold leading-snug text-[#111827] sm:text-[17px]">
            <Link
              href={detailHref}
              className="rounded after:absolute after:inset-0 after:rounded-2xl hover:text-[#C2410C] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-charcoal"
            >
              {job.title}
            </Link>
          </h3>

          <div className="mt-0.5 flex items-center gap-1.5 text-sm text-gray-600">
            <span className="truncate font-medium">{job.companyName}</span>

          </div>
        </div>

        {/* Save Bookmark Button */}
        {onToggleSave && (
          <button
            type="button"
            onClick={() => onToggleSave(job.slug || job.id)}
            aria-label={isSaved ? t('unsaveJob') : t('saveJob')}
            aria-pressed={isSaved}
            className={`relative z-10 -mr-1.5 -mt-1 grid size-11 shrink-0 place-items-center rounded-full transition-colors cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-charcoal ${
              isSaved
                ? 'bg-orange-50 text-[#C2410C]'
                : 'text-gray-400 hover:bg-gray-100 hover:text-gray-700'
            }`}
          >
            <Bookmark
              className="h-5 w-5"
              fill={isSaved ? 'currentColor' : 'none'}
              aria-hidden="true"
            />
          </button>
        )}
      </div>

      {/* Metadata Row */}
      <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-2 text-[13px] text-gray-600 sm:text-sm">
        <span className="inline-flex items-center gap-1.5">
          <MapPin className="h-4 w-4 shrink-0 text-gray-400" aria-hidden="true" />
          <span>{job.district || job.location}</span>
        </span>
        <span className="inline-flex items-center gap-1.5 font-semibold text-[#111827]">
          <Banknote className="h-4 w-4 shrink-0 text-gray-400" aria-hidden="true" />
          <span>{salaryText}</span>
        </span>
        <span className="inline-flex items-center gap-1.5">
          <Briefcase className="h-4 w-4 shrink-0 text-gray-400" aria-hidden="true" />
          <span>{experienceText}</span>
        </span>
      </div>

      {/* Calm Neutral Tags + Posted Time */}
      <div className="mt-2 flex items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {primaryTags.slice(0, 3).map((tag) => (
            <span
              key={tag}
              className="rounded-lg bg-gray-100 px-2.5 py-1 text-xs font-medium text-gray-700"
            >
              {tag}
            </span>
          ))}
        </div>

        <div className="flex shrink-0 flex-col items-end gap-1 sm:flex-row sm:gap-4">
        {postedText && (
          <time
            dateTime={job.postedDate}
            className="shrink-0 text-xs font-medium text-gray-500"
          >
            {postedText}
          </time>
        )}
          <span aria-hidden="true" className="text-xs font-semibold text-[#C2410C] group-hover:underline">{t('viewJobLink')} →</span>
        </div>
      </div>
    </article>
  );
}
