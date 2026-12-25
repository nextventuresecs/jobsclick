'use client';

import React, { useState } from 'react';
import { useTranslations } from 'next-intl';
import {
  FREE_SOCIAL_POST_LIMIT,
  MAX_SOCIAL_POSTS,
  parseSocialPostUrl,
  scrubPublicText,
  type SocialPostItem,
} from '@indian-job-portal/validation';
import { ExternalLink, Lock, Play, Plus, Trash2 } from 'lucide-react';

interface SocialPostsSectionProps {
  readonly posts: readonly SocialPostItem[];
  readonly editable?: boolean;
  readonly allowedLimit?: number;
  readonly onAdd?: (post: SocialPostItem) => void;
  readonly onRemove?: (id: string) => void;
  readonly onRequestUpgrade?: () => void;
}

const PLATFORM_LABELS: Record<SocialPostItem['platform'], string> = {
  youtube: 'YouTube',
  instagram: 'Instagram',
  linkedin: 'LinkedIn',
  x: 'X',
  facebook: 'Facebook',
  behance: 'Behance',
  github: 'GitHub',
};

export function SocialPostCard({
  post,
  editable,
  onRemove,
}: {
  readonly post: SocialPostItem;
  readonly editable?: boolean;
  readonly onRemove?: (id: string) => void;
}) {
  const t = useTranslations('SeekerWorkspace');
  const [loadedEmbed, setLoadedEmbed] = useState(false);
  const parsed = parseSocialPostUrl(post.url);
  if (!parsed) return null;

  const canEmbed = parsed.platform === 'youtube' && Boolean(parsed.embedUrl);
  const title = post.title ? scrubPublicText(post.title) : PLATFORM_LABELS[parsed.platform];

  return (
    <article className="overflow-hidden rounded-2xl border border-slate-200/80 bg-slate-50/70 transition-colors hover:border-slate-300/90">
      {canEmbed && loadedEmbed ? (
        <div className="relative">
          <div className="aspect-video w-full bg-black">
            <iframe
              src={parsed.embedUrl}
              title={title}
              loading="lazy"
              referrerPolicy="no-referrer"
              sandbox="allow-scripts allow-same-origin allow-presentation"
              allowFullScreen
              className="h-full w-full border-0"
            />
          </div>
          {editable && onRemove && (
            <div className="flex justify-end border-t border-slate-200/80 bg-white px-3 py-2">
              <button
                type="button"
                onClick={() => onRemove(post.id)}
                aria-label={t('removeEntry')}
                className="inline-flex min-h-10 items-center gap-1.5 rounded-xl px-3 text-xs font-semibold text-red-600 hover:bg-red-50 cursor-pointer"
              >
                <Trash2 className="h-4 w-4" aria-hidden="true" />
                <span>{t('removeEntry')}</span>
              </button>
            </div>
          )}
        </div>
      ) : (
        <div className="flex items-start justify-between gap-3 p-4">
          <div className="min-w-0 space-y-1">
            <span className="inline-flex rounded-full border border-slate-200 bg-white px-2.5 py-0.5 text-[11px] font-semibold text-slate-700">
              {PLATFORM_LABELS[parsed.platform]}
            </span>
            <h3 className="truncate text-sm font-bold text-[#09090B]">{title}</h3>
            <p className="truncate text-xs text-slate-500">{parsed.normalizedUrl}</p>
            <div className="flex flex-wrap items-center gap-2 pt-1.5">
              {canEmbed ? (
                <button
                  type="button"
                  onClick={() => setLoadedEmbed(true)}
                  className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-[#C2410C] px-3.5 text-xs font-semibold text-white hover:bg-[#9A3412] cursor-pointer"
                >
                  <Play className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{t('socialTapToLoad')}</span>
                </button>
              ) : null}
              <a
                href={parsed.normalizedUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-semibold text-slate-900 hover:border-[#C2410C]/40"
              >
                <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{t('socialOpenLink')}</span>
              </a>
            </div>
          </div>

          {editable && onRemove && (
            <button
              type="button"
              onClick={() => onRemove(post.id)}
              aria-label={t('removeEntry')}
              className="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-xl text-red-600 hover:bg-red-50 cursor-pointer"
            >
              <Trash2 className="h-4 w-4" aria-hidden="true" />
            </button>
          )}
        </div>
      )}
    </article>
  );
}

export function SocialPostsSection({
  posts,
  editable = false,
  allowedLimit = FREE_SOCIAL_POST_LIMIT,
  onAdd,
  onRemove,
  onRequestUpgrade,
}: SocialPostsSectionProps) {
  const t = useTranslations('SeekerWorkspace');
  const [urlInput, setUrlInput] = useState('');
  const [titleInput, setTitleInput] = useState('');
  const [error, setError] = useState<string | null>(null);

  const effectiveLimit = Math.min(
    MAX_SOCIAL_POSTS,
    Math.max(0, Math.floor(allowedLimit)),
  );
  const visiblePosts = posts
    .filter((post) => parseSocialPostUrl(post.url) !== null)
    .slice(0, MAX_SOCIAL_POSTS);
  const isAtMaxLimit = visiblePosts.length >= MAX_SOCIAL_POSTS;
  const showAddForm = editable && Boolean(onAdd) && visiblePosts.length < effectiveLimit;
  const showPaywallCard =
    editable && visiblePosts.length >= effectiveLimit && effectiveLimit < MAX_SOCIAL_POSTS && !isAtMaxLimit;

  const slotMeterLabel =
    effectiveLimit === FREE_SOCIAL_POST_LIMIT
      ? t('socialSlotFreeLabel', { used: visiblePosts.length, limit: effectiveLimit })
      : t('socialSlotUnlockedLabel', { used: visiblePosts.length, limit: effectiveLimit });

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (visiblePosts.length >= MAX_SOCIAL_POSTS || visiblePosts.length >= effectiveLimit) {
      setError(t('socialMaxReached'));
      return;
    }
    const parsed = parseSocialPostUrl(urlInput);
    if (!parsed) {
      setError(t('socialInvalidUrl'));
      return;
    }
    onAdd?.({
      id: `post-${Date.now()}`,
      platform: parsed.platform,
      url: parsed.normalizedUrl,
      title: titleInput.trim() || undefined,
      sortOrder: visiblePosts.length,
    });
    setUrlInput('');
    setTitleInput('');
  };

  return (
    <section className="rounded-3xl border border-slate-200/80 bg-white p-5 shadow-card sm:p-7 space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-0.5">
          <h2 className="text-base font-bold text-[#09090B]">{t('socialPostsHeading')}</h2>
          <p className="text-xs text-slate-500">{t('socialPostsHint')}</p>
        </div>
        <span
          data-testid="social-slot-meter"
          className="inline-flex items-center rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-xs font-semibold tabular-nums text-slate-700"
        >
          {slotMeterLabel}
        </span>
      </div>

      {visiblePosts.length > 0 && (
        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
          {visiblePosts.map((post) => (
            <SocialPostCard
              key={post.id}
              post={post}
              editable={editable}
              onRemove={onRemove}
            />
          ))}
        </div>
      )}

      {showPaywallCard && (
        <div
          data-testid="social-paywall-card"
          className="rounded-2xl border border-amber-200/90 bg-amber-50/70 p-4 sm:p-5"
        >
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-amber-200 bg-white text-amber-700">
              <Lock className="h-4 w-4" aria-hidden="true" />
            </div>
            <div className="min-w-0 flex-1 space-y-2">
              <span className="inline-flex rounded-full border border-amber-300/80 bg-white px-2.5 py-0.5 text-[11px] font-semibold text-amber-800">
                {t('socialPaywallBadge')}
              </span>
              <h3 className="text-sm font-bold text-slate-900">{t('socialPaywallTitle')}</h3>
              <p className="text-xs leading-relaxed text-slate-600">{t('socialPaywallDesc')}</p>
              {onRequestUpgrade ? (
                <button
                  type="button"
                  onClick={onRequestUpgrade}
                  className="inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-[#C2410C] px-4 text-xs font-semibold text-white hover:bg-[#9A3412] cursor-pointer"
                >
                  <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{t('socialPaywallCta')}</span>
                </button>
              ) : (
                <p className="rounded-xl border border-amber-200/80 bg-white/80 px-3 py-2 text-xs font-medium text-amber-900">
                  {t('socialPaywallPendingNotice')}
                </p>
              )}
            </div>
          </div>
        </div>
      )}

      {showAddForm && (
        <form onSubmit={handleAdd} className="space-y-2.5 border-t border-slate-200/80 pt-4">
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <input
              type="url"
              value={urlInput}
              onChange={(e) => setUrlInput(e.target.value)}
              placeholder={t('socialUrlPlaceholder')}
              aria-label={t('socialUrlPlaceholder')}
              className="min-h-11 rounded-xl border border-slate-200 bg-white px-3.5 text-sm focus:border-[#C2410C] focus:outline-none focus:ring-2 focus:ring-[#C2410C]/20"
              required
            />
            <input
              type="text"
              value={titleInput}
              onChange={(e) => setTitleInput(e.target.value)}
              placeholder={t('socialTitlePlaceholder')}
              aria-label={t('socialTitlePlaceholder')}
              className="min-h-11 rounded-xl border border-slate-200 bg-white px-3.5 text-sm focus:border-[#C2410C] focus:outline-none focus:ring-2 focus:ring-[#C2410C]/20"
            />
          </div>
          {error && (
            <p role="alert" className="text-xs font-medium text-red-600">
              {error}
            </p>
          )}
          <button
            type="submit"
            className="inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-[#C2410C] px-4 text-xs font-semibold text-white hover:bg-[#9A3412] cursor-pointer"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>{t('socialAddCta')}</span>
          </button>
        </form>
      )}
    </section>
  );
}
