'use client';

import React, { useState, useEffect } from 'react';
import { useTranslations } from 'next-intl';
import { useApp } from '../../context/AppContext';
import { Button } from '@indian-job-portal/ui';
import { CheckCircle2, Loader2, Send, ShieldCheck } from 'lucide-react';

export interface JobApplyButtonProps {
  readonly jobId: string;
  readonly jobTitle: string;
  readonly companyName: string;
  readonly companyId: string;
  readonly size?: 'sm' | 'md' | 'lg';
  readonly className?: string;
  readonly label?: string;
  readonly hasAlreadyApplied?: boolean;
}

export function JobApplyButton({
  jobId,
  jobTitle,
  companyName,
  companyId: _companyId,
  size = 'lg',
  className = '',
  label = 'Apply Now',
  hasAlreadyApplied = false,
}: JobApplyButtonProps) {
  const tApply = useTranslations('JobsApply');
  const { currentUserRole, isAuthenticated, openAuthModal, addToast } = useApp();
  const [hasApplied, setHasApplied] = useState(hasAlreadyApplied);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [sponsorshipInfo, setSponsorshipInfo] = useState<{
    loaded: boolean;
    isSponsored: boolean;
    institution: string | null;
  }>({ loaded: false, isSponsored: false, institution: null });

  useEffect(() => {
    if (!isAuthenticated || currentUserRole !== 'jobseeker') {
      setSponsorshipInfo({ loaded: false, isSponsored: false, institution: null });
      return;
    }

    let active = true;
    fetch('/api/bff/profiles/seeker/me', {
      credentials: 'include',
      cache: 'no-store',
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!active || !data) return;
        setSponsorshipInfo({
          loaded: true,
          isSponsored: Boolean(data.isSponsored),
          institution:
            typeof data.sponsoredByInstitution === 'string' && data.sponsoredByInstitution.trim()
              ? data.sponsoredByInstitution
              : typeof data.enrolledViaInstitution === 'string' && data.enrolledViaInstitution.trim()
                ? data.enrolledViaInstitution
                : null,
        });
      })
      .catch(() => {
        if (!active) return;
        setSponsorshipInfo((prev) => ({ ...prev, loaded: true }));
      });

    return () => {
      active = false;
    };
  }, [isAuthenticated, currentUserRole]);

  const handleApply = async () => {
    if (!isAuthenticated) {
      openAuthModal('jobseeker');
      addToast({
        type: 'info',
        title: 'Sign In Required',
        message: 'Please sign in with your mobile number to apply directly.',
      });
      return;
    }

    if (currentUserRole !== 'jobseeker') {
      addToast({
        type: 'warning',
        title: 'Candidate Role Required',
        message: `You are currently logged in as an ${currentUserRole}. Please sign in as a Job Seeker to apply.`,
      });
      return;
    }

    setIsSubmitting(true);

    try {
      const res = await fetch(`/api/bff/jobs/${encodeURIComponent(jobId)}/apply`, {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
        },
      });

      if (res.ok) {
        setHasApplied(true);
        addToast({
          type: 'success',
          title: 'Application Submitted Successfully!',
          message: `Your verified profile for "${jobTitle}" has been sent to ${companyName}. Your contact details remain protected and confidential.`,
        });
      } else {
        const errData = await res.json().catch(() => ({}));
        const errMsg = errData.message || errData.error || 'Failed to submit application';
        if (typeof errMsg === 'string' && errMsg.toLowerCase().includes('already applied')) {
          setHasApplied(true);
          addToast({
            type: 'info',
            title: 'Already Applied',
            message: `You have already applied to "${jobTitle}". Your profile is in the employer pipeline with protected contact details.`,
          });
        } else {
          addToast({
            type: 'error',
            title: 'Application Failed',
            message: String(errMsg),
          });
        }
      }
    } catch {
      addToast({
        type: 'error',
        title: 'Application Submission Failed',
        message: 'Could not connect to the network. Please check your internet connection and try again.',
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  if (hasApplied) {
    return (
      <div
        role="status"
        className={`inline-flex min-h-12 items-center justify-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm font-semibold text-emerald-800 ${className}`}
      >
        <CheckCircle2 aria-hidden="true" className="h-4 w-4 shrink-0 text-emerald-600" />
        <span>Application Submitted</span>
      </div>
    );
  }

  return (
    <div className="space-y-1.5">
      <Button
        type="button"
        variant="primary"
        size={size}
        disabled={isSubmitting}
        aria-busy={isSubmitting}
        onClick={handleApply}
        className={`inline-flex min-h-12 items-center justify-center gap-2 font-semibold shadow-sm motion-safe:transition-all ${className}`}
      >
        {isSubmitting ? (
          <>
            <Loader2 aria-hidden="true" className="h-4 w-4 shrink-0 motion-safe:animate-spin" />
            <span>Submitting...</span>
          </>
        ) : (
          <>
            <Send aria-hidden="true" className="h-4 w-4 shrink-0" />
            <span>{label}</span>
          </>
        )}
      </Button>
      {sponsorshipInfo.loaded && (
        <p
          data-testid="apply-cost-summary"
          className={`flex items-center justify-center gap-1.5 text-xs font-medium ${
            sponsorshipInfo.isSponsored ? 'text-emerald-700' : 'text-gray-600'
          }`}
        >
          {sponsorshipInfo.isSponsored ? (
            <>
              <ShieldCheck aria-hidden="true" className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
              <span>
                {tApply('costSponsored', {
                  institution: sponsorshipInfo.institution || tApply('yourInstitution'),
                })}
              </span>
            </>
          ) : (
            <span>{tApply('costStandard')}</span>
          )}
        </p>
      )}
    </div>
  );
}
