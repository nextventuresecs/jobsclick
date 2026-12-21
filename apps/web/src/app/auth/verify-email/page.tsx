'use client';

import { useEffect, useRef, useState } from 'react';
import { useTranslations } from 'next-intl';
import Link from 'next/link';
import { AlertCircle, CheckCircle2, Loader2, MailCheck } from 'lucide-react';

export default function VerifyEmailPage() {
  const t = useTranslations('VerifyEmail');
  const initialized = useRef(false);
  const [token, setToken] = useState<string | null>();
  const [status, setStatus] = useState<'ready' | 'sending' | 'verified' | 'failed'>('ready');

  useEffect(() => {
    if (initialized.current) return;
    initialized.current = true;
    const url = new URL(window.location.href);
    const value = url.searchParams.get('token');
    url.searchParams.delete('token');
    window.history.replaceState(window.history.state, '', url);
    setToken(value && /^[a-f\d]{64}$/i.test(value) ? value : null);
  }, []);

  async function verify() {
    if (!token || status !== 'ready') return;
    setStatus('sending');
    try {
      const apiUrl = process.env.NEXT_PUBLIC_API_URL;
      if (!apiUrl) throw new Error('API URL missing');
      const result = await fetch(`${apiUrl.replace(/\/+$/, '')}/auth/email/verify`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token }),
      });
      setStatus(result.ok ? 'verified' : 'failed');
    } catch {
      setStatus('failed');
    }
  }

  const isFailure = token === null || status === 'failed';
  const isVerified = status === 'verified';

  return (
    <main className="flex min-h-[75vh] flex-col items-center justify-center bg-gray-surface/50 px-4 py-12">
      <div className="w-full max-w-md rounded-2xl border border-gray-light bg-white p-8 text-center shadow-card">
        <div
          aria-hidden="true"
          className={`mx-auto flex h-12 w-12 items-center justify-center rounded-2xl border ${
            isFailure
              ? 'border-red-200 bg-red-50 text-red-600'
              : isVerified
                ? 'border-emerald-200 bg-emerald-50 text-emerald-600'
                : 'border-brand-orange/20 bg-brand-orange-subtle text-brand-orange'
          }`}
        >
          {isFailure ? (
            <AlertCircle className="h-6 w-6" />
          ) : isVerified ? (
            <CheckCircle2 className="h-6 w-6" />
          ) : (
            <MailCheck className="h-6 w-6" />
          )}
        </div>

        <h1 className="mt-5 text-xl font-semibold tracking-tight text-charcoal-dark">
          {t('title')}
        </h1>

        <div className="mt-5 space-y-4">
          {isFailure ? (
            <div
              role="alert"
              className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-800"
            >
              {t('failed')}
            </div>
          ) : isVerified ? (
            <div
              role="status"
              className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800"
            >
              {t('verified')}
            </div>
          ) : (
            <button
              className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-brand-orange px-4 py-3 text-sm font-semibold text-white shadow-xs transition-all duration-150 hover:bg-brand-orange-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-orange focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:bg-gray-200 disabled:text-gray-500"
              type="button"
              disabled={!token || status === 'sending'}
              onClick={verify}
            >
              {status === 'sending' && (
                <Loader2 className="h-4 w-4 motion-safe:animate-spin" aria-hidden="true" />
              )}
              <span>{t(status === 'sending' ? 'verifying' : 'submit')}</span>
            </button>
          )}

          <Link
            href="/"
            className="inline-flex min-h-12 w-full items-center justify-center rounded-xl border border-gray-light bg-white px-4 py-3 text-sm font-semibold text-charcoal-dark shadow-xs transition-colors duration-150 hover:bg-gray-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-charcoal-dark focus-visible:ring-offset-2"
          >
            {t('home')}
          </Link>
        </div>
      </div>
    </main>
  );
}
