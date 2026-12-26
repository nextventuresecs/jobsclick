'use client';

import React from 'react';
import dynamic from 'next/dynamic';
import { useTranslations } from 'next-intl';
import { Loader2 } from 'lucide-react';
import { AppProvider, useAppContext } from '../context/AppContext';
import { ToastContainer } from './ui/ToastContainer';
import type { VerifiedSession } from '../lib/auth-session';

function ModalLoadingFallback() {
  const t = useTranslations('Auth');
  return (
    <div
      role="status"
      aria-live="polite"
      aria-busy="true"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
    >
      <div className="flex items-center gap-2.5 rounded-2xl border border-surface-border bg-white px-5 py-3.5 text-sm font-semibold text-charcoal-dark shadow-lg">
        <Loader2 className="h-4 w-4 motion-safe:animate-spin text-brand-orange" aria-hidden="true" />
        <span>{t('modalLoading')}</span>
      </div>
    </div>
  );
}

const AuthModal = dynamic(
  () =>
    // @ts-expect-error Next.js resolves extensionless TSX modules under NodeNext
    import('./auth/AuthModal').then(
      (m: { readonly AuthModal: React.ComponentType }) => m.AuthModal,
    ),
  { ssr: false, loading: () => <ModalLoadingFallback /> },
);

const LinkPhoneModal = dynamic(
  () =>
    // @ts-expect-error Next.js resolves extensionless TSX modules under NodeNext
    import('./auth/LinkPhoneModal').then(
      (m: { readonly LinkPhoneModal: React.ComponentType }) => m.LinkPhoneModal,
    ),
  { ssr: false, loading: () => <ModalLoadingFallback /> },
);

function LazyModals() {
  const { isAuthModalOpen, user } = useAppContext();
  return (
    <>
      {isAuthModalOpen ? <AuthModal /> : null}
      {user?.requiresPhoneLink ? <LinkPhoneModal /> : null}
    </>
  );
}

export function ClientProviders({
  children,
  initialSession,
}: {
  readonly children: React.ReactNode;
  readonly initialSession?: VerifiedSession | null;
}) {
  return (
    <AppProvider initialSession={initialSession}>
      {children}
      <LazyModals />
      <ToastContainer />
    </AppProvider>
  );
}
