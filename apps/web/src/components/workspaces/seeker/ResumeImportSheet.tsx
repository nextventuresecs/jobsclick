'use client';

import React, { useId, useRef, useState } from 'react';
import { useTranslations } from 'next-intl';
import {
  ALLOWED_RESUME_MIMES,
  RESUME_MAX_BYTES,
  type ParsedResumeData,
} from '@indian-job-portal/validation';
import { AlertCircle, Check, FileUp, Loader2, ShieldCheck, X } from 'lucide-react';

type ReviewDecision = 'accept' | 'skip';

interface ReviewField {
  readonly key: keyof Pick<
    ParsedResumeData,
    'fullName' | 'city' | 'qualification' | 'graduationYear' | 'experienceYears'
  >;
  readonly labelKey: string;
  readonly value: string;
}

interface ResumeImportSheetProps {
  readonly open: boolean;
  readonly onClose: () => void;
  readonly onFallbackManual: () => void;
  readonly onUpload: (file: File, options: { keepSource: boolean }) => Promise<ParsedResumeData>;
  readonly onApply: (accepted: Partial<ParsedResumeData>) => void;
}

export function ResumeImportSheet({
  open,
  onClose,
  onFallbackManual,
  onUpload,
  onApply,
}: ResumeImportSheetProps) {
  const t = useTranslations('SeekerWorkspace');
  const fileId = useId();
  const fileRef = useRef<HTMLInputElement | null>(null);
  const uploadSeqRef = useRef(0);

  const [consent, setConsent] = useState(false);
  const [keepSource, setKeepSource] = useState(false);
  const [status, setStatus] = useState<'idle' | 'uploading' | 'scanned' | 'review' | 'error'>('idle');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [parsed, setParsed] = useState<ParsedResumeData | null>(null);
  const [decisions, setDecisions] = useState<Record<string, ReviewDecision>>({});
  const [editedValues, setEditedValues] = useState<Record<string, string>>({});

  const resetState = () => {
    setConsent(false);
    setKeepSource(false);
    setStatus('idle');
    setErrorMsg(null);
    setParsed(null);
    setDecisions({});
    setEditedValues({});
  };

  const handleClose = () => {
    uploadSeqRef.current += 1;
    resetState();
    onClose();
  };

  const handleCancelUpload = () => {
    uploadSeqRef.current += 1;
    setErrorMsg(null);
    setStatus('idle');
  };

  if (!open) return null;

  const handleFileSelected = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    setErrorMsg(null);
    if (!ALLOWED_RESUME_MIMES.includes(file.type as (typeof ALLOWED_RESUME_MIMES)[number])) {
      setErrorMsg(t('resumeErrorType'));
      setStatus('error');
      return;
    }
    if (file.size === 0 || file.size > RESUME_MAX_BYTES) {
      setErrorMsg(t('resumeErrorSize'));
      setStatus('error');
      return;
    }

    setStatus('uploading');
    const seq = ++uploadSeqRef.current;
    try {
      const result = await onUpload(file, { keepSource });
      if (seq !== uploadSeqRef.current) return;
      if (result.isScannedOrEmpty) {
        setStatus('scanned');
        return;
      }
      setParsed(result);
      const initialDecisions: Record<string, ReviewDecision> = {};
      const initialEdited: Record<string, string> = {};
      for (const k of ['fullName', 'city', 'qualification', 'graduationYear', 'experienceYears'] as const) {
        const val = result[k];
        if (val !== undefined && val !== '') {
          initialDecisions[k] = 'accept';
          initialEdited[k] = String(val);
        }
      }
      setDecisions(initialDecisions);
      setEditedValues(initialEdited);
      setStatus('review');
    } catch {
      if (seq !== uploadSeqRef.current) return;
      setErrorMsg(t('resumeErrorFailed'));
      setStatus('error');
    }
  };

  const reviewFields: ReviewField[] = parsed
    ? (
        [
          { key: 'fullName', labelKey: 'labelFullName', value: editedValues['fullName'] ?? '' },
          { key: 'city', labelKey: 'labelCity', value: editedValues['city'] ?? '' },
          {
            key: 'qualification',
            labelKey: 'eduQualificationLabel',
            value: editedValues['qualification'] ?? '',
          },
          {
            key: 'graduationYear',
            labelKey: 'labelPassingYear',
            value: editedValues['graduationYear'] ?? '',
          },
          {
            key: 'experienceYears',
            labelKey: 'labelExpYears',
            value: editedValues['experienceYears'] ?? '',
          },
        ] as const
      ).filter((f) => parsed[f.key] !== undefined && parsed[f.key] !== '')
    : [];

  const handleConfirmApply = () => {
    if (!parsed) return;
    const accepted: Partial<ParsedResumeData> = {};
    for (const field of reviewFields) {
      if (decisions[field.key] !== 'accept') continue;
      const val = (editedValues[field.key] ?? '').trim();
      if (!val) continue;
      if (field.key === 'experienceYears') {
        const num = Number(val);
        if (Number.isFinite(num)) accepted.experienceYears = num;
      } else {
        accepted[field.key] = val;
      }
    }
    if (parsed.skills.length > 0 && decisions['skills'] !== 'skip') {
      accepted.skills = parsed.skills;
    }
    onApply(accepted);
    handleClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={t('resumeImportTitle')}
    >
      <div aria-hidden="true" onClick={handleClose} className="fixed inset-0 bg-[#09090B]/40" />
      <div className="relative z-10 flex max-h-[90dvh] w-full max-w-lg flex-col overflow-hidden rounded-t-2xl border border-[#E4E4E7] bg-white shadow-xl sm:rounded-2xl">
        <div className="flex items-center justify-between border-b border-[#E4E4E7] px-5 py-4">
          <h2 className="text-base font-bold text-[#09090B]">{t('resumeImportTitle')}</h2>
          <button
            type="button"
            onClick={handleClose}
            aria-label={t('v2CloseEditor')}
            className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-xl text-[#52525B] cursor-pointer"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto p-5">
          {(status === 'idle' || status === 'error') && (
            <>
              <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3.5 text-xs text-emerald-950 space-y-1">
                <p className="flex items-center gap-1.5 font-bold">
                  <ShieldCheck className="h-4 w-4 text-emerald-700" aria-hidden="true" />
                  <span>{t('resumeConsentHeading')}</span>
                </p>
                <p>{t('resumeConsentDesc')}</p>
              </div>

              <label className="flex min-h-11 items-start gap-2.5 text-xs text-[#18181B] cursor-pointer">
                <input
                  type="checkbox"
                  checked={consent}
                  onChange={(e) => setConsent(e.target.checked)}
                  className="mt-0.5 h-4 w-4 rounded border-gray-300 text-[#C2410C]"
                />
                <span>{t('resumeConsentCheckbox')}</span>
              </label>

              <label className="flex min-h-11 items-start gap-2.5 text-xs text-[#52525B] cursor-pointer">
                <input
                  type="checkbox"
                  checked={keepSource}
                  onChange={(e) => setKeepSource(e.target.checked)}
                  className="mt-0.5 h-4 w-4 rounded border-gray-300 text-[#C2410C]"
                />
                <span>{t('resumeKeepSourceLabel')}</span>
              </label>

              {errorMsg && (
                <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700">
                  {errorMsg}
                </p>
              )}

              <input
                ref={fileRef}
                id={fileId}
                type="file"
                accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                onChange={(e) => void handleFileSelected(e)}
                className="sr-only"
              />

              <button
                type="button"
                disabled={!consent}
                onClick={() => fileRef.current?.click()}
                className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#C2410C] px-4 text-sm font-semibold text-white hover:bg-[#9A3412] disabled:opacity-50 cursor-pointer"
              >
                <FileUp className="h-4 w-4" aria-hidden="true" />
                <span>{t('resumeChooseFileCta')}</span>
              </button>

              <button
                type="button"
                onClick={onFallbackManual}
                className="inline-flex min-h-11 w-full items-center justify-center rounded-xl border border-[#E4E4E7] bg-white px-4 text-sm font-semibold text-[#18181B] cursor-pointer"
              >
                {t('v2FillManuallyOption')}
              </button>
            </>
          )}

          {status === 'uploading' && (
            <div className="py-8 text-center space-y-3">
              <Loader2 className="mx-auto h-8 w-8 animate-spin text-[#C2410C]" aria-hidden="true" />
              <p className="text-sm font-semibold text-[#09090B]">{t('resumeProcessingTitle')}</p>
              <button
                type="button"
                onClick={handleCancelUpload}
                className="inline-flex min-h-11 items-center rounded-xl border border-[#E4E4E7] px-4 text-xs font-semibold text-[#18181B] cursor-pointer"
              >
                {t('cancel')}
              </button>
            </div>
          )}

          {status === 'scanned' && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 space-y-3">
              <p className="flex items-center gap-2 text-sm font-bold text-amber-950">
                <AlertCircle className="h-4 w-4 text-amber-700" aria-hidden="true" />
                <span>{t('resumeScannedTitle')}</span>
              </p>
              <p className="text-xs text-amber-900">{t('resumeScannedDesc')}</p>
              <button
                type="button"
                onClick={onFallbackManual}
                className="inline-flex min-h-11 items-center rounded-xl bg-[#C2410C] px-4 text-xs font-semibold text-white cursor-pointer"
              >
                {t('v2FillManuallyOption')}
              </button>
            </div>
          )}

          {status === 'review' && parsed && (
            <div className="space-y-4">
              <p className="text-xs text-[#52525B]">{t('resumeReviewHint')}</p>
              {reviewFields.map((field) => {
                const accepted = decisions[field.key] === 'accept';
                return (
                  <div
                    key={field.key}
                    className={`rounded-xl border p-3 space-y-2 ${
                      accepted ? 'border-[#C2410C]/40 bg-[#FFF8F4]' : 'border-[#E4E4E7] bg-[#FAFAFA]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-[#18181B]">{t(field.labelKey)}</span>
                      <button
                        type="button"
                        onClick={() =>
                          setDecisions((prev) => ({
                            ...prev,
                            [field.key]: accepted ? 'skip' : 'accept',
                          }))
                        }
                        className="inline-flex min-h-8 items-center gap-1 rounded-lg border border-[#E4E4E7] bg-white px-2.5 text-xs font-semibold cursor-pointer"
                      >
                        {accepted && <Check className="h-3 w-3 text-[#C2410C]" aria-hidden="true" />}
                        <span>{accepted ? t('resumeAccepted') : t('resumeSkip')}</span>
                      </button>
                    </div>
                    <input
                      type="text"
                      value={field.value}
                      onChange={(e) =>
                        setEditedValues((prev) => ({ ...prev, [field.key]: e.target.value }))
                      }
                      className="min-h-10 w-full rounded-lg border border-[#E4E4E7] bg-white px-3 text-sm focus:border-[#C2410C] focus:outline-none focus:ring-2 focus:ring-[#C2410C]/20"
                    />
                  </div>
                );
              })}

              {parsed.skills.length > 0 && (
                <div className="rounded-xl border border-[#E4E4E7] bg-[#FAFAFA] p-3 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-[#18181B]">{t('secSkills')}</span>
                    <button
                      type="button"
                      onClick={() =>
                        setDecisions((prev) => ({
                          ...prev,
                          skills: prev['skills'] === 'skip' ? 'accept' : 'skip',
                        }))
                      }
                      className="min-h-8 rounded-lg border border-[#E4E4E7] bg-white px-2.5 text-xs font-semibold cursor-pointer"
                    >
                      {decisions['skills'] === 'skip' ? t('resumeSkip') : t('resumeAccepted')}
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {parsed.skills.map((skill) => (
                      <span
                        key={skill}
                        className="rounded-lg border border-[#E4E4E7] bg-white px-2.5 py-1 text-xs font-semibold text-[#18181B]"
                      >
                        {skill}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              <button
                type="button"
                onClick={handleConfirmApply}
                className="inline-flex min-h-12 w-full items-center justify-center rounded-xl bg-[#C2410C] px-4 text-sm font-semibold text-white hover:bg-[#9A3412] cursor-pointer"
              >
                {t('resumeConfirmApplyCta')}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
