'use client';

import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import * as Sentry from '@sentry/nextjs';
import { useTranslations } from 'next-intl';
import {
  ShieldCheck,
  Award,
  Users,
  CheckCircle2,
  AlertCircle,
  ArrowRight,
  Calculator,
  Loader2,
  Receipt,
} from 'lucide-react';
import {
  SPONSORSHIP_TIERS,
  type SponsorshipTier,
  isValidGstin,
} from '@indian-job-portal/validation';
import { useRazorpayCheckout } from '../../wallet/useRazorpayCheckout';
import { INDIAN_GST_STATES } from '../../wallet/RechargeModal';

export interface SponsorshipCardProps {
  readonly institutionId: string;
  readonly institutionName: string;
  readonly enrolledStudentsCount: number;
  readonly isSponsorshipActive?: boolean;
  readonly sponsorshipTier?: SponsorshipTier | null;
  readonly sponsorshipExpiresAt?: string | null;
  readonly totalSponsoredStudents?: number;
  readonly onActivateSuccess?: (data: {
    tier: string;
    totalStudents: number;
    expiresAt: string;
  }) => void;
}

export interface ActiveGrantDetails {
  tier: SponsorshipTier;
  cap: number | null;
  seatsUsed: number;
  expiresAt: string | null;
}

export function SponsorshipCard({
  institutionId,
  institutionName,
  enrolledStudentsCount,
  isSponsorshipActive = false,
  sponsorshipTier = null,
  sponsorshipExpiresAt = null,
  totalSponsoredStudents,
  onActivateSuccess,
}: SponsorshipCardProps) {
  const t = useTranslations('sponsorship');
  const tp = useTranslations('institutionPolish');
  const mountedRef = useRef(true);

  const [studentCount, setStudentCount] = useState<number>(
    enrolledStudentsCount > 0 ? enrolledStudentsCount : 250
  );
  const [billingStateCode, setBillingStateCode] = useState<string>('27'); // Default Maharashtra
  const [billingGstin, setBillingGstin] = useState<string>('');
  const [termsAccepted, setTermsAccepted] = useState<boolean>(false);
  const [formValidationMsg, setFormValidationMsg] = useState<string | null>(null);

  // Active grant state (populated from props or server status query)
  const [activeGrant, setActiveGrant] = useState<ActiveGrantDetails | null>(
    isSponsorshipActive && sponsorshipTier
      ? {
          tier: sponsorshipTier,
          cap: null,
          seatsUsed: totalSponsoredStudents ?? enrolledStudentsCount,
          expiresAt: sponsorshipExpiresAt,
        }
      : null
  );

  const { state: checkoutState, error: checkoutError, startCheckout } =
    useRazorpayCheckout();

  // Fetch current server grant status on mount
  const fetchGrantStatus = useCallback(async (signal?: AbortSignal) => {
    try {
      const res = await fetch(
        `/api/institution/sponsorship/status?institutionId=${encodeURIComponent(institutionId)}`,
        {
          headers: { Accept: 'application/json' },
          cache: 'no-store',
          signal,
        }
      );
      if (res.ok && mountedRef.current) {
        const data = await res.json();
        if (mountedRef.current && data?.status === 'active' && data?.tier) {
          setActiveGrant({
            tier: data.tier,
            cap: data.cap,
            seatsUsed: data.seatsUsed ?? 0,
            expiresAt: data.expiresAt,
          });
        }
      }
    } catch {
      // Ignore initial status fetch failure or abort
    }
  }, [institutionId]);

  useEffect(() => {
    mountedRef.current = true;
    const controller = new AbortController();
    void fetchGrantStatus(controller.signal);
    return () => {
      mountedRef.current = false;
      controller.abort();
    };
  }, [fetchGrantStatus]);

  // Dynamic Tier & Fee Calculation (WAL-05, Section 10.1)
  const calculation = useMemo(() => {
    const count = Math.max(1, studentCount);
    let tier: SponsorshipTier = 'Small';
    let maxCap: number | string = SPONSORSHIP_TIERS.Small.maxStudents;
    let rate: number = SPONSORSHIP_TIERS.Small.ratePerStudentInr;

    if (count <= SPONSORSHIP_TIERS.Small.maxStudents) {
      tier = 'Small';
      maxCap = SPONSORSHIP_TIERS.Small.maxStudents;
      rate = SPONSORSHIP_TIERS.Small.ratePerStudentInr;
    } else if (count <= SPONSORSHIP_TIERS.Medium.maxStudents) {
      tier = 'Medium';
      maxCap = SPONSORSHIP_TIERS.Medium.maxStudents;
      rate = SPONSORSHIP_TIERS.Medium.ratePerStudentInr;
    } else {
      tier = 'Large';
      maxCap = '10,000+';
      rate = SPONSORSHIP_TIERS.Large.ratePerStudentInr;
    }

    const baseFee = count * rate;
    const gstRate = 0.18;
    const gstAmount = Math.round(baseFee * gstRate);
    const totalFee = baseFee + gstAmount;

    return {
      tier,
      maxCap,
      rate,
      baseFee,
      gstRate,
      gstAmount,
      totalFee,
    };
  }, [studentCount]);

  const handleActivate = async () => {
    setFormValidationMsg(null);

    if (activeGrant) {
      setFormValidationMsg(t('cannotPurchaseActive'));
      return;
    }

    if (!termsAccepted) {
      setFormValidationMsg(t('termsRequired'));
      return;
    }

    if (billingGstin.trim() && !isValidGstin(billingGstin.trim())) {
      setFormValidationMsg(t('invalidGstin'));
      return;
    }

    try {
      await startCheckout({
        createOrderUrl: '/api/institution/sponsorship/create-order',
        createOrderPayload: {
          institutionId,
          termsVersion: 'v1.0',
          billingStateCode,
          declaredStudentCount: studentCount,
          billingGstin: billingGstin.trim() || undefined,
        },
        verifyUrl: '/api/wallet/verify',
        customPollStatus: async () => {
          const res = await fetch(
            `/api/institution/sponsorship/status?institutionId=${encodeURIComponent(institutionId)}`,
            { headers: { Accept: 'application/json' }, cache: 'no-store' }
          );
          if (res.ok) {
            const data = await res.json();
            if (data?.status === 'active' && data?.tier) {
              const updatedGrant: ActiveGrantDetails = {
                tier: data.tier,
                cap: data.cap,
                seatsUsed: data.seatsUsed ?? 0,
                expiresAt: data.expiresAt,
              };
              if (mountedRef.current) setActiveGrant(updatedGrant);
              onActivateSuccess?.({
                tier: updatedGrant.tier,
                totalStudents: updatedGrant.cap ?? studentCount,
                expiresAt: updatedGrant.expiresAt || new Date().toISOString(),
              });
              return true;
            }
          }
          return false;
        },
        onSuccess: () => {
          void fetchGrantStatus();
        },
      });
    } catch (err) {
      Sentry.captureException(err);
      setFormValidationMsg(t('failedOrder'));
    }
  };

  const formattedExpiry = activeGrant?.expiresAt
    ? new Date(activeGrant.expiresAt).toLocaleDateString('en-IN', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      })
    : null;

  const isCheckoutBusy =
    checkoutState === 'creating' ||
    checkoutState === 'checkout' ||
    checkoutState === 'verifying' ||
    checkoutState === 'crediting';

  return (
    <section className="space-y-6 overflow-hidden rounded-2xl border border-surface-border bg-white shadow-card">
      {/* Header Banner */}
      <div className="border-b border-orange-100 bg-gradient-to-r from-orange-50 via-amber-50 to-orange-100/50 p-5 sm:p-6">
        <div className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-center">
          <div className="flex items-center gap-3">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-orange-600 text-white shadow-xs">
              <Award className="h-6 w-6" aria-hidden="true" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-charcoal-dark">{t('title')}</h2>
              <p className="mt-0.5 text-xs text-gray-text">
                <span className="font-semibold text-charcoal-dark">{institutionName}</span> ·{' '}
                {t('subtitle')}
              </p>
            </div>
          </div>

        </div>

        {/* Active Status Ribbon */}
        {activeGrant ? (
          <div className="mt-5 flex flex-col justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-emerald-900 sm:flex-row sm:items-center">
            <div className="flex items-start gap-3">
              <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" aria-hidden="true" />
              <div>
                <p className="text-xs font-bold">
                  {t('activeBannerTitle')} ({activeGrant.tier} Tier)
                </p>
                <p className="mt-0.5 text-[11px] text-emerald-800">
                  {activeGrant.cap
                    ? t('activeCapUsed', {
                        used: activeGrant.seatsUsed,
                        cap: activeGrant.cap,
                      })
                    : t('activeBannerDesc', { count: activeGrant.seatsUsed })}
                  {formattedExpiry && (
                    <span className="ml-1 font-semibold">
                      • {t('expiresOn')}: {formattedExpiry}
                    </span>
                  )}
                </p>
              </div>
            </div>
            <span className="self-start rounded-lg border border-emerald-300 bg-emerald-100 px-3 py-1.5 text-xs font-semibold text-emerald-800 sm:self-auto">
              {t('alreadyActive', { date: formattedExpiry || '' })}
            </span>
          </div>
        ) : (
          <div className="mt-5 flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-amber-900">
            <Users className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" aria-hidden="true" />
            <div>
              <p className="text-xs font-bold">{t('inactiveBannerTitle')}</p>
              <p className="mt-0.5 text-[11px] text-amber-800">{t('inactiveBannerDesc')}</p>
            </div>
          </div>
        )}

        {/* Success Banner */}
        {checkoutState === 'success' && (
          <div
            role="status"
            aria-live="polite"
            className="mt-3 flex items-center gap-2 rounded-xl border border-teal-200 bg-teal-50 p-3 text-xs font-medium text-teal-800"
          >
            <CheckCircle2 className="h-4 w-4 shrink-0 text-teal-600" aria-hidden="true" />
            <span>{t('grantActiveSuccess')}</span>
          </div>
        )}

        {/* Error Banner */}
        {(checkoutError || formValidationMsg) && (
          <div
            role="alert"
            aria-live="polite"
            className="mt-3 flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-xs font-medium text-red-800"
          >
            <AlertCircle className="h-4 w-4 shrink-0 text-red-600" aria-hidden="true" />
            <span>
              {formValidationMsg ||
                (checkoutError === 'SPONSORSHIP_ALREADY_ACTIVE'
                  ? t('alreadyActive', { date: formattedExpiry || '' })
                  : checkoutError)}
            </span>
          </div>
        )}
      </div>

      <div className="space-y-6 p-5 pt-0 sm:p-6 sm:pt-0">
        {/* Tier Cards Comparison */}
        <div>
          <h3 className="mb-3 text-xs font-bold uppercase tracking-wider text-gray-muted">
            {t('tierSelectionTitle')}
          </h3>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            {/* Small Tier */}
            <div
              className={`rounded-xl border p-4 motion-safe:transition-colors ${
                calculation.tier === 'Small'
                  ? 'border-orange-500 bg-orange-50/30 shadow-xs ring-2 ring-orange-500/20'
                  : 'border-surface-border bg-white hover:border-gray-300'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-charcoal-dark">{t('tierSmallTitle')}</span>
                {calculation.tier === 'Small' && (
                  <span className="rounded-full bg-orange-600 px-2 py-0.5 text-[10px] font-bold text-white">
                    {tp('selectedBadge')}
                  </span>
                )}
              </div>
              <p className="mt-1 text-xs text-gray-muted">{t('tierSmallRange')}</p>
              <p className="mt-1 text-xs font-medium text-orange-700">
                {t('coversUpTo', { count: SPONSORSHIP_TIERS.Small.maxStudents })}
              </p>
              <p className="mt-2 text-lg font-extrabold tabular-nums text-charcoal-dark">
                ₹{SPONSORSHIP_TIERS.Small.ratePerStudentInr}
                <span className="text-xs font-normal text-gray-muted"> {tp('perStudentYear')}</span>
              </p>
            </div>

            {/* Medium Tier */}
            <div
              className={`rounded-xl border p-4 motion-safe:transition-colors ${
                calculation.tier === 'Medium'
                  ? 'border-orange-500 bg-orange-50/30 shadow-xs ring-2 ring-orange-500/20'
                  : 'border-surface-border bg-white hover:border-gray-300'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-charcoal-dark">{t('tierMediumTitle')}</span>
                {calculation.tier === 'Medium' && (
                  <span className="rounded-full bg-orange-600 px-2 py-0.5 text-[10px] font-bold text-white">
                    {tp('selectedBadge')}
                  </span>
                )}
              </div>
              <p className="mt-1 text-xs text-gray-muted">{t('tierMediumRange')}</p>
              <p className="mt-1 text-xs font-medium text-orange-700">
                {t('coversUpTo', { count: SPONSORSHIP_TIERS.Medium.maxStudents })}
              </p>
              <p className="mt-2 text-lg font-extrabold tabular-nums text-charcoal-dark">
                ₹{SPONSORSHIP_TIERS.Medium.ratePerStudentInr}
                <span className="text-xs font-normal text-gray-muted"> {tp('perStudentYear')}</span>
              </p>
            </div>

            {/* Large Tier */}
            <div
              className={`rounded-xl border p-4 motion-safe:transition-colors ${
                calculation.tier === 'Large'
                  ? 'border-orange-500 bg-orange-50/30 shadow-xs ring-2 ring-orange-500/20'
                  : 'border-surface-border bg-white hover:border-gray-300'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-charcoal-dark">{t('tierLargeTitle')}</span>
                {calculation.tier === 'Large' && (
                  <span className="rounded-full bg-orange-600 px-2 py-0.5 text-[10px] font-bold text-white">
                    {tp('selectedBadge')}
                  </span>
                )}
              </div>
              <p className="mt-1 text-xs text-gray-muted">{t('tierLargeRange')}</p>
              <p className="mt-1 text-xs font-medium text-orange-700">
                {t('coversUpTo', { count: `${SPONSORSHIP_TIERS.Large.minStudents}+` })}
              </p>
              <p className="mt-2 text-lg font-extrabold tabular-nums text-charcoal-dark">
                ₹{SPONSORSHIP_TIERS.Large.ratePerStudentInr}
                <span className="text-xs font-normal text-gray-muted"> {tp('perStudentYear')}</span>
              </p>
            </div>
          </div>
        </div>

        {/* Interactive Cost Calculator */}
        <div className="space-y-4 rounded-2xl border border-surface-border bg-gray-surface p-4 sm:p-5">
          <div className="flex items-center gap-2">
            <Calculator className="h-4 w-4 text-orange-600" aria-hidden="true" />
            <h3 className="text-xs font-bold text-charcoal-dark">{t('calculatorHeading')}</h3>
          </div>

          <div className="grid grid-cols-1 items-start gap-5 md:grid-cols-2 md:gap-6">
            {/* Student Count & Billing State Input */}
            <div className="space-y-4">
              <div>
                <label
                  htmlFor="studentCountInput"
                  className="block text-xs font-semibold text-gray-text"
                >
                  {t('studentCountLabel')}
                </label>
                <div className="relative mt-1 rounded-xl shadow-xs">
                  <input
                    id="studentCountInput"
                    type="number"
                    min="1"
                    max="100000"
                    step="50"
                    disabled={!!activeGrant || isCheckoutBusy}
                    value={studentCount}
                    onChange={(e) =>
                      setStudentCount(Math.max(1, parseInt(e.target.value, 10) || 1))
                    }
                    className="min-h-11 w-full rounded-xl border border-gray-300 bg-white px-3.5 py-2.5 text-sm font-bold tabular-nums text-charcoal-dark focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500 disabled:opacity-50"
                  />
                </div>
                <p className="mt-1 text-[11px] text-gray-muted">{t('studentCountHelper')}</p>

                <div className="mt-3 grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
                  {[500, 1500, 3000, 12000].map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      aria-pressed={studentCount === preset}
                      disabled={!!activeGrant || isCheckoutBusy}
                      onClick={() => setStudentCount(preset)}
                      className={`min-h-11 rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold motion-safe:transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-charcoal disabled:opacity-50 ${
                        studentCount === preset
                          ? 'border-orange-500 bg-orange-50 text-orange-800'
                          : 'border-surface-border bg-white text-gray-text hover:bg-gray-soft'
                      }`}
                    >
                      {tp('studentsPreset', { count: preset.toLocaleString('en-IN') })}
                    </button>
                  ))}
                </div>
              </div>

              {/* Institution Billing State & GSTIN */}
              {!activeGrant && (
                <div className="space-y-3 rounded-xl border border-surface-border bg-white p-4">
                  <div className="flex items-center gap-2 text-xs font-bold text-charcoal-dark">
                    <Receipt className="h-4 w-4 text-orange-600" aria-hidden="true" />
                    <span>{t('billingState')}</span>
                  </div>
                  <div>
                    <label htmlFor="sponsorship-billing-state" className="mb-1 block text-[11px] font-semibold text-gray-muted">
                      {tp('billingStateLabel')}
                    </label>
                    <select
                      id="sponsorship-billing-state"
                      value={billingStateCode}
                      disabled={isCheckoutBusy}
                      onChange={(e) => setBillingStateCode(e.target.value)}
                      className="min-h-11 w-full rounded-lg border border-gray-300 bg-gray-surface px-3 py-2 text-xs text-charcoal-dark focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500"
                    >
                      {INDIAN_GST_STATES.map((s) => (
                        <option key={s.code} value={s.code}>
                          {s.code} - {s.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label htmlFor="sponsorship-gstin" className="mb-1 block text-[11px] font-semibold text-gray-muted">
                      {tp('gstinLabel')}
                    </label>
                    <input
                      id="sponsorship-gstin"
                      type="text"
                      value={billingGstin}
                      disabled={isCheckoutBusy}
                      onChange={(e) => setBillingGstin(e.target.value.toUpperCase().trim())}
                      placeholder={t('gstinOptional')}
                      maxLength={15}
                      className="min-h-11 w-full rounded-lg border border-gray-300 bg-white px-3 py-2 font-mono text-xs uppercase text-charcoal-dark focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500"
                    />
                  </div>
                </div>
              )}
            </div>

            {/* Breakdown Quote Box */}
            <div className="space-y-2.5 rounded-xl border border-surface-border bg-white p-4 shadow-xs">
              <div className="flex items-center justify-between text-xs">
                <span className="text-gray-muted">{t('calculatedTier')}</span>
                <span className="rounded bg-orange-50 px-2 py-0.5 text-[11px] font-bold text-orange-700">
                  {calculation.tier} Tier
                </span>
              </div>
              <div className="flex items-center justify-between text-xs">
                <span className="text-gray-muted">{t('ratePerStudent')}</span>
                <span className="font-mono font-semibold tabular-nums text-charcoal-dark">
                  ₹{calculation.rate} / student
                </span>
              </div>
              <div className="flex items-center justify-between text-xs">
                <span className="text-gray-muted">{t('baseFee')}</span>
                <span className="font-mono font-semibold tabular-nums text-charcoal-dark">
                  ₹{calculation.baseFee.toLocaleString('en-IN')}
                </span>
              </div>
              <div className="flex items-center justify-between text-xs">
                <span className="text-gray-muted">{t('gstAmount')}</span>
                <span className="font-mono font-semibold tabular-nums text-charcoal-dark">
                  ₹{calculation.gstAmount.toLocaleString('en-IN')}
                </span>
              </div>
              <div className="flex items-center justify-between border-t border-gray-100 pt-2.5">
                <span className="text-xs font-bold text-charcoal-dark">{t('totalAnnualFee')}</span>
                <span className="font-mono text-base font-extrabold tabular-nums text-orange-700">
                  ₹{calculation.totalFee.toLocaleString('en-IN')}
                </span>
              </div>
            </div>
          </div>

          {/* Action CTA & Terms */}
          <div className="space-y-3 pt-2">
            {!activeGrant && (
              <label className="flex cursor-pointer items-start gap-2.5">
                <input
                  type="checkbox"
                  checked={termsAccepted}
                  disabled={isCheckoutBusy}
                  onChange={(e) => setTermsAccepted(e.target.checked)}
                  className="mt-0.5 h-4 w-4 shrink-0 rounded border-gray-300 text-orange-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500"
                />
                <span className="text-xs leading-relaxed text-gray-text">{t('termsCheckbox')}</span>
              </label>
            )}

            <div className="flex flex-col items-stretch justify-between gap-4 sm:flex-row sm:items-center">
              <div className="space-y-1 text-[11px] text-gray-muted">
                <div className="flex items-center gap-1.5 text-gray-text">
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-600" aria-hidden="true" />
                  <span>{t('unlimitedApplicationsBenefit')}</span>
                </div>
                <div className="flex items-center gap-1.5 text-gray-text">
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-600" aria-hidden="true" />
                  <span>{t('noWalletDeduction')}</span>
                </div>
              </div>

              <button
                type="button"
                onClick={handleActivate}
                disabled={!!activeGrant || isCheckoutBusy || !termsAccepted}
                className="inline-flex min-h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-orange-600 to-amber-600 px-6 py-3 text-xs font-bold text-white shadow-xs motion-safe:transition-colors hover:from-orange-700 hover:to-amber-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-charcoal disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto"
              >
                {checkoutState === 'creating' ? (
                  <>
                    <Loader2 className="h-4 w-4 motion-safe:animate-spin" aria-hidden="true" />
                    <span>{t('activating')}</span>
                  </>
                ) : checkoutState === 'verifying' ? (
                  <>
                    <Loader2 className="h-4 w-4 motion-safe:animate-spin" aria-hidden="true" />
                    <span>{t('verifyingSponsorship')}</span>
                  </>
                ) : checkoutState === 'crediting' ? (
                  <>
                    <Loader2 className="h-4 w-4 motion-safe:animate-spin" aria-hidden="true" />
                    <span>{t('pollingStatus')}</span>
                  </>
                ) : activeGrant ? (
                  <span>{t('alreadyActive', { date: formattedExpiry || '' })}</span>
                ) : (
                  <>
                    <span>{t('btnActivate')}</span>
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
