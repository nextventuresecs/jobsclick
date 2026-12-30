'use client';

import React, { useEffect, useId, useRef, useState } from 'react';
import { useTranslations } from 'next-intl';
import type { SeekerMediaKind } from '@indian-job-portal/validation';
import { ImagePlus, Loader2, Trash2, Upload } from 'lucide-react';
import { uploadSeekerMediaApi } from './seekerApi';

const MAX_BYTES = 2 * 1024 * 1024;
const ACCEPTED_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

interface ProfileImageUploadFieldProps {
  readonly label: string;
  readonly hint?: string;
  readonly kind: SeekerMediaKind;
  readonly value: string;
  readonly onChange: (nextUrl: string) => void;
  readonly shape?: 'circle' | 'banner' | 'logo';
  readonly uploader?: (file: File, kind: SeekerMediaKind) => Promise<{ url: string }>;
}

export function ProfileImageUploadField({
  label,
  hint,
  kind,
  value,
  onChange,
  shape = 'circle',
  uploader = uploadSeekerMediaApi,
}: ProfileImageUploadFieldProps) {
  const t = useTranslations('SeekerWorkspace');
  const inputId = useId();
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [errorCode, setErrorCode] = useState<string | null>(null);
  const [imgFailed, setImgFailed] = useState(false);
  const [localPreviewUrl, setLocalPreviewUrl] = useState<string | null>(null);
  const imgRef = useRef<HTMLImageElement | null>(null);

  useEffect(() => {
    setImgFailed(false);
    const el = imgRef.current;
    if (el && el.complete && el.naturalWidth === 0) {
      setImgFailed(true);
    }
  }, [value]);

  useEffect(() => {
    return () => {
      if (localPreviewUrl) URL.revokeObjectURL(localPreviewUrl);
    };
  }, [localPreviewUrl]);

  const isBanner = shape === 'banner';
  const previewClass = isBanner
    ? 'h-28 w-full rounded-2xl'
    : shape === 'logo'
      ? 'size-14 rounded-2xl'
      : 'size-20 rounded-full';

  const displayUrl = localPreviewUrl || value;
  const showImage = Boolean(displayUrl) && !imgFailed;

  const handleFileChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    setErrorCode(null);
    setImgFailed(false);
    if (!ACCEPTED_TYPES.includes(file.type)) {
      setErrorCode('UNSUPPORTED_MEDIA_TYPE');
      return;
    }
    if (file.size > MAX_BYTES) {
      setErrorCode('MEDIA_TOO_LARGE');
      return;
    }

    const blobUrl = URL.createObjectURL(file);
    setLocalPreviewUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return blobUrl;
    });

    setIsUploading(true);
    try {
      const result = await uploader(file, kind);
      onChange(result.url);
      // Preload remote image before clearing blob preview so UI never flickers
      await new Promise<void>((resolve) => {
        const probe = new Image();
        probe.onload = () => {
          setImgFailed(false);
          setLocalPreviewUrl((prev) => {
            if (prev === blobUrl) URL.revokeObjectURL(prev);
            return prev === blobUrl ? null : prev;
          });
          resolve();
        };
        probe.onerror = () => {
          setErrorCode('MEDIA_PREVIEW_ERROR');
          setLocalPreviewUrl((prev) => {
            if (prev === blobUrl) URL.revokeObjectURL(prev);
            return prev === blobUrl ? null : prev;
          });
          setImgFailed(true);
          resolve();
        };
        probe.src = result.url;
      });
    } catch (err) {
      setLocalPreviewUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return null;
      });
      setErrorCode(err instanceof Error ? err.message : 'MEDIA_UPLOAD_FAILED');
    } finally {
      setIsUploading(false);
    }
  };

  const errorMessage =
    errorCode === 'UNSUPPORTED_MEDIA_TYPE' || errorCode === 'INVALID_IMAGE_CONTENT'
      ? t('mediaErrorType')
      : errorCode === 'MEDIA_TOO_LARGE'
        ? t('mediaErrorSize')
        : errorCode === 'MEDIA_PREVIEW_ERROR'
          ? t('mediaPreviewError')
          : errorCode
            ? t('mediaErrorUpload')
            : imgFailed && displayUrl
              ? t('mediaPreviewError')
              : null;

  return (
    <div className="min-w-0">
      <div
        className={`flex min-w-0 gap-4 ${
          isBanner ? 'flex-col' : 'flex-col sm:flex-row sm:items-center'
        }`}
      >
        <div
          className={`${previewClass} flex shrink-0 items-center justify-center overflow-hidden ${
            showImage
              ? 'border border-slate-200 bg-slate-100'
              : 'border border-dashed border-slate-300 bg-slate-50'
          }`}
        >
          {showImage ? (
            <img
              ref={imgRef}
              src={displayUrl}
              alt={label}
              onError={() => setImgFailed(true)}
              className="h-full w-full object-cover"
            />
          ) : (
            <ImagePlus className="h-5 w-5 text-slate-400" aria-hidden="true" />
          )}
        </div>

        <div className="min-w-0 flex-1 space-y-1.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="text-sm font-semibold text-slate-900">{label}</p>
              {hint && <p className="mt-0.5 text-xs leading-relaxed text-slate-500">{hint}</p>}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-1.5">
            <input
              ref={fileRef}
              id={inputId}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={(e) => {
                void handleFileChange(e);
              }}
              className="sr-only"
            />
            <button
              type="button"
              disabled={isUploading}
              onClick={() => fileRef.current?.click()}
              className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-semibold text-slate-800 transition-colors hover:border-slate-300 hover:bg-slate-50 disabled:opacity-60 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C2410C]/25"
            >
              {isUploading ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin text-[#C2410C]" aria-hidden="true" />
              ) : (
                <Upload className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
              )}
              <span>
                {isUploading
                  ? t('mediaUploading')
                  : value
                    ? t('mediaReplace')
                    : t('mediaUpload')}
              </span>
            </button>

            {value && (
              <button
                type="button"
                disabled={isUploading}
                onClick={() => {
                  setErrorCode(null);
                  setImgFailed(false);
                  setLocalPreviewUrl((prev) => {
                    if (prev) URL.revokeObjectURL(prev);
                    return null;
                  });
                  onChange('');
                }}
                className="inline-flex min-h-11 items-center gap-1.5 rounded-xl px-3 text-xs font-semibold text-slate-600 transition-colors hover:bg-red-50 hover:text-red-700 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500/25"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{t('mediaRemove')}</span>
              </button>
            )}
          </div>

          {errorMessage && (
            <p role="alert" className="mt-1 text-xs font-medium text-red-600">
              {errorMessage}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
