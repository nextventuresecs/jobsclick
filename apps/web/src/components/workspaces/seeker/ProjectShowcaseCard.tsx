'use client';

import React, { useState } from 'react';
import { useTranslations } from 'next-intl';
import {
  isSafePublicUrl,
  scrubPublicText,
  type PortfolioItem,
} from '@indian-job-portal/validation';
import { ArrowUpRight, FolderPlus, Pencil, Sparkles, Trash2 } from 'lucide-react';

const DESCRIPTION_EXPAND_THRESHOLD = 140;
const MAX_VISIBLE_SKILLS = 6;

export interface ProjectShowcaseCardProps {
  readonly item: PortfolioItem;
  readonly featured?: boolean;
  readonly editable?: boolean;
  readonly onEdit?: (item: PortfolioItem) => void;
  readonly onDelete?: (id: string) => void;
}

export interface ProjectsShowcaseSectionProps {
  readonly items: readonly PortfolioItem[];
  readonly editable?: boolean;
  readonly onAdd?: () => void;
  readonly onEdit?: (item: PortfolioItem) => void;
  readonly onDelete?: (id: string) => void;
}

function formatCompletionDate(
  month?: number,
  year?: number,
): string | null {
  if (!year) return null;
  if (month && month >= 1 && month <= 12) {
    return `${String(month).padStart(2, '0')}/${year}`;
  }
  return String(year);
}

function ArchitecturalFallbackBanner({
  title,
  featured,
}: {
  readonly title: string;
  readonly featured: boolean;
}) {
  return (
    <div
      className={`relative h-full w-full overflow-hidden bg-[#0F172A] ${
        featured ? 'bg-gradient-to-br from-[#0F172A] via-[#1E293B] to-[#0F172A]' : ''
      }`}
      aria-hidden="true"
    >
      <svg
        viewBox="0 0 640 400"
        preserveAspectRatio="xMidYMid slice"
        className="h-full w-full"
        role="img"
        aria-label={title}
      >
        <defs>
          <linearGradient id="atelier-slate" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#0F172A" />
            <stop offset="60%" stopColor="#1E293B" />
            <stop offset="100%" stopColor="#0F172A" />
          </linearGradient>
          <pattern
            id="atelier-grid"
            width="40"
            height="40"
            patternUnits="userSpaceOnUse"
          >
            <path
              d="M 40 0 L 0 0 0 40"
              fill="none"
              stroke="#E2E8F0"
              strokeOpacity="0.08"
              strokeWidth="1"
            />
          </pattern>
        </defs>
        <rect width="640" height="400" fill="url(#atelier-slate)" />
        <rect width="640" height="400" fill="url(#atelier-grid)" />
        <circle cx="515" cy="95" r="110" fill="#C2410C" fillOpacity="0.16" />
        <circle cx="515" cy="95" r="56" fill="none" stroke="#C2410C" strokeOpacity="0.45" strokeWidth="1.5" />
        <path
          d="M0 310 L170 210 L320 275 L480 155 L640 235 L640 400 L0 400 Z"
          fill="#C2410C"
          fillOpacity="0.12"
        />
        <path
          d="M0 310 L170 210 L320 275 L480 155 L640 235"
          fill="none"
          stroke="#C2410C"
          strokeOpacity="0.6"
          strokeWidth="2"
        />
        <rect x="44" y="54" width="64" height="4" rx="2" fill="#C2410C" />
        <rect x="44" y="68" width="128" height="2" rx="1" fill="#E2E8F0" fillOpacity="0.28" />
        <rect x="44" y="346" width="96" height="2" rx="1" fill="#E2E8F0" fillOpacity="0.22" />
      </svg>
    </div>
  );
}

export function ProjectShowcaseCard({
  item,
  featured = false,
  editable = false,
  onEdit,
  onDelete,
}: ProjectShowcaseCardProps) {
  const t = useTranslations('SeekerWorkspace');
  const [expanded, setExpanded] = useState(false);

  const isFeaturedCard = featured || item.isFeatured;
  const rawCoverUrl = item.mediaUrls[0];
  const safeCoverUrl = isSafePublicUrl(rawCoverUrl) ? rawCoverUrl : null;
  const safeExternalUrl = isSafePublicUrl(item.externalUrl) ? item.externalUrl : null;

  const cleanTitle = scrubPublicText(item.title);
  const cleanDescription = item.description ? scrubPublicText(item.description) : '';
  const shouldClampToggle = cleanDescription.length > DESCRIPTION_EXPAND_THRESHOLD;

  const completedLabel = formatCompletionDate(item.completedMonth, item.completedYear);
  const showClientName =
    Boolean(item.clientDisplayConfirmed) && Boolean(item.clientName?.trim());
  const cleanClientName = showClientName
    ? scrubPublicText(item.clientName!.trim())
    : null;

  const visibleSkills = item.skills.slice(0, MAX_VISIBLE_SKILLS);
  const extraSkillsCount = Math.max(0, item.skills.length - visibleSkills.length);

  return (
    <article
      className={`group flex h-full flex-col overflow-hidden border border-[#E2E8F0] bg-[#FFFFFF] transition-[transform,box-shadow,border-color] duration-200 hover:-translate-y-0.5 hover:border-[#C2410C]/40 hover:shadow-[0_12px_32px_-16px_rgba(15,23,42,0.22)] motion-reduce:transition-none motion-reduce:hover:translate-y-0 ${
        isFeaturedCard ? 'rounded-3xl sm:col-span-2' : 'rounded-2xl'
      }`}
    >
      <div
        className={`relative w-full overflow-hidden bg-[#0F172A] ${
          isFeaturedCard ? 'aspect-[16/10] md:aspect-[21/9]' : 'aspect-[16/10]'
        }`}
      >
        {safeCoverUrl ? (
          <img
            src={safeCoverUrl}
            alt={cleanTitle}
            loading="lazy"
            referrerPolicy="no-referrer"
            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.02] motion-reduce:transition-none motion-reduce:group-hover:scale-100"
          />
        ) : (
          <ArchitecturalFallbackBanner title={cleanTitle} featured={isFeaturedCard} />
        )}

        {item.isFeatured && (
          <span className="absolute left-3.5 top-3.5 inline-flex items-center gap-1.5 rounded-full bg-[#C2410C] px-3 py-1 text-[11px] font-semibold tracking-wide text-[#FFFFFF] shadow-sm">
            <Sparkles className="h-3 w-3" aria-hidden="true" />
            <span>{t('projectFeaturedBadge')}</span>
          </span>
        )}

        {editable && (onEdit || onDelete) && (
          <div className="absolute right-3 top-3 flex items-center gap-1.5">
            {onEdit && (
              <button
                type="button"
                onClick={() => onEdit(item)}
                aria-label={`${t('editProfile')}: ${cleanTitle}`}
                className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-xl border border-[#E2E8F0] bg-[#FFFFFF]/95 text-[#0F172A] shadow-sm backdrop-blur-sm transition-colors hover:border-[#C2410C]/40 hover:text-[#C2410C] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C2410C] motion-reduce:transition-none cursor-pointer"
              >
                <Pencil className="h-4 w-4" aria-hidden="true" />
              </button>
            )}
            {onDelete && (
              <button
                type="button"
                onClick={() => onDelete(item.id)}
                aria-label={`${t('removeEntry')}: ${cleanTitle}`}
                className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-xl border border-[#E2E8F0] bg-[#FFFFFF]/95 text-[#DC2626] shadow-sm backdrop-blur-sm transition-colors hover:border-[#DC2626]/40 hover:bg-[#FEF2F2] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DC2626] motion-reduce:transition-none cursor-pointer"
              >
                <Trash2 className="h-4 w-4" aria-hidden="true" />
              </button>
            )}
          </div>
        )}
      </div>

      <div className={`flex flex-1 flex-col gap-3 ${isFeaturedCard ? 'p-5 sm:p-6' : 'p-4 sm:p-5'}`}>
        <div className="space-y-1.5">
          {(completedLabel || cleanClientName) && (
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs font-medium text-[#64748B]">
              {completedLabel && (
                <span className="tabular-nums text-[#0F172A]/70">{completedLabel}</span>
              )}
              {completedLabel && cleanClientName && (
                <span aria-hidden="true" className="text-[#CBD5E1]">
                  ·
                </span>
              )}
              {cleanClientName && (
                <span className="truncate font-semibold text-[#0F172A]/80">
                  {cleanClientName}
                </span>
              )}
            </div>
          )}

          <h3
            className={`font-bold leading-snug tracking-tight text-[#0F172A] ${
              isFeaturedCard ? 'text-lg sm:text-xl' : 'text-base sm:text-lg'
            }`}
          >
            {cleanTitle}
          </h3>
        </div>

        {cleanDescription && (
          <div className="space-y-1.5">
            <p
              className={`text-sm leading-relaxed text-[#475569] ${
                !expanded && shouldClampToggle ? 'line-clamp-3' : ''
              }`}
            >
              {cleanDescription}
            </p>
            {shouldClampToggle && (
              <button
                type="button"
                onClick={() => setExpanded((prev) => !prev)}
                aria-expanded={expanded}
                className="inline-flex min-h-11 items-center text-xs font-semibold text-[#C2410C] underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C2410C] cursor-pointer"
              >
                {expanded ? t('projectReadLess') : t('projectReadMore')}
              </button>
            )}
          </div>
        )}

        {visibleSkills.length > 0 && (
          <ul className="flex flex-wrap items-center gap-1.5 pt-0.5">
            {visibleSkills.map((skill) => (
              <li
                key={skill}
                className="inline-flex rounded-full border border-[#E2E8F0] bg-[#FAFAFA] px-2.5 py-1 text-[11px] font-medium text-[#334155]"
              >
                {scrubPublicText(skill)}
              </li>
            ))}
            {extraSkillsCount > 0 && (
              <li className="inline-flex rounded-full border border-[#E2E8F0] bg-[#FAFAFA] px-2.5 py-1 text-[11px] font-semibold tabular-nums text-[#64748B]">
                +{extraSkillsCount}
              </li>
            )}
          </ul>
        )}

        {safeExternalUrl && (
          <div className="mt-auto pt-2">
            <a
              href={safeExternalUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-[#E2E8F0] bg-[#FAFAFA] px-4 text-xs font-semibold text-[#0F172A] transition-colors hover:border-[#C2410C]/40 hover:bg-[#FFF7ED] hover:text-[#C2410C] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C2410C] motion-reduce:transition-none"
            >
              <span>{t('projectViewLink')}</span>
              <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
            </a>
          </div>
        )}
      </div>
    </article>
  );
}

export function ProjectsShowcaseSection({
  items,
  editable = false,
  onAdd,
  onEdit,
  onDelete,
}: ProjectsShowcaseSectionProps) {
  const t = useTranslations('SeekerWorkspace');

  const orderedItems = [...items].sort((a, b) => {
    if (a.isFeatured !== b.isFeatured) return a.isFeatured ? -1 : 1;
    return a.sortOrder - b.sortOrder;
  });

  return (
    <section className="space-y-5 rounded-3xl border border-[#E2E8F0] bg-[#FAFAFA] p-5 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <h2 className="text-lg font-bold tracking-tight text-[#0F172A]">
            {t('projectsHeading')}
          </h2>
          <p className="max-w-2xl text-sm text-[#475569]">
            {t('projectsSubheading')}
          </p>
        </div>

        {editable && onAdd && (
          <button
            type="button"
            onClick={onAdd}
            className="inline-flex min-h-11 shrink-0 items-center gap-2 rounded-xl bg-[#C2410C] px-4 text-xs font-semibold text-[#FFFFFF] transition-colors hover:bg-[#9A3412] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C2410C] focus-visible:ring-offset-2 motion-reduce:transition-none cursor-pointer"
          >
            <FolderPlus className="h-4 w-4" aria-hidden="true" />
            <span>{t('projectAddCta')}</span>
          </button>
        )}
      </div>

      {orderedItems.length === 0 ? (
        <div className="flex flex-col items-center justify-center gap-3 rounded-2xl border border-dashed border-[#CBD5E1] bg-[#FFFFFF] px-6 py-10 text-center">
          <p className="max-w-md text-sm text-[#475569]">{t('projectsEmptyHint')}</p>
          {editable && onAdd && (
            <button
              type="button"
              onClick={onAdd}
              className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-[#E2E8F0] bg-[#FAFAFA] px-4 text-xs font-semibold text-[#0F172A] transition-colors hover:border-[#C2410C]/40 hover:text-[#C2410C] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C2410C] motion-reduce:transition-none cursor-pointer"
            >
              <FolderPlus className="h-4 w-4" aria-hidden="true" />
              <span>{t('projectAddCta')}</span>
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-5">
          {orderedItems.map((item) => (
            <ProjectShowcaseCard
              key={item.id}
              item={item}
              featured={item.isFeatured}
              editable={editable}
              onEdit={onEdit}
              onDelete={onDelete}
            />
          ))}
        </div>
      )}
    </section>
  );
}
