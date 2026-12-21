'use client';

import React, { useState, useEffect } from 'react';
import { useApp } from '../../context/AppContext';
import { Button } from '@indian-job-portal/ui';
import QRCode from 'qrcode';
import {
  QrCode,
  Share2,
  Copy,
  Check,
  Download,
  Printer,
  ShieldCheck,
  ExternalLink,
  Award,
} from 'lucide-react';

export interface ProfileQrShareCardProps {
  readonly title: string;
  readonly subtitle?: string;
  readonly path: string;
  readonly badgeText?: string;
  readonly description?: string;
  readonly downloadFileName: string;
  readonly udyamOrAffiliation?: string;
  readonly locationText?: string;
  readonly isMsme?: boolean;
  readonly udyamVerified?: boolean;
  readonly isInstitution?: boolean;
  readonly compact?: boolean;
}

export function ProfileQrShareCard({
  title,
  subtitle,
  path,
  badgeText = 'Official Digital Verification QR',
  description = 'Scan with any smartphone camera to view this verified public profile, credentials, and open opportunities.',
  downloadFileName,
  udyamOrAffiliation,
  locationText,
  isMsme,
  udyamVerified,
  isInstitution,
  compact = false,
}: ProfileQrShareCardProps) {
  const { addToast } = useApp();
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [copied, setCopied] = useState(false);
  const initialBase = process.env.NEXT_PUBLIC_APP_URL || '';
  const [fullUrl, setFullUrl] = useState<string>(initialBase ? `${initialBase}${path}` : path);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      const origin = window.location.origin;
      const url = `${origin}${path}`;
      setFullUrl(url);

      QRCode.toDataURL(url, {
        width: 512,
        margin: 2,
        color: {
          dark: '#0f172a',
          light: '#ffffff',
        },
      })
        .then((dataUrl) => {
          setQrDataUrl(dataUrl);
        })
        .catch((err) => {
          console.error('Failed to generate QR code', err);
        });
    }
  }, [path]);

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(fullUrl);
      setCopied(true);
      addToast({
        type: 'success',
        title: 'Profile Link Copied',
        message: 'Direct profile URL copied to clipboard.',
      });
      setTimeout(() => setCopied(false), 2000);
    } catch {
      addToast({
        type: 'info',
        title: 'Copy Failed',
        message: 'Could not access clipboard. Please copy URL manually.',
      });
    }
  };

  const handleNativeShare = async () => {
    if (typeof navigator !== 'undefined' && 'share' in navigator) {
      try {
        await navigator.share({
          title,
          text: `Check out ${title} on JobsClick National Portal:`,
          url: fullUrl,
        });
      } catch {
        // User cancelled share
      }
    } else {
      await handleCopyLink();
    }
  };

  const handleDownloadQr = () => {
    if (!qrDataUrl) return;
    const a = document.createElement('a');
    a.href = qrDataUrl;
    a.download = `${downloadFileName.toLowerCase().replace(/[^a-z0-9]/g, '-')}-qr.png`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    addToast({
      type: 'success',
      title: 'QR Code Downloaded',
      message: 'PNG file saved to your device.',
    });
  };

  const handlePrint = () => {
    if (typeof window !== 'undefined') {
      window.print();
    }
  };

  if (compact) {
    return (
      <div className="flex flex-col justify-between gap-4 rounded-2xl border border-gray-light bg-white p-4 shadow-card sm:flex-row sm:items-center">
        <div className="flex items-center gap-3.5 min-w-0">
          {qrDataUrl ? (
            <img
              src={qrDataUrl}
              alt={`QR code for ${title}`}
              className="h-16 w-16 shrink-0 rounded-xl border border-gray-light bg-white p-1"
            />
          ) : (
            <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-xl bg-gray-soft">
              <QrCode className="h-6 w-6 text-gray-400 motion-safe:animate-pulse" aria-hidden="true" />
            </div>
          )}
          <div className="min-w-0 space-y-0.5">
            <span className="text-[11px] font-bold uppercase tracking-wider text-brand-orange">
              {badgeText}
            </span>
            <p className="truncate text-sm font-semibold text-charcoal-dark">
              {title}
            </p>
            <p className="truncate font-mono text-xs text-gray-muted">
              {fullUrl}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2 sm:flex sm:shrink-0 sm:items-center">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleCopyLink}
            className="min-h-12 sm:min-h-11 text-xs font-semibold"
          >
            {copied ? (
              <Check className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
            ) : (
              <Copy className="h-3.5 w-3.5 text-gray-muted" aria-hidden="true" />
            )}
            <span>{copied ? 'Copied' : 'Copy'}</span>
          </Button>
          <Button
            type="button"
            variant="primary"
            size="sm"
            onClick={handleDownloadQr}
            className="min-h-12 sm:min-h-11 text-xs font-semibold"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Download</span>
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6 rounded-2xl border border-gray-light bg-white p-5 shadow-card sm:p-8">
      <div className="flex flex-col items-center justify-between gap-6 border-b border-gray-100 pb-6 md:flex-row">
        <div className="flex-1 space-y-2 text-center md:text-left">
          <div className="inline-flex items-center gap-1.5 rounded-full border border-brand-orange/20 bg-brand-orange-subtle px-3 py-1 text-xs font-bold text-brand-orange">
            <QrCode className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{badgeText}</span>
          </div>
          <h3 className="text-lg font-bold tracking-tight text-charcoal-dark sm:text-xl">
            {title}
          </h3>
          {subtitle && (
            <p className="text-sm font-medium text-gray-text">
              {subtitle}
            </p>
          )}
          <p className="max-w-lg pt-1 text-xs leading-relaxed text-gray-muted">
            {description}
          </p>

          <div className="flex flex-wrap items-center justify-center gap-2 pt-2 text-xs text-gray-text md:justify-start">
            {udyamVerified ? (
              <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 font-semibold text-emerald-800">
                <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                Udyam Verified
              </span>
            ) : isMsme ? (
              <span className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 font-semibold text-amber-800">
                Unverified
              </span>
            ) : null}
            {isInstitution && (
              <span className="inline-flex items-center gap-1 rounded-full border border-blue-200 bg-blue-50 px-2.5 py-0.5 font-semibold text-blue-800">
                <Award className="h-3.5 w-3.5 text-blue-600" aria-hidden="true" />
                Accredited Institute
              </span>
            )}
            {udyamOrAffiliation && (
              <span className="rounded-md border border-gray-light bg-gray-surface px-2 py-0.5 font-mono text-gray-text">
                {udyamOrAffiliation}
              </span>
            )}
            {locationText && (
              <span className="text-gray-muted">
                {locationText}
              </span>
            )}
          </div>
        </div>

        {/* High-res Scannable QR Display */}
        <div className="flex shrink-0 flex-col items-center gap-2.5 rounded-2xl border border-gray-light bg-gray-surface p-5 shadow-xs">
          {qrDataUrl ? (
            <img
              src={qrDataUrl}
              alt={`Official QR Code for ${title}`}
              className="h-44 w-44 rounded-xl border-2 border-white bg-white p-1.5 shadow-xs"
            />
          ) : (
            <div className="flex h-44 w-44 items-center justify-center rounded-xl bg-gray-200 motion-safe:animate-pulse">
              <QrCode className="h-12 w-12 text-gray-400" aria-hidden="true" />
            </div>
          )}
          <span className="font-mono text-[11px] font-medium tracking-tight text-gray-muted">
            Scan with Smartphone Camera
          </span>
        </div>
      </div>

      {/* Share Actions & Download Tools */}
      <div className="flex flex-col items-stretch justify-between gap-4 pt-1 sm:flex-row sm:items-center">
        {/* URL Display Bar */}
        <div className="flex min-h-12 flex-1 items-center gap-2 rounded-xl border border-gray-light bg-gray-surface px-3.5 py-2 text-xs sm:min-h-11">
          <ExternalLink className="h-3.5 w-3.5 shrink-0 text-gray-muted" aria-hidden="true" />
          <span className="truncate font-mono text-gray-text select-all">{fullUrl}</span>
        </div>

        {/* Buttons Row */}
        <div className="grid grid-cols-2 gap-2 sm:flex sm:shrink-0 sm:flex-wrap sm:items-center sm:justify-end">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleCopyLink}
            className="min-h-12 sm:min-h-11 text-xs font-semibold"
          >
            {copied ? (
              <>
                <Check className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                <span>Copied</span>
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5 text-gray-muted" aria-hidden="true" />
                <span>Copy Link</span>
              </>
            )}
          </Button>

          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleNativeShare}
            className="min-h-12 sm:min-h-11 text-xs font-semibold"
          >
            <Share2 className="h-3.5 w-3.5 text-gray-muted" aria-hidden="true" />
            <span>Share</span>
          </Button>

          <Button
            type="button"
            variant="primary"
            size="sm"
            onClick={handleDownloadQr}
            className="min-h-12 sm:min-h-11 text-xs font-semibold"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Download QR (PNG)</span>
          </Button>

          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handlePrint}
            className="min-h-12 sm:min-h-11 text-xs font-semibold"
            title="Print official poster for factory gate or campus board"
          >
            <Printer className="h-3.5 w-3.5 text-gray-muted" aria-hidden="true" />
            <span>Print Poster</span>
          </Button>
        </div>
      </div>
    </div>
  );
}
