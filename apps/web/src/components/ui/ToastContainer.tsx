'use client';

import React from 'react';
import { useAppContext } from '@/context/AppContext';
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';

type ToastVariant = 'error' | 'success' | 'info';

interface ToastTheme {
  readonly container: string;
  readonly iconColor: string;
  readonly Icon: React.ComponentType<{ className?: string }>;
}

const TOAST_THEMES: Record<ToastVariant, ToastTheme> = {
  error: {
    container: 'border-red-200 bg-red-50 text-red-900',
    iconColor: 'text-red-600',
    Icon: AlertCircle,
  },
  success: {
    container: 'border-emerald-200 bg-emerald-50 text-emerald-900',
    iconColor: 'text-emerald-600',
    Icon: CheckCircle2,
  },
  info: {
    container: 'border-gray-light bg-white text-charcoal-dark',
    iconColor: 'text-brand-orange',
    Icon: Info,
  },
} as const;

export function ToastContainer() {
  const { toasts, removeToast } = useAppContext();

  return (
    <div
      aria-live="polite"
      aria-atomic="false"
      className="pointer-events-none fixed bottom-4 left-4 right-4 z-50 flex flex-col gap-2.5 sm:bottom-5 sm:left-auto sm:right-5 sm:w-full sm:max-w-sm"
    >
      {toasts.map((toast) => {
        const variant: ToastVariant =
          toast.type === 'error' || toast.type === 'success' ? toast.type : 'info';
        const theme = TOAST_THEMES[variant];
        const Icon = theme.Icon;

        return (
          <div
            key={toast.id}
            role="status"
            className={`pointer-events-auto flex items-start justify-between gap-3 rounded-2xl border p-4 shadow-lg motion-safe:transition-all duration-150 ${theme.container}`}
          >
            <div className="flex items-start gap-2.5 text-sm">
              <Icon className={`mt-0.5 h-4 w-4 shrink-0 ${theme.iconColor}`} aria-hidden="true" />
              <div>
                <p className="font-semibold leading-snug">{toast.title}</p>
                {toast.description && (
                  <p className="mt-0.5 text-xs leading-relaxed opacity-90">{toast.description}</p>
                )}
              </div>
            </div>
            <button
              type="button"
              onClick={() => removeToast(toast.id)}
              aria-label="Dismiss notification"
              className="-mr-1.5 -mt-1.5 inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-xl opacity-70 transition-opacity duration-150 hover:bg-black/5 hover:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-charcoal-dark"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
