'use client';

import React, { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useLocale, useTranslations } from 'next-intl';
import { useAppContext } from '@/context/AppContext';
import { IndianPhoneSchema, OTP_TURNSTILE_ACTIONS, SelfSignupRoleSchema, SendEmailOtpSchema } from '@indian-job-portal/validation';
import { isStrictEnv, isTestEnv } from '@/lib/client-env';
import { getSupabaseBrowserClient } from '@/lib/supabaseClient';
import { buildVerifyPayload, getOtpVerifyError } from '@/lib/otp-verify';
import { Turnstile } from '@marsidev/react-turnstile';
import {
  AlertCircle,
  ArrowLeft,
  Building2,
  GraduationCap,
  Loader2,
  Mail,
  ShieldCheck,
  Smartphone,
  User,
  X,
} from 'lucide-react';

const DPDP_CONSENT_VERSION = 'v1.2-2026-10';

const ACCOUNT_OPTIONS = [
  { role: 'job_seeker', label: 'accountJobSeeker', icon: User },
  { role: 'employer', label: 'accountEmployer', icon: Building2 },
  { role: 'institution', label: 'accountInstitution', icon: GraduationCap },
] as const;

export function AuthModal() {
  const router = useRouter();
  const t = useTranslations('Auth');
  const locale = useLocale();
  const {
    isAuthModalOpen,
    closeAuthModal,
    authModalDefaultRole,
    refreshSession,
    addToast,
  } = useAppContext();

  const [selectedRole, setSelectedRole] = useState(authModalDefaultRole);
  const [authChannel, setAuthChannel] = useState<'phone' | 'email'>(authModalDefaultRole === 'institution' ? 'email' : 'phone');
  const institutionSignIn = selectedRole === 'institution';
  const turnstileAction = institutionSignIn
    ? OTP_TURNSTILE_ACTIONS.institutionOtp
    : authChannel === 'email' ? OTP_TURNSTILE_ACTIONS.emailOtp : undefined;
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
      setAuthChannel(authModalDefaultRole === 'institution' ? 'email' : 'phone');
      setStep('phone');
      setErrorMessage(null);
      setTurnstileToken('');
      setTurnstileGeneration((generation) => generation + 1);
      setOtpDigits(['', '', '', '', '', '']);
      const focusTimer = setTimeout(() => phoneInputRef.current?.focus(), 50);
      return () => clearTimeout(focusTimer);
    }
    return undefined;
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

    // Require real Turnstile token in production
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
      const path = institutionSignIn ? 'institution/otp/send' : 'email/send-otp';
      const res = await fetch(`${apiBaseUrl}/auth/${path}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: parsedEmail.data,
          ...(institutionSignIn ? {} : { role: selectedRole }),
          turnstileToken: effectiveTurnstile,
          language: document.documentElement.lang === 'hi' ? 'hi' : 'en',
        }),
      });

      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        resetTurnstile();
        setErrorMessage(
          institutionSignIn ? t('otpVerifyFailed') : body?.message || 'Unable to send verification code to this email. Please try again later.'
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

    // Handle full 6-digit paste or SMS auto-fill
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
    if (!institutionSignIn && !roleCheck.success) {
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

      // 1. Verify OTP against NestJS backend
      const path = institutionSignIn ? 'institution/otp/verify' : authChannel === 'email' ? 'email/verify-otp' : 'otp/verify';
      const signup = { code, role: roleCheck.data ?? 'job_seeker', consentVersion: DPDP_CONSENT_VERSION };
      const payload = institutionSignIn
        ? { email: emailInput, code, consentVersion: DPDP_CONSENT_VERSION }
        : buildVerifyPayload(authChannel === 'email'
          ? { channel: 'email', email: emailInput, ...signup }
          : { channel: 'phone', phone: normalizedPhone, ...signup });

      const verifyRes = await fetch(`${apiBaseUrl}/auth/${path}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const verifyData = await verifyRes.json().catch(() => ({}));
      if (!verifyRes.ok) {
        const error = getOtpVerifyError(verifyRes.status, verifyData);
        setErrorMessage(t(error.key, error.key === 'otpVerifyRateLimitRetry' ? { seconds: error.seconds } : undefined));
        return;
      }
      if (!verifyData?.accessToken) {
        setErrorMessage(t('otpVerifyFailed'));
        return;
      }

      // 2. Exchange token into strict HttpOnly __Host- cookie via Next.js BFF
      const sessionRes = await fetch('/api/auth/session', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: verifyData.accessToken }),
      });

      if (!sessionRes.ok) {
        setErrorMessage(t('otpVerifyFailed'));
        return;
      }

      // 3. Hydrate server-verified user state and navigate to workspace
      const refreshedUser = await refreshSession();
      closeAuthModal();

      if (!refreshedUser?.requiresPhoneLink) {
        addToast({
          type: 'success',
          title: 'Signed in securely',
          description: 'Welcome to your verified JobsClick workspace.',
        });
        router.push(locale === 'hi' ? '/hi/workspace' : '/workspace');
      }
    } catch {
      setErrorMessage(t('otpVerifyFailed'));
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
                  ? t(institutionSignIn ? 'signInTitle' : 'accountAccessTitle')
                  : institutionSignIn ? t('institutionVerifyMobile')
                  : authChannel === 'email'
                  ? 'Verify your email'
                  : 'Verify your mobile'}
              </h2>
              <p
                id="jc-auth-modal-desc"
                className="mt-1 text-sm leading-relaxed text-gray-muted"
              >
                {step === 'phone'
                  ? institutionSignIn ? t('institutionSignInHelp') : t('passwordlessHelp')
                  : institutionSignIn ? t('institutionCodeHelp')
                  : authChannel === 'email'
                  ? `Enter the 6-digit code sent to ${emailInput}`
                  : `Enter the 6-digit code sent to +91 ${normalizedPhone.slice(0, 2)}•••••${normalizedPhone.slice(-3)}`}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={closeAuthModal}
            aria-label={t('closeSignIn')}
            className="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-xl text-gray-muted transition-colors duration-150 hover:bg-gray-soft hover:text-charcoal-dark focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-orange focus-visible:ring-offset-2"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        {step === 'phone' && (
          <>
            <div
              role="radiogroup"
              aria-label={t('chooseRole')}
              className="mt-6 grid grid-cols-3 gap-2"
            >
              {ACCOUNT_OPTIONS.map(({ role, label, icon: Icon }) => (
                <button
                  key={role}
                  type="button"
                  role="radio"
                  disabled={isSubmitting}
                  aria-checked={selectedRole === role}
                  onClick={() => {
                    if (selectedRole === role) return;
                    setSelectedRole(role);
                    setAuthChannel(role === 'institution' ? 'email' : 'phone');
                    setErrorMessage(null);
                    resetTurnstile();
                  }}
                  className={`flex min-h-[68px] flex-col items-center justify-center gap-1.5 rounded-xl border px-1 py-2 text-center text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-orange sm:text-sm ${
                    selectedRole === role
                      ? 'border-brand-orange bg-brand-orange-subtle text-charcoal-dark'
                      : 'border-surface-border bg-white text-gray-text hover:bg-gray-soft'
                  }`}
                >
                  <Icon className={`h-5 w-5 ${selectedRole === role ? 'text-brand-orange' : ''}`} aria-hidden="true" />
                  <span>{t(label)}</span>
                </button>
              ))}
            </div>
            {institutionSignIn && <p className="mt-3 text-center text-xs text-gray-muted">
              <a
                href={`${locale === 'hi' ? '/hi' : ''}/institutions/register`}
                onClick={closeAuthModal}
                className="font-semibold text-brand-orange underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-orange"
              >
                {t('institutionRegistrationHelp')}
              </a>
            </p>}

            {/* Google OAuth Button */}
            {!institutionSignIn && process.env.NEXT_PUBLIC_ENABLE_GOOGLE_LOGIN === 'true' && (
            <div className="mt-4">
              <button
                type="button"
                onClick={handleGoogleSignIn}
                disabled={isSubmitting}
                className="flex min-h-12 w-full items-center justify-center gap-3 rounded-xl border border-gray-light bg-white px-4 py-3 text-sm font-semibold text-charcoal-dark shadow-xs transition-all duration-150 hover:border-gray-300 hover:bg-gray-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-orange focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:bg-gray-soft disabled:text-gray-muted"
              >
                <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="#4285F4"
                    d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                  />
                  <path
                    fill="#34A853"
                    d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
                  />
                  <path
                    fill="#EA4335"
                    d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
                  />
                </svg>
                Continue with Google
              </button>

              <div className="relative my-4 flex items-center justify-center">
                <div className="w-full border-t border-gray-light"></div>
                <span className="relative bg-white px-3 text-xs font-medium uppercase tracking-wider text-gray-muted">
                  or sign in with
                </span>
              </div>
              </div>
            )}
            {!institutionSignIn && <div className="mt-4">
              {/* Channel Switcher: Mobile vs Email */}
              <div className="grid grid-cols-2 gap-1.5 rounded-xl border border-gray-light bg-gray-soft p-1">
                <button
                  type="button"
                  onClick={() => {
                    if (authChannel !== 'phone') resetTurnstile();
                    setAuthChannel('phone');
                    setErrorMessage(null);
                  }}
                  className={`inline-flex min-h-11 items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-orange ${
                    authChannel === 'phone'
                      ? 'bg-white text-charcoal-dark shadow-xs ring-1 ring-black/5'
                      : 'text-gray-text hover:text-charcoal-dark'
                  }`}
                >
                  <Smartphone className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>Mobile Number</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (authChannel !== 'email') resetTurnstile();
                    setAuthChannel('email');
                    setErrorMessage(null);
                  }}
                  className={`inline-flex min-h-11 items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-orange ${
                    authChannel === 'email'
                      ? 'bg-white text-charcoal-dark shadow-xs ring-1 ring-black/5'
                      : 'text-gray-text hover:text-charcoal-dark'
                  }`}
                >
                  <Mail className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>Email Address</span>
                </button>
              </div>
            </div>}
          </>
        )}

        {/* Inline Error Alert Banner (High-Contrast WCAG AA) */}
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

        {/* STEP 1: Input & DPDP Consent */}
        {step === 'phone' ? (
          <form
            onSubmit={authChannel === 'phone' ? handleRequestOtp : handleRequestEmailOtp}
            className="mt-5 space-y-4"
            noValidate
          >
            {authChannel === 'phone' ? (
              <div>
                <label
                  htmlFor="jc-phone-input"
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
                    className="w-full rounded-r-xl border-0 bg-transparent px-3.5 py-2.5 text-base text-charcoal-dark placeholder:text-gray-400 focus:outline-none"
                  />
                </div>
              </div>
            ) : (
              <div>
                <label
                  htmlFor="jc-email-input"
                  className="block text-sm font-medium text-charcoal-dark"
                >
                  {institutionSignIn ? t('registeredInstitutionEmail') : 'Email Address'}
                </label>
                <div className="mt-1.5 flex min-h-12 rounded-xl border border-gray-300 bg-white transition-colors focus-within:border-brand-orange focus-within:ring-2 focus-within:ring-brand-orange/20">
                  <input
                    ref={phoneInputRef}
                    id="jc-email-input"
                    name="email"
                    type="email"
                    autoComplete="email"
                    placeholder={institutionSignIn ? t('institutionEmailPlaceholder') : 'Enter your email address'}
                    value={emailInput}
                    onChange={(e) => setEmailInput(e.target.value)}
                    required
                    className="w-full rounded-xl border-0 bg-transparent px-3.5 py-2.5 text-base text-charcoal-dark placeholder:text-gray-400 focus:outline-none"
                  />
                </div>
              </div>
            )}

            {/* Mandatory DPDP Act 2023 Consent */}
            <div className="flex items-start gap-3 rounded-xl border border-gray-light bg-gray-surface/60 p-3">
              <input
                id="jc-dpdp-consent"
                type="checkbox"
                checked={consentAccepted}
                onChange={(e) => setConsentAccepted(e.target.checked)}
                className="mt-0.5 h-5 w-5 shrink-0 cursor-pointer rounded border-gray-300 accent-brand-orange focus:ring-brand-orange"
              />
              <label
                htmlFor="jc-dpdp-consent"
                className="cursor-pointer text-xs leading-relaxed text-gray-text"
              >
                {t('consentIntro')}{' '}
                <a
                  href={locale === 'hi' ? '/hi/privacy' : '/privacy'}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-semibold text-brand-orange underline underline-offset-2 hover:text-brand-orange-hover"
                >
                  {t('consentLink', { version: DPDP_CONSENT_VERSION })}
                </a>{' '}
                {t(institutionSignIn ? 'institutionSmsConsent' : authChannel === 'phone' ? 'mobileConsent' : 'emailConsent')}
              </label>
            </div>

            {/* Turnstile Bot Challenge (Hard Invariant #4) */}
            <div
              key={turnstileGeneration}
              className="my-3 flex min-h-[72px] flex-col items-center justify-center rounded-xl border border-gray-light/80 bg-gray-surface/50 px-2 py-2"
            >
              {isStrictEnv() && !process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY ? (
                <div
                  role="alert"
                  className="w-full rounded-lg border border-red-200 bg-red-50 p-2.5 text-center text-xs font-medium text-red-700"
                >
                  Security verification is unavailable (Turnstile site key missing).
                </div>
              ) : process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY ? (
                <Turnstile
                  siteKey={process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY}
                  onSuccess={(token) => setTurnstileToken(token)}
                  onError={() => resetTurnstile()}
                  onExpire={() => resetTurnstile()}
                  options={{
                    action: turnstileAction,
                    theme: 'light',
                    size: 'normal',
                  }}
                />
              ) : isTestEnv() ? (
                <div data-testid="turnstile-test-placeholder" className="text-xs text-gray-muted">
                  Bot verification enabled (test mode)
                </div>
              ) : (
                <div
                  role="alert"
                  className="w-full rounded-lg border border-red-200 bg-red-50 p-2.5 text-center text-xs font-medium text-red-700"
                >
                  Security verification is unavailable.
                </div>
              )}
            </div>

            <button
              type="submit"
              disabled={
                isSubmitting ||
                (authChannel === 'phone' ? phoneInput.length !== 10 : !emailInput.trim())
              }
              className="flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-brand-orange px-4 py-3 text-sm font-semibold text-white shadow-xs transition-all duration-150 hover:bg-brand-orange-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-orange focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:bg-gray-200 disabled:text-gray-500"
            >
              {isSubmitting && <Loader2 className="h-4 w-4 motion-safe:animate-spin" aria-hidden="true" />}
              <span>{institutionSignIn
                ? t(isSubmitting ? 'institutionSendingCode' : 'institutionSendCode')
                : isSubmitting ? 'Sending verification code…' : 'Get Verification Code'}</span>
            </button>
          </form>
        ) : (
          /* STEP 2: 6-Digit Tactile OTP Input */
          <form onSubmit={handleVerifyOtp} className="mt-6 space-y-5" noValidate>
            <div>
              <label
                htmlFor="jc-otp-digit-0"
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
                    id={`jc-otp-digit-${idx}`}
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

            {/* Turnstile challenge for OTP resend */}
            <div
              key={`resend-${turnstileGeneration}`}
              className="my-2 flex min-h-[72px] flex-col items-center justify-center rounded-xl border border-gray-light/80 bg-gray-surface/50 px-2 py-2"
            >
              {isStrictEnv() && !process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY ? (
                <div
                  role="alert"
                  className="w-full rounded-lg border border-red-200 bg-red-50 p-2.5 text-center text-xs font-medium text-red-700"
                >
                  Security verification is unavailable (Turnstile site key missing).
                </div>
              ) : process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY ? (
                <Turnstile
                  siteKey={process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY}
                  onSuccess={(token) => setTurnstileToken(token)}
                  onError={() => resetTurnstile()}
                  onExpire={() => resetTurnstile()}
                  options={{
                    action: turnstileAction,
                    theme: 'light',
                    size: 'normal',
                  }}
                />
              ) : isTestEnv() ? (
                <div data-testid="turnstile-test-placeholder" className="text-xs text-gray-muted">
                  Bot verification enabled (test mode)
                </div>
              ) : null}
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
                <span>Change {authChannel === 'phone' ? 'mobile number' : 'email'}</span>
              </button>

              <button
                type="button"
                disabled={resendCooldown > 0 || isSubmitting}
                onClick={() => (authChannel === 'phone' ? void handleRequestOtp() : void handleRequestEmailOtp())}
                className="inline-flex min-h-11 items-center rounded-lg px-1.5 font-semibold text-brand-orange transition-colors hover:text-brand-orange-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-orange disabled:cursor-not-allowed disabled:text-gray-400"
              >
                {resendCooldown > 0
                  ? `Resend code in ${resendCooldown}s`
                  : 'Resend code'}
              </button>
            </div>

            <button
              type="submit"
              disabled={isSubmitting || otpDigits.join('').length !== 6}
              className="flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-brand-orange px-4 py-3 text-sm font-semibold text-white shadow-xs transition-all duration-150 hover:bg-brand-orange-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-orange focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:bg-gray-200 disabled:text-gray-500"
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
