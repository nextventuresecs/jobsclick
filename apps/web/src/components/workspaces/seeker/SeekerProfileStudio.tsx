'use client';

import React, { useState } from 'react';
import { useTranslations } from 'next-intl';
import { Edit3, Eye } from 'lucide-react';
import type { SeekerProfileData } from '../../../data/sampleWorkspaces';
import type { SeekerFormData } from './seekerFormTypes';
import { SeekerProfileForm } from './SeekerProfileForm';
import { SeekerProfileLivePreview, type PreviewMode } from './SeekerProfileLivePreview';

interface SeekerProfileStudioProps {
  readonly formData: SeekerFormData;
  readonly baseProfile: SeekerProfileData;
  readonly hasSavedProfile: boolean;
  readonly updateField: <K extends keyof SeekerFormData>(key: K, value: SeekerFormData[K]) => void;
  readonly onSubmit: (e: React.FormEvent) => Promise<void>;
  readonly onCancel: () => void;
  readonly onDownloadPdf?: () => void;
  readonly isDownloadingPdf?: boolean;
  readonly onPrint?: () => void;
  readonly initialStep?: 0 | 1 | 2;
  readonly defaultPreviewMode?: PreviewMode;
}

export function SeekerProfileStudio({
  formData,
  baseProfile,
  hasSavedProfile,
  updateField,
  onSubmit,
  onCancel,
  onDownloadPdf,
  isDownloadingPdf,
  onPrint,
  initialStep = 0,
  defaultPreviewMode = 'profile',
}: SeekerProfileStudioProps) {
  const t = useTranslations('SeekerWorkspace');
  const [mobilePane, setMobilePane] = useState<'edit' | 'preview'>(
    defaultPreviewMode === 'resume' ? 'preview' : 'edit',
  );

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      {/* Mobile / Tablet Pane Switcher */}
      <div
        role="tablist"
        aria-label={t('formEditHeading')}
        className="grid grid-cols-2 gap-1 rounded-2xl border border-slate-200/80 bg-slate-100/90 p-1 shadow-xs xl:hidden"
      >
        {(
          [
            { id: 'edit' as const, label: t('mobileTabEdit'), Icon: Edit3 },
            { id: 'preview' as const, label: t('mobileTabPreview'), Icon: Eye },
          ] as const
        ).map(({ id, label, Icon }) => {
          const active = mobilePane === id;
          return (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setMobilePane(id)}
              className={`inline-flex min-h-10 items-center justify-center gap-2 rounded-xl px-3 text-sm font-semibold transition-all duration-150 cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-charcoal ${
                active
                  ? 'bg-white text-slate-900 shadow-xs ring-1 ring-slate-200/80'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Icon className="h-4 w-4" aria-hidden="true" />
              <span>{label}</span>
            </button>
          );
        })}
      </div>

      {/* Desktop Split-Screen Studio: Left Form, Right Sticky Live Preview */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1.22fr)_minmax(390px,0.78fr)] xl:items-start">
        <div className={mobilePane === 'edit' ? 'block min-w-0' : 'hidden min-w-0 xl:block'}>
          <SeekerProfileForm
            formData={formData}
            updateField={updateField}
            onSubmit={onSubmit}
            onCancel={onCancel}
            onDownloadPdf={hasSavedProfile ? onDownloadPdf : undefined}
            isDownloadingPdf={isDownloadingPdf}
            initialStep={initialStep}
            fullWidth
            showCancel={hasSavedProfile}
          />
        </div>

        <div
          className={
            mobilePane === 'preview'
              ? 'block min-w-0 xl:sticky xl:top-20'
              : 'hidden min-w-0 xl:sticky xl:top-20 xl:block'
          }
        >
          <SeekerProfileLivePreview
            formData={formData}
            baseProfile={baseProfile}
            hasSavedProfile={hasSavedProfile}
            onDownloadPdf={onDownloadPdf}
            isDownloadingPdf={isDownloadingPdf}
            onPrint={onPrint}
            defaultMode={defaultPreviewMode}
          />
        </div>
      </div>
    </div>
  );
}
