'use client';

import React, { useId } from 'react';
import { useTranslations } from 'next-intl';
import { Check, Globe, Loader2, Lock, ShieldAlert } from 'lucide-react';

export interface PublicPortfolioSections {
  readonly showcase?: boolean;
  readonly projects: boolean;
  readonly skills: boolean;
  readonly experience: boolean;
  readonly education: boolean;
  readonly certifications: boolean;
  readonly social: boolean;
  readonly institutionBadge: boolean;
}

export type PortfolioVisibility = 'private' | 'public';

export interface VisibilityToggleBarPatch {
  readonly visibility?: PortfolioVisibility;
  readonly handle?: string;
  readonly indexable?: boolean;
  readonly publicSections?: PublicPortfolioSections;
}

export interface VisibilityToggleBarProps {
  readonly visibility: PortfolioVisibility;
  readonly handle: string;
  readonly indexable: boolean;
  readonly publicSections: PublicPortfolioSections;
  readonly isEligible?: boolean;
  readonly isSaving?: boolean;
  readonly saveError?: string | null;
  readonly saveSuccess?: boolean;
  readonly onChange: (patch: Partial<VisibilityToggleBarPatch>) => void;
  readonly onSave?: () => void;
}

const SECTION_KEYS: readonly {
  readonly key: keyof Omit<PublicPortfolioSections, 'showcase'>;
  readonly labelKey:
    | 'visibilitySectionProjects'
    | 'visibilitySectionSkills'
    | 'visibilitySectionExperience'
    | 'visibilitySectionEducation'
    | 'visibilitySectionCertifications'
    | 'visibilitySectionSocial'
    | 'visibilitySectionInstitutionBadge';
}[] = [
  { key: 'projects', labelKey: 'visibilitySectionProjects' },
  { key: 'skills', labelKey: 'visibilitySectionSkills' },
  { key: 'experience', labelKey: 'visibilitySectionExperience' },
  { key: 'education', labelKey: 'visibilitySectionEducation' },
  { key: 'certifications', labelKey: 'visibilitySectionCertifications' },
  { key: 'social', labelKey: 'visibilitySectionSocial' },
  { key: 'institutionBadge', labelKey: 'visibilitySectionInstitutionBadge' },
];

const HANDLE_PATTERN = /^[a-z0-9](?:[a-z0-9-]{2,38}[a-z0-9])$/;

export function isValidPortfolioHandle(value: string): boolean {
  return HANDLE_PATTERN.test(value);
}

/**
 * Editorial Atelier visibility control bar for a seeker's public portfolio.
 * Allows switching between Private and Public Portfolio, configuring a custom
 * handle URL, opting into search indexing, and toggling visible sections.
 */
export function VisibilityToggleBar({
  visibility,
  handle,
  indexable,
  publicSections,
  isEligible = true,
  isSaving = false,
  saveError = null,
  saveSuccess = false,
  onChange,
  onSave,
}: VisibilityToggleBarProps) {
  const t = useTranslations('SeekerWorkspace');
  const handleInputId = useId();
  const handleHintId = useId();
  const indexableId = useId();

  const isPublic = visibility === 'public';
  const normalizedHandle = handle.trim().toLowerCase();
  const handleIsEmpty = normalizedHandle.length === 0;
  const handleIsValid = isValidPortfolioHandle(normalizedHandle);
  const previewUrl = `jobsclick.in/p/${normalizedHandle}`;

  const handleSelectVisibility = (next: PortfolioVisibility) => {
    if (next === 'public' && !isEligible) return;
    if (next === visibility) return;
    onChange({ visibility: next });
  };

  const handleToggleSection = (key: keyof Omit<PublicPortfolioSections, 'showcase'>) => {
    onChange({
      publicSections: {
        ...publicSections,
        [key]: !publicSections[key],
      },
    });
  };

  return (
    <section
      aria-label={t('visibilityTitle')}
      className="rounded-3xl border border-[#E2E8F0] bg-white p-5 shadow-xs sm:p-6"
    >
      {/* Header row with status pill */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="text-base font-semibold tracking-tight text-[#0F172A]">
            {t('visibilityTitle')}
          </h3>
          <p className="mt-0.5 text-xs leading-relaxed text-slate-600">
            {t('visibilitySubtitle')}
          </p>
        </div>

        <span
          className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold ${
            isPublic
              ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
              : 'border-[#E2E8F0] bg-[#FAFAFA] text-slate-700'
          }`}
        >
          {isPublic ? (
            <Globe className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" />
          ) : (
            <Lock className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
          )}
          <span>
            {isPublic ? t('visibilityStatusPublic') : t('visibilityStatusPrivate')}
          </span>
        </span>
      </div>

      {/* Segmented Private / Public Portfolio switch */}
      <div
        role="radiogroup"
        aria-label={t('visibilityModeGroupLabel')}
        className="mt-4 grid grid-cols-1 gap-1.5 rounded-2xl border border-[#E2E8F0] bg-[#FAFAFA] p-1.5 sm:grid-cols-2"
      >
        <button
          type="button"
          role="radio"
          aria-checked={!isPublic}
          onClick={() => handleSelectVisibility('private')}
          className={`inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-4 text-sm font-semibold transition-all motion-reduce:transition-none cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C2410C]/30 ${
            !isPublic
              ? 'border border-[#E2E8F0] bg-white text-[#0F172A] shadow-xs'
              : 'border border-transparent text-slate-600 hover:text-[#0F172A]'
          }`}
        >
          <Lock className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{t('visibilityPrivateOption')}</span>
        </button>

        <button
          type="button"
          role="radio"
          aria-checked={isPublic}
          disabled={!isEligible}
          onClick={() => handleSelectVisibility('public')}
          className={`inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-4 text-sm font-semibold transition-all motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C2410C]/30 disabled:cursor-not-allowed disabled:opacity-50 ${
            isPublic
              ? 'border border-[#C2410C]/20 bg-[#C2410C] text-white shadow-xs'
              : 'border border-transparent text-slate-600 hover:text-[#0F172A] cursor-pointer'
          }`}
        >
          <Globe className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{t('visibilityPublicOption')}</span>
        </button>
      </div>

      {/* Age-eligibility notice when switching to public is disabled */}
      {!isEligible && (
        <div
          role="note"
          className="mt-3 flex items-start gap-2.5 rounded-2xl border border-amber-200 bg-amber-50 px-3.5 py-3 text-xs font-medium text-amber-950"
        >
          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" aria-hidden="true" />
          <span>{t('visibilityEligibleNotice')}</span>
        </div>
      )}

      {/* Handle input & live format preview (shown when public) */}
      {isPublic && (
        <div className="mt-5 space-y-2 rounded-2xl border border-[#E2E8F0] bg-[#FAFAFA] p-4">
          <label
            htmlFor={handleInputId}
            className="block text-xs font-semibold text-[#0F172A]"
          >
            {t('visibilityHandleLabel')}
          </label>
          <div className="flex min-h-11 overflow-hidden rounded-xl border border-[#E2E8F0] bg-white shadow-xs transition-colors focus-within:border-[#C2410C] focus-within:ring-2 focus-within:ring-[#C2410C]/20 motion-reduce:transition-none">
            <span
              aria-hidden="true"
              className="inline-flex shrink-0 items-center border-r border-[#E2E8F0] bg-[#FAFAFA] px-3 text-xs font-medium text-slate-500 sm:text-sm"
            >
              jobsclick.in/p/
            </span>
            <input
              id={handleInputId}
              type="text"
              value={handle}
              minLength={4}
              maxLength={40}
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              aria-describedby={handleHintId}
              aria-invalid={!handleIsEmpty && !handleIsValid}
              placeholder={t('visibilityHandlePlaceholder')}
              onChange={(event) => onChange({ handle: event.target.value.toLowerCase() })}
              className="min-h-11 w-full bg-white px-3 text-sm font-medium text-[#0F172A] placeholder:text-slate-400 focus:outline-none"
            />
          </div>
          <p
            id={handleHintId}
            className={`text-xs leading-relaxed ${
              !handleIsEmpty && !handleIsValid ? 'font-medium text-red-700' : 'text-slate-600'
            }`}
          >
            {!handleIsEmpty && !handleIsValid
              ? t('visibilityHandleInvalid')
              : handleIsValid
                ? t('visibilityHandlePreview', { url: previewUrl })
                : t('visibilityHandleHint')}
          </p>
        </div>
      )}

      {/* SEO indexing opt-in checkbox (public profiles only) */}
      {isPublic && (
        <div className="mt-5">
          <label
            htmlFor={indexableId}
            className="flex min-h-11 cursor-pointer items-start gap-3 rounded-2xl border border-[#E2E8F0] bg-white px-3.5 py-3 transition-colors hover:bg-[#FAFAFA] motion-reduce:transition-none"
          >
            <input
              id={indexableId}
              type="checkbox"
              checked={indexable}
              onChange={(event) => onChange({ indexable: event.target.checked })}
              className="mt-0.5 h-5 w-5 shrink-0 cursor-pointer rounded border-slate-300 text-[#C2410C] accent-[#C2410C] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C2410C]/30"
            />
            <span className="min-w-0">
              <span className="block text-sm font-medium text-[#0F172A]">
                {t('visibilityIndexableLabel')}
              </span>
              <span className="mt-0.5 block text-xs leading-relaxed text-slate-500">
                {t('visibilityIndexableHint')}
              </span>
            </span>
          </label>
        </div>
      )}

      {/* Interactive section visibility pill toggles */}
      <div className="mt-5">
        <p className="text-xs font-semibold text-[#0F172A]">
          {t('visibilitySectionsLabel')}
        </p>
        <p className="mt-0.5 text-xs text-slate-500">{t('visibilitySectionsHint')}</p>
        <div className="mt-3 flex flex-wrap gap-2">
          {SECTION_KEYS.map(({ key, labelKey }) => {
            const active = publicSections[key];
            return (
              <button
                key={key}
                type="button"
                aria-pressed={active}
                onClick={() => handleToggleSection(key)}
                className={`inline-flex min-h-11 items-center gap-1.5 rounded-full border px-4 text-xs font-semibold transition-all motion-reduce:transition-none cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C2410C]/30 ${
                  active
                    ? 'border-[#C2410C] bg-[#C2410C]/10 text-[#9A3412]'
                    : 'border-[#E2E8F0] bg-[#FAFAFA] text-slate-600 hover:border-slate-300 hover:text-[#0F172A]'
                }`}
              >
                {active && <Check className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />}
                <span>{t(labelKey)}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Optional Save button */}
      {onSave && (
        <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-[#E2E8F0] pt-4">
          <div className="min-w-0 flex-1">
            {saveError && (
              <p role="alert" className="text-xs font-medium text-red-700">
                {saveError}
              </p>
            )}
            {!saveError && saveSuccess && (
              <p role="status" className="text-xs font-medium text-emerald-700">
                {t('visibilitySaved')}
              </p>
            )}
          </div>
          <button
            type="button"
            disabled={isSaving || (isPublic && !handleIsValid)}
            onClick={onSave}
            className="inline-flex min-h-11 min-w-36 items-center justify-center gap-2 rounded-xl bg-[#C2410C] px-5 text-sm font-semibold text-white shadow-xs transition-all hover:bg-[#9A3412] active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-60 motion-reduce:transition-none cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C2410C]/30"
          >
            {isSaving && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
            <span>{isSaving ? t('visibilitySaving') : t('visibilitySaveCta')}</span>
          </button>
        </div>
      )}
    </section>
  );
}
