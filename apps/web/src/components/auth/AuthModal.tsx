'use client';

import React, { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAppContext } from '@/context/AppContext';
import { IndianPhoneSchema, OTP_TURNSTILE_ACTIONS, SelfSignupRoleSchema, SendEmailOtpSchema } from '@indian-job-portal/validation';
import { isStrictEnv, isTestEnv } from '@/lib/client-env';
import { getSupabaseBrowserClient } from '@/lib/supabaseClient';
import { buildPhoneOtpVerificationPayload, getOtpVerificationErrorMessage } from '@/lib/otp-verification';
import { Turnstile } from '@marsidev/react-turnstile';
import {
  AlertCircle,
  ArrowLeft,
  Building2,
  Loader2,
  Mail,
  ShieldCheck,
  Smartphone,
  User,
  X,
} from 'lucide-react';

const DPDP_CONSENT_VERSION = 'v1.2-2026-10';

export function AuthModal() {
  const router = useRouter();
  const {
    isAuthModalOpen,
    closeAuthModal,
    authModalDefaultRole,
    refreshSession,
    addToast,
  } = useAppContext();

  const [selectedRole, setSelectedRole] = useState<'job_seeker' | 'employer'>(
    authModalDefaultRole
  );
  const [authChannel, setAuthChannel] = useState<'phone' | 'email'>('phone');
  const [step, setStep] = useState<'phone' | 'otp'>('phone');

  // Never prefill live phone numbers or Udyam numbers (Fixes P1 live phone spam)
  const [phoneInput, setPhoneInput] = useState<string>('');
  const [normalizedPhone, setNormalizedPhone] = useState<string>('');
  const [emailInput, setEmailInput] = useState<string>('');
  const [otpDigits, setOtpDigits] = useState<string[]>(['', '', '', '', '', '']);
  const [consentAccepted, setConsentAccepted] = useState<boolean>(false);
  const [turnstileToken, setTurnstileToken] = useState<string>('');
  const [turnstileGeneration, setTurnstileGeneration] = useState<number>(0);

  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [resendCooldown, setResendCooldown] = useState<number>(0);

  const modalRef = useRef<HTMLDivElement>(null);
  const phoneInputRef = useRef<HTMLInputElement>(null);
  const otpRefs = useRef<Array<HTMLInputElement | null>>([]);

  // Sync default role when modal opens
  useEffect(() => {
    if (isAuthModalOpen) {
      setSelectedRole(authModalDefaultRole);
      setStep('phone');
      setErrorMessage(null);
      setTurnstileToken('');
      setTurnstileGeneration((generation) => generation + 1);
      setOtpDigits(['', '', '', '', '', '']);
      setTimeout(() => phoneInputRef.current?.focus(), 50);
    }
  }, [isAuthModalOpen, authModalDefaultRole]);

  // Countdown timer for OTP resend
  useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = setInterval(() => {
      setResendCooldown((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => clearInterval(timer);
  }, [resendCooldown]);

  // Accessibility: Escape key & Focus Trap (Figma / Adobe Spectrum standard)
  useEffect(() => {
    if (!isAuthModalOpen) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        closeAuthModal();
        return;
      }
      if (e.key === 'Tab' && modalRef.current) {
        const focusable = modalRef.current.querySelectorAll<HTMLElement>(
          'button:not([disabled]), [href], input:not([disabled]), [tabindex]:not([tabindex="-1"])'
        );
        if (focusable.length === 0) return;
        const first = focusable[0];
        const last = focusable[focusable.length - 1];

        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last?.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first?.focus();
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isAuthModalOpen, closeAuthModal]);

  if (!isAuthModalOpen) return null;

  const resetTurnstile = () => {
    // Forces a fresh single-use Turnstile token on error or OTP resend
    setTurnstileToken('');
    setTurnstileGeneration((g) => g + 1);
  };

  const handleRequestOtp = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setErrorMessage(null);

    const parsedPhone = IndianPhoneSchema.safeParse(phoneInput);
    if (!parsedPhone.success) {
      setErrorMessage(
        parsedPhone.error.issues[0]?.message ?? 'Enter a valid 10-digit mobile number.'
      );
      return;
    }

    if (!consentAccepted) {
      setErrorMessage('Please accept the Terms of Service & DPDP Privacy Notice to continue.');
      return;
    }

    if (isStrictEnv() && !process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY) {
      setErrorMessage('Security verification service is misconfigured (missing Turnstile site key).');
      return;
    }

    const effectiveTurnstile =
      turnstileToken ||
      (isTestEnv() ? 'test_turnstile_token' : '');

    if (!effectiveTurnstile) {
      setErrorMessage('Please complete the security verification check.');
      return;
    }

    const apiBaseUrl = process.env.NEXT_PUBLIC_API_URL;
    if (!apiBaseUrl) {
      setErrorMessage('Service configuration error: API URL is not configured.');
      return;
    }

    try {
      setIsSubmitting(true);
      const res = await fetch(`${apiBaseUrl}/auth/otp/send`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          phone: parsedPhone.data,
          turnstileToken: effectiveTurnstile,
          language: document.documentElement.lang === 'hi' ? 'hi' : 'en',
        }),
      });

      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        resetTurnstile();
        setErrorMessage(
          body?.message || 'Unable to send OTP right now. Please try again in a moment.'
        );
        return;
      }

      setNormalizedPhone(parsedPhone.data);
      setStep('otp');
      setResendCooldown(30);
      resetTurnstile();
      setTimeout(() => otpRefs.current[0]?.focus(), 50);
    } catch {
      resetTurnstile();
      setErrorMessage('Network error while contacting authentication server.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleRequestEmailOtp = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setErrorMessage(null);

    const parsedEmail = SendEmailOtpSchema.shape.email.safeParse(emailInput);
    if (!parsedEmail.success) {
      setErrorMessage('Please enter a valid email address.');
      return;
    }

    if (!consentAccepted) {
      setErrorMessage('Please accept the Terms of Service & DPDP Privacy Notice to continue.');
      return;
    }

    if (isStrictEnv() && !process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY) {
      setErrorMessage('Security verification service is misconfigured (missing Turnstile site key).');
      return;
    }

    const effectiveTurnstile =
      turnstileToken ||
      (isTestEnv() ? 'test_turnstile_token' : '');

    if (!effectiveTurnstile) {
      setErrorMessage('Please complete the security verification check.');
      return;
    }

    const apiBaseUrl = process.env.NEXT_PUBLIC_API_URL;
    if (!apiBaseUrl) {
      setErrorMessage('Service configuration error: API URL is not configured.');
      return;
    }

    try {
      setIsSubmitting(true);
      const res = await fetch(`${apiBaseUrl}/auth/email/send-otp`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: parsedEmail.data,
          role: selectedRole,
          turnstileToken: effectiveTurnstile,
          language: document.documentElement.lang === 'hi' ? 'hi' : 'en',
        }),
      });

      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        resetTurnstile();
        setErrorMessage(
          body?.message || 'Unable to send verification code to this email. Please try again later.'
        );
        return;
      }

      setStep('otp');
      setResendCooldown(60);
      resetTurnstile();
      setTimeout(() => otpRefs.current[0]?.focus(), 50);
    } catch {
      resetTurnstile();
      setErrorMessage('Network error while contacting authentication server.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setErrorMessage(null);
    const supabase = getSupabaseBrowserClient();
    if (!supabase) {
      setErrorMessage('Google Sign-In is not currently available. Please sign in with Mobile or Email.');
      return;
    }

    try {
      setIsSubmitting(true);
      const redirectUrl = `${window.location.origin}/auth/callback?role=${selectedRole}`;
      const { error } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo: redirectUrl,
        },
      });

      if (error) {
        setErrorMessage(error.message);
      }
    } catch {
      setErrorMessage('Failed to initiate Google Sign-In. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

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
      setErrorMessage('Please enter all 6 digits of your verification code.');
      return;
    }

    const roleCheck = SelfSignupRoleSchema.safeParse(selectedRole);
    if (!roleCheck.success) {
      setErrorMessage('Invalid role selection.');
      return;
    }

    const apiBaseUrl = process.env.NEXT_PUBLIC_API_URL;
    if (!apiBaseUrl) {
      setErrorMessage('Service configuration error: API URL is not configured.');
      return;
    }

    try {
      setIsSubmitting(true);

      const endpoint =
        authChannel === 'email'
          ? `${apiBaseUrl}/auth/email/verify-otp`
          : `${apiBaseUrl}/auth/otp/verify`;
      const payload =
        authChannel === 'email'
          ? {
              email: emailInput.trim().toLowerCase(),
              code,
              role: roleCheck.data,
              consentVersion: DPDP_CONSENT_VERSION,
            }
          : buildPhoneOtpVerificationPayload({
              phone: normalizedPhone,
              code,
              role: roleCheck.data,
              consentVersion: DPDP_CONSENT_VERSION,
            });

      const verifyRes = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const verifyData = await verifyRes.json().catch(() => ({}));
      if (!verifyRes.ok) {
        setErrorMessage(getOtpVerificationErrorMessage(verifyRes.status));
        return;
      }
      if (!verifyData?.accessToken) {
        setErrorMessage('Invalid or expired OTP.');
        return;
      }

      const sessionRes = await fetch('/api/auth/session', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: verifyData.accessToken }),
      });

      if (!sessionRes.ok) {
        setErrorMessage('Failed to establish secure browser session.');
        return;
      }

      const refreshedUser = await refreshSession();
      closeAuthModal();

      if (!refreshedUser?.requiresPhoneLink) {
        addToast({
          type: 'success',
          title: 'Signed in securely',
          description: 'Welcome to your verified JobsClick workspace.',
        });
        router.push('/workspace');
      }
    } catch {
      setErrorMessage('Network error during verification. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-charcoal-dark/50 p-4 backdrop-blur-sm motion-safe:transition-opacity duration-200"
      role="dialog"
      aria-modal="true"
      aria-labelledby="jc-auth-modal-title"
      aria-describedby="jc-auth-modal-desc"
    >
      <div
        ref={modalRef}
        className="relative max-h-[92vh] w-full max-w-md overflow-y-auto rounded-2xl border border-gray-200 bg-white p-6 shadow-2xl sm:p-8"
      >
        {/* Top Header */}
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <div
              aria-hidden="true"
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-brand-orange/20 bg-brand-orange-light text-brand-orange"
            >
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div>
              <h2
                id="jc-auth-modal-title"
                className="text-xl font-semibold tracking-tight text-charcoal-dark"
              >
                {step === 'phone'
                  ? 'Sign in to JobsClick'
                  : authChannel === 'email'
                  ? 'Verify your email'
                  : 'Verify your mobile'}
              </h2>
              <p
                id="jc-auth-modal-desc"
                className="mt-1 text-sm leading-relaxed text-gray-muted"
              >
                {step === 'phone'
                  ? 'Fast, passwordless access with OTP verification.'
                  : authChannel === 'email'
                  ? `Enter the 6-digit code sent to ${emailInput}`
                  : `Enter the 6-digit code sent to +91 ${normalizedPhone.slice(0, 2)}•••••${normalizedPhone.slice(-3)}`}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={closeAuthModal}
            aria-label="Close sign in dialog"
            className="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-xl text-gray-muted transition-colors duration-150 hover:bg-gray-soft hover:text-charcoal-dark"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        {/* Segmented Control for Role Selection (Strictly Seeker or Employer) */}
        {step === 'phone' && (
          <>
            <div
              role="radiogroup"
              aria-label="Select your account type"
              className="mt-6 grid grid-cols-2 gap-1.5 rounded-xl border border-gray-light bg-gray-soft p-1"
            >
              <button
                type="button"
                role="radio"
                aria-checked={selectedRole === 'job_seeker'}
                onClick={() => setSelectedRole('job_seeker')}
                className={`inline-flex min-h-11 items-center justify-center gap-2 rounded-lg px-3 py-2 text-sm font-semibold transition-all duration-150 ${
                  selectedRole === 'job_seeker'
                    ? 'bg-white text-charcoal-dark shadow-xs ring-1 ring-black/5'
                    : 'text-gray-text hover:text-charcoal-dark'
                }`}
              >
                <User className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Job Seeker</span>
              </button>
              <button
                type="button"
                role="radio"
                aria-checked={selectedRole === 'employer'}
                onClick={() => setSelectedRole('employer')}
                className={`inline-flex min-h-11 items-center justify-center gap-2 rounded-lg px-3 py-2 text-sm font-semibold transition-all duration-150 ${
                  selectedRole === 'employer'
                    ? 'bg-white text-charcoal-dark shadow-xs ring-1 ring-black/5'
                    : 'text-gray-text hover:text-charcoal-dark'
                }`}
              >
                <Building2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Employer / MSME</span>
              </button>
            </div>
          </>
        )}

        {errorMessage && (
          <div
            role="alert"
            aria-live="assertive"
            className="mt-4 flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-800"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" aria-hidden="true" />
            <span>{errorMessage}</span>
          </div>
        )}

        {step === 'phone' ? (
          <form
            onSubmit={authChannel === 'phone' ? handleRequestOtp : handleRequestEmailOtp}
            className="mt-5 space-y-4"
            noValidate
          >
            {authChannel === 'phone' ? (
              <div>
                <label htmlFor="jc-phone-input" className="block text-sm font-medium text-charcoal-dark">Mobile Number</label>
                <div className="mt-1.5 flex min-h-12 rounded-xl border border-gray-300 bg-white">
                  <span className="inline-flex select-none items-center rounded-l-xl border-r border-gray-200 bg-gray-surface px-3.5 text-sm font-semibold text-gray-text">+91</span>
                  <input
                    ref={phoneInputRef}
                    id="jc-phone-input"
                    name="phone"
                    type="tel"
                    inputMode="numeric"
                    autoComplete="tel-national"
                    placeholder="Enter 10-digit mobile number"
                    maxLength={10}
                    value={phoneInput}
                    onChange={(e) => setPhoneInput(e.target.value.replace(/\D/g, ''))}
                    required
                    className="w-full rounded-r-xl border-0 bg-transparent px-3.5 py-2.5 text-base"
                  />
                </div>
              </div>
            ) : (
              <div>
                <label htmlFor="jc-email-input" className="block text-sm font-medium text-charcoal-dark">Email Address</label>
                <input
                  id="jc-email-input"
                  name="email"
                  type="email"
                  autoComplete="email"
                  placeholder="Enter your email address"
                  value={emailInput}
                  onChange={(e) => setEmailInput(e.target.value)}
                  required
                  className="mt-1.5 w-full rounded-xl border border-gray-300 px-3.5 py-2.5 text-base"
                />
              </div>
            )}

            <div className="flex items-start gap-3 rounded-xl border border-gray-light bg-gray-surface/60 p-3">
              <input
                id="jc-dpdp-consent"
                type="checkbox"
                checked={consentAccepted}
                onChange={(e) => setConsentAccepted(e.target.checked)}
                className="mt-0.5 h-5 w-5 shrink-0"
              />
              <label htmlFor="jc-dpdp-consent" className="cursor-pointer text-xs leading-relaxed text-gray-text">
                I agree to the <a href="/privacy" target="_blank" rel="noopener noreferrer" className="font-semibold text-brand-orange underline underline-offset-2">Privacy Notice &amp; DPDP Consent ({DPDP_CONSENT_VERSION})</a> and authorize JobsClick to verify my {authChannel === 'phone' ? 'mobile number' : 'email'} via OTP.
              </label>
            </div>

            <div
              key={turnstileGeneration}
              className="my-3 flex min-h-[72px] flex-col items-center justify-center rounded-xl border border-gray-light/80 bg-gray-surface/50 px-2 py-2"
            >
              {isStrictEnv() && !process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY ? (
                <div role="alert" className="w-full rounded-lg border border-red-200 bg-red-50 p-2.5 text-center text-xs font-medium text-red-700">Security verification is unavailable (Turnstile site key missing).</div>
              ) : process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY ? (
                <Turnstile
                  siteKey={process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY}
                  onSuccess={(token) => setTurnstileToken(token)}
                  onError={() => resetTurnstile()}
                  onExpire={() => resetTurnstile()}
                  options={{ action: authChannel === 'email' ? OTP_TURNSTILE_ACTIONS.emailOtp : undefined, theme: 'light', size: 'normal' }}
                />
              ) : isTestEnv() ? (
                <div data-testid="turnstile-test-placeholder" className="text-xs text-gray-muted">Bot verification enabled (test mode)</div>
              ) : null}
            </div>

            <button
              type="submit"
              disabled={isSubmitting || (authChannel === 'phone' ? phoneInput.length !== 10 : !emailInput.trim())}
              className="flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-brand-orange px-4 py-3 text-sm font-semibold text-white"
            >
              {isSubmitting && <Loader2 className="h-4 w-4 motion-safe:animate-spin" aria-hidden="true" />}
              <span>{isSubmitting ? 'Sending verification code…' : 'Get Verification Code'}</span>
            </button>
          </form>
        ) : (
          <form onSubmit={handleVerifyOtp} className="mt-6 space-y-5" noValidate>
            <div>
              <label htmlFor="jc-otp-digit-0" className="block text-sm font-medium text-charcoal-dark">6-Digit Verification Code</label>
              <div className="mt-2 grid grid-cols-6 gap-2 sm:gap-3">
                {otpDigits.map((digit, idx) => (
                  <input
                    key={idx}
                    ref={(el) => { otpRefs.current[idx] = el; }}
                    id={`jc-otp-digit-${idx}`}
                    type="text"
                    inputMode="numeric"
                    autoComplete={idx === 0 ? 'one-time-code' : 'off'}
                    aria-label={`Digit ${idx + 1} of 6`}
                    maxLength={6}
                    value={digit}
                    onChange={(e) => handleOtpDigitChange(idx, e.target.value)}
                    onKeyDown={(e) => handleOtpKeyDown(idx, e)}
                    className="h-12 w-full rounded-xl border border-gray-300 bg-gray-surface text-center text-lg font-bold"
                  />
                ))}
              </div>
            </div>

            <div className="flex items-center justify-between text-xs font-medium">
              <button
                type="button"
                onClick={() => { resetTurnstile(); setStep('phone'); setErrorMessage(null); }}
                className="inline-flex min-h-11 items-center gap-1.5 rounded-lg px-1.5"
              >
                <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Change {authChannel === 'phone' ? 'mobile number' : 'email'}</span>
              </button>

              <button
                type="button"
                disabled={resendCooldown > 0 || isSubmitting}
                onClick={() => (authChannel === 'phone' ? void handleRequestOtp() : void handleRequestEmailOtp())}
                className="inline-flex min-h-11 items-center rounded-lg px-1.5 font-semibold text-brand-orange"
              >
                {resendCooldown > 0 ? `Resend code in ${resendCooldown}s` : 'Resend code'}
              </button>
            </div>

            <button
              type="submit"
              disabled={isSubmitting || otpDigits.join('').length !== 6}
              className="flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-brand-orange px-4 py-3 text-sm font-semibold text-white"
            >
              {isSubmitting && <Loader2 className="h-4 w-4 motion-safe:animate-spin" aria-hidden="true" />}
              <span>{isSubmitting ? 'Verifying…' : 'Verify & Continue'}</span>
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
