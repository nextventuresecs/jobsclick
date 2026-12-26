'use client';

import React, { useEffect } from 'react';
import { useTranslations } from 'next-intl';
import { Button, StatusBadge } from '@indian-job-portal/ui';
import type { ApplicationData } from '../../../data/sampleWorkspaces';
import { ShieldCheck, X } from 'lucide-react';
import type { ApplicationStatus } from '@indian-job-portal/validation';

interface ApplicantDetailModalProps {
  readonly applicant: ApplicationData | null;
  readonly onClose: () => void;
  readonly onUpdateStatus: (id: string, status: ApplicationStatus) => void;
  readonly onSendInterviewInvite?: (id: string) => void | Promise<void>;
  readonly isSendingInvite?: boolean;
}

export function ApplicantDetailModal({
  applicant,
  onClose,
  onUpdateStatus,
  onSendInterviewInvite,
  isSendingInvite,
}: ApplicantDetailModalProps) {
  const t = useTranslations('EmployerWorkspace');
  const tPolish = useTranslations('employerPolish');

  useEffect(() => {
    if (!applicant) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [applicant, onClose]);

  if (!applicant) return null;

  const canSendInvite =
    Boolean(onSendInterviewInvite) &&
    applicant.status !== 'rejected' &&
    applicant.status !== 'hired';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="applicant-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs motion-safe:animate-in motion-safe:fade-in duration-150"
    >
      <div className="max-h-[90vh] w-full max-w-lg space-y-5 overflow-y-auto rounded-2xl border border-surface-border bg-white p-5 shadow-xl sm:p-7">
        <div className="flex items-start justify-between gap-3 border-b border-surface-border pb-4">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-brand-orange-light text-lg font-bold text-brand-orange">
              {applicant.candidateName.trim().charAt(0).toUpperCase() || '?'}
            </div>
            <div className="min-w-0">
              <h3 id="applicant-modal-title" className="truncate text-lg font-bold text-charcoal-dark">
                {applicant.candidateName}
              </h3>
              <p className="text-xs font-medium text-gray-muted">
                {t('appliedFor')} {applicant.jobTitle}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t('btnClose')}
            className="flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-xl text-gray-muted transition-colors duration-150 hover:bg-gray-surface hover:text-charcoal-dark focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-orange/40 cursor-pointer"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        {/* Hard Invariant #1 Banner */}
        <div className="flex items-start gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 p-3.5">
          <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" aria-hidden="true" />
          <div className="text-xs leading-relaxed text-emerald-900">
            <p className="font-bold">{t('modalCandidatePiiMasked')}</p>
            <p className="mt-0.5">{t('modalMaskedDesc')}</p>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 text-xs sm:grid-cols-2">
          <div className="rounded-xl border border-surface-border bg-gray-surface p-3.5">
            <span className="text-[10px] font-semibold uppercase tracking-wider text-gray-muted">
              {t('contactMobile')}
            </span>
            <p className="mt-1 font-mono font-bold text-charcoal-dark">+91 ••••• •••••</p>
            <span className="text-[10px] font-medium text-emerald-700">{t('maskedPerInvariant')}</span>
          </div>
          <div className="rounded-xl border border-surface-border bg-gray-surface p-3.5">
            <span className="text-[10px] font-semibold uppercase tracking-wider text-gray-muted">
              {t('emailAddress')}
            </span>
            <p className="mt-1 break-all font-mono font-bold text-charcoal-dark">••••••@••••••</p>
            <span className="text-[10px] font-medium text-emerald-700">{t('inAppChatOnly')}</span>
          </div>
          <div className="rounded-xl border border-surface-border bg-gray-surface p-3.5">
            <span className="text-[10px] font-semibold uppercase tracking-wider text-gray-muted">
              {tPolish('educationLabel')}
            </span>
            <p className="mt-1 font-semibold text-charcoal-dark">
              {applicant.candidateEducation?.trim() || tPolish('notProvided')}
            </p>
          </div>
          <div className="rounded-xl border border-surface-border bg-gray-surface p-3.5">
            <span className="text-[10px] font-semibold uppercase tracking-wider text-gray-muted">
              {t('applicationStatus')}
            </span>
            <div className="mt-1.5">
              <StatusBadge status={applicant.status} />
            </div>
          </div>
          <div className="rounded-xl border border-surface-border bg-gray-surface p-3.5">
            <span className="text-[10px] font-semibold uppercase tracking-wider text-gray-muted">
              {t('candidateRef')}
            </span>
            <p className="mt-1 break-all font-mono text-[11px] font-semibold text-charcoal-dark">
              {applicant.candidateId}
            </p>
          </div>
          <div className="rounded-xl border border-surface-border bg-gray-surface p-3.5">
            <span className="text-[10px] font-semibold uppercase tracking-wider text-gray-muted">
              {tPolish('appliedDateLabel')}
            </span>
            <p className="mt-1 font-mono text-[11px] font-semibold text-charcoal-dark">
              {applicant.appliedDate || tPolish('notProvided')}
            </p>
          </div>
        </div>

        <div>
          <span className="text-[10px] font-semibold uppercase tracking-wider text-gray-muted">
            {t('verifiedTechSkills')}
          </span>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {applicant.candidateSkills && applicant.candidateSkills.length > 0 ? (
              applicant.candidateSkills.map((sk) => (
                <span
                  key={sk}
                  className="rounded-lg border border-orange-200 bg-brand-orange-subtle px-2.5 py-1 text-xs font-medium text-brand-orange"
                >
                  {sk}
                </span>
              ))
            ) : (
              <span className="text-xs text-gray-muted">{tPolish('noSkillsListed')}</span>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-surface-border pt-4">
          <Button type="button" variant="outline" size="sm" onClick={onClose} className="min-h-11">
            {t('btnClose')}
          </Button>
          {canSendInvite && onSendInterviewInvite && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={isSendingInvite}
              onClick={() => onSendInterviewInvite(applicant.id)}
              className="min-h-11 border-orange-200 font-medium text-brand-orange hover:bg-brand-orange-subtle"
            >
              {isSendingInvite ? t('sendingInvite') : t('sendInterviewInvite')}
            </Button>
          )}
          {(applicant.status === 'applied' || applicant.status === 'under_review') && (
            <Button
              type="button"
              variant="primary"
              size="sm"
              onClick={() => {
                onUpdateStatus(applicant.id, 'shortlisted');
                onClose();
              }}
              className="min-h-11"
            >
              {t('shortlistCandidate')}
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
