'use client';

import React, { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useAppContext } from '@/context/AppContext';
import { getSupabaseBrowserClient } from '@/lib/supabaseClient';
import { AlertCircle } from 'lucide-react';

export default function AuthCallbackPage() {
  const router = useRouter();
  const t = useTranslations('GoogleCallback');
  const { refreshSession, addToast } = useAppContext();
  const hasExchangedRef = useRef<boolean>(false);
  const [errorState, setErrorState] = useState<string | null>(null);

  useEffect(() => {
    // Prevent double code exchange in React 18 Strict Mode (Fixes P3 OAuth double-fire)
    if (hasExchangedRef.current) return;
    hasExchangedRef.current = true;

    const completeAuthCallback = async () => {
      try {
        const params = new URLSearchParams(window.location.search);
        const code = params.get('code');
        const role = params.get('role') === 'employer' ? 'employer' : 'job_seeker';

        if (!code) {
          setErrorState(t('missingCode'));
          return;
        }

        const supabase = getSupabaseBrowserClient();
        const apiBaseUrl = process.env.NEXT_PUBLIC_API_URL;
        if (!supabase || !apiBaseUrl) {
          setErrorState(t('unavailable'));
          return;
        }

        const { data: provider, error } = await supabase.auth.exchangeCodeForSession(code);
        const providerToken = provider.session?.access_token;
        if (error || !providerToken) {
          setErrorState(t('verificationFailed'));
          return;
        }

        // The backend verifies the provider session before issuing an application session.
        const response = await fetch(`${apiBaseUrl}/auth/oauth/exchange`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            providerToken,
            role,
          }),
        });

        const data = await response.json().catch(() => ({}));
        if (!response.ok || !data?.accessToken) {
          setErrorState(t('verificationFailed'));
          return;
        }

        // Persist into HttpOnly __Host- cookie so Google users get a real isolated session
        const sessionRes = await fetch('/api/auth/session', {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ token: data.accessToken }),
        });

        if (!sessionRes.ok) {
          setErrorState(t('sessionFailed'));
          return;
        }

        const user = await refreshSession();
        addToast({
          type: 'success',
          title: t('success'),
        });

        if (user?.requiresPhoneLink) {
          router.replace('/workspace?promptPhoneLink=true');
        } else {
          router.replace('/workspace');
        }
      } catch {
        setErrorState(t('networkError'));
      }
    };

    void completeAuthCallback();
  }, [refreshSession, addToast, router, t]);

  return (
    <main className="flex min-h-[75vh] flex-col items-center justify-center bg-gray-surface/50 px-4 py-12">
      <div className="w-full max-w-md rounded-2xl border border-gray-light bg-white p-8 text-center shadow-card">
        {!errorState ? (
          <>
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border border-brand-orange/20 bg-brand-orange-subtle">
              <div
                className="h-7 w-7 motion-safe:animate-spin rounded-full border-2 border-brand-orange/25 border-t-brand-orange"
                role="status"
                aria-label={t('loadingLabel')}
              />
            </div>
            <h1 className="mt-5 text-lg font-semibold tracking-tight text-charcoal-dark">
              {t('loadingTitle')}
            </h1>
            <p className="mt-1.5 text-sm leading-relaxed text-gray-muted">
              {t('loadingDescription')}
            </p>
          </>
        ) : (
          <>
            <div
              aria-hidden="true"
              className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl border border-red-200 bg-red-50 text-red-600"
            >
              <AlertCircle className="h-6 w-6" />
            </div>
            <h1 className="mt-5 text-lg font-semibold tracking-tight text-charcoal-dark">
              {t('failedTitle')}
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-gray-muted">{errorState}</p>
            <button
              type="button"
              onClick={() => router.replace('/')}
              className="mt-6 inline-flex min-h-12 w-full items-center justify-center rounded-xl bg-charcoal-dark px-4 py-3 text-sm font-semibold text-white shadow-xs transition-colors duration-150 hover:bg-charcoal focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-orange focus-visible:ring-offset-2"
            >
              {t('returnHome')}
            </button>
          </>
        )}
      </div>
    </main>
  );
}
