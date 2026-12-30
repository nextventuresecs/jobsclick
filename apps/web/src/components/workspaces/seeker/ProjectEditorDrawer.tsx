'use client';

import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import { useTranslations } from 'next-intl';
import {
  ArrowLeft,
  ArrowRight,
  Eye,
  EyeOff,
  Loader2,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import {
  MAX_PROJECT_MEDIA,
  createFeaturedProjectSchema,
  isSafeExternalImageUrl,
  safeHttpUrl,
  updateFeaturedProjectSchema,
  type PortfolioItem,
  type ProjectTeamMode,
  type ProjectType,
  type ProjectVisibility,
} from '@indian-job-portal/validation';
import { FeaturedProjectCard } from './FeaturedProjectsSection';
import { ProjectMediaField } from './ProjectMediaField';

const MAX_TITLE_LENGTH = 120;
const MAX_SUMMARY_LENGTH = 120;
const MAX_PROBLEM_LENGTH = 1000;
const MAX_CONTRIBUTION_LENGTH = 1500;
const MAX_OUTCOME_LENGTH = 500;
const MAX_ROLE_LENGTH = 100;
const MAX_SKILLS = 12;

export type ProjectDrawerStep = 1 | 2 | 3;

export interface ProjectDrawerDraft {
  readonly title: string;
  readonly summary: string;
  readonly projectType: ProjectType;
  readonly coverPath: string;
  readonly problem: string;
  readonly contribution: string;
  readonly outcome: string;
  readonly role: string;
  readonly teamMode: ProjectTeamMode | '';
  readonly skillsText: string;
  readonly liveUrl: string;
  readonly repoUrl: string;
  readonly videoUrl: string;
  readonly mediaUrlsText: string;
  readonly startDate: string;
  readonly endDate: string;
  readonly isOngoing: boolean;
  readonly visibility: ProjectVisibility;
  readonly isFeatured: boolean;
}

export function getProjectDraftKey(userId: string, projectId?: string | null): string {
  return `jobsclick:project-draft:v1:${userId}:${projectId || 'new'}`;
}

export function clearUserProjectDrafts(userId: string): void {
  if (typeof window === 'undefined' || !userId) return;
  try {
    const prefix = `jobsclick:project-draft:v1:${userId}:`;
    const toRemove: string[] = [];
    for (let i = 0; i < window.localStorage.length; i += 1) {
      const key = window.localStorage.key(i);
      if (key && key.startsWith(prefix)) {
        toRemove.push(key);
      }
    }
    for (const key of toRemove) {
      window.localStorage.removeItem(key);
    }
  } catch {
    // Ignore storage errors
  }
}

function createDraftFromItem(item?: PortfolioItem | null): ProjectDrawerDraft {
  return {
    title: item?.title ?? '',
    summary: item?.summary ?? '',
    projectType: item?.projectType ?? 'personal',
    coverPath: item?.coverPath ?? '',
    problem: item?.problem ?? '',
    contribution: item?.contribution ?? '',
    outcome: item?.outcome ?? '',
    role: item?.role ?? '',
    teamMode: item?.teamMode ?? '',
    skillsText: item?.skills?.join(', ') ?? '',
    liveUrl: item?.liveUrl ?? item?.externalUrl ?? '',
    repoUrl: item?.repoUrl ?? '',
    videoUrl: item?.videoUrl ?? '',
    mediaUrlsText: item?.mediaUrls?.join('\n') ?? '',
    startDate: item?.startDate ?? '',
    endDate: item?.endDate ?? '',
    isOngoing: item?.isOngoing ?? false,
    visibility: item?.visibility ?? 'only_me',
    isFeatured: item?.isFeatured ?? false,
  };
}

function generateProjectId(): string {
  if (typeof globalThis.crypto !== 'undefined' && typeof globalThis.crypto.randomUUID === 'function') {
    return globalThis.crypto.randomUUID();
  }
  return `proj-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function normalizeOptionalUrl(raw: string): string | undefined {
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  return safeHttpUrl(trimmed) ?? '__INVALID_URL__';
}

function parseSkills(raw: string): string[] {
  return raw
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, MAX_SKILLS);
}

function parseMediaPaths(raw: string): string[] {
  return raw
    .split(/\r?\n/)
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, MAX_PROJECT_MEDIA);
}

export interface ProjectEditorDrawerProps {
  readonly open: boolean;
  readonly userId: string;
  readonly initialItem?: PortfolioItem | null;
  readonly isSaving?: boolean;
  readonly saveError?: string | null;
  readonly portfolioHiddenReason?: 'profile_private' | 'projects_section_off' | null;
  readonly onClose: () => void;
  readonly onSave: (item: PortfolioItem, isEdit: boolean) => Promise<boolean>;
  readonly onDelete?: (item: PortfolioItem) => Promise<void> | void;
}

const INPUT_CLASS =
  'min-h-11 w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-medium text-slate-900 transition-colors placeholder:font-normal placeholder:text-slate-400 hover:border-slate-300 focus:border-[#C2410C] focus:outline-none focus:ring-2 focus:ring-[#C2410C]/20 disabled:cursor-not-allowed disabled:bg-slate-50 disabled:text-slate-400';

const PROJECT_TYPES: readonly { readonly value: ProjectType; readonly labelKey: string }[] = [
  { value: 'personal', labelKey: 'projectTypePersonal' },
  { value: 'work', labelKey: 'projectTypeWork' },
  { value: 'college', labelKey: 'projectTypeCollege' },
  { value: 'freelance', labelKey: 'projectTypeFreelance' },
  { value: 'open_source', labelKey: 'projectTypeOpenSource' },
];

export function ProjectEditorDrawer({
  open,
  userId,
  initialItem = null,
  isSaving = false,
  saveError = null,
  portfolioHiddenReason = null,
  onClose,
  onSave,
  onDelete,
}: ProjectEditorDrawerProps) {
  const t = useTranslations('SeekerWorkspace');
  const idPrefix = useId();
  const panelRef = useRef<HTMLDivElement>(null);

  const isEdit = Boolean(initialItem);
  const draftKey = useMemo(
    () => getProjectDraftKey(userId, initialItem?.id),
    [userId, initialItem?.id],
  );
  const initialSnapshot = useMemo(
    () => JSON.stringify(createDraftFromItem(initialItem)),
    [initialItem],
  );

  const [step, setStep] = useState<ProjectDrawerStep>(1);
  const [draft, setDraft] = useState<ProjectDrawerDraft>(() => createDraftFromItem(initialItem));
  const [showPreview, setShowPreview] = useState(false);
  const [draftSaved, setDraftSaved] = useState(false);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [localError, setLocalError] = useState<string | null>(null);

  // Initialize from initialItem or user-keyed local draft on open
  useEffect(() => {
    if (!open) return;
    setStep(1);
    setShowPreview(false);
    setConfirmDiscard(false);
    setConfirmDelete(false);
    setFieldErrors({});
    setLocalError(null);
    setDraftSaved(false);

    const base = createDraftFromItem(initialItem);
    try {
      const savedRaw = window.localStorage.getItem(draftKey);
      if (savedRaw) {
        const parsed = JSON.parse(savedRaw) as Partial<ProjectDrawerDraft>;
        setDraft({ ...base, ...parsed });
        setDraftSaved(true);
        return;
      }
    } catch {
      // Ignore corrupt draft
    }
    setDraft(base);
  }, [open, initialItem, draftKey]);

  const isDirty = useMemo(
    () => JSON.stringify(draft) !== initialSnapshot,
    [draft, initialSnapshot],
  );

  // Autosave draft keyed by userId
  useEffect(() => {
    if (!open || !userId || !isDirty) return;
    const timer = window.setTimeout(() => {
      try {
        window.localStorage.setItem(draftKey, JSON.stringify(draft));
        setDraftSaved(true);
      } catch {
        // Ignore quota errors
      }
    }, 300);
    return () => window.clearTimeout(timer);
  }, [open, userId, isDirty, draft, draftKey]);

  // Focus trap + scroll lock
  useEffect(() => {
    if (!open) return;
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const panel = panelRef.current;
    panel?.focus();

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        if (confirmDelete) setConfirmDelete(false);
        else if (confirmDiscard) setConfirmDiscard(false);
        else if (!isSaving) {
          if (isDirty) setConfirmDiscard(true);
          else onClose();
        }
        return;
      }
      if (event.key !== 'Tab' || !panel) return;
      const controls = Array.from(
        panel.querySelectorAll<HTMLElement>(
          'button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), a[href], [tabindex="0"]',
        ),
      ).filter((el) => el.getClientRects().length > 0);
      const first = controls[0];
      const last = controls[controls.length - 1];
      if (!first || !last) return;
      if (event.shiftKey && (document.activeElement === first || document.activeElement === panel)) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && (document.activeElement === last || document.activeElement === panel)) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      document.body.style.overflow = prevOverflow;
      previous?.focus();
    };
  }, [open, confirmDelete, confirmDiscard, isSaving, isDirty, onClose]);

  if (!open) return null;

  const update = <K extends keyof ProjectDrawerDraft>(
    key: K,
    value: ProjectDrawerDraft[K],
  ) => {
    setDraft((prev) => ({ ...prev, [key]: value }));
    setFieldErrors((prev) => {
      if (!prev[key]) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
    if (localError) setLocalError(null);
  };

  const clearDraft = () => {
    try {
      window.localStorage.removeItem(draftKey);
    } catch {
      // Ignore
    }
    setDraftSaved(false);
  };

  const attemptClose = () => {
    if (isSaving) return;
    if (isDirty) {
      setConfirmDiscard(true);
      return;
    }
    onClose();
  };

  const previewItem: PortfolioItem = {
    id: initialItem?.id ?? 'preview',
    title: draft.title.trim() || t('projectTitlePlaceholder'),
    summary: draft.summary.trim() || t('projectSummaryPlaceholder'),
    projectType: draft.projectType,
    role: draft.role.trim() || undefined,
    outcome: draft.outcome.trim() || undefined,
    skills: parseSkills(draft.skillsText),
    liveUrl: safeHttpUrl(draft.liveUrl) ?? undefined,
    repoUrl: safeHttpUrl(draft.repoUrl) ?? undefined,
    videoUrl: safeHttpUrl(draft.videoUrl) ?? undefined,
    mediaUrls: [],
    clientDisplayConfirmed: false,
    isOngoing: draft.isOngoing,
    visibility: draft.visibility,
    isFeatured: draft.isFeatured,
    sortOrder: initialItem?.sortOrder ?? 0,
  };

  const visibilityHelperText =
    draft.visibility === 'public'
      ? t('projectVisibilityHelperPublic')
      : draft.visibility === 'employers_only'
        ? t('projectVisibilityHelperEmployers')
        : t('projectVisibilityHelperOnlyMe');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSaving) return;

    const errs: Record<string, string> = {};
    if (draft.title.trim().length < 2) errs.title = t('projectValidationError');
    if (draft.summary.trim().length < 1) errs.summary = t('projectValidationError');
    if (draft.isOngoing && draft.endDate.trim()) {
      errs.endDate = t('projectOngoingEndDateError');
    }
    if (!draft.isOngoing && draft.startDate && draft.endDate && draft.endDate < draft.startDate) {
      errs.endDate = t('projectEndBeforeStartError');
    }

    const liveUrl = normalizeOptionalUrl(draft.liveUrl);
    const repoUrl = normalizeOptionalUrl(draft.repoUrl);
    const videoUrl = normalizeOptionalUrl(draft.videoUrl);
    if (liveUrl === '__INVALID_URL__') errs.liveUrl = t('projectValidationError');
    if (repoUrl === '__INVALID_URL__') errs.repoUrl = t('projectValidationError');
    if (videoUrl === '__INVALID_URL__') errs.videoUrl = t('projectValidationError');

    const parsedMedia = parseMediaPaths(draft.mediaUrlsText);
    const hasUnsafeMedia =
      (draft.coverPath.trim() &&
        /^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(draft.coverPath.trim()) &&
        !isSafeExternalImageUrl(draft.coverPath.trim())) ||
      parsedMedia.some(
        (entry) => /^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(entry) && !isSafeExternalImageUrl(entry),
      );
    if (hasUnsafeMedia) {
      errs.mediaUrls = t('projectMediaOwnershipError');
    }

    if (Object.keys(errs).length > 0) {
      setFieldErrors(errs);
      setLocalError(Object.values(errs)[0] ?? t('projectValidationError'));
      if (errs.title || errs.summary) setStep(1);
      else if (errs.liveUrl || errs.repoUrl || errs.videoUrl || errs.endDate || errs.mediaUrls) setStep(3);
      return;
    }

    const candidate = {
      id: initialItem?.id ?? generateProjectId(),
      ...(initialItem?.slug ? { slug: initialItem.slug } : {}),
      title: draft.title.trim(),
      summary: draft.summary.trim(),
      projectType: draft.projectType,
      coverPath: draft.coverPath.trim() || undefined,
      problem: draft.problem.trim() || undefined,
      contribution: draft.contribution.trim() || undefined,
      outcome: draft.outcome.trim() || undefined,
      role: draft.role.trim() || undefined,
      teamMode: draft.teamMode || undefined,
      mediaUrls: parseMediaPaths(draft.mediaUrlsText),
      liveUrl,
      repoUrl,
      videoUrl,
      startDate: draft.startDate.trim() || undefined,
      endDate: draft.isOngoing ? undefined : draft.endDate.trim() || undefined,
      isOngoing: draft.isOngoing,
      skills: parseSkills(draft.skillsText),
      clientDisplayConfirmed: initialItem?.clientDisplayConfirmed ?? false,
      clientName: initialItem?.clientName,
      visibility: draft.visibility,
      isFeatured: draft.isFeatured,
      sortOrder: initialItem?.sortOrder ?? 0,
    };

    const schema = isEdit ? updateFeaturedProjectSchema : createFeaturedProjectSchema;
    const parsed = schema.safeParse(candidate);
    if (!parsed.success) {
      setLocalError(t('projectValidationError'));
      return;
    }

    setLocalError(null);
    const saved = await onSave(parsed.data as PortfolioItem, isEdit);
    if (saved) {
      clearDraft();
    }
  };

  const displayError = saveError || localError;
  const steps: readonly { readonly id: ProjectDrawerStep; readonly label: string }[] = [
    { id: 1, label: t('projectStep1') },
    { id: 2, label: t('projectStep2') },
    { id: 3, label: t('projectStep3') },
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-label={isEdit ? t('projectEditTitle') : t('projectCreateTitle')}
    >
      <div
        aria-hidden="true"
        onClick={attemptClose}
        className="fixed inset-0 bg-slate-950/45 transition-opacity duration-150 motion-reduce:transition-none"
      />

      <div
        ref={panelRef}
        tabIndex={-1}
        className="relative z-10 flex h-full w-full flex-col bg-white shadow-2xl outline-none sm:max-w-xl sm:border-l sm:border-slate-200"
      >
        {/* Header */}
        <header className="flex items-start justify-between gap-3 border-b border-slate-200 px-5 py-4 sm:px-6">
          <div className="min-w-0">
            <h2 className="text-lg font-semibold tracking-tight text-slate-900">
              {isEdit ? t('projectEditTitle') : t('projectCreateTitle')}
            </h2>
            {draftSaved && (
              <p className="mt-0.5 text-xs font-medium text-emerald-700">
                {t('projectDraftAutosaved')}
              </p>
            )}
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setShowPreview((p) => !p)}
              aria-pressed={showPreview}
              className="inline-flex min-h-11 items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C2410C]/30 cursor-pointer"
            >
              {showPreview ? (
                <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <Eye className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              <span className="hidden sm:inline">
                {showPreview ? t('projectPreviewHide') : t('projectPreviewToggle')}
              </span>
            </button>
            <button
              type="button"
              onClick={attemptClose}
              aria-label={t('closeModal')}
              className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C2410C]/30 cursor-pointer"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </header>

        {/* Step Navigation */}
        <nav
          aria-label={t('projectCreateTitle')}
          className="flex gap-1 border-b border-slate-100 bg-slate-50/70 px-5 py-2 sm:px-6"
        >
          {steps.map((s) => {
            const active = step === s.id;
            return (
              <button
                key={s.id}
                type="button"
                aria-current={active ? 'step' : undefined}
                onClick={() => setStep(s.id)}
                className={`flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-full px-3 text-xs font-semibold transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C2410C]/30 motion-reduce:transition-none ${
                  active
                    ? 'bg-white text-[#C2410C] ring-1 ring-[#C2410C]/30'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <span className="tabular-nums">{s.id}.</span>
                <span className="truncate">{s.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Scrollable Body */}
        <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col">
          <div className="flex-1 space-y-5 overflow-y-auto px-5 py-5 sm:px-6">
            {showPreview && (
              <div className="rounded-2xl border border-orange-200 bg-orange-50/50 p-3">
                <FeaturedProjectCard
                  item={previewItem}
                  showVisibilityBadges
                />
              </div>
            )}

            {displayError && (
              <div
                role="alert"
                className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-800"
              >
                {displayError}
              </div>
            )}

            {/* STEP 1: Basics (publishable immediately) */}
            {step === 1 && (
              <div className="space-y-4">
                <div>
                  <label
                    htmlFor={`${idPrefix}-title`}
                    className="mb-1.5 block text-xs font-semibold text-slate-700"
                  >
                    {t('projectTitleLabel')} <span className="text-red-500">*</span>
                  </label>
                  <input
                    id={`${idPrefix}-title`}
                    type="text"
                    required
                    maxLength={MAX_TITLE_LENGTH}
                    value={draft.title}
                    disabled={isSaving}
                    placeholder={t('projectTitlePlaceholder')}
                    onChange={(e) => update('title', e.target.value)}
                    aria-invalid={Boolean(fieldErrors.title)}
                    className={INPUT_CLASS}
                  />
                </div>

                <div>
                  <div className="mb-1.5 flex items-baseline justify-between gap-2">
                    <label
                      htmlFor={`${idPrefix}-summary`}
                      className="text-xs font-semibold text-slate-700"
                    >
                      {t('projectSummaryLabel')} <span className="text-red-500">*</span>
                    </label>
                    <span className="text-[11px] font-medium tabular-nums text-slate-500">
                      {draft.summary.length}/{MAX_SUMMARY_LENGTH}
                    </span>
                  </div>
                  <textarea
                    id={`${idPrefix}-summary`}
                    rows={2}
                    required
                    maxLength={MAX_SUMMARY_LENGTH}
                    value={draft.summary}
                    disabled={isSaving}
                    placeholder={t('projectSummaryPlaceholder')}
                    onChange={(e) => update('summary', e.target.value)}
                    aria-invalid={Boolean(fieldErrors.summary)}
                    className={`${INPUT_CLASS} min-h-20 resize-none`}
                  />
                </div>

                <fieldset className="space-y-2">
                  <legend className="text-xs font-semibold text-slate-700">
                    {t('projectTypeLabel')} <span className="text-red-500">*</span>
                  </legend>
                  <div className="flex flex-wrap gap-2">
                    {PROJECT_TYPES.map((type) => {
                      const selected = draft.projectType === type.value;
                      return (
                        <button
                          key={type.value}
                          type="button"
                          aria-pressed={selected}
                          onClick={() => update('projectType', type.value)}
                          className={`min-h-11 rounded-full border px-4 text-xs font-semibold transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C2410C]/30 motion-reduce:transition-none ${
                            selected
                              ? 'border-[#C2410C] bg-orange-50 text-[#9A3412]'
                              : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300'
                          }`}
                        >
                          {t(type.labelKey)}
                        </button>
                      );
                    })}
                  </div>
                </fieldset>
              </div>
            )}

            {/* STEP 2: Story (optional) */}
            {step === 2 && (
              <div className="space-y-4">
                <ProjectMediaField
                  label={t('projectCoverLabel')}
                  hint={t('projectCoverHint')}
                  values={draft.coverPath.trim() ? [draft.coverPath.trim()] : []}
                  disabled={isSaving}
                  onChange={(next) => update('coverPath', next[0] ?? '')}
                />

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor={`${idPrefix}-role`}
                      className="mb-1.5 block text-xs font-semibold text-slate-700"
                    >
                      {t('projectRoleLabel')}
                    </label>
                    <input
                      id={`${idPrefix}-role`}
                      type="text"
                      maxLength={MAX_ROLE_LENGTH}
                      value={draft.role}
                      disabled={isSaving}
                      placeholder={t('projectRolePlaceholder')}
                      onChange={(e) => update('role', e.target.value)}
                      className={INPUT_CLASS}
                    />
                  </div>
                  <fieldset className="space-y-1.5">
                    <legend className="text-xs font-semibold text-slate-700">
                      {t('projectTeamModeLabel')}
                    </legend>
                    <div className="flex gap-2">
                      {(['solo', 'team'] as const).map((mode) => (
                        <button
                          key={mode}
                          type="button"
                          aria-pressed={draft.teamMode === mode}
                          onClick={() => update('teamMode', draft.teamMode === mode ? '' : mode)}
                          className={`min-h-11 flex-1 rounded-full border px-3 text-xs font-semibold transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C2410C]/30 ${
                            draft.teamMode === mode
                              ? 'border-[#C2410C] bg-orange-50 text-[#9A3412]'
                              : 'border-slate-200 bg-white text-slate-700'
                          }`}
                        >
                          {mode === 'solo' ? t('projectTeamSolo') : t('projectTeamTeam')}
                        </button>
                      ))}
                    </div>
                  </fieldset>
                </div>

                <div>
                  <label
                    htmlFor={`${idPrefix}-problem`}
                    className="mb-1.5 block text-xs font-semibold text-slate-700"
                  >
                    {t('projectProblemLabel')}
                  </label>
                  <textarea
                    id={`${idPrefix}-problem`}
                    rows={3}
                    maxLength={MAX_PROBLEM_LENGTH}
                    value={draft.problem}
                    disabled={isSaving}
                    placeholder={t('projectProblemPlaceholder')}
                    onChange={(e) => update('problem', e.target.value)}
                    className={`${INPUT_CLASS} resize-y`}
                  />
                </div>

                <div>
                  <label
                    htmlFor={`${idPrefix}-contribution`}
                    className="mb-1.5 block text-xs font-semibold text-slate-700"
                  >
                    {t('projectContributionLabel')}
                  </label>
                  <textarea
                    id={`${idPrefix}-contribution`}
                    rows={4}
                    maxLength={MAX_CONTRIBUTION_LENGTH}
                    value={draft.contribution}
                    disabled={isSaving}
                    placeholder={t('projectContributionPlaceholder')}
                    onChange={(e) => update('contribution', e.target.value)}
                    className={`${INPUT_CLASS} resize-y`}
                  />
                </div>

                <div>
                  <label
                    htmlFor={`${idPrefix}-outcome`}
                    className="mb-1.5 block text-xs font-semibold text-slate-700"
                  >
                    {t('projectOutcomeLabel')}
                  </label>
                  <textarea
                    id={`${idPrefix}-outcome`}
                    rows={2}
                    maxLength={MAX_OUTCOME_LENGTH}
                    value={draft.outcome}
                    disabled={isSaving}
                    placeholder={t('projectOutcomePlaceholder')}
                    onChange={(e) => update('outcome', e.target.value)}
                    className={`${INPUT_CLASS} resize-y`}
                  />
                </div>

                <div>
                  <label
                    htmlFor={`${idPrefix}-skills`}
                    className="mb-1.5 block text-xs font-semibold text-slate-700"
                  >
                    {t('projectSkillsLabel')}
                  </label>
                  <input
                    id={`${idPrefix}-skills`}
                    type="text"
                    value={draft.skillsText}
                    disabled={isSaving}
                    placeholder={t('projectSkillsPlaceholder')}
                    onChange={(e) => update('skillsText', e.target.value)}
                    className={INPUT_CLASS}
                  />
                </div>
              </div>
            )}

            {/* STEP 3: Proof & links (optional) */}
            {step === 3 && (
              <div className="space-y-4">
                <div>
                  <label
                    htmlFor={`${idPrefix}-live`}
                    className="mb-1.5 block text-xs font-semibold text-slate-700"
                  >
                    {t('projectLiveUrlLabel')}
                  </label>
                  <input
                    id={`${idPrefix}-live`}
                    type="url"
                    inputMode="url"
                    value={draft.liveUrl}
                    disabled={isSaving}
                    placeholder={t('projectExternalUrlPlaceholder')}
                    onChange={(e) => update('liveUrl', e.target.value)}
                    aria-invalid={Boolean(fieldErrors.liveUrl)}
                    className={INPUT_CLASS}
                  />
                </div>

                <div>
                  <label
                    htmlFor={`${idPrefix}-repo`}
                    className="mb-1.5 block text-xs font-semibold text-slate-700"
                  >
                    {t('projectRepoUrlLabel')}
                  </label>
                  <input
                    id={`${idPrefix}-repo`}
                    type="url"
                    inputMode="url"
                    value={draft.repoUrl}
                    disabled={isSaving}
                    placeholder={t('projectExternalUrlPlaceholder')}
                    onChange={(e) => update('repoUrl', e.target.value)}
                    aria-invalid={Boolean(fieldErrors.repoUrl)}
                    className={INPUT_CLASS}
                  />
                </div>

                <div>
                  <label
                    htmlFor={`${idPrefix}-video`}
                    className="mb-1.5 block text-xs font-semibold text-slate-700"
                  >
                    {t('projectVideoUrlLabel')}
                  </label>
                  <input
                    id={`${idPrefix}-video`}
                    type="url"
                    inputMode="url"
                    value={draft.videoUrl}
                    disabled={isSaving}
                    placeholder={t('projectExternalUrlPlaceholder')}
                    onChange={(e) => update('videoUrl', e.target.value)}
                    aria-invalid={Boolean(fieldErrors.videoUrl)}
                    className={INPUT_CLASS}
                  />
                </div>

                <ProjectMediaField
                  label={t('projectGalleryLabel')}
                  multiple
                  maxItems={MAX_PROJECT_MEDIA}
                  values={parseMediaPaths(draft.mediaUrlsText)}
                  disabled={isSaving}
                  onChange={(next) => update('mediaUrlsText', next.join('\n'))}
                />

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor={`${idPrefix}-start`}
                      className="mb-1.5 block text-xs font-semibold text-slate-700"
                    >
                      {t('projectStartDateLabel')}
                    </label>
                    <input
                      id={`${idPrefix}-start`}
                      type="date"
                      value={draft.startDate}
                      disabled={isSaving}
                      onChange={(e) => update('startDate', e.target.value)}
                      className={INPUT_CLASS}
                    />
                  </div>
                  <div>
                    <label
                      htmlFor={`${idPrefix}-end`}
                      className="mb-1.5 block text-xs font-semibold text-slate-700"
                    >
                      {t('projectEndDateLabel')}
                    </label>
                    <input
                      id={`${idPrefix}-end`}
                      type="date"
                      value={draft.endDate}
                      disabled={isSaving || draft.isOngoing}
                      onChange={(e) => update('endDate', e.target.value)}
                      aria-invalid={Boolean(fieldErrors.endDate)}
                      className={INPUT_CLASS}
                    />
                  </div>
                </div>

                <label className="flex min-h-11 cursor-pointer items-center gap-3 rounded-2xl border border-slate-200 bg-slate-50/70 px-4 py-2.5 text-sm font-medium text-slate-800">
                  <input
                    type="checkbox"
                    checked={draft.isOngoing}
                    disabled={isSaving}
                    onChange={(e) => {
                      const next = e.target.checked;
                      setDraft((prev) => ({
                        ...prev,
                        isOngoing: next,
                        endDate: next ? '' : prev.endDate,
                      }));
                    }}
                    className="h-4 w-4 accent-[#C2410C]"
                  />
                  <span>{t('projectOngoingLabel')}</span>
                </label>

                <label
                  className={`flex min-h-11 cursor-pointer items-center gap-3 rounded-2xl border px-4 py-3 text-sm font-medium transition-colors ${
                    draft.isFeatured
                      ? 'border-[#C2410C]/40 bg-orange-50/80 text-slate-900'
                      : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={draft.isFeatured}
                    disabled={isSaving}
                    onChange={(e) => update('isFeatured', e.target.checked)}
                    className="h-4 w-4 accent-[#C2410C]"
                  />
                  <Sparkles
                    className={`h-4 w-4 shrink-0 ${draft.isFeatured ? 'text-[#C2410C]' : 'text-slate-400'}`}
                    aria-hidden="true"
                  />
                  <span>{t('projectFeaturedLabel')}</span>
                </label>
              </div>
            )}

            {/* Inline Delete Action inside drawer when editing */}
            {isEdit && initialItem && onDelete && (
              <div className="border-t border-slate-100 pt-4">
                {!confirmDelete ? (
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(true)}
                    disabled={isSaving}
                    className="inline-flex min-h-11 items-center gap-2 rounded-full border border-red-200 bg-white px-4 text-xs font-semibold text-red-700 hover:bg-red-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500/30 cursor-pointer"
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                    <span>{t('projectDeleteCta')}</span>
                  </button>
                ) : (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-red-200 bg-red-50 p-3">
                    <span className="text-xs font-medium text-red-900">
                      {t('projectDeleteConfirm')}
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setConfirmDelete(false)}
                        className="min-h-11 rounded-full border border-slate-200 bg-white px-4 text-xs font-semibold text-slate-700 cursor-pointer"
                      >
                        {t('projectDiscardKeep')}
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          await onDelete(initialItem);
                          clearDraft();
                        }}
                        className="min-h-11 rounded-full bg-red-600 px-4 text-xs font-semibold text-white hover:bg-red-700 cursor-pointer"
                      >
                        {t('projectDeleteCta')}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Sticky Footer: Visibility selector ALWAYS right beside Publish across all 3 steps */}
          <footer className="space-y-2.5 border-t border-slate-200 bg-white px-5 py-4 sm:px-6">
            {confirmDiscard && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-amber-200 bg-amber-50 px-3.5 py-2.5">
                <span className="text-xs font-semibold text-amber-950">
                  {t('projectDiscardTitle')}
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setConfirmDiscard(false)}
                    className="min-h-11 rounded-full border border-slate-200 bg-white px-3.5 text-xs font-semibold text-slate-700 cursor-pointer"
                  >
                    {t('projectDiscardKeep')}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      clearDraft();
                      setConfirmDiscard(false);
                      onClose();
                    }}
                    className="min-h-11 rounded-full bg-slate-900 px-3.5 text-xs font-semibold text-white cursor-pointer"
                  >
                    {t('projectDiscardConfirm')}
                  </button>
                </div>
              </div>
            )}

            <p className="text-[11px] text-slate-500">{visibilityHelperText}</p>

            {draft.visibility === 'public' && portfolioHiddenReason && (
              <div
                role="note"
                className="rounded-2xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs font-medium text-amber-950"
              >
                {portfolioHiddenReason === 'profile_private'
                  ? t('projectPublicProfilePrivateWarning')
                  : t('projectPublicSectionOffWarning')}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                {step > 1 && (
                  <button
                    type="button"
                    onClick={() => setStep((prev) => (prev - 1) as ProjectDrawerStep)}
                    className="inline-flex min-h-11 items-center gap-1 rounded-full border border-slate-200 bg-white px-3.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                  >
                    <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{t('projectStepBack')}</span>
                  </button>
                )}
                {step < 3 && (
                  <button
                    type="button"
                    onClick={() => setStep((prev) => (prev + 1) as ProjectDrawerStep)}
                    className="inline-flex min-h-11 items-center gap-1 rounded-full border border-slate-200 bg-white px-3.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                  >
                    <span>{t('projectStepNext')}</span>
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                )}
              </div>

              <div className="flex flex-1 items-center justify-end gap-2">
                <label className="sr-only" htmlFor={`${idPrefix}-visibility`}>
                  {t('projectVisibilityLabel')}
                </label>
                <select
                  id={`${idPrefix}-visibility`}
                  value={draft.visibility}
                  disabled={isSaving}
                  onChange={(e) => update('visibility', e.target.value as ProjectVisibility)}
                  aria-label={t('projectVisibilityLabel')}
                  className="min-h-11 rounded-full border border-slate-200 bg-slate-50 px-3 text-xs font-semibold text-slate-800 focus:border-[#C2410C] focus:outline-none focus:ring-2 focus:ring-[#C2410C]/25 cursor-pointer"
                >
                  <option value="only_me">{t('projectVisibilityOnlyMe')}</option>
                  <option value="employers_only">{t('projectVisibilityEmployers')}</option>
                  <option value="public">{t('projectVisibilityPublic')}</option>
                </select>

                <button
                  type="submit"
                  disabled={isSaving}
                  className="inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-full bg-[#C2410C] px-5 text-xs font-semibold text-white transition-colors hover:bg-[#9A3412] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C2410C]/35 disabled:opacity-60 motion-reduce:transition-none cursor-pointer"
                >
                  {isSaving && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />}
                  <span>{isEdit ? t('projectUpdateCta') : t('projectPublishCta')}</span>
                </button>
              </div>
            </div>
          </footer>
        </form>
      </div>
    </div>
  );
}
