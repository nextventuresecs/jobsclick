'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { useRouter } from 'next/navigation';
import { Turnstile } from '@marsidev/react-turnstile';
import { OTP_TURNSTILE_ACTIONS } from '@indian-job-portal/validation';
import { isTestEnv } from '@/lib/client-env';

const DPDP_CONSENT_VERSION = 'v1.2-2026-10';

export default function InstitutionStaffAcceptPage() {
  const t = useTranslations('InstitutionStaff');
  const locale = useLocale() === 'hi' ? 'hi' : 'en';
  const localePrefix = locale === 'hi' ? '/hi' : '';
  const router = useRouter();
  const [token, setToken] = useState<string>('');
  const [preview, setPreview] = useState<{ institutionName: string; emailMasked: string } | null>(null);
  const [step, setStep] = useState<'loading' | 'invalid' | 'send' | 'verify'>('loading');
  const [turnstileToken, setTurnstileToken] = useState('');
  const [code, setCode] = useState('');
  const [consent, setConsent] = useState(false);
  const [error, setError] = useState(false);
  const [busy, setBusy] = useState(false);

  const apiBase = (process.env.NEXT_PUBLIC_API_URL || '').replace(/\/$/, '');

  useEffect(() => {
    const hash = new URLSearchParams(window.location.hash.replace(/^#/, ''));
    const memberToken = hash.get('member') ?? '';
    if (!/^[a-f0-9]{64}$/.test(memberToken) || !apiBase) {
      setStep('invalid');
      return;
    }
    setToken(memberToken);
    const controller = new AbortController();
    fetch(`${apiBase}/auth/institution/staff-invites/preview`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token: memberToken }),
      cache: 'no-store',
      signal: controller.signal,
    })
      .then(async (res) => {
        if (!res.ok) throw new Error('INVITE_INVALID');
        const data: { institutionName: string; emailMasked: string } = await res.json();
        if (!controller.signal.aborted) {
          setPreview(data);
          setStep('send');
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) setStep('invalid');
      });
    return () => controller.abort();
  }, [apiBase]);

  async function sendOtp(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const effectiveToken = turnstileToken || (isTestEnv() ? 'test_turnstile_token' : '');
    if (!consent || !effectiveToken || busy) return;
    setBusy(true);
    setError(false);
    try {
      const res = await fetch(`${apiBase}/auth/institution/staff-invites/send-otp`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token, language: locale, turnstileToken: effectiveToken }),
      });
      if (!res.ok) throw new Error('SEND_FAILED');
      setStep('verify');
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  }

  async function verifyAndAccept(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!/^\d{6}$/.test(code) || busy) return;
    setBusy(true);
    setError(false);
    try {
      const res = await fetch(`${apiBase}/auth/institution/staff-invites/accept`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token, code, consentVersion: DPDP_CONSENT_VERSION }),
      });
      if (!res.ok) throw new Error('ACCEPT_FAILED');
      const data: { accessToken?: string } = await res.json();
      if (!data.accessToken) throw new Error('SESSION_MISSING');
      const session = await fetch('/api/auth/session', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: data.accessToken }),
      });
      if (!session.ok) throw new Error('SESSION_FAILED');
      router.push(`${localePrefix}/institutions/memberships`);
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="mx-auto my-12 max-w-md space-y-5 rounded-2xl border border-surface-border bg-white p-6 shadow-card">
      <h1 className="text-xl font-semibold text-charcoal-dark">{t('acceptTitle')}</h1>
      {step === 'loading' && <p role="status">{t('loading')}</p>}
      {step === 'invalid' && <p role="alert">{t('invalidInvite')}</p>}
      {preview && (step === 'send' || step === 'verify') && (
        <p className="text-sm text-gray-muted">
          {t('acceptSummary', {
            institution: preview.institutionName,
            email: preview.emailMasked,
          })}
        </p>
      )}
      {error && (
        <p role="alert" className="text-xs text-red-700">
          {t('error')}
        </p>
      )}
      {step === 'send' && (
        <form onSubmit={(event) => void sendOtp(event)} className="space-y-4">
          <label className="flex items-start gap-2 text-xs text-charcoal">
            <input
              type="checkbox"
              checked={consent}
              onChange={(event) => setConsent(event.target.checked)}
              className="mt-0.5 h-5 w-5"
            />
            <span>{t('consentLabel')}</span>
          </label>
          {process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY && (
            <Turnstile
              siteKey={process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY}
              onSuccess={setTurnstileToken}
              onExpire={() => setTurnstileToken('')}
              options={{ action: OTP_TURNSTILE_ACTIONS.institutionStaffInvite }}
            />
          )}
          <button
            type="submit"
            disabled={busy || !consent}
            className="min-h-11 w-full rounded-xl bg-brand-orange px-4 text-sm font-semibold text-white disabled:opacity-50"
          >
            {t('sendCode')}
          </button>
        </form>
      )}
      {step === 'verify' && (
        <form onSubmit={(event) => void verifyAndAccept(event)} className="space-y-4">
          <label className="block text-xs font-medium text-charcoal-dark">
            {t('otpLabel')}
            <input
              type="text"
              inputMode="numeric"
              maxLength={6}
              value={code}
              onChange={(event) => setCode(event.target.value.replace(/\D/g, ''))}
              required
              className="mt-1 block min-h-11 w-full rounded-xl border border-surface-border px-3 text-center text-lg tracking-widest"
            />
          </label>
          <button
            type="submit"
            disabled={busy || code.length !== 6}
            className="min-h-11 w-full rounded-xl bg-brand-orange px-4 text-sm font-semibold text-white disabled:opacity-50"
          >
            {t('acceptButton')}
          </button>
        </form>
      )}
    </main>
  );
}
