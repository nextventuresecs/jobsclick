'use client';

import React, { useEffect, useRef, useState } from 'react';
import { useTranslations } from 'next-intl';
import { Check, Loader2, X } from 'lucide-react';

export interface SectionEditorSheetProps {
  readonly open: boolean;
  readonly title: string;
  readonly subtitle?: string;
  readonly isDirty: boolean;
  readonly isSaving: boolean;
  readonly draftSavedAt?: number | null;
  readonly saveError?: string | null;
  readonly saveLabel?: string;
  readonly onDelete?: () => void | Promise<void>;
  readonly deleteLabel?: string;
  readonly onClose: () => void;
  readonly onSave: () => void;
  readonly children: React.ReactNode;
}

/**
 * Clean single-surface modal dialog on tablet/desktop (>= 640px)
 * and bottom sheet on compact mobile (< 640px).
 * Includes real form submit, optional inline delete confirm in the footer,
 * focus trap, Escape handling, and dirty-state discard confirmation.
 */
export function SectionEditorSheet({
  open,
  title,
  subtitle,
  isDirty,
  isSaving,
  draftSavedAt,
  saveError,
  saveLabel,
  onDelete,
  deleteLabel,
  onClose,
  onSave,
  children,
}: SectionEditorSheetProps) {
  const t = useTranslations('SeekerWorkspace');
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const panel = panelRef.current;
    panel?.focus();
    const trapFocus = (event: KeyboardEvent) => {
      if (event.key !== 'Tab' || !panel) return;
      const controls = Array.from(
        panel.querySelectorAll<HTMLElement>(
          'button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), a[href], [tabindex="0"]',
        ),
      ).filter((el) => el.getClientRects().length > 0);
      const first = controls[0];
      const last = controls[controls.length - 1];
      if (!first || !last) {
        event.preventDefault();
        return;
      }
      if (event.shiftKey && (document.activeElement === first || document.activeElement === panel)) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && (document.activeElement === last || document.activeElement === panel)) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener('keydown', trapFocus);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', trapFocus);
      document.body.style.overflow = prevOverflow;
      previous?.focus();
    };
  }, [open]);

  const attemptClose = () => {
    if (isSaving) return;
    if (isDirty) {
      setConfirmDiscard(true);
      return;
    }
    onClose();
  };

  useEffect(() => {
    if (!open) {
      setConfirmDiscard(false);
      setConfirmDelete(false);
      return;
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        if (confirmDelete) setConfirmDelete(false);
        else if (confirmDiscard) setConfirmDiscard(false);
        else attemptClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  });

  if (!open) return null;

  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isSaving) return;
    onSave();
  };

  const handleConfirmDelete = () => {
    if (!onDelete || isSaving) return;
    void onDelete();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      {/* Backdrop */}
      <div
        aria-hidden="true"
        onClick={attemptClose}
        className="fixed inset-0 bg-slate-950/45 transition-opacity duration-150 motion-reduce:transition-none"
      />

      {/* Centered Modal (Desktop/Tablet) / Bottom Sheet (Mobile) */}
      <div
        ref={panelRef}
        tabIndex={-1}
        className="relative z-10 flex max-h-[92dvh] w-full flex-col overflow-hidden rounded-t-2xl border border-slate-200 bg-white outline-none transition-transform duration-150 motion-reduce:transition-none sm:max-h-[86dvh] sm:max-w-lg sm:rounded-2xl"
      >
        {/* Mobile drag handle */}
        <div aria-hidden="true" className="flex justify-center pt-3 sm:hidden">
          <span className="h-1 w-10 rounded-full bg-slate-300" />
        </div>

        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-slate-200 bg-white px-5 py-4 sm:px-6">
          <div className="min-w-0">
            <h2 className="text-lg font-semibold tracking-tight text-slate-900">
              {title}
            </h2>
            {subtitle && (
              <p className="mt-0.5 text-xs leading-relaxed text-slate-500">{subtitle}</p>
            )}
          </div>
          <button
            type="button"
            onClick={attemptClose}
            aria-label={t('v2CloseEditor')}
            className="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-full text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C2410C]/25"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <form noValidate onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col">
          {/* Scrollable Body */}
          <div className="flex-1 space-y-5 overflow-y-auto px-5 py-5 sm:px-6">
            {children}

            {saveError && (
              <p
                role="alert"
                className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm font-medium text-red-700"
              >
                {saveError}
              </p>
            )}

            {confirmDiscard && (
              <div
                role="alertdialog"
                aria-label={t('discardChangesTitle')}
                className="space-y-3 rounded-xl border border-amber-200 bg-amber-50 p-4"
              >
                <div>
                  <p className="text-sm font-semibold text-amber-950">{t('discardChangesTitle')}</p>
                  <p className="mt-0.5 text-xs text-amber-900">{t('discardChangesDesc')}</p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setConfirmDiscard(false)}
                    className="inline-flex min-h-11 items-center rounded-xl border border-amber-300 bg-white px-4 text-sm font-semibold text-amber-950 hover:bg-amber-100 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600/25"
                  >
                    {t('keepEditing')}
                  </button>
                  <button
                    type="button"
                    onClick={onClose}
                    className="inline-flex min-h-11 items-center rounded-xl border border-amber-300 bg-amber-100 px-4 text-sm font-semibold text-amber-950 hover:bg-amber-200 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600/25"
                  >
                    {t('discardChangesConfirm')}
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Sticky Footer */}
          <div className="border-t border-slate-200 bg-white px-5 py-3.5 sm:px-6">
            {confirmDelete && onDelete ? (
              <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
                <p className="text-sm font-medium text-slate-800">{t('deleteEntryPrompt')}</p>
                <div className="flex items-center justify-end gap-2">
                  <button
                    type="button"
                    disabled={isSaving}
                    onClick={() => setConfirmDelete(false)}
                    className="inline-flex min-h-11 items-center justify-center rounded-xl border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-800 transition-colors hover:bg-slate-50 disabled:opacity-60 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C2410C]/25"
                  >
                    {t('keepEntry')}
                  </button>
                  <button
                    type="button"
                    disabled={isSaving}
                    onClick={handleConfirmDelete}
                    className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-red-600 px-4 text-sm font-semibold text-white transition-colors hover:bg-red-700 disabled:opacity-60 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-600/30"
                  >
                    {isSaving && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
                    <span>{t('confirmDeleteEntry')}</span>
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex min-w-0 items-center gap-3">
                  {onDelete ? (
                    <button
                      type="button"
                      disabled={isSaving}
                      onClick={() => setConfirmDelete(true)}
                      className="inline-flex min-h-11 items-center justify-center rounded-xl px-2.5 text-sm font-semibold text-red-600 transition-colors hover:bg-red-50 disabled:opacity-60 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500/25"
                    >
                      {deleteLabel ?? t('deleteEntry')}
                    </button>
                  ) : draftSavedAt && isDirty && !isSaving ? (
                    <p className="flex items-center gap-1.5 text-xs font-medium text-slate-600">
                      <Check className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                      <span>{t('v2DraftSavedLocally')}</span>
                    </p>
                  ) : (
                    <span className="sr-only">{title}</span>
                  )}
                </div>
                <div className="flex items-center justify-end gap-2.5">
                  <button
                    type="button"
                    disabled={isSaving}
                    onClick={attemptClose}
                    className="inline-flex min-h-11 items-center justify-center rounded-xl border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-800 transition-colors hover:bg-slate-50 disabled:opacity-60 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C2410C]/25"
                  >
                    {t('cancel')}
                  </button>
                  <button
                    type="submit"
                    disabled={isSaving}
                    className="inline-flex min-h-11 min-w-28 items-center justify-center gap-2 rounded-xl bg-[#C2410C] px-5 text-sm font-semibold text-white transition-colors hover:bg-[#9A3412] disabled:opacity-60 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C2410C]/30"
                  >
                    {isSaving && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
                    <span>{isSaving ? t('v2Saving') : (saveLabel ?? t('v2SaveSection'))}</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        </form>
      </div>
    </div>
  );
}
