'use client';

import React, { useEffect, useRef, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { useLocale, useTranslations } from 'next-intl';
import { useAppContext } from '@/context/AppContext';
import { IndianPhoneSchema, OTP_TURNSTILE_ACTIONS, SendEmailOtpSchema } from '@indian-job-portal/validation';
import { isStrictEnv, isTestEnv } from '@/lib/client-env';
import { getSupabaseBrowserClient } from '@/lib/supabaseClient';
import { buildPhoneOtpVerificationPayload, getOtpVerificationErrorKey } from '@/lib/otp-verification';
import { Turnstile } from '@marsidev/react-turnstile';
import {
  AlertCircle,
  ArrowLeft,
  Loader2,
  Mail,
  ShieldCheck,
  Smartphone,
  X,
} from 'lucide-react';

const DPDP_CONSENT_VERSION = 'v1.2-2026-10';

export function AuthModal() {
  const router = useRouter();
  const pathname = usePathname();
  const t = useTranslations('Auth');
  const language = useLocale() === 'hi' ? 'hi' : 'en';
  const localePrefix = language === 'hi' ? '/hi' : '';
  const {
    isAuthModalOpen,
    isLoadingSession,
    openAuthModal,
    user,
    closeAuthModal,
    refreshSession,
    addToast,
  } = useAppContext();

  const [authChannel, setAuthChannel] = useState<'phone' | 'email'>('phone');
  const [step, setStep] = useState<'phone' | 'otp'>('phone');
  const [phoneInput, setPhoneInput] = useState('');
  const [normalizedPhone, setNormalizedPhone] = useState('');
  const [emailInput, setEmailInput] = useState('');
  const [otpDigits, setOtpDigits] = useState<string[]>(['', '', '', '', '', '']);
  const [consentAccepted, setConsentAccepted] = useState(false);
  const [turnstileToken, setTurnstileToken] = useState('');
  const [turnstileGeneration, setTurnstileGeneration] = useState(0);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [resendCooldown, setResendCooldown] = useState(0);

  const modalRef = useRef<HTMLDivElement>(null);
  const phoneInputRef = useRef<HTMLInputElement>(null);
  const otpRefs = useRef<Array<HTMLInputElement | null>>([]);

  useEffect(() => {
    if (isLoadingSession || user) return;
    const params = new URLSearchParams(window.location.search);
    if (params.get('authRequired') !== '1') return;
    setAuthChannel(params.get('invite') === 'student' ? 'email' : 'phone');
    openAuthModal();
  }, [isLoadingSession, openAuthModal, pathname, user]);

  useEffect(() => {
    if (isAuthModalOpen) {
      setStep('phone');
      setErrorMessage(null);
      setTurnstileToken('');
      setTurnstileGeneration((generation) => generation + 1);
      setOtpDigits(['', '', '', '', '', '']);
      setTimeout(() => phoneInputRef.current?.focus(), 50);
    }
  }, [isAuthModalOpen]);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = setInterval(() => setResendCooldown((previous) => Math.max(0, previous - 1)), 1000);
    return () => clearInterval(timer);
  }, [resendCooldown]);

  useEffect(() => {
    if (!isAuthModalOpen) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        closeAuthModal();
        return;
      }
      if (event.key === 'Tab' && modalRef.current) {
        const focusable = modalRef.current.querySelectorAll<HTMLElement>(
          'button:not([disabled]), [href], input:not([disabled]), [tabindex]:not([tabindex="-1"])',
        );
        if (focusable.length === 0) return;
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last?.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first?.focus();
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isAuthModalOpen, closeAuthModal]);

  if (!isAuthModalOpen) return null;

  const resetTurnstile = () => {
    setTurnstileToken('');
    setTurnstileGeneration((generation) => generation + 1);
  };

  const getEffectiveTurnstile = (): string =>
    turnstileToken || (isTestEnv() ? 'test_turnstile_token' : '');

  const handleRequestOtp = async (event?: React.FormEvent) => {
    event?.preventDefault();
    setErrorMessage(null);

    const parsedPhone = IndianPhoneSchema.safeParse(phoneInput);
    if (!parsedPhone.success) {
      setErrorMessage(t('invalidPhone'));
      return;
    }
    if (!consentAccepted) {
      setErrorMessage(t('consentRequired'));
      return;
    }
    if (isStrictEnv() && !process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY) {
      setErrorMessage(t('securityVerificationUnavailable'));
      return;
    }
    const effectiveTurnstile = getEffectiveTurnstile();
    if (!effectiveTurnstile) {
      setErrorMessage(t('securityVerificationRequired'));
      return;
    }
    const apiBaseUrl = process.env.NEXT_PUBLIC_API_URL;
    if (!apiBaseUrl) {
      setErrorMessage(t('verificationUnavailable'));
      return;
    }

    try {
      setIsSubmitting(true);
      const response = await fetch(`${apiBaseUrl}/auth/otp/send`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          phone: parsedPhone.data,
          turnstileToken: effectiveTurnstile,
          language: language,
        }),
      });
      if (!response.ok) {
        resetTurnstile();
        setErrorMessage(t('sendFailed'));
        return;
      }
      setNormalizedPhone(parsedPhone.data);
      setStep('otp');
      setResendCooldown(30);
      resetTurnstile();
      setTimeout(() => otpRefs.current[0]?.focus(), 50);
    } catch {
      resetTurnstile();
      setErrorMessage(t('authNetworkError'));
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleRequestEmailOtp = async (event?: React.FormEvent) => {
    event?.preventDefault();
    setErrorMessage(null);

    const parsedEmail = SendEmailOtpSchema.shape.email.safeParse(emailInput);
    if (!parsedEmail.success) {
      setErrorMessage(t('invalidEmail'));
      return;
    }
    if (!consentAccepted) {
      setErrorMessage(t('consentRequired'));
      return;
    }
    if (isStrictEnv() && !process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY) {
      setErrorMessage(t('securityVerificationUnavailable'));
      return;
    }
    const effectiveTurnstile = getEffectiveTurnstile();
    if (!effectiveTurnstile) {
      setErrorMessage(t('securityVerificationRequired'));
      return;
    }
    const apiBaseUrl = process.env.NEXT_PUBLIC_API_URL;
    if (!apiBaseUrl) {
      setErrorMessage(t('verificationUnavailable'));
      return;
    }

    try {
      setIsSubmitting(true);
      const response = await fetch(`${apiBaseUrl}/auth/email/send-otp`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: parsedEmail.data,
          turnstileToken: effectiveTurnstile,
          language: language,
        }),
      });
      if (!response.ok) {
        resetTurnstile();
        setErrorMessage(t('sendEmailFailed'));
        return;
      }
      setStep('otp');
      setResendCooldown(60);
      resetTurnstile();
      setTimeout(() => otpRefs.current[0]?.focus(), 50);
    } catch {
      resetTurnstile();
      setErrorMessage(t('authNetworkError'));
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setErrorMessage(null);
    const supabase = getSupabaseBrowserClient();
    if (!supabase) {
      setErrorMessage(t('googleUnavailable'));
      return;
    }
    try {
      setIsSubmitting(true);
      const redirectUrl = `${window.location.origin}/auth/callback`;
      const { error } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: { redirectTo: redirectUrl },
      });
      if (error) setErrorMessage(t('googleFailed'));
    } catch {
      setErrorMessage(t('googleFailed'));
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
      sliced.forEach((character, offset) => {
        if (index + offset < 6) nextDigits[index + offset] = character;
      });
      setOtpDigits(nextDigits);
      otpRefs.current[Math.min(5, index + sliced.length)]?.focus();
      return;
    }
    const nextDigits = [...otpDigits];
    nextDigits[index] = cleaned;
    setOtpDigits(nextDigits);
    if (cleaned && index < 5) otpRefs.current[index + 1]?.focus();
  };

  const handleOtpKeyDown = (index: number, event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Backspace' && !otpDigits[index] && index > 0) {
      const nextDigits = [...otpDigits];
      nextDigits[index - 1] = '';
      setOtpDigits(nextDigits);
      otpRefs.current[index - 1]?.focus();
    } else if (event.key === 'ArrowLeft' && index > 0) {
      otpRefs.current[index - 1]?.focus();
    } else if (event.key === 'ArrowRight' && index < 5) {
      otpRefs.current[index + 1]?.focus();
    }
  };

  const handleVerifyOtp = async (event: React.FormEvent) => {
    event.preventDefault();
    setErrorMessage(null);
    const code = otpDigits.join('');
    if (code.length !== 6) {
      setErrorMessage(t('otpIncomplete'));
      return;
    }
    const apiBaseUrl = process.env.NEXT_PUBLIC_API_URL;
    if (!apiBaseUrl) {
      setErrorMessage(t('verificationUnavailable'));
      return;
    }

    try {
      setIsSubmitting(true);
      const endpoint = authChannel === 'email'
        ? `${apiBaseUrl}/auth/email/verify-otp`
        : `${apiBaseUrl}/auth/otp/verify`;
      const payload = authChannel === 'email'
        ? {
            email: emailInput.trim().toLowerCase(),
            code,
            consentVersion: DPDP_CONSENT_VERSION,
          }
        : buildPhoneOtpVerificationPayload({
            phone: normalizedPhone,
            code,
            consentVersion: DPDP_CONSENT_VERSION,
          });
      const verifyResponse = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const verifyData = await verifyResponse.json().catch(() => ({}));
      if (!verifyResponse.ok) {
        setErrorMessage(t(getOtpVerificationErrorKey(verifyResponse.status)));
        return;
      }
      if (!verifyData?.accessToken) {
        setErrorMessage(t('authResponseIncomplete'));
        return;
      }

      const sessionResponse = await fetch('/api/auth/session', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: verifyData.accessToken }),
      });
      if (!sessionResponse.ok) {
        setErrorMessage(t('sessionFailed'));
        return;
      }
      const refreshedUser = await refreshSession();
      if (!refreshedUser) {
        setErrorMessage(t('sessionFailed'));
        return;
      }
      closeAuthModal();
      if (!refreshedUser.requiresPhoneLink) {
        addToast({
          type: 'success',
          title: t('signedIn'),
          description: t('signedInDescription'),
        });
        router.push(`${localePrefix}/workspace`);
      }
    } catch {
      setErrorMessage(t('verificationNetworkError'));
    } finally {
      setIsSubmitting(false);
    }
  };

  const renderTurnstile = (keyPrefix: string) => (
    <div
      key={`${keyPrefix}-${turnstileGeneration}`}
      className="my-3 flex min-h-[72px] flex-col items-center justify-center rounded-xl border border-gray-light/80 bg-gray-surface/50 px-2 py-2"
    >
      {isStrictEnv() && !process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY ? (
        <div role="alert" className="w-full rounded-lg border border-red-200 bg-red-50 p-2.5 text-center text-xs font-medium text-red-700">
          {t('securityVerificationUnavailable')}
        </div>
      ) : process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY ? (
        <Turnstile
          siteKey={process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY}
          onSuccess={(token) => setTurnstileToken(token)}
          onError={resetTurnstile}
          onExpire={resetTurnstile}
          options={{ action: authChannel === 'email' ? OTP_TURNSTILE_ACTIONS.emailOtp : undefined, theme: 'light', size: 'normal', language }}
        />
      ) : isTestEnv() ? (
        <div data-testid="turnstile-test-placeholder" className="text-xs text-gray-muted">{t('testChallenge')}</div>
      ) : null}
    </div>
  );

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-charcoal-dark/50 p-4 backdrop-blur-sm motion-safe:transition-opacity duration-200"
      role="dialog"
      aria-modal="true"
      aria-labelledby="jc-auth-modal-title"
      aria-describedby="jc-auth-modal-desc"
    >
      <div ref={modalRef} className="relative max-h-[92vh] w-full max-w-md overflow-y-auto rounded-2xl border border-gray-200 bg-white p-6 shadow-2xl sm:p-8">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <div aria-hidden="true" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-brand-orange/20 bg-brand-orange-light text-brand-orange">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div>
              <h2 id="jc-auth-modal-title" className="text-xl font-semibold tracking-tight text-charcoal-dark">
                {t(step === 'phone' ? 'signInTitle' : authChannel === 'email' ? 'verifyEmailTitle' : 'verifyMobileTitle')}
              </h2>
              <p id="jc-auth-modal-desc" className="mt-1 text-sm leading-relaxed text-gray-muted">
                {step === 'phone'
                  ? t('passwordless')
                  : t('codeSent', { destination: authChannel === 'email' ? emailInput : `+91 ${normalizedPhone.slice(0, 2)}•••••${normalizedPhone.slice(-3)}` })}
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
            <p className="mt-2 text-center text-xs text-gray-muted">
              {t('institutionQuestion')}{' '}
              <a href={`${localePrefix}/institutions#institutional-onboarding`} onClick={closeAuthModal} className="font-semibold text-brand-orange underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-orange">
                {t('institutionOnboarding')}
              </a>
            </p>
            {process.env.NEXT_PUBLIC_ENABLE_GOOGLE_LOGIN === 'true' && (
              <div className="mt-4">
                <button
                  type="button"
                  onClick={handleGoogleSignIn}
                  disabled={isSubmitting}
                  className="flex min-h-12 w-full items-center justify-center gap-3 rounded-xl border border-gray-light bg-white px-4 py-3 text-sm font-semibold text-charcoal-dark shadow-xs transition-all duration-150 hover:border-gray-300 hover:bg-gray-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-orange focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:bg-gray-soft disabled:text-gray-muted"
                >
                  <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                    <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
                    <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
                    <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z" />
                    <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z" />
                  </svg>
                  {t('continueGoogle')}
                </button>
                <div className="relative my-4 flex items-center justify-center">
                  <div className="w-full border-t border-gray-light" />
                  <span className="relative bg-white px-3 text-xs font-medium uppercase tracking-wider text-gray-muted">{t('orSignIn')}</span>
                </div>
              </div>
            )}
            <div className="mt-4">
              <div className="grid grid-cols-2 gap-1.5 rounded-xl border border-gray-light bg-gray-soft p-1">
                <button
                  type="button"
                  onClick={() => { if (authChannel !== 'phone') resetTurnstile(); setAuthChannel('phone'); setErrorMessage(null); }}
                  className={`inline-flex min-h-11 items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-orange ${authChannel === 'phone' ? 'bg-white text-charcoal-dark shadow-xs ring-1 ring-black/5' : 'text-gray-text hover:text-charcoal-dark'}`}
                >
                  <Smartphone className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>{t('mobileNumber')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => { if (authChannel !== 'email') resetTurnstile(); setAuthChannel('email'); setErrorMessage(null); }}
                  className={`inline-flex min-h-11 items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-orange ${authChannel === 'email' ? 'bg-white text-charcoal-dark shadow-xs ring-1 ring-black/5' : 'text-gray-text hover:text-charcoal-dark'}`}
                >
                  <Mail className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>{t('emailAddress')}</span>
                </button>
              </div>
            </div>
          </>
        )}

        {errorMessage && (
          <div role="alert" aria-live="assertive" className="mt-4 flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-800">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" aria-hidden="true" />
            <span>{errorMessage}</span>
          </div>
        )}

        {step === 'phone' ? (
          <form onSubmit={authChannel === 'phone' ? handleRequestOtp : handleRequestEmailOtp} className="mt-5 space-y-4" noValidate>
            {authChannel === 'phone' ? (
              <div>
                <label htmlFor="jc-phone-input" className="block text-sm font-medium text-charcoal-dark">{t('mobileNumber')}</label>
                <div className="mt-1.5 flex min-h-12 rounded-xl border border-gray-300 bg-white transition-colors focus-within:border-brand-orange focus-within:ring-2 focus-within:ring-brand-orange/20">
                  <span className="inline-flex select-none items-center rounded-l-xl border-r border-gray-200 bg-gray-surface px-3.5 text-sm font-semibold text-gray-text">+91</span>
                  <input ref={phoneInputRef} id="jc-phone-input" name="phone" type="tel" inputMode="numeric" autoComplete="tel-national" placeholder={t('phonePlaceholder')} maxLength={10} value={phoneInput} onChange={(event) => setPhoneInput(event.target.value.replace(/\D/g, ''))} required className="w-full rounded-r-xl border-0 bg-transparent px-3.5 py-2.5 text-base text-charcoal-dark placeholder:text-gray-400 focus:outline-none" />
                </div>
              </div>
            ) : (
              <div>
                <label htmlFor="jc-email-input" className="block text-sm font-medium text-charcoal-dark">{t('emailAddress')}</label>
                <div className="mt-1.5 flex min-h-12 rounded-xl border border-gray-300 bg-white transition-colors focus-within:border-brand-orange focus-within:ring-2 focus-within:ring-brand-orange/20">
                  <input id="jc-email-input" name="email" type="email" autoComplete="email" placeholder={t('emailPlaceholder')} value={emailInput} onChange={(event) => setEmailInput(event.target.value)} required className="w-full rounded-xl border-0 bg-transparent px-3.5 py-2.5 text-base text-charcoal-dark placeholder:text-gray-400 focus:outline-none" />
                </div>
              </div>
            )}
            <div className="flex items-start gap-3 rounded-xl border border-gray-light bg-gray-surface/60 p-3">
              <input id="jc-dpdp-consent" type="checkbox" checked={consentAccepted} onChange={(event) => setConsentAccepted(event.target.checked)} className="mt-0.5 h-5 w-5 shrink-0 cursor-pointer rounded border-gray-300 accent-brand-orange focus:ring-brand-orange" />
              <label htmlFor="jc-dpdp-consent" className="cursor-pointer text-xs leading-relaxed text-gray-text">
                {t.rich('signInConsent', {
                  channel: authChannel,
                  version: DPDP_CONSENT_VERSION,
                  notice: (text) => <a href={`${localePrefix}/privacy`} target="_blank" rel="noopener noreferrer" className="font-semibold text-brand-orange underline underline-offset-2 hover:text-brand-orange-hover">{text}</a>,
                })}
              </label>
            </div>
            {renderTurnstile('send')}
            <button type="submit" disabled={isSubmitting || (authChannel === 'phone' ? phoneInput.length !== 10 : !emailInput.trim())} className="flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-brand-orange px-4 py-3 text-sm font-semibold text-white shadow-xs transition-all duration-150 hover:bg-brand-orange-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-orange focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:bg-gray-200 disabled:text-gray-500">
              {isSubmitting && <Loader2 className="h-4 w-4 motion-safe:animate-spin" aria-hidden="true" />}
              <span>{t(isSubmitting ? 'sendingCode' : 'getVerificationCode')}</span>
            </button>
          </form>
        ) : (
          <form onSubmit={handleVerifyOtp} className="mt-6 space-y-5" noValidate>
            <div>
              <label htmlFor="jc-otp-digit-0" className="block text-sm font-medium text-charcoal-dark">{t('otpLabel')}</label>
              <div className="mt-2 grid grid-cols-6 gap-2 sm:gap-3">
                {otpDigits.map((digit, index) => (
                  <input key={index} ref={(element) => { otpRefs.current[index] = element; }} id={`jc-otp-digit-${index}`} type="text" inputMode="numeric" autoComplete={index === 0 ? 'one-time-code' : 'off'} aria-label={t('otpDigit', { index: index + 1 })} maxLength={6} value={digit} onChange={(event) => handleOtpDigitChange(index, event.target.value)} onKeyDown={(event) => handleOtpKeyDown(index, event)} className="h-12 w-full rounded-xl border border-gray-300 bg-gray-surface text-center text-lg font-bold text-charcoal-dark transition-all duration-150 focus:border-brand-orange focus:bg-white focus:outline-none focus:ring-2 focus:ring-brand-orange/20" />
                ))}
              </div>
            </div>
            {renderTurnstile('resend')}
            <div className="flex items-center justify-between text-xs font-medium">
              <button type="button" onClick={() => { resetTurnstile(); setStep('phone'); setErrorMessage(null); }} className="inline-flex min-h-11 items-center gap-1.5 rounded-lg px-1.5 text-gray-text transition-colors hover:text-charcoal-dark focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-orange">
                <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{t(authChannel === 'phone' ? 'changeMobile' : 'changeEmail')}</span>
              </button>
              <button type="button" disabled={resendCooldown > 0 || isSubmitting} onClick={() => (authChannel === 'phone' ? void handleRequestOtp() : void handleRequestEmailOtp())} className="inline-flex min-h-11 items-center rounded-lg px-1.5 font-semibold text-brand-orange transition-colors hover:text-brand-orange-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-orange disabled:cursor-not-allowed disabled:text-gray-400">
                {resendCooldown > 0 ? t('resendCountdown', { seconds: resendCooldown }) : t('resendCode')}
              </button>
            </div>
            <button type="submit" disabled={isSubmitting || otpDigits.join('').length !== 6} className="flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-brand-orange px-4 py-3 text-sm font-semibold text-white shadow-xs transition-all duration-150 hover:bg-brand-orange-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-orange focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:bg-gray-200 disabled:text-gray-500">
              {isSubmitting && <Loader2 className="h-4 w-4 motion-safe:animate-spin" aria-hidden="true" />}
              <span>{t(isSubmitting ? 'verifying' : 'verifyContinue')}</span>
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
