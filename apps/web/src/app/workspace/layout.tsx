'use client';

import React, { type ReactNode } from 'react';
import { useTranslations } from 'next-intl';
import { usePathname } from 'next/navigation';
import { useApp } from '../../context/AppContext';
import { Navbar } from '../../components/layout/Navbar';
import { Footer } from '../../components/layout/Footer';
import { RoleRouteShell, isWorkspaceRole } from '../../components/workspaces/RoleRouteShell';

export default function WorkspaceLayout({ children }: { readonly children: ReactNode }) {
  const t = useTranslations('Navigation');

  const { currentUserRole, isAuthenticated, isLoadingSession } = useApp();
  const path = usePathname();
  const hasRoleShell = isAuthenticated && isWorkspaceRole(currentUserRole);
  const roleHome = hasRoleShell && /^\/(hi\/)?workspace\/?$/.test(path);
  const roleSubRoute = hasRoleShell && !roleHome;
  const isSettings = /^\/(hi\/)?workspace\/settings\/?$/.test(path);

  return (
    <div className="flex min-h-dvh flex-col bg-gray-soft">
      <a
        href="#workspace-main"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-2 focus:z-50 focus:flex focus:min-h-11 focus:items-center focus:rounded-lg focus:bg-white focus:px-4 focus:text-sm focus:font-semibold focus:text-charcoal-dark focus:outline focus:outline-2"
      >
        {t('skipToWorkspace')}
      </a>
      {isLoadingSession ? (
        <div aria-hidden="true" className="h-16 border-b border-surface-border bg-white" />
      ) : roleSubRoute ? (
        <RoleRouteShell role={currentUserRole} activeNav={isSettings ? 'settings' : undefined} headerOnly />
      ) : (
        !roleHome && <Navbar workspace />
      )}
      <main id="workspace-main" tabIndex={-1} className="flex-1">
        {children}
      </main>
      <div className={hasRoleShell ? 'pb-[calc(60px+env(safe-area-inset-bottom))] lg:pb-0' : undefined}>
        <Footer compact />
      </div>
    </div>
  );
}
