'use client';

import React, { useId, useRef, useState } from 'react';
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

  const isBanner = shape === 'banner';
  const previewClass = isBanner
    ? 'h-28 w-full rounded-2xl'
    : shape === 'logo'
      ? 'size-14 rounded-2xl'
      : 'size-20 rounded-full';

  const handleFileChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    setErrorCode(null);
    if (!ACCEPTED_TYPES.includes(file.type)) {
      setErrorCode('UNSUPPORTED_MEDIA_TYPE');
      return;
    }
    if (file.size > MAX_BYTES) {
      setErrorCode('MEDIA_TOO_LARGE');
      return;
    }

    setIsUploading(true);
    try {
      const result = await uploader(file, kind);
      onChange(result.url);
    } catch (err) {
      setErrorCode(err instanceof Error ? err.message : 'MEDIA_UPLOAD_FAILED');
    } finally {
      setIsUploading(false);
    }
  };

  const errorMessage =
    errorCode === 'UNSUPPORTED_MEDIA_TYPE'
      ? t('mediaErrorType')
      : errorCode === 'MEDIA_TOO_LARGE'
        ? t('mediaErrorSize')
        : errorCode
          ? t('mediaErrorUpload')
          : null;

  return (
    <div className="min-w-0 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs">
      <div
        className={`flex min-w-0 gap-4 ${
          isBanner ? 'flex-col' : 'flex-col sm:flex-row sm:items-center'
        }`}
      >
        <div
          className={`${previewClass} flex shrink-0 items-center justify-center overflow-hidden ${
            value
              ? 'border border-slate-200 bg-slate-100 shadow-xs'
              : 'border border-dashed border-slate-300 bg-slate-50/90'
          }`}
        >
          {value ? (
            <img src={value} alt={label} className="h-full w-full object-cover" />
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
              className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-semibold text-slate-800 shadow-xs transition-all duration-150 hover:border-slate-300 hover:bg-slate-50 disabled:opacity-60 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C2410C]/25"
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
                  onChange('');
                }}
                className="inline-flex min-h-10 items-center gap-1.5 rounded-xl px-3 text-xs font-semibold text-slate-500 transition-colors hover:bg-red-50 hover:text-red-700 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500/25"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{t('mediaRemove')}</span>
              </button>
            )}
          </div>

          {errorMessage && (
            <p
              role="alert"
              className="mt-1 rounded-lg border border-red-200 bg-red-50 px-2.5 py-1.5 text-xs font-medium text-red-700"
            >
              {errorMessage}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
