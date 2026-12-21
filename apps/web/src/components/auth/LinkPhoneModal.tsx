'use client';

import React, { useState, useRef, useEffect } from 'react';
import { useAppContext } from '@/context/AppContext';
import { IndianPhoneSchema, OTP_TURNSTILE_ACTIONS } from '@indian-job-portal/validation';
import { Turnstile } from '@marsidev/react-turnstile';
import { useTranslations } from 'next-intl';
import { buildVerifyPayload, getOtpVerifyError } from '@/lib/otp-verify';
import { AlertCircle, ArrowLeft, Loader2, ShieldAlert, Smartphone } from 'lucide-react';

export function LinkPhoneModal() {
  const { user } = useAppContext();
  return user?.requiresPhoneLink ? <PhoneLinkForm key={user.id} /> : null;
}

function PhoneLinkForm() {
  const { refreshSession, addToast } = useAppContext();
  const t = useTranslations('Auth');
  const siteKey = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY;
  const [step, setStep] = useState<'phone' | 'otp'>('phone');
  const [phoneInput, setPhoneInput] = useState<string>('');
  const [normalizedPhone, setNormalizedPhone] = useState<string>('');
  const [otpDigits, setOtpDigits] = useState<string[]>(['', '', '', '', '', '']);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [resendCooldown, setResendCooldown] = useState<number>(0);
  const [turnstileToken, setTurnstileToken] = useState('');
  const [turnstileGeneration, setTurnstileGeneration] = useState(0);

  const phoneInputRef = useRef<HTMLInputElement>(null);
  const otpRefs = useRef<Array<HTMLInputElement | null>>([]);

  // Auto-focus when modal displays
  useEffect(() => {
    const timer = setTimeout(() => {
      if (step === 'phone') phoneInputRef.current?.focus();
      else otpRefs.current[0]?.focus();
    }, 50);
    return () => clearTimeout(timer);
  }, [step]);

  // Resend cooldown timer
  useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = setInterval(() => {
      setResendCooldown((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => clearInterval(timer);
  }, [resendCooldown]);

  const resetTurnstile = () => {
    setTurnstileToken('');
    setTurnstileGeneration((generation) => generation + 1);
  };

  const handleSendOtp = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (isSubmitting || (step === 'otp' && resendCooldown > 0)) return;
    setErrorMessage(null);

    const parsedPhone = IndianPhoneSchema.safeParse(phoneInput);
    if (!parsedPhone.success) {
      setErrorMessage(parsedPhone.error.issues[0]?.message ?? 'Enter a valid 10-digit mobile number.');
      return;
    }
    if (!siteKey || !turnstileToken) {
      setErrorMessage(t(siteKey ? 'securityVerificationRequired' : 'securityVerificationUnavailable'));
      return;
    }

    try {
      setIsSubmitting(true);
      const res = await fetch('/api/auth/link-phone/send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          phone: parsedPhone.data,
          turnstileToken,
        }),
      });

      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErrorMessage(body?.code === 'OTP_CHALLENGE_FAILED'
          ? t('securityVerificationRequired')
          : body?.message || 'Unable to send OTP. Please check the number and try again.');
        return;
      }

      setNormalizedPhone(parsedPhone.data);
      setStep('otp');
      setResendCooldown(typeof body?.cooldownSeconds === 'number' ? body.cooldownSeconds : 60);
    } catch {
      setErrorMessage('Network error while requesting verification code.');
    } finally {
      resetTurnstile();
      setIsSubmitting(false);
    }
  };

  const challenge = siteKey ? (
    <Turnstile
      key={turnstileGeneration}
      id="jc-link-phone-turnstile"
      siteKey={siteKey}
      onSuccess={setTurnstileToken}
      onError={() => setTurnstileToken('')}
      onExpire={resetTurnstile}
      onTimeout={resetTurnstile}
      options={{ action: OTP_TURNSTILE_ACTIONS.linkPhone, theme: 'light' }}
    />
  ) : (
    <p role="alert" className="text-sm text-red-800">{t('securityVerificationUnavailable')}</p>
  );

  const handleOtpDigitChange = (index: number, value: string) => {
    setErrorMessage(null);
    const cleaned = value.replace(/\D/g, '');

    if (cleaned.length > 1) {
      const sliced = cleaned.slice(0, 6).split('');
      const nextDigits = [...otpDigits];
      sliced.forEach((char, idx) => {
        if (index + idx < 6) nextDigits[index + idx] = char;
      });
      setOtpDigits(nextDigits);
      const focusIdx = Math.min(5, index + sliced.length);
      otpRefs.current[focusIdx]?.focus();
      return;
    }

    const nextDigits = [...otpDigits];
    nextDigits[index] = cleaned;
    setOtpDigits(nextDigits);

    if (cleaned && index < 5) {
      otpRefs.current[index + 1]?.focus();
    }
  };

  const handleOtpKeyDown = (index: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace') {
      if (!otpDigits[index] && index > 0) {
        const nextDigits = [...otpDigits];
        nextDigits[index - 1] = '';
        setOtpDigits(nextDigits);
        otpRefs.current[index - 1]?.focus();
      }
    } else if (e.key === 'ArrowLeft' && index > 0) {
      otpRefs.current[index - 1]?.focus();
    } else if (e.key === 'ArrowRight' && index < 5) {
      otpRefs.current[index + 1]?.focus();
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    const code = otpDigits.join('');
    if (code.length !== 6) {
      setErrorMessage('Please enter all 6 digits of the OTP code.');
      return;
    }

    try {
      setIsSubmitting(true);
      const res = await fetch('/api/auth/link-phone/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(buildVerifyPayload({ channel: 'linkPhone', phone: normalizedPhone, code })),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        const error = getOtpVerifyError(res.status, data);
        setErrorMessage(t(error.key, error.key === 'otpVerifyRateLimitRetry' ? { seconds: error.seconds } : undefined));
        return;
      }

      await refreshSession();
      addToast({
        type: 'success',
        title: 'Mobile number linked successfully',
        description: 'Your account is fully verified.',
      });
    } catch {
      setErrorMessage(t('otpVerifyFailed'));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-charcoal-dark/60 p-4 backdrop-blur-sm motion-safe:transition-opacity duration-200"
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="jc-link-phone-title"
      aria-describedby="jc-link-phone-desc"
    >
      <div className="relative max-h-[92vh] w-full max-w-md overflow-y-auto rounded-2xl border border-gray-200 bg-white p-6 shadow-2xl sm:p-8">
        <div className="flex items-start gap-3.5">
          <div
            aria-hidden="true"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-amber-200 bg-amber-50 text-amber-700"
          >
            <Smartphone className="h-5 w-5" />
          </div>
          <div className="min-w-0 flex-1">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-800">
              <ShieldAlert className="h-3.5 w-3.5" aria-hidden="true" />
              Mandatory Step
            </span>
            <h2
              id="jc-link-phone-title"
              className="mt-2.5 text-xl font-semibold tracking-tight text-charcoal-dark"
            >
              {step === 'phone' ? 'Link your Mobile Number' : 'Enter Verification Code'}
            </h2>
            <p
              id="jc-link-phone-desc"
              className="mt-1 text-sm leading-relaxed text-gray-muted"
            >
              {step === 'phone'
                ? 'To protect all job seekers and employers on JobsClick, every account must have a verified Indian mobile number before accessing workspace features.'
                : `Enter the 6-digit code sent to +91 ${normalizedPhone.slice(0, 2)}•••••${normalizedPhone.slice(-3)}`}
            </p>
          </div>
        </div>

        {errorMessage && (
          <div
            role="alert"
            className="mt-4 flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-800"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" aria-hidden="true" />
            <span>{errorMessage}</span>
          </div>
        )}

        {step === 'phone' ? (
          <form onSubmit={handleSendOtp} className="mt-5 space-y-4" noValidate>
            <div>
              <label
                htmlFor="jc-link-phone-input"
                className="block text-sm font-medium text-charcoal-dark"
              >
                Mobile Number
              </label>
              <div className="mt-1.5 flex min-h-12 rounded-xl border border-gray-300 bg-white transition-colors focus-within:border-brand-orange focus-within:ring-2 focus-within:ring-brand-orange/20">
                <span className="inline-flex select-none items-center rounded-l-xl border-r border-gray-200 bg-gray-surface px-3.5 text-sm font-semibold text-gray-text">
                  +91
                </span>
                <input
                  ref={phoneInputRef}
                  id="jc-link-phone-input"
                  name="phone"
                  type="tel"
                  inputMode="numeric"
                  autoComplete="tel-national"
                  placeholder="Enter 10-digit mobile number"
                  maxLength={10}
                  value={phoneInput}
                  onChange={(e) => setPhoneInput(e.target.value.replace(/\D/g, ''))}
                  required
                  className="w-full rounded-r-xl border-0 bg-transparent px-3.5 py-2.5 text-base text-charcoal-dark placeholder:text-gray-400 focus:outline-none"
                />
              </div>
            </div>

            <div className="my-3 flex min-h-[72px] flex-col items-center justify-center rounded-xl border border-gray-light/80 bg-gray-surface/50 px-2 py-2">
              {challenge}
            </div>
            <button
              type="submit"
              disabled={isSubmitting || phoneInput.length !== 10 || !turnstileToken}
              className="flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-brand-orange px-4 py-3 text-sm font-semibold text-white shadow-xs transition-all duration-150 hover:bg-brand-orange-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-orange focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:bg-gray-200 disabled:text-gray-500"
            >
              {isSubmitting && <Loader2 className="h-4 w-4 motion-safe:animate-spin" aria-hidden="true" />}
              <span>{isSubmitting ? 'Sending verification code…' : 'Send Verification OTP'}</span>
            </button>
          </form>
        ) : (
          <form onSubmit={handleVerifyOtp} className="mt-5 space-y-5" noValidate>
            <div>
              <label
                htmlFor="jc-link-otp-digit-0"
                className="block text-sm font-medium text-charcoal-dark"
              >
                6-Digit Verification Code
              </label>
              <div className="mt-2 grid grid-cols-6 gap-2 sm:gap-3">
                {otpDigits.map((digit, idx) => (
                  <input
                    key={idx}
                    ref={(el) => {
                      otpRefs.current[idx] = el;
                    }}
                    id={`jc-link-otp-digit-${idx}`}
                    type="text"
                    inputMode="numeric"
                    autoComplete={idx === 0 ? 'one-time-code' : 'off'}
                    aria-label={`Digit ${idx + 1} of 6`}
                    maxLength={6}
                    value={digit}
                    onChange={(e) => handleOtpDigitChange(idx, e.target.value)}
                    onKeyDown={(e) => handleOtpKeyDown(idx, e)}
                    className="h-12 w-full rounded-xl border border-gray-300 bg-gray-surface text-center text-lg font-bold text-charcoal-dark transition-all duration-150 focus:border-brand-orange focus:bg-white focus:outline-none focus:ring-2 focus:ring-brand-orange/20"
                  />
                ))}
              </div>
            </div>

            <div className="my-2 flex min-h-[72px] flex-col items-center justify-center rounded-xl border border-gray-light/80 bg-gray-surface/50 px-2 py-2">
              {challenge}
            </div>
            <div className="flex items-center justify-between text-xs font-medium">
              <button
                type="button"
                onClick={() => {
                  resetTurnstile();
                  setStep('phone');
                  setErrorMessage(null);
                }}
                className="inline-flex min-h-11 items-center gap-1.5 rounded-lg px-1.5 text-gray-text transition-colors hover:text-charcoal-dark focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-orange"
              >
                <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Change mobile number</span>
              </button>

              <button
                type="button"
                disabled={resendCooldown > 0 || isSubmitting || !turnstileToken}
                onClick={() => void handleSendOtp()}
                className="inline-flex min-h-11 items-center rounded-lg px-1.5 font-semibold text-brand-orange transition-colors hover:text-brand-orange-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-orange disabled:cursor-not-allowed disabled:text-gray-400"
              >
                {resendCooldown > 0 ? `Resend code in ${resendCooldown}s` : 'Resend code'}
              </button>
            </div>

            <button
              type="submit"
              disabled={isSubmitting || otpDigits.join('').length !== 6}
              className="flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-brand-orange px-4 py-3 text-sm font-semibold text-white shadow-xs transition-all duration-150 hover:bg-brand-orange-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-orange focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:bg-gray-200 disabled:text-gray-500"
            >
              {isSubmitting && <Loader2 className="h-4 w-4 motion-safe:animate-spin" aria-hidden="true" />}
              <span>{isSubmitting ? 'Verifying…' : 'Verify & Link Mobile'}</span>
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
