'use client';

import React, { useId, useRef, useState } from 'react';
import { useTranslations } from 'next-intl';
import { ImagePlus, Link2, Loader2, Trash2, UploadCloud } from 'lucide-react';
import { isSafeExternalImageUrl } from '@indian-job-portal/validation';

export interface ProjectMediaFieldProps {
  readonly label: string;
  readonly hint?: string;
  readonly multiple?: boolean;
  readonly maxItems?: number;
  readonly values: readonly string[];
  readonly disabled?: boolean;
  readonly onChange: (nextValues: string[]) => void;
}

export function ProjectMediaField({
  label,
  hint,
  multiple = false,
  maxItems = 5,
  values,
  disabled = false,
  onChange,
}: ProjectMediaFieldProps) {
  const t = useTranslations('SeekerWorkspace');
  const idPrefix = useId();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [mode, setMode] = useState<'upload' | 'url'>('upload');
  const [urlInput, setUrlInput] = useState('');
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const effectiveMax = multiple ? maxItems : 1;
  const canAddMore = values.length < effectiveMax;

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || disabled || !canAddMore) return;

    setUploading(true);
    setError(null);
    try {
      const formData = new FormData();
      formData.append('file', file);
      const res = await fetch('/api/profiles/seeker/me/media?kind=project', {
        method: 'POST',
        body: formData,
      });
      if (!res.ok) {
        setError(t('projectMediaUploadFailed'));
        return;
      }
      const data = (await res.json()) as { path?: string };
      if (!data.path) {
        setError(t('projectMediaUploadFailed'));
        return;
      }
      onChange(multiple ? [...values, data.path].slice(0, effectiveMax) : [data.path]);
    } catch {
      setError(t('projectMediaUploadFailed'));
    } finally {
      setUploading(false);
    }
  };

  const handleAddPath = () => {
    const trimmed = urlInput.trim();
    if (!trimmed) return;
    if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(trimmed) && !isSafeExternalImageUrl(trimmed)) {
      setError(t('projectMediaOwnershipError'));
      return;
    }
    if (!canAddMore) {
      setError(t('projectMediaMaxReached'));
      return;
    }
    setError(null);
    onChange(multiple ? [...values, trimmed].slice(0, effectiveMax) : [trimmed]);
    setUrlInput('');
  };

  const handleRemove = (index: number) => {
    onChange(values.filter((_, i) => i !== index));
    setError(null);
  };

  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-semibold text-slate-700">{label}</span>
        <div
          role="tablist"
          aria-label={label}
          className="inline-flex rounded-full border border-slate-200 bg-slate-100 p-0.5"
        >
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'upload'}
            onClick={() => {
              setMode('upload');
              setError(null);
            }}
            className={`inline-flex min-h-8 items-center gap-1 rounded-full px-3 text-[11px] font-semibold transition-colors cursor-pointer ${
              mode === 'upload'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <UploadCloud className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{t('projectMediaTabUpload')}</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'url'}
            onClick={() => {
              setMode('url');
              setError(null);
            }}
            className={`inline-flex min-h-8 items-center gap-1 rounded-full px-3 text-[11px] font-semibold transition-colors cursor-pointer ${
              mode === 'url'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Link2 className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{t('projectMediaTabUrl')}</span>
          </button>
        </div>
      </div>

      {mode === 'upload' ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-slate-50/70 p-3.5">
          <input
            ref={fileInputRef}
            id={`${idPrefix}-file`}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            disabled={disabled || uploading || !canAddMore}
            onChange={(e) => void handleFileChange(e)}
            className="sr-only"
          />
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-[11px] text-slate-600">
              {canAddMore ? t('projectMediaUploadHint') : t('projectMediaMaxReached')}
            </p>
            <button
              type="button"
              disabled={disabled || uploading || !canAddMore}
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3.5 text-xs font-semibold text-slate-800 hover:border-[#C2410C]/40 hover:text-[#C2410C] disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer"
            >
              {uploading ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <ImagePlus className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              <span>{uploading ? t('projectMediaUploading') : t('projectMediaUploadCta')}</span>
            </button>
          </div>
        </div>
      ) : (
        <div className="flex gap-2">
          <input
            id={`${idPrefix}-path`}
            type="text"
            value={urlInput}
            disabled={disabled || !canAddMore}
            placeholder={t('projectCoverPathPlaceholder')}
            onChange={(e) => {
              setUrlInput(e.target.value);
              if (error) setError(null);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                handleAddPath();
              }
            }}
            className="min-h-10 min-w-0 flex-1 rounded-xl border border-slate-200 bg-white px-3 font-mono text-xs text-slate-900 placeholder:text-slate-400 focus:border-[#C2410C] focus:outline-none focus:ring-2 focus:ring-[#C2410C]/20 disabled:bg-slate-50"
          />
          <button
            type="button"
            disabled={disabled || !canAddMore || !urlInput.trim()}
            onClick={handleAddPath}
            className="inline-flex min-h-10 shrink-0 items-center rounded-xl bg-slate-900 px-4 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
          >
            {t('projectMediaAddCta')}
          </button>
        </div>
      )}

      {hint && <p className="text-[11px] text-slate-500">{hint}</p>}
      {error && (
        <p role="alert" className="text-[11px] font-medium text-red-700">
          {error}
        </p>
      )}

      {values.length > 0 && (
        <ul className="space-y-1.5">
          {values.map((path, idx) => (
            <li
              key={`${path}-${idx}`}
              className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-3 py-1.5"
            >
              <span className="truncate font-mono text-[11px] text-slate-700">{path}</span>
              <button
                type="button"
                disabled={disabled}
                aria-label={t('projectMediaRemoveLabel')}
                onClick={() => handleRemove(idx)}
                className="inline-flex min-h-8 min-w-8 shrink-0 items-center justify-center rounded-full text-red-600 hover:bg-red-50 cursor-pointer"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
