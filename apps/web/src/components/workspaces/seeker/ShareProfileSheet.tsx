'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslations } from 'next-intl';
import { Check, Copy, Download, Lock, QrCode, Share2, X } from 'lucide-react';
import {
  generateQrDataUrl,
  getShareChannelUrls,
  renderShareCardPng,
  renderShareCardToCanvas,
  resolveShareCardContent,
  SHARE_CARD_DIMENSIONS,
  type ShareCardData,
  type ShareCardLabels,
  type ShareCardSize,
  type ShareCardStyle,
} from './shareCardHelpers';

interface ShareProfileSheetProps {
  readonly open: boolean;
  readonly isPublic: boolean;
  readonly data: ShareCardData;
  readonly onClose: () => void;
  readonly onRequestMakePublic?: () => void;
}

export function ShareProfileSheet({
  open,
  isPublic,
  data,
  onClose,
  onRequestMakePublic,
}: ShareProfileSheetProps) {
  const t = useTranslations('SeekerWorkspace');
  const [style, setStyle] = useState<ShareCardStyle>('warm');
  const [size, setSize] = useState<ShareCardSize>('landscape');
  const [qrUrl, setQrUrl] = useState<string>('');
  const [copied, setCopied] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [downloadError, setDownloadError] = useState(false);
  const [previewReady, setPreviewReady] = useState(false);
  const [canNativeShare, setCanNativeShare] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    setCanNativeShare(typeof navigator !== 'undefined' && typeof navigator.share === 'function');
  }, []);

  const content = useMemo(() => resolveShareCardContent(data), [data]);
  const labels = useMemo<ShareCardLabels>(
    () => ({
      scanToViewPortfolio: t('shareScanToViewPortfolio'),
      featuredProjectLabel: t('shareFeaturedProjectLabel'),
      openToWorkLabel: t('shareOpenToWork'),
    }),
    [t],
  );
  const channelUrls = useMemo(
    () => getShareChannelUrls(content.publicUrl, content.fullName),
    [content.publicUrl, content.fullName],
  );

  // Generate standalone QR for the "Download QR" button
  useEffect(() => {
    if (!open || !isPublic || !content.publicUrl) return;
    let active = true;
    generateQrDataUrl(content.publicUrl, 512)
      .then((url) => {
        if (active) setQrUrl(url);
      })
      .catch(() => {
        if (active) setQrUrl('');
      });
    return () => {
      active = false;
    };
  }, [open, isPublic, content.publicUrl]);

  // Draw the live preview with the EXACT same canvas renderer used for PNG export
  useEffect(() => {
    if (!open || !isPublic) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    let active = true;
    setPreviewReady(false);
    renderShareCardToCanvas(canvas, data, style, size, labels)
      .then(() => {
        if (active) setPreviewReady(true);
      })
      .catch(() => {
        if (active) setPreviewReady(false);
      });
    return () => {
      active = false;
    };
  }, [open, isPublic, data, style, size, labels]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const handleCopyLink = async () => {
    if (!navigator.clipboard?.writeText) return;
    try {
      await navigator.clipboard.writeText(content.publicUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard unavailable
    }
  };

  const handleNativeShare = async () => {
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: `${content.fullName} — JobsClick`,
          url: content.publicUrl,
        });
      } catch {
        // User cancelled share
      }
    }
  };

  const handleDownloadCard = async () => {
    setDownloading(true);
    setDownloadError(false);
    try {
      const blob = await renderShareCardPng(data, style, size, labels);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `jobsclick-profile-${style}-${size}.png`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch {
      setDownloadError(true);
    } finally {
      setDownloading(false);
    }
  };

  const handleDownloadQr = () => {
    if (!qrUrl) return;
    const a = document.createElement('a');
    a.href = qrUrl;
    a.download = 'jobsclick-profile-qr.png';
    document.body.appendChild(a);
    a.click();
    a.remove();
  };

  const dimensions = SHARE_CARD_DIMENSIONS[size];

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={t('shareSheetTitle')}
    >
      <div
        aria-hidden="true"
        onClick={onClose}
        className="fixed inset-0 bg-[#09090B]/50"
      />
      <div className="relative z-10 flex max-h-[92dvh] w-full max-w-2xl flex-col overflow-hidden rounded-t-2xl border border-[#E4E4E7] bg-white shadow-xl sm:rounded-2xl">
        <div className="flex items-center justify-between border-b border-[#E4E4E7] px-5 py-4">
          <h2 className="text-base font-bold text-[#09090B]">{t('shareSheetTitle')}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={t('v2CloseEditor')}
            className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-xl text-[#52525B] hover:bg-[#FAFAFA] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C2410C]/30 cursor-pointer"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <div className="flex-1 space-y-5 overflow-y-auto p-4 sm:p-5">
          {!isPublic ? (
            <div className="space-y-3 rounded-2xl border border-amber-200 bg-amber-50 p-5">
              <div className="flex items-center gap-2 text-sm font-bold text-amber-950">
                <Lock className="h-4 w-4 text-amber-700" aria-hidden="true" />
                <span>{t('sharePrivateTitle')}</span>
              </div>
              <p className="text-sm text-amber-900">{t('sharePrivateDesc')}</p>
              {onRequestMakePublic && (
                <button
                  type="button"
                  onClick={onRequestMakePublic}
                  className="inline-flex min-h-11 items-center rounded-xl bg-[#C2410C] px-4 text-sm font-semibold text-white hover:bg-[#9A3412] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C2410C]/30 cursor-pointer"
                >
                  {t('shareMakePublicCta')}
                </button>
              )}
            </div>
          ) : (
            <>
              {/* Style & Size Pickers */}
              <div className="flex flex-wrap items-center justify-between gap-2.5">
                <div className="flex gap-1.5" role="group" aria-label={t('shareStyleLabel')}>
                  {(['minimal', 'warm', 'dark'] as const).map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => setStyle(s)}
                      aria-pressed={style === s}
                      className={`min-h-11 rounded-xl border px-3.5 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C2410C]/30 cursor-pointer ${
                        style === s
                          ? 'border-[#C2410C] bg-[#FFF0E5] text-[#C2410C]'
                          : 'border-[#E4E4E7] bg-white text-[#3F3F46] hover:bg-[#FAFAFA]'
                      }`}
                    >
                      {t(`shareStyle_${s}`)}
                    </button>
                  ))}
                </div>
                <div className="flex gap-1.5" role="group" aria-label={t('shareSizeLabel')}>
                  {(['landscape', 'portrait'] as const).map((sz) => (
                    <button
                      key={sz}
                      type="button"
                      onClick={() => setSize(sz)}
                      aria-pressed={size === sz}
                      className={`min-h-11 rounded-xl border px-3.5 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#18181B]/30 cursor-pointer ${
                        size === sz
                          ? 'border-[#18181B] bg-[#18181B] text-white'
                          : 'border-[#E4E4E7] bg-white text-[#3F3F46] hover:bg-[#FAFAFA]'
                      }`}
                    >
                      {t(`shareSize_${sz}`)}
                    </button>
                  ))}
                </div>
              </div>

              {/* Exact Canvas Preview (matches downloaded PNG pixel-for-pixel) */}
              <div className="flex items-center justify-center rounded-2xl border border-[#E4E4E7] bg-[#F4F4F5] p-3 sm:p-4">
                <div
                  className={`relative mx-auto overflow-hidden rounded-xl shadow-sm ${
                    size === 'portrait'
                      ? 'w-full max-w-[260px] sm:max-w-[300px]'
                      : 'w-full max-w-[580px]'
                  }`}
                >
                  <canvas
                    ref={canvasRef}
                    width={dimensions.width}
                    height={dimensions.height}
                    role="img"
                    aria-label={t('shareCardPreviewAlt')}
                    className={`block h-auto w-full rounded-xl transition-opacity duration-200 motion-reduce:transition-none ${
                      previewReady ? 'opacity-100' : 'opacity-60'
                    }`}
                  />
                </div>
              </div>

              {/* Screen-reader & text summary for accessibility / semantic parity */}
              <div className="sr-only">
                <span>{content.fullName}</span>
                {content.headline && <span>{content.headline}</span>}
                {content.location && <span>{content.location}</span>}
                {content.totalExperience && <span>{content.totalExperience}</span>}
                {content.openToWork && <span>{t('shareOpenToWork')}</span>}
                {content.topSkills.map((skill) => (
                  <span key={skill}>{skill}</span>
                ))}
                {content.featuredProject && <span>{content.featuredProject.title}</span>}
                <span>{t('shareScanToViewPortfolio')}</span>
                <span>{content.displayUrl}</span>
              </div>

              {/* Primary Export Buttons */}
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={downloading}
                  onClick={() => void handleDownloadCard()}
                  className="inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-[#C2410C] px-4 text-sm font-semibold text-white hover:bg-[#9A3412] disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C2410C]/30 cursor-pointer"
                >
                  <Download className="h-4 w-4" aria-hidden="true" />
                  <span>{downloading ? t('v2Saving') : t('shareDownloadPng')}</span>
                </button>
                <button
                  type="button"
                  onClick={handleDownloadQr}
                  className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-[#E4E4E7] bg-white px-4 text-sm font-semibold text-[#18181B] hover:bg-[#FAFAFA] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C2410C]/30 cursor-pointer"
                >
                  <QrCode className="h-4 w-4" aria-hidden="true" />
                  <span>{t('shareDownloadQr')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleCopyLink()}
                  className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-[#E4E4E7] bg-white px-4 text-sm font-semibold text-[#18181B] hover:bg-[#FAFAFA] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C2410C]/30 cursor-pointer"
                >
                  {copied ? (
                    <Check className="h-4 w-4 text-emerald-600" aria-hidden="true" />
                  ) : (
                    <Copy className="h-4 w-4" aria-hidden="true" />
                  )}
                  <span>{copied ? t('shareCopied') : t('shareCopyLink')}</span>
                </button>
              </div>

              {/* Channels */}
              <div className="space-y-2 border-t border-[#E4E4E7] pt-4">
                {downloadError && (
                  <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
                    {t('saveFailed')}
                  </p>
                )}
                <p className="text-xs font-semibold text-[#52525B]">{t('shareChannelsHeading')}</p>
                <div className="flex flex-wrap gap-2">
                  {canNativeShare && (
                    <button
                      type="button"
                      onClick={() => void handleNativeShare()}
                      className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-[#E4E4E7] bg-[#FAFAFA] px-3.5 text-xs font-semibold text-[#18181B] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C2410C]/30 cursor-pointer"
                    >
                      <Share2 className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{t('shareNative')}</span>
                    </button>
                  )}
                  {(
                    [
                      ['WhatsApp', channelUrls.whatsapp],
                      ['LinkedIn', channelUrls.linkedin],
                      ['X', channelUrls.x],
                      ['Facebook', channelUrls.facebook],
                      ['Telegram', channelUrls.telegram],
                      ['Email', channelUrls.email],
                    ] as const
                  ).map(([label, href]) => (
                    <a
                      key={label}
                      href={href}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex min-h-11 items-center rounded-xl border border-[#E4E4E7] bg-white px-3.5 text-xs font-semibold text-[#18181B] hover:border-[#C2410C]/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C2410C]/30"
                    >
                      {label}
                    </a>
                  ))}
                </div>
                <p className="text-xs text-[#52525B]">{t('shareInstagramHint')}</p>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
