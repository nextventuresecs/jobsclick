'use client';

import React, { useId, useState } from 'react';
import { useTranslations } from 'next-intl';
import { FileUp, Loader2, PenLine, ShieldCheck } from 'lucide-react';

interface SeekerQuickStartProps {
  readonly defaultName?: string;
  readonly defaultCity?: string;
  readonly resumeAutofillEnabled?: boolean;
  readonly onSubmit: (values: { fullName: string; city: string; firstSkill: string }) => Promise<void>;
  readonly onUploadResume?: () => void;
}

const inputClass =
  'min-h-12 w-full rounded-xl border border-[#E4E4E7] bg-white px-3.5 py-2.5 text-base text-[#09090B] transition-colors focus:border-[#C2410C] focus:outline-none focus:ring-2 focus:ring-[#C2410C]/20';

/**
 * New seeker onboarding:
 * Upload resume (Phase 4 flag) OR Fill manually with just 3 fields (name, city, 1 skill).
 */
export function SeekerQuickStart({
  defaultName = '',
  defaultCity = '',
  resumeAutofillEnabled = false,
  onSubmit,
  onUploadResume,
}: SeekerQuickStartProps) {
  const t = useTranslations('SeekerWorkspace');
  const id = useId();
  const [mode, setMode] = useState<'choice' | 'manual'>('choice');
  const [fullName, setFullName] = useState(defaultName);
  const [city, setCity] = useState(defaultCity);
  const [firstSkill, setFirstSkill] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleManualSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);
    if (fullName.trim().length < 2 || city.trim().length < 2 || firstSkill.trim().length < 1) {
      setError(t('v2QuickStartValidation'));
      return;
    }
    setSubmitting(true);
    try {
      await onSubmit({
        fullName: fullName.trim(),
        city: city.trim(),
        firstSkill: firstSkill.trim(),
      });
    } catch {
      setError(t('saveFailed'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section className="mx-auto max-w-xl rounded-2xl border border-[#E4E4E7] bg-white p-6 sm:p-8 space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-[#09090B]">
          {t('v2QuickStartTitle')}
        </h1>
        <p className="mt-1.5 text-sm leading-relaxed text-[#3F3F46]">
          {t('v2QuickStartSubtitle')}
        </p>
      </div>

      {mode === 'choice' ? (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <button
            type="button"
            disabled={!resumeAutofillEnabled}
            onClick={onUploadResume}
            className="flex min-h-28 flex-col items-start justify-between rounded-2xl border border-[#E4E4E7] bg-[#FAFAFA] p-4 text-left transition-colors hover:border-[#C2410C]/40 disabled:cursor-not-allowed disabled:opacity-65 cursor-pointer"
          >
            <FileUp className="h-6 w-6 text-[#C2410C]" aria-hidden="true" />
            <div>
              <p className="text-sm font-bold text-[#09090B]">{t('v2UploadResumeOption')}</p>
              <p className="mt-0.5 text-xs text-[#52525B]">
                {resumeAutofillEnabled ? t('v2UploadResumeHint') : t('v2ComingSoonHint')}
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => setMode('manual')}
            className="flex min-h-28 flex-col items-start justify-between rounded-2xl border border-[#C2410C] bg-[#FFF8F4] p-4 text-left transition-colors hover:bg-[#FFF0E5] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C2410C]/30"
          >
            <PenLine className="h-6 w-6 text-[#C2410C]" aria-hidden="true" />
            <div>
              <p className="text-sm font-bold text-[#09090B]">{t('v2FillManuallyOption')}</p>
              <p className="mt-0.5 text-xs text-[#52525B]">{t('v2FillManuallyHint')}</p>
            </div>
          </button>
        </div>
      ) : (
        <form onSubmit={(e) => void handleManualSubmit(e)} className="space-y-4">
          <div>
            <label htmlFor={`${id}-name`} className="mb-1 block text-sm font-semibold text-[#18181B]">
              {t('labelFullName')} *
            </label>
            <input
              id={`${id}-name`}
              type="text"
              autoComplete="name"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className={inputClass}
              minLength={2}
              required
            />
          </div>

          <div>
            <label htmlFor={`${id}-city`} className="mb-1 block text-sm font-semibold text-[#18181B]">
              {t('labelCity')} *
            </label>
            <input
              id={`${id}-city`}
              type="text"
              autoComplete="address-level2"
              value={city}
              onChange={(e) => setCity(e.target.value)}
              className={inputClass}
              minLength={2}
              required
            />
          </div>

          <div>
            <label htmlFor={`${id}-skill`} className="mb-1 block text-sm font-semibold text-[#18181B]">
              {t('v2FirstSkillLabel')} *
            </label>
            <input
              id={`${id}-skill`}
              type="text"
              value={firstSkill}
              onChange={(e) => setFirstSkill(e.target.value)}
              placeholder={t('skillsExample')}
              className={inputClass}
              required
            />
          </div>

          {error && (
            <p role="alert" className="text-sm font-medium text-red-600">
              {error}
            </p>
          )}

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <button
              type="button"
              disabled={submitting}
              onClick={() => setMode('choice')}
              className="inline-flex min-h-12 items-center rounded-xl border border-[#E4E4E7] bg-white px-4 text-sm font-semibold text-[#18181B] hover:bg-[#FAFAFA] cursor-pointer"
            >
              {t('profileBack')}
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex min-h-12 flex-1 items-center justify-center gap-2 rounded-xl bg-[#C2410C] px-5 text-sm font-semibold text-white transition-colors hover:bg-[#9A3412] disabled:opacity-60 cursor-pointer"
            >
              {submitting && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
              <span>{submitting ? t('v2Saving') : t('v2StartProfileCta')}</span>
            </button>
          </div>
        </form>
      )}

      <p className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50/70 px-3.5 py-2.5 text-xs text-emerald-900">
        <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-700" aria-hidden="true" />
        <span>{t('hardInvariant1Notice')}</span>
      </p>
    </section>
  );
}
