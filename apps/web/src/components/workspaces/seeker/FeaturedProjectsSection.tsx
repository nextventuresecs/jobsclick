'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import {
  ArrowUpRight,
  Calendar,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Code2,
  Copy,
  EyeOff,
  FolderPlus,
  Lock,
  Pencil,
  PlayCircle,
  RefreshCw,
  Users,
  X,
} from 'lucide-react';
import {
  isSafePublicUrl,
  scrubPublicText,
  type PortfolioItem,
  type ProjectType,
} from '@indian-job-portal/validation';

const MAX_FEATURED_DISPLAY = 3;
const MAX_VISIBLE_SKILLS = 4;
const MAX_GALLERY_THUMBS = 4;

export type ProjectCardItem = PortfolioItem & {
  signedCoverUrl?: string;
  signedMediaUrls?: string[];
};

export interface FeaturedProjectsSectionProps {
  readonly items: readonly ProjectCardItem[];
  readonly handle?: string | null;
  readonly editable?: boolean;
  readonly showVisibilityBadges?: boolean;
  readonly isLoading?: boolean;
  readonly errorMessage?: string | null;
  readonly onRetry?: () => void;
  readonly onAdd?: () => void;
  readonly onEdit?: (item: ProjectCardItem) => void;
  readonly onDelete?: (item: ProjectCardItem) => void;
}

const PROJECT_TYPE_LABEL_KEYS: Record<ProjectType, string> = {
  personal: 'projectTypePersonal',
  work: 'projectTypeWork',
  college: 'projectTypeCollege',
  freelance: 'projectTypeFreelance',
  open_source: 'projectTypeOpenSource',
};

/**
 * Extracts a safe static thumbnail URL for YouTube links strictly client-side
 * (zero server-side URL fetching / zero SSRF surface).
 */
export function extractYouTubeThumbnailUrl(rawUrl?: string | null): string | null {
  if (!rawUrl || !isSafePublicUrl(rawUrl)) return null;
  try {
    const parsed = new URL(rawUrl.trim());
    const host = parsed.hostname.toLowerCase().replace(/^www\./, '');
    let videoId: string | null = null;
    if (host === 'youtu.be') {
      videoId = parsed.pathname.split('/').filter(Boolean)[0] ?? null;
    } else if (host === 'youtube.com' || host === 'm.youtube.com') {
      if (parsed.pathname === '/watch') {
        videoId = parsed.searchParams.get('v');
      } else if (parsed.pathname.startsWith('/embed/') || parsed.pathname.startsWith('/shorts/')) {
        videoId = parsed.pathname.split('/').filter(Boolean)[1] ?? null;
      }
    }
    if (!videoId || !/^[A-Za-z0-9_-]{11}$/.test(videoId)) return null;
    return `https://img.youtube.com/vi/${videoId}/hqdefault.jpg`;
  } catch {
    return null;
  }
}

function resolveCoverImageUrl(
  item: ProjectCardItem,
  handle?: string | null,
): string | null {
  if (item.signedCoverUrl && isSafePublicUrl(item.signedCoverUrl)) {
    return item.signedCoverUrl;
  }
  if (item.coverPath && handle && item.slug) {
    return `/api/profiles/p/${encodeURIComponent(handle)}/projects/${encodeURIComponent(item.slug)}/media/cover`;
  }
  return extractYouTubeThumbnailUrl(item.videoUrl);
}

function resolveGalleryUrls(
  item: ProjectCardItem,
  handle?: string | null,
): string[] {
  if (Array.isArray(item.signedMediaUrls) && item.signedMediaUrls.length > 0) {
    return item.signedMediaUrls.filter((u) => isSafePublicUrl(u));
  }
  if (item.mediaUrls.length > 0 && handle && item.slug) {
    return item.mediaUrls.map(
      (_, idx) =>
        `/api/profiles/p/${encodeURIComponent(handle)}/projects/${encodeURIComponent(item.slug!)}/media/${idx}`,
    );
  }
  return [];
}

function getCaseStudyHref(item: ProjectCardItem, handle?: string | null): string | null {
  if (!handle || !item.slug) return null;
  return `/p/${encodeURIComponent(handle)}/projects/${encodeURIComponent(item.slug)}`;
}

function VisibilityBadge({
  visibility,
  t,
}: {
  readonly visibility: PortfolioItem['visibility'];
  readonly t: ReturnType<typeof useTranslations>;
}) {
  // Anti-slop: default public state gets no badge; only mark exceptions.
  if (visibility === 'public') return null;
  if (visibility === 'employers_only') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-orange-50 px-2.5 py-0.5 text-[11px] font-medium text-[#9A3412]">
        <Lock className="h-3 w-3" aria-hidden="true" />
        <span>{t('projectVisibilityEmployers')}</span>
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-medium text-slate-600">
      <EyeOff className="h-3 w-3" aria-hidden="true" />
      <span>{t('projectVisibilityOnlyMe')}</span>
    </span>
  );
}

interface FeaturedProjectCardProps {
  readonly item: ProjectCardItem;
  readonly hero?: boolean;
  readonly handle?: string | null;
  readonly editable?: boolean;
  readonly showVisibilityBadges?: boolean;
  readonly onEdit?: (item: ProjectCardItem) => void;
}

export function FeaturedProjectCard({
  item,
  handle,
  editable = false,
  showVisibilityBadges = false,
  onEdit,
}: FeaturedProjectCardProps) {
  const t = useTranslations('SeekerWorkspace');
  const [imgFailed, setImgFailed] = useState(false);
  const [lightboxIdx, setLightboxIdx] = useState<number | null>(null);
  const [expanded, setExpanded] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const caseStudyPanelId = `project-case-study-${item.id}`;

  const primaryCoverUrl = imgFailed ? null : resolveCoverImageUrl(item, handle);
  const galleryUrls = resolveGalleryUrls(item, handle);
  const activeImageUrl = primaryCoverUrl ?? galleryUrls[0] ?? null;
  const lightboxImages =
    primaryCoverUrl && !galleryUrls.includes(primaryCoverUrl)
      ? [primaryCoverUrl, ...galleryUrls]
      : galleryUrls.length > 0
        ? galleryUrls
        : primaryCoverUrl
          ? [primaryCoverUrl]
          : [];

  const isYouTubeThumb = Boolean(
    activeImageUrl && activeImageUrl.startsWith('https://img.youtube.com/vi/'),
  );
  const caseStudyHref = getCaseStudyHref(item, handle);
  const liveUrl = isSafePublicUrl(item.liveUrl)
    ? item.liveUrl
    : isSafePublicUrl(item.externalUrl)
      ? item.externalUrl
      : null;
  const repoUrl = isSafePublicUrl(item.repoUrl) ? item.repoUrl : null;
  const videoUrl = isSafePublicUrl(item.videoUrl) ? item.videoUrl : null;

  const cleanTitle = scrubPublicText(item.title);
  const cleanSummary = scrubPublicText(item.summary?.trim() || item.description?.trim() || '');
  const cleanRole = item.role ? scrubPublicText(item.role) : null;
  const cleanOutcome = item.outcome ? scrubPublicText(item.outcome) : null;
  const cleanProblem = item.problem ? scrubPublicText(item.problem) : null;
  const cleanContribution = item.contribution
    ? scrubPublicText(item.contribution)
    : item.summary && item.description
      ? scrubPublicText(item.description)
      : null;
  const dateRange = item.startDate
    ? `${item.startDate} – ${item.isOngoing ? t('projectCaseStudyOngoing') : item.endDate || ''}`
    : null;
  const visibleSkills = item.skills.slice(0, MAX_VISIBLE_SKILLS);
  const extraSkillsCount = Math.max(0, item.skills.length - visibleSkills.length);
  const typeLabel = t(PROJECT_TYPE_LABEL_KEYS[item.projectType] ?? 'projectTypePersonal');
  const hasCaseStudyDetails = Boolean(
    cleanProblem || cleanContribution || dateRange || item.teamMode || extraSkillsCount > 0,
  );

  const handleCopyShareLink = async () => {
    if (!caseStudyHref || typeof window === 'undefined') return;
    try {
      await window.navigator.clipboard.writeText(`${window.location.origin}${caseStudyHref}`);
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      // Ignore clipboard failures in restricted contexts
    }
  };

  const visibleGallery = galleryUrls.slice(0, MAX_GALLERY_THUMBS);
  const extraGalleryCount = Math.max(0, galleryUrls.length - visibleGallery.length);

  React.useEffect(() => {
    if (lightboxIdx === null) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setLightboxIdx(null);
      } else if (e.key === 'ArrowRight' && lightboxImages.length > 1) {
        setLightboxIdx((prev) => ((prev ?? 0) + 1) % lightboxImages.length);
      } else if (e.key === 'ArrowLeft' && lightboxImages.length > 1) {
        setLightboxIdx((prev) => ((prev ?? 0) - 1 + lightboxImages.length) % lightboxImages.length);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = prevOverflow;
    };
  }, [lightboxIdx, lightboxImages.length]);

  const openLightboxForUrl = (url: string) => {
    const idx = lightboxImages.indexOf(url);
    setLightboxIdx(idx >= 0 ? idx : 0);
  };

  return (
    <>
      <article className="group flex w-full flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white transition-colors duration-200 hover:border-slate-300 motion-reduce:transition-none md:flex-row">
        {/* Compact media slot — smoothly zooms on hover without shifting layout */}
        {activeImageUrl && (
          <button
            type="button"
            onClick={() => openLightboxForUrl(activeImageUrl)}
            aria-label={`${cleanTitle} ${t('projectCaseStudyGallery')}`}
            className="relative aspect-[16/9] shrink-0 overflow-hidden bg-slate-100 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#C2410C] cursor-pointer md:aspect-auto md:w-52 lg:w-60"
          >
            <img
              src={activeImageUrl}
              alt={cleanTitle}
              loading="lazy"
              onError={() => setImgFailed(true)}
              className={`h-full w-full object-cover transition-transform duration-300 ease-out motion-reduce:transition-none motion-reduce:group-hover:scale-100 ${
                isYouTubeThumb
                  ? 'scale-[1.34] group-hover:scale-[1.46]'
                  : 'group-hover:scale-108'
              }`}
            />
          </button>
        )}

        {/* Restrained, scannable card content */}
        <div className="flex min-w-0 flex-1 flex-col gap-2.5 p-4 sm:p-5">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-500">
                <span className="font-medium text-slate-700">{typeLabel}</span>
                {cleanRole && <span>{cleanRole}</span>}
                {item.isOngoing && (
                  <span className="font-medium text-emerald-700">
                    {t('projectCaseStudyOngoing')}
                  </span>
                )}
                {showVisibilityBadges && (
                  <VisibilityBadge visibility={item.visibility} t={t} />
                )}
              </div>

              {hasCaseStudyDetails ? (
                <h3 className="text-base font-semibold leading-snug tracking-tight text-slate-900">
                  <button
                    type="button"
                    aria-expanded={expanded}
                    aria-controls={caseStudyPanelId}
                    onClick={() => setExpanded((prev) => !prev)}
                    className="text-left hover:text-[#C2410C] focus-visible:outline-none focus-visible:underline cursor-pointer"
                  >
                    {cleanTitle}
                  </button>
                </h3>
              ) : caseStudyHref ? (
                <h3 className="text-base font-semibold leading-snug tracking-tight text-slate-900">
                  <Link
                    href={caseStudyHref}
                    className="hover:text-[#C2410C] focus-visible:outline-none focus-visible:underline"
                  >
                    {cleanTitle}
                  </Link>
                </h3>
              ) : (
                <h3 className="text-base font-semibold leading-snug tracking-tight text-slate-900">
                  {cleanTitle}
                </h3>
              )}
            </div>

            {editable && onEdit && (
              <button
                type="button"
                onClick={() => onEdit(item)}
                aria-label={`${t('projectEditTitle')}: ${cleanTitle}`}
                className="inline-flex min-h-9 min-w-9 shrink-0 items-center justify-center rounded-full text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C2410C]/30 motion-reduce:transition-none cursor-pointer"
              >
                <Pencil className="h-4 w-4" aria-hidden="true" />
              </button>
            )}
          </div>

          {cleanSummary && (
            <p className="line-clamp-2 text-sm leading-relaxed text-slate-600">
              {cleanSummary}
            </p>
          )}

          {cleanOutcome && (
            <p className="line-clamp-2 text-xs font-medium leading-relaxed text-[#9A3412]">
              {cleanOutcome}
            </p>
          )}

          {visibleSkills.length > 0 && (
            <ul className="flex flex-wrap items-center gap-1.5">
              {visibleSkills.map((skill) => (
                <li
                  key={skill}
                  className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700"
                >
                  {scrubPublicText(skill)}
                </li>
              ))}
              {extraSkillsCount > 0 && (
                <li className="px-1 text-[11px] font-medium tabular-nums text-slate-500">
                  +{extraSkillsCount}
                </li>
              )}
            </ul>
          )}

          {/* Inline gallery strip — clicking any thumb opens the modal gallery lightbox */}
          {visibleGallery.length > 0 && (
            <div className="flex items-center gap-1.5 pt-0.5" aria-label={t('projectCaseStudyGallery')}>
              {visibleGallery.map((thumbUrl, idx) => (
                <button
                  key={`${thumbUrl}-${idx}`}
                  type="button"
                  onClick={() => openLightboxForUrl(thumbUrl)}
                  aria-label={`${t('projectCaseStudyGallery')} ${idx + 1}`}
                  className="size-11 shrink-0 overflow-hidden rounded-lg opacity-85 transition-opacity hover:opacity-100 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C2410C]"
                >
                  <img
                    src={thumbUrl}
                    alt={`${cleanTitle} ${idx + 1}`}
                    loading="lazy"
                    className="h-full w-full object-cover"
                  />
                </button>
              ))}
              {extraGalleryCount > 0 && (
                <button
                  type="button"
                  onClick={() =>
                    openLightboxForUrl(galleryUrls[MAX_GALLERY_THUMBS] ?? galleryUrls[0]!)
                  }
                  aria-label={`${t('projectCaseStudyGallery')} +${extraGalleryCount}`}
                  className="inline-flex size-11 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-xs font-semibold tabular-nums text-slate-700 hover:bg-slate-200 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C2410C]"
                >
                  +{extraGalleryCount}
                </button>
              )}
            </div>
          )}

          {(liveUrl || repoUrl || videoUrl || hasCaseStudyDetails || caseStudyHref) && (
            <div className="mt-auto flex flex-wrap items-center gap-2 pt-1">
              {liveUrl && (
                <a
                  href={liveUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-9 items-center gap-1 rounded-full bg-slate-900 px-3.5 text-xs font-semibold text-white transition-colors hover:bg-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900/30 motion-reduce:transition-none"
                >
                  <span>{t('projectLiveLink')}</span>
                  <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                </a>
              )}
              {repoUrl && (
                <a
                  href={repoUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-9 items-center gap-1 rounded-full border border-slate-200 bg-white px-3.5 text-xs font-semibold text-slate-800 transition-colors hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C2410C]/25 motion-reduce:transition-none"
                >
                  <Code2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{t('projectCodeLink')}</span>
                </a>
              )}
              {videoUrl && (
                <a
                  href={videoUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-9 items-center gap-1 rounded-full border border-slate-200 bg-white px-3.5 text-xs font-semibold text-slate-800 transition-colors hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C2410C]/25 motion-reduce:transition-none"
                >
                  <PlayCircle className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{t('projectDemoLink')}</span>
                </a>
              )}
              {hasCaseStudyDetails && (
                <button
                  type="button"
                  aria-expanded={expanded}
                  aria-controls={caseStudyPanelId}
                  onClick={() => setExpanded((prev) => !prev)}
                  className="inline-flex min-h-9 items-center gap-1 px-2 text-xs font-semibold text-[#C2410C] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C2410C]/25 cursor-pointer"
                >
                  <span>
                    {expanded ? t('projectHideCaseStudy') : t('projectReadCaseStudy')}
                  </span>
                  {expanded ? (
                    <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
                  ) : (
                    <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                </button>
              )}
              {caseStudyHref && (
                <Link
                  href={caseStudyHref}
                  className="inline-flex min-h-9 items-center gap-1 px-2 text-xs font-medium text-slate-600 hover:text-[#C2410C] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C2410C]/25"
                >
                  <span>{t('projectOpenShareablePage')}</span>
                  <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              )}
            </div>
          )}

          {/* Inline Case Study Expansion */}
          {hasCaseStudyDetails && expanded && (
            <div
              id={caseStudyPanelId}
              className="mt-2 space-y-3 border-t border-slate-100 pt-3 text-sm text-slate-700"
            >
              {(dateRange || item.teamMode) && (
                <div className="flex flex-wrap items-center gap-4 text-xs text-slate-500">
                  {dateRange && (
                    <span className="inline-flex items-center gap-1.5 tabular-nums">
                      <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{dateRange}</span>
                    </span>
                  )}
                  {item.teamMode && (
                    <span className="inline-flex items-center gap-1.5">
                      <Users className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>
                        {item.teamMode === 'solo' ? t('projectTeamSolo') : t('projectTeamTeam')}
                      </span>
                    </span>
                  )}
                </div>
              )}

              {cleanProblem && (
                <div className="space-y-1">
                  <h4 className="text-xs font-semibold text-slate-900">
                    {t('projectProblemLabel')}
                  </h4>
                  <p className="whitespace-pre-line text-xs leading-relaxed text-slate-600 sm:text-sm">
                    {cleanProblem}
                  </p>
                </div>
              )}

              {cleanContribution && (
                <div className="space-y-1">
                  <h4 className="text-xs font-semibold text-slate-900">
                    {t('projectContributionLabel')}
                  </h4>
                  <p className="whitespace-pre-line text-xs leading-relaxed text-slate-600 sm:text-sm">
                    {cleanContribution}
                  </p>
                </div>
              )}

              {extraSkillsCount > 0 && (
                <div className="flex flex-wrap items-center gap-1.5">
                  {item.skills.map((skill) => (
                    <span
                      key={skill}
                      className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700"
                    >
                      {scrubPublicText(skill)}
                    </span>
                  ))}
                </div>
              )}

              {caseStudyHref && (
                <div className="flex flex-wrap items-center gap-3 pt-1">
                  <Link
                    href={caseStudyHref}
                    className="inline-flex min-h-9 items-center gap-1 text-xs font-semibold text-[#C2410C] hover:underline"
                  >
                    <span>{t('projectOpenShareablePage')}</span>
                    <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </Link>
                  <button
                    type="button"
                    onClick={() => void handleCopyShareLink()}
                    className="inline-flex min-h-9 items-center gap-1 text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
                  >
                    {copiedLink ? (
                      <Check className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                    )}
                    <span>
                      {copiedLink ? t('projectLinkCopied') : t('projectCopyLink')}
                    </span>
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </article>

      {/* Modal Gallery Lightbox */}
      {lightboxIdx !== null && lightboxImages[lightboxIdx] && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`${cleanTitle} ${t('projectCaseStudyGallery')}`}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/85 p-4 backdrop-blur-xs"
          onClick={() => setLightboxIdx(null)}
        >
          <div
            className="relative flex max-h-[90vh] w-full max-w-4xl flex-col items-center gap-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex w-full items-center justify-between text-xs font-medium text-white">
              <span className="truncate pr-4">
                {cleanTitle}
              </span>
              <div className="flex items-center gap-2">
                {lightboxImages.length > 1 && (
                  <span className="tabular-nums text-white/80">
                    {lightboxIdx + 1} / {lightboxImages.length}
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => setLightboxIdx(null)}
                  aria-label={t('closeModal')}
                  className="inline-flex min-h-10 min-w-10 items-center justify-center rounded-full bg-white/10 text-white hover:bg-white/20 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
                >
                  <X className="h-5 w-5" aria-hidden="true" />
                </button>
              </div>
            </div>

            <div className="relative flex w-full items-center justify-center">
              {lightboxImages.length > 1 && (
                <button
                  type="button"
                  onClick={() =>
                    setLightboxIdx(
                      (prev) => ((prev ?? 0) - 1 + lightboxImages.length) % lightboxImages.length,
                    )
                  }
                  aria-label="Previous image"
                  className="absolute left-2 z-10 inline-flex min-h-11 min-w-11 items-center justify-center rounded-full bg-slate-950/70 text-white hover:bg-slate-950 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
                >
                  <ChevronLeft className="h-5 w-5" aria-hidden="true" />
                </button>
              )}

              <img
                src={lightboxImages[lightboxIdx]}
                alt={`${cleanTitle} ${lightboxIdx + 1}`}
                className="max-h-[78vh] w-auto max-w-full rounded-xl object-contain"
              />

              {lightboxImages.length > 1 && (
                <button
                  type="button"
                  onClick={() =>
                    setLightboxIdx((prev) => ((prev ?? 0) + 1) % lightboxImages.length)
                  }
                  aria-label="Next image"
                  className="absolute right-2 z-10 inline-flex min-h-11 min-w-11 items-center justify-center rounded-full bg-slate-950/70 text-white hover:bg-slate-950 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
                >
                  <ChevronRight className="h-5 w-5" aria-hidden="true" />
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}

export function FeaturedProjectsSection({
  items,
  handle,
  editable = false,
  showVisibilityBadges = false,
  isLoading = false,
  errorMessage = null,
  onRetry,
  onAdd,
  onEdit,
}: FeaturedProjectsSectionProps) {
  const t = useTranslations('SeekerWorkspace');
  const [showAll, setShowAll] = useState(false);

  const sorted = [...items].sort((a, b) => {
    if (a.isFeatured !== b.isFeatured) return a.isFeatured ? -1 : 1;
    return a.sortOrder - b.sortOrder;
  });

  const featuredItems = sorted
    .filter((item) => item.isFeatured)
    .slice(0, MAX_FEATURED_DISPLAY);
  const displayPrimary =
    featuredItems.length > 0 ? featuredItems : sorted.slice(0, MAX_FEATURED_DISPLAY);
  const primaryIds = new Set(displayPrimary.map((item) => item.id));
  const remainingItems = sorted.filter((item) => !primaryIds.has(item.id));

  return (
    <section
      id="section-projects"
      className="scroll-mt-24 space-y-4 rounded-3xl border border-slate-200 bg-white p-5 sm:p-6"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-semibold tracking-tight text-slate-900">
          {t('featuredProjectsHeading')}
        </h2>

        {editable && onAdd && (
          <button
            type="button"
            onClick={onAdd}
            className="inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-full bg-[#C2410C] px-4 text-xs font-semibold text-white transition-colors hover:bg-[#9A3412] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C2410C]/35 motion-reduce:transition-none cursor-pointer"
          >
            <FolderPlus className="h-4 w-4" aria-hidden="true" />
            <span>{t('projectAddCta')}</span>
          </button>
        )}
      </div>

      {/* Loading State */}
      {isLoading && (
        <div
          aria-live="polite"
          aria-busy="true"
          className="grid grid-cols-1 gap-4 md:grid-cols-2"
        >
          <span className="sr-only">{t('featuredProjectsLoading')}</span>
          <div className="h-36 animate-pulse rounded-2xl bg-slate-100 motion-reduce:animate-none md:col-span-2" />
          <div className="h-32 animate-pulse rounded-2xl bg-slate-100 motion-reduce:animate-none" />
          <div className="h-32 animate-pulse rounded-2xl bg-slate-100 motion-reduce:animate-none" />
        </div>
      )}

      {/* Error State */}
      {!isLoading && errorMessage && (
        <div
          role="alert"
          className="flex flex-col items-start gap-3 rounded-2xl border border-red-200 bg-red-50/70 p-4 text-sm text-red-900 sm:flex-row sm:items-center sm:justify-between"
        >
          <span>{errorMessage}</span>
          {onRetry && (
            <button
              type="button"
              onClick={onRetry}
              className="inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-full border border-red-200 bg-white px-4 text-xs font-semibold text-red-800 hover:bg-red-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500/30 cursor-pointer"
            >
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{t('featuredProjectsRetry')}</span>
            </button>
          )}
        </div>
      )}

      {/* Empty State */}
      {!isLoading && !errorMessage && sorted.length === 0 && (
        <div className="flex flex-col items-center justify-center gap-2.5 rounded-2xl border border-dashed border-slate-300 px-6 py-8 text-center">
          <p className="text-sm font-semibold text-slate-900">
            {t('featuredProjectsEmptyTitle')}
          </p>
          <p className="max-w-md text-xs leading-relaxed text-slate-600">
            {t('featuredProjectsEmptyHint')}
          </p>
          {editable && onAdd && (
            <button
              type="button"
              onClick={onAdd}
              className="mt-1 inline-flex min-h-10 items-center gap-1.5 rounded-full border border-slate-200 bg-white px-4 text-xs font-semibold text-slate-900 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C2410C]/30 cursor-pointer"
            >
              <FolderPlus className="h-4 w-4" aria-hidden="true" />
              <span>{t('projectAddCta')}</span>
            </button>
          )}
        </div>
      )}

      {/* Uniform horizontal stack for featured projects (no orphan half-width card) */}
      {!isLoading && !errorMessage && displayPrimary.length > 0 && (
        <div className="space-y-4">
          <div className="flex flex-col gap-3.5">
            {displayPrimary.map((item) => (
              <FeaturedProjectCard
                key={item.id}
                item={item}
                handle={handle}
                editable={editable}
                showVisibilityBadges={showVisibilityBadges}
                onEdit={onEdit}
              />
            ))}
          </div>

          {remainingItems.length > 0 && (
            <div className="space-y-3.5">
              <div className="flex justify-center">
                <button
                  type="button"
                  aria-expanded={showAll}
                  onClick={() => setShowAll((prev) => !prev)}
                  className="inline-flex min-h-10 items-center gap-1.5 rounded-full border border-slate-200 bg-white px-4 text-xs font-semibold text-slate-800 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C2410C]/30 cursor-pointer"
                >
                  <span>
                    {showAll
                      ? t('featuredProjectsShowLess')
                      : t('featuredProjectsViewAll', { count: remainingItems.length })}
                  </span>
                  {showAll ? (
                    <ChevronUp className="h-4 w-4" aria-hidden="true" />
                  ) : (
                    <ChevronDown className="h-4 w-4" aria-hidden="true" />
                  )}
                </button>
              </div>

              {showAll && (
                <div className="flex flex-col gap-3.5">
                  {remainingItems.map((item) => (
                    <FeaturedProjectCard
                      key={item.id}
                      item={item}
                      handle={handle}
                      editable={editable}
                      showVisibilityBadges={showVisibilityBadges}
                      onEdit={onEdit}
                    />
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
