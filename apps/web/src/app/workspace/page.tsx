'use client';

import React, { useEffect } from 'react';
import dynamic from 'next/dynamic';
import { useRouter } from 'next/navigation';
import { useLocale, useTranslations } from 'next-intl';
import { useAppContext } from '@/context/AppContext';
import { resolveWorkspaceKind } from './workspace-role';

const SeekerWorkspace = dynamic(
  () =>
    // @ts-expect-error Next.js resolves extensionless TSX modules under NodeNext
    import('../../components/workspaces/SeekerWorkspace').then(
      (m: { readonly SeekerWorkspace: React.ComponentType }) => m.SeekerWorkspace,
    ),
  { ssr: false, loading: () => <WorkspaceSkeleton /> },
);
const EmployerWorkspace = dynamic(
  () =>
    // @ts-expect-error Next.js resolves extensionless TSX modules under NodeNext
    import('../../components/workspaces/EmployerWorkspace').then(
      (m: { readonly EmployerWorkspace: React.ComponentType }) => m.EmployerWorkspace,
    ),
  { ssr: false, loading: () => <WorkspaceSkeleton /> },
);
const InstitutionWorkspace = dynamic(
  () =>
    // @ts-expect-error Next.js resolves extensionless TSX modules under NodeNext
    import('../../components/workspaces/InstitutionWorkspace').then(
      (m: { readonly InstitutionWorkspace: React.ComponentType }) => m.InstitutionWorkspace,
    ),
  { ssr: false, loading: () => <WorkspaceSkeleton /> },
);
const AdminWorkspace = dynamic<{ readonly isMsmeDept?: boolean }>(
  () =>
    // @ts-expect-error Next.js resolves extensionless TSX modules under NodeNext
    import('../../components/workspaces/AdminWorkspace').then(
      (m: {
        readonly AdminWorkspace: React.ComponentType<{ readonly isMsmeDept?: boolean }>;
      }) => m.AdminWorkspace,
    ),
  { ssr: false, loading: () => <WorkspaceSkeleton /> },
);

function WorkspaceSkeleton() {
  const t = useTranslations('SeekerWorkspace');
  return (
    <div
      className="mx-auto max-w-7xl px-4 py-4 sm:px-6 sm:py-5 lg:px-8"
      role="status"
      aria-label={t('loading')}
    >
      <div className="rounded-2xl border border-surface-border bg-white p-6 shadow-card sm:p-8">
        <div className="flex items-center gap-4">
          <div className="h-16 w-16 animate-pulse rounded-2xl bg-gray-soft" />
          <div className="space-y-2.5">
            <div className="h-6 w-52 animate-pulse rounded-lg bg-gray-soft" />
            <div className="h-4 w-40 sm:w-72 animate-pulse rounded-lg bg-gray-surface" />
          </div>
        </div>
      </div>
      <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="h-28 animate-pulse rounded-2xl border border-surface-border bg-white shadow-card" />
        <div className="h-28 animate-pulse rounded-2xl border border-surface-border bg-white shadow-card" />
        <div className="h-28 animate-pulse rounded-2xl border border-surface-border bg-white shadow-card" />
      </div>
      <div className="mt-6 h-80 animate-pulse rounded-2xl border border-surface-border bg-white shadow-card" />
    </div>
  );
}

export default function WorkspacePage() {
  const router = useRouter();
  const locale = useLocale();
  const t = useTranslations('Auth');
  const { user, isAuthenticated, isLoadingSession, openAuthModal } = useAppContext();
  const [isInstitutionEntry, setIsInstitutionEntry] = React.useState(false);

  useEffect(() => {
    if (!isLoadingSession && !isAuthenticated) {
      if (new URLSearchParams(window.location.search).get('signIn') === 'institution') {
        setIsInstitutionEntry(true);
        openAuthModal('institution');
      } else {
        openAuthModal('job_seeker');
        router.replace(locale === 'hi' ? '/hi' : '/');
      }
    }
  }, [isLoadingSession, isAuthenticated, openAuthModal, router, locale]);

  if (!isLoadingSession && !isAuthenticated && isInstitutionEntry) {
    return (
      <div className="mx-auto max-w-md px-4 py-16 text-center">
        <h1 className="text-2xl font-semibold text-charcoal-dark">{t('accountInstitution')}</h1>
        <button
          type="button"
          className="mt-5 min-h-12 rounded-xl bg-brand-orange px-5 text-sm font-semibold text-white focus-visible:ring-2 focus-visible:ring-brand-orange focus-visible:ring-offset-2"
          onClick={() => openAuthModal('institution')}
        >
          {t('signInTitle')}
        </button>
      </div>
    );
  }

  if (isLoadingSession || !isAuthenticated || !user) {
    return <WorkspaceSkeleton />;
  }

  let workspaceContent: React.ReactNode;
  switch (resolveWorkspaceKind(user.role)) {
    case 'seeker':
      return <SeekerWorkspace key={user.id} />;
    case 'employer':
      return <EmployerWorkspace key={user.id} />;
    case 'institution':
      return <InstitutionWorkspace key={user.id} />;
    case 'msme_admin':
      workspaceContent = <AdminWorkspace isMsmeDept />;
      break;
    case 'admin':
      workspaceContent = <AdminWorkspace />;
      break;
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-4 sm:px-6 sm:py-5 lg:px-8">
      {workspaceContent}
    </div>
  );
}
