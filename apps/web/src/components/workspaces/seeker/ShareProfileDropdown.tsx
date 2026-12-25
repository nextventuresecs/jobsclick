'use client';

import React, { useEffect, useRef, useState } from 'react';
import { useTranslations } from 'next-intl';
import { Check, Link2, Mail, Share2 } from 'lucide-react';

interface ShareProfileDropdownProps {
  readonly profileName: string;
  readonly profileTitle?: string;
  readonly shareUrl?: string;
  readonly iconOnly?: boolean;
}

function getSafeShareUrl(provided?: string): string {
  if (provided && /^https?:\/\//i.test(provided)) return provided;
  if (typeof window !== 'undefined') return window.location.href;
  return 'https://jobsclick.in';
}

export function ShareProfileDropdown({
  profileName,
  profileTitle,
  shareUrl,
  iconOnly = false,
}: ShareProfileDropdownProps) {
  const t = useTranslations('SeekerWorkspace');
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const [canNativeShare, setCanNativeShare] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setCanNativeShare(typeof navigator !== 'undefined' && typeof navigator.share === 'function');
  }, []);

  useEffect(() => {
    if (!open) return;
    const handleClickOutside = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, [open]);

  const resolvedUrl = getSafeShareUrl(shareUrl);
  const shareText = profileTitle
    ? `${profileName} — ${profileTitle}`
    : profileName;

  const encodedUrl = encodeURIComponent(resolvedUrl);
  const encodedText = encodeURIComponent(shareText);

  const handleCopy = async () => {
    if (!navigator.clipboard?.writeText) return;
    try {
      await navigator.clipboard.writeText(resolvedUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard access denied
    }
  };

  const handleNativeShare = async () => {
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({ title: shareText, url: resolvedUrl });
        setOpen(false);
      } catch {
        // User cancelled share sheet
      }
    }
  };

  const menuItemClass =
    'flex min-h-10 w-full items-center gap-3 rounded-xl px-3 py-2 text-left text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-100 hover:text-slate-900 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C2410C]/20';

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={t('shareProfileBtn')}
        title={t('shareProfileBtn')}
        onClick={() => setOpen((prev) => !prev)}
        className={
          iconOnly
            ? 'inline-flex size-10 shrink-0 items-center justify-center rounded-full border border-slate-200/90 bg-white text-slate-600 shadow-xs transition-all duration-150 hover:border-slate-300 hover:bg-slate-50 hover:text-slate-900 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C2410C]/25'
            : 'inline-flex min-h-11 items-center gap-2 rounded-xl border border-slate-200/90 bg-white px-3.5 text-xs font-semibold text-slate-800 shadow-xs transition-all duration-150 hover:border-slate-300 hover:bg-slate-50 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C2410C]/25'
        }
      >
        <Share2 className="h-4 w-4 text-slate-600" aria-hidden="true" />
        {!iconOnly && <span>{t('shareProfileBtn')}</span>}
      </button>

      {open && (
        <div
          role="menu"
          aria-label={t('shareProfileMenuLabel')}
          className="absolute right-0 top-12 z-30 w-60 rounded-2xl border border-slate-200/90 bg-white p-1.5 shadow-[0_18px_40px_-12px_rgba(15,23,42,0.22)]"
        >
          <button
            type="button"
            role="menuitem"
            onClick={() => void handleCopy()}
            className={menuItemClass}
          >
            {copied ? (
              <Check className="h-4 w-4 shrink-0 text-emerald-600" aria-hidden="true" />
            ) : (
              <Link2 className="h-4 w-4 shrink-0 text-slate-500" aria-hidden="true" />
            )}
            <span>{copied ? t('shareLinkCopied') : t('shareCopyLink')}</span>
          </button>

          <div className="my-1 border-t border-slate-100" />

          <a
            role="menuitem"
            href={`https://wa.me/?text=${encodedText}%20${encodedUrl}`}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => setOpen(false)}
            className={menuItemClass}
          >
            <span className="grid size-4 shrink-0 place-items-center text-emerald-600" aria-hidden="true">
              <svg viewBox="0 0 24 24" fill="currentColor" className="h-4 w-4">
                <path d="M12.04 2C6.58 2 2.13 6.45 2.13 11.91c0 1.75.46 3.45 1.32 4.95L2.05 22l5.25-1.38a9.87 9.87 0 0 0 4.74 1.2h.01c5.46 0 9.91-4.45 9.91-9.91 0-2.65-1.03-5.14-2.9-7.01A9.82 9.82 0 0 0 12.04 2Zm5.78 14.12c-.24.68-1.42 1.3-1.95 1.38-.5.08-1.13.11-1.82-.11a16.5 16.5 0 0 1-1.65-.61c-2.91-1.26-4.8-4.2-4.95-4.39-.14-.19-1.18-1.57-1.18-3 0-1.42.75-2.12 1.01-2.41.27-.29.58-.36.77-.36h.55c.18 0 .42-.07.65.5.24.58.82 2 .89 2.15.07.14.12.31.02.5-.1.19-.14.31-.29.48-.14.17-.3.38-.43.5-.14.14-.29.3-.13.58.17.29.75 1.23 1.6 1.99 1.1.98 2.02 1.28 2.31 1.43.29.14.46.12.63-.07.17-.19.72-.84.91-1.13.19-.29.39-.24.65-.14.27.1 1.69.8 1.98.94.29.14.48.22.55.34.07.12.07.7-.17 1.38Z" />
              </svg>
            </span>
            <span>{t('shareWhatsApp')}</span>
          </a>

          <a
            role="menuitem"
            href={`https://www.linkedin.com/sharing/share-offsite/?url=${encodedUrl}`}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => setOpen(false)}
            className={menuItemClass}
          >
            <span className="grid size-4 shrink-0 place-items-center text-[#0A66C2]" aria-hidden="true">
              <svg viewBox="0 0 24 24" fill="currentColor" className="h-4 w-4">
                <path d="M19 3A2 2 0 0 1 21 5v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h14Zm-.5 15.5v-5.3a3.26 3.26 0 0 0-3.26-3.26c-.85 0-1.84.52-2.28 1.3v-1.11h-2.79v8.37h2.79v-4.93c0-.77.62-1.4 1.39-1.4a1.4 1.4 0 0 1 1.4 1.4v4.93h2.75ZM6.88 8.56a1.68 1.68 0 0 0 1.68-1.68c0-.93-.75-1.69-1.68-1.69a1.69 1.69 0 0 0-1.69 1.69c0 .93.76 1.68 1.69 1.68Zm1.39 9.94v-8.37H5.5v8.37h2.77Z" />
              </svg>
            </span>
            <span>{t('shareLinkedIn')}</span>
          </a>

          <a
            role="menuitem"
            href={`https://twitter.com/intent/tweet?text=${encodedText}&url=${encodedUrl}`}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => setOpen(false)}
            className={menuItemClass}
          >
            <span className="grid size-4 shrink-0 place-items-center text-slate-900" aria-hidden="true">
              <svg viewBox="0 0 24 24" fill="currentColor" className="h-3.5 w-3.5">
                <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
              </svg>
            </span>
            <span>{t('shareX')}</span>
          </a>

          <a
            role="menuitem"
            href={`https://www.facebook.com/sharer/sharer.php?u=${encodedUrl}`}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => setOpen(false)}
            className={menuItemClass}
          >
            <span className="grid size-4 shrink-0 place-items-center text-[#1877F2]" aria-hidden="true">
              <svg viewBox="0 0 24 24" fill="currentColor" className="h-4 w-4">
                <path d="M22 12c0-5.52-4.48-10-10-10S2 6.48 2 12c0 4.99 3.66 9.12 8.44 9.88v-6.99H7.9V12h2.54V9.8c0-2.51 1.49-3.89 3.78-3.89 1.09 0 2.24.2 2.24.2v2.46h-1.26c-1.24 0-1.63.77-1.63 1.56V12h2.78l-.44 2.89h-2.34v6.99C18.34 21.12 22 16.99 22 12Z" />
              </svg>
            </span>
            <span>{t('shareFacebook')}</span>
          </a>

          <a
            role="menuitem"
            href={`mailto:?subject=${encodedText}&body=${encodedUrl}`}
            onClick={() => setOpen(false)}
            className={menuItemClass}
          >
            <Mail className="h-4 w-4 shrink-0 text-slate-500" aria-hidden="true" />
            <span>{t('shareEmail')}</span>
          </a>

          {canNativeShare && (
            <>
              <div className="my-1 border-t border-slate-100" />
              <button
                type="button"
                role="menuitem"
                onClick={() => void handleNativeShare()}
                className={menuItemClass}
              >
                <Share2 className="h-4 w-4 shrink-0 text-[#C2410C]" aria-hidden="true" />
                <span>{t('shareMoreOptions')}</span>
              </button>
            </>
          )}
        </div>
      )}
    </div>
  );
}
