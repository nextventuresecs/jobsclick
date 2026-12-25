'use client';

import React, { useEffect, useId, useMemo, useState } from 'react';
import { useTranslations } from 'next-intl';
import { Sparkles } from 'lucide-react';
import {
  portfolioItemSchema,
  safeHttpUrl,
  type PortfolioItem,
} from '@indian-job-portal/validation';
import { SectionEditorSheet } from './SectionEditorSheet';
import { PremiumSelect } from './PremiumFieldControls';

const MAX_TITLE_LENGTH = 120;
const MAX_DESCRIPTION_LENGTH = 1500;
const MAX_MEDIA_URLS = 6;
const MAX_SKILLS = 12;
const MIN_YEAR = 1990;
const MAX_YEAR = 2100;

const MONTH_OPTIONS = Array.from({ length: 12 }, (_, index) => {
  const month = String(index + 1);
  return { value: month, label: month.padStart(2, '0') };
});

export interface ProjectEditorDraft {
  readonly title: string;
  readonly description: string;
  readonly mediaUrlsText: string;
  readonly externalUrl: string;
  readonly skillsText: string;
  readonly completedMonth: string;
  readonly completedYear: string;
  readonly clientName: string;
  readonly clientDisplayConfirmed: boolean;
  readonly isFeatured: boolean;
}

export type ProjectValidationErrorCode = 'client_permission' | 'invalid';

export type ProjectValidationResult =
  | { readonly ok: true; readonly item: PortfolioItem }
  | { readonly ok: false; readonly errorCode: ProjectValidationErrorCode };

function createDraftFromItem(item?: PortfolioItem | null): ProjectEditorDraft {
  return {
    title: item?.title ?? '',
    description: item?.description ?? '',
    mediaUrlsText: item?.mediaUrls?.join('\n') ?? '',
    externalUrl: item?.externalUrl ?? '',
    skillsText: item?.skills?.join(', ') ?? '',
    completedMonth: item?.completedMonth ? String(item.completedMonth) : '',
    completedYear: item?.completedYear ? String(item.completedYear) : '',
    clientName: item?.clientName ?? '',
    clientDisplayConfirmed: item?.clientDisplayConfirmed ?? false,
    isFeatured: item?.isFeatured ?? false,
  };
}

function generateProjectId(): string {
  if (typeof globalThis.crypto !== 'undefined' && typeof globalThis.crypto.randomUUID === 'function') {
    return globalThis.crypto.randomUUID();
  }
  return `proj-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

/**
 * Pure validation helper matching `portfolioItemSchema` + safe HTTP/HTTPS URL checks.
 */
export function validateProjectDraft(
  draft: ProjectEditorDraft,
  initialItem?: PortfolioItem | null,
): ProjectValidationResult {
  const rawMediaLines = draft.mediaUrlsText
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  if (rawMediaLines.length > MAX_MEDIA_URLS) {
    return { ok: false, errorCode: 'invalid' };
  }

  const normalizedMediaUrls: string[] = [];
  for (const line of rawMediaLines) {
    const normalized = safeHttpUrl(line);
    if (!normalized) {
      return { ok: false, errorCode: 'invalid' };
    }
    normalizedMediaUrls.push(normalized);
  }

  const trimmedExternal = draft.externalUrl.trim();
  let normalizedExternalUrl: string | undefined;
  if (trimmedExternal.length > 0) {
    const normalized = safeHttpUrl(trimmedExternal);
    if (!normalized) {
      return { ok: false, errorCode: 'invalid' };
    }
    normalizedExternalUrl = normalized;
  }

  const skills = draft.skillsText
    .split(',')
    .map((skill) => skill.trim())
    .filter(Boolean)
    .slice(0, MAX_SKILLS);

  const rawMonth = draft.completedMonth.trim();
  const completedMonth = rawMonth.length > 0 ? Number(rawMonth) : undefined;
  if (completedMonth !== undefined && (!Number.isInteger(completedMonth) || completedMonth < 1 || completedMonth > 12)) {
    return { ok: false, errorCode: 'invalid' };
  }

  const rawYear = draft.completedYear.trim();
  const completedYear = rawYear.length > 0 ? Number(rawYear) : undefined;
  if (
    completedYear !== undefined &&
    (!Number.isInteger(completedYear) || completedYear < MIN_YEAR || completedYear > MAX_YEAR)
  ) {
    return { ok: false, errorCode: 'invalid' };
  }

  const trimmedClientName = draft.clientName.trim();
  const trimmedDescription = draft.description.trim();

  const candidate = {
    id: initialItem?.id ?? generateProjectId(),
    title: draft.title.trim(),
    description: trimmedDescription.length > 0 ? trimmedDescription : undefined,
    mediaUrls: normalizedMediaUrls,
    externalUrl: normalizedExternalUrl,
    skills,
    completedMonth,
    completedYear,
    clientName: trimmedClientName.length > 0 ? trimmedClientName : undefined,
    clientDisplayConfirmed:
      trimmedClientName.length > 0 ? draft.clientDisplayConfirmed : false,
    isFeatured: draft.isFeatured,
    sortOrder: initialItem?.sortOrder ?? 0,
  };

  const parsed = portfolioItemSchema.safeParse(candidate);
  if (!parsed.success) {
    const needsClientPermission = parsed.error.issues.some(
      (issue) => issue.path.includes('clientDisplayConfirmed'),
    );
    return {
      ok: false,
      errorCode: needsClientPermission ? 'client_permission' : 'invalid',
    };
  }

  return { ok: true, item: parsed.data };
}

export interface ProjectEditorModalProps {
  readonly open: boolean;
  readonly initialItem?: PortfolioItem | null;
  readonly isSaving?: boolean;
  readonly onClose: () => void;
  readonly onSave: (item: PortfolioItem) => Promise<void> | void;
}

const INPUT_CLASS =
  'min-h-11 w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-medium text-slate-900 shadow-xs transition-all placeholder:font-normal placeholder:text-slate-400 hover:border-slate-300 focus:border-[#C2410C] focus:outline-none focus:ring-2 focus:ring-[#C2410C]/20 disabled:cursor-not-allowed disabled:bg-slate-50 disabled:text-slate-400';

/**
 * LinkedIn-style Projects editor modal wrapped in `SectionEditorSheet`.
 * Validates against `portfolioItemSchema` and enforces safe HTTP/HTTPS URLs
 * plus explicit client-name display confirmation.
 */
export function ProjectEditorModal({
  open,
  initialItem = null,
  isSaving = false,
  onClose,
  onSave,
}: ProjectEditorModalProps) {
  const t = useTranslations('SeekerWorkspace');
  const idPrefix = useId();

  const titleId = `${idPrefix}-title`;
  const descId = `${idPrefix}-desc`;
  const mediaId = `${idPrefix}-media`;
  const externalUrlId = `${idPrefix}-external-url`;
  const skillsId = `${idPrefix}-skills`;
  const monthId = `${idPrefix}-month`;
  const yearId = `${idPrefix}-year`;
  const clientNameId = `${idPrefix}-client-name`;
  const clientConfirmId = `${idPrefix}-client-confirm`;
  const featuredId = `${idPrefix}-featured`;

  const [draft, setDraft] = useState<ProjectEditorDraft>(() => createDraftFromItem(initialItem));
  const [errorCode, setErrorCode] = useState<ProjectValidationErrorCode | null>(null);

  const initialSnapshot = useMemo(
    () => JSON.stringify(createDraftFromItem(initialItem)),
    [initialItem],
  );

  useEffect(() => {
    if (!open) return;
    setDraft(createDraftFromItem(initialItem));
    setErrorCode(null);
  }, [open, initialItem]);

  const isDirty = useMemo(
    () => JSON.stringify(draft) !== initialSnapshot,
    [draft, initialSnapshot],
  );

  const hasClientName = draft.clientName.trim().length > 0;

  const errorMessage =
    errorCode === 'client_permission'
      ? t('projectClientPermissionError')
      : errorCode === 'invalid'
        ? t('projectValidationError')
        : null;

  const updateField = <K extends keyof ProjectEditorDraft>(
    key: K,
    value: ProjectEditorDraft[K],
  ) => {
    setDraft((prev) => ({ ...prev, [key]: value }));
    if (errorCode) {
      setErrorCode(null);
    }
  };

  const handleSave = async () => {
    const result = validateProjectDraft(draft, initialItem);
    if (!result.ok) {
      setErrorCode(result.errorCode);
      return;
    }
    setErrorCode(null);
    await onSave(result.item);
  };

  return (
    <SectionEditorSheet
      open={open}
      title={initialItem ? t('projectEditTitle') : t('projectCreateTitle')}
      isDirty={isDirty}
      isSaving={isSaving}
      saveError={errorMessage}
      onClose={onClose}
      onSave={handleSave}
    >
      <div className="space-y-5">
        {/* Project Title */}
        <div>
          <label htmlFor={titleId} className="mb-1.5 block text-xs font-semibold text-slate-700">
            {t('projectTitleLabel')} <span className="text-red-500">*</span>
          </label>
          <input
            id={titleId}
            type="text"
            required
            maxLength={MAX_TITLE_LENGTH}
            disabled={isSaving}
            value={draft.title}
            placeholder={t('projectTitlePlaceholder')}
            onChange={(e) => updateField('title', e.target.value)}
            className={INPUT_CLASS}
          />
        </div>

        {/* Project Description */}
        <div>
          <div className="mb-1.5 flex items-baseline justify-between gap-2">
            <label htmlFor={descId} className="text-xs font-semibold text-slate-700">
              {t('projectDescLabel')}
            </label>
            <span className="text-[11px] font-medium tabular-nums text-slate-500">
              {draft.description.length}/{MAX_DESCRIPTION_LENGTH}
            </span>
          </div>
          <textarea
            id={descId}
            rows={4}
            maxLength={MAX_DESCRIPTION_LENGTH}
            disabled={isSaving}
            value={draft.description}
            placeholder={t('projectDescPlaceholder')}
            onChange={(e) => updateField('description', e.target.value)}
            className={`${INPUT_CLASS} min-h-28 resize-y leading-relaxed`}
          />
        </div>

        {/* Cover / Gallery Media URLs */}
        <div>
          <label htmlFor={mediaId} className="mb-1.5 block text-xs font-semibold text-slate-700">
            {t('projectMediaLabel')}
          </label>
          <textarea
            id={mediaId}
            rows={3}
            disabled={isSaving}
            value={draft.mediaUrlsText}
            placeholder={t('projectMediaPlaceholder')}
            onChange={(e) => updateField('mediaUrlsText', e.target.value)}
            className={`${INPUT_CLASS} min-h-20 resize-y font-mono text-xs leading-relaxed`}
          />
        </div>

        {/* External Live Demo / Repo URL */}
        <div>
          <label
            htmlFor={externalUrlId}
            className="mb-1.5 block text-xs font-semibold text-slate-700"
          >
            {t('projectExternalUrlLabel')}
          </label>
          <input
            id={externalUrlId}
            type="url"
            inputMode="url"
            disabled={isSaving}
            value={draft.externalUrl}
            placeholder={t('projectExternalUrlPlaceholder')}
            onChange={(e) => updateField('externalUrl', e.target.value)}
            className={INPUT_CLASS}
          />
        </div>

        {/* Skills & Tools */}
        <div>
          <label htmlFor={skillsId} className="mb-1.5 block text-xs font-semibold text-slate-700">
            {t('projectSkillsLabel')}
          </label>
          <input
            id={skillsId}
            type="text"
            disabled={isSaving}
            value={draft.skillsText}
            placeholder={t('projectSkillsPlaceholder')}
            onChange={(e) => updateField('skillsText', e.target.value)}
            className={INPUT_CLASS}
          />
        </div>

        {/* Completed Month & Year */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <PremiumSelect
            id={monthId}
            label={t('projectCompletedMonthLabel')}
            value={draft.completedMonth}
            disabled={isSaving}
            placeholder={t('selectOptionPlaceholder')}
            options={MONTH_OPTIONS}
            onChange={(val) => updateField('completedMonth', val)}
          />
          <div>
            <label htmlFor={yearId} className="mb-1.5 block text-xs font-semibold text-slate-700">
              {t('projectCompletedYearLabel')}
            </label>
            <input
              id={yearId}
              type="number"
              inputMode="numeric"
              min={MIN_YEAR}
              max={MAX_YEAR}
              step={1}
              disabled={isSaving}
              value={draft.completedYear}
              onChange={(e) => updateField('completedYear', e.target.value)}
              className={`${INPUT_CLASS} tabular-nums`}
            />
          </div>
        </div>

        {/* Client / Company Name + Permission Confirmation */}
        <div className="space-y-3 rounded-2xl border border-slate-200/80 bg-slate-50/70 p-4">
          <div>
            <label
              htmlFor={clientNameId}
              className="mb-1.5 block text-xs font-semibold text-slate-700"
            >
              {t('projectClientNameLabel')}
            </label>
            <input
              id={clientNameId}
              type="text"
              maxLength={MAX_TITLE_LENGTH}
              disabled={isSaving}
              value={draft.clientName}
              placeholder={t('projectClientNamePlaceholder')}
              onChange={(e) => {
                const nextName = e.target.value;
                setDraft((prev) => ({
                  ...prev,
                  clientName: nextName,
                  clientDisplayConfirmed:
                    nextName.trim().length > 0 ? prev.clientDisplayConfirmed : false,
                }));
                if (errorCode) {
                  setErrorCode(null);
                }
              }}
              className={INPUT_CLASS}
            />
          </div>

          {hasClientName && (
            <label
              htmlFor={clientConfirmId}
              className="flex min-h-11 cursor-pointer items-start gap-3 rounded-xl border border-amber-200/80 bg-amber-50/80 px-3.5 py-2.5 text-xs font-medium leading-relaxed text-amber-950"
            >
              <input
                id={clientConfirmId}
                type="checkbox"
                checked={draft.clientDisplayConfirmed}
                disabled={isSaving}
                onChange={(e) => updateField('clientDisplayConfirmed', e.target.checked)}
                className="mt-0.5 h-4 w-4 shrink-0 rounded border-amber-400 accent-[#C2410C]"
              />
              <span>{t('projectClientConfirmLabel')}</span>
            </label>
          )}
        </div>

        {/* Featured Project Pill Card */}
        <label
          htmlFor={featuredId}
          className={`flex min-h-11 cursor-pointer items-center gap-3 rounded-2xl border px-4 py-3 text-sm font-medium transition-colors ${
            draft.isFeatured
              ? 'border-[#C2410C]/40 bg-orange-50/80 text-slate-900'
              : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300'
          }`}
        >
          <input
            id={featuredId}
            type="checkbox"
            checked={draft.isFeatured}
            disabled={isSaving}
            onChange={(e) => updateField('isFeatured', e.target.checked)}
            className="h-4 w-4 shrink-0 rounded border-slate-300 accent-[#C2410C]"
          />
          <Sparkles
            aria-hidden="true"
            className={`h-4 w-4 shrink-0 ${draft.isFeatured ? 'text-[#C2410C]' : 'text-slate-400'}`}
          />
          <span>{t('projectFeaturedLabel')}</span>
        </label>
      </div>
    </SectionEditorSheet>
  );
}
