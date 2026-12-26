'use client';

import React, { useEffect, useRef, useState } from 'react';
import { Turnstile } from '@marsidev/react-turnstile';
import { useTranslations } from 'next-intl';
import { AlertCircle, Loader2, RefreshCw } from 'lucide-react';

const TURNSTILE_READY_TIMEOUT_MS = 10_000;

type TurnstileStatus = 'loading' | 'ready' | 'error' | 'timeout' | 'expired';

interface TurnstileSlotProps {
  readonly id?: string;
  readonly siteKey?: string;
  readonly action: string;
  readonly generation: number;
  readonly compact?: boolean;
  readonly allowTestPlaceholder?: boolean;
  readonly onToken: (token: string) => void;
  readonly onRetry: () => void;
}

const FAILURE_MESSAGE_KEY = {
  error: 'securityCheckFailed',
  timeout: 'securityCheckTimeout',
  expired: 'securityCheckExpired',
} as const;

export function TurnstileSlot({
  id,
  siteKey,
  action,
  generation,
  compact = false,
  allowTestPlaceholder = false,
  onToken,
  onRetry,
}: TurnstileSlotProps) {
  const t = useTranslations('Auth');
  const [status, setStatus] = useState<TurnstileStatus>('loading');
  const timerRef = useRef<number | null>(null);
  const onTokenRef = useRef(onToken);
  onTokenRef.current = onToken;

  const clearReadyTimer = () => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  };

  useEffect(() => {
    clearReadyTimer();
    setStatus('loading');
    if (!siteKey) return undefined;

    timerRef.current = window.setTimeout(() => {
      timerRef.current = null;
      setStatus('timeout');
      onTokenRef.current('');
    }, TURNSTILE_READY_TIMEOUT_MS);

    return clearReadyTimer;
  }, [generation, siteKey]);

  if (!siteKey) {
    if (allowTestPlaceholder) {
      return <div data-testid="turnstile-test-placeholder" />;
    }
    return (
      <div
        role="alert"
        className="w-full rounded-lg border border-red-200 bg-red-50 p-2.5 text-center text-xs font-medium text-red-700"
      >
        {t('securityVerificationUnavailable')}
      </div>
    );
  }

  if (status === 'error' || status === 'timeout' || status === 'expired') {
    return (
      <div
        role="alert"
        className="flex w-full flex-col items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-center text-xs text-amber-950"
      >
        <div className="flex items-center gap-1.5 font-medium">
          <AlertCircle className="h-4 w-4 shrink-0 text-amber-700" aria-hidden="true" />
          <span>{t(FAILURE_MESSAGE_KEY[status])}</span>
        </div>
        <button
          type="button"
          onClick={onRetry}
          className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-amber-300 bg-white px-3.5 text-xs font-semibold text-amber-900 transition-colors hover:bg-amber-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-charcoal cursor-pointer"
        >
          <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{t('securityCheckRetry')}</span>
        </button>
      </div>
    );
  }

  return (
    <div className="relative flex w-full flex-col items-center justify-center gap-1.5">
      {status === 'loading' && (
        <div
          role="status"
          aria-live="polite"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-gray-muted"
        >
          <Loader2 className="h-3.5 w-3.5 motion-safe:animate-spin" aria-hidden="true" />
          <span>{t('securityCheckLoading')}</span>
        </div>
      )}
      <Turnstile
        id={id}
        siteKey={siteKey}
        onWidgetLoad={() => {
          clearReadyTimer();
          setStatus('ready');
        }}
        onSuccess={(token) => {
          clearReadyTimer();
          setStatus('ready');
          onTokenRef.current(token);
        }}
        onError={() => {
          clearReadyTimer();
          onTokenRef.current('');
          setStatus('error');
        }}
        onExpire={() => {
          clearReadyTimer();
          onTokenRef.current('');
          setStatus('expired');
        }}
        onTimeout={() => {
          clearReadyTimer();
          onTokenRef.current('');
          setStatus('timeout');
        }}
        options={{
          action,
          theme: 'light',
          size: compact ? 'compact' : 'flexible',
        }}
      />
    </div>
  );
}
