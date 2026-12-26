'use client';

import React from 'react';
import { useApp } from '../../context/AppContext';
import { Navbar } from './Navbar';
import { Footer } from './Footer';
import { RoleRouteShell, isWorkspaceRole } from '../workspaces/RoleRouteShell';

function useSafeApp() {
  try {
    return useApp();
  } catch {
    return null;
  }
}

interface AdaptiveHeaderProps {
  readonly activeNav?: 'jobs' | 'settings';
}

export function AdaptiveHeader({ activeNav }: AdaptiveHeaderProps) {
  const app = useSafeApp();

  if (app && !app.isLoadingSession && app.isAuthenticated && isWorkspaceRole(app.currentUserRole)) {
    return <RoleRouteShell role={app.currentUserRole} activeNav={activeNav} headerOnly />;
  }

  return <Navbar />;
}

export function AdaptiveFooter() {
  const app = useSafeApp();

  if (app && !app.isLoadingSession && app.isAuthenticated && isWorkspaceRole(app.currentUserRole)) {
    return (
      <div className="pb-[calc(60px+env(safe-area-inset-bottom))] lg:pb-0">
        <Footer compact />
      </div>
    );
  }

  return <Footer />;
}
