'use client';

import React from 'react';
import { useRouter } from 'next/navigation';
import { useLocale, useTranslations } from 'next-intl';
import { Briefcase, Home, Mail, MessageSquare, Search, User, Users } from 'lucide-react';
import type { ClientRole } from '@indian-job-portal/validation';
import { WorkspaceShell } from './WorkspaceShell';

export type WorkspaceRole = 'jobseeker' | 'employer' | 'institution';

export function isWorkspaceRole(role: ClientRole | null | undefined): role is WorkspaceRole {
  return role === 'jobseeker' || role === 'employer' || role === 'institution';
}

interface RoleRouteShellProps {
  readonly role: WorkspaceRole;
  readonly activeNav?: 'jobs' | 'settings';
  readonly headerOnly?: boolean;
  readonly children?: React.ReactNode;
}

export function RoleRouteShell({
  role,
  activeNav,
  headerOnly = false,
  children,
}: RoleRouteShellProps) {
  const nav = useTranslations('Navigation');
  const emp = useTranslations('EmployerWorkspace');
  const inst = useTranslations('InstitutionWorkspace');
  const locale = useLocale();
  const router = useRouter();

  const prefix = locale === 'hi' ? '/hi' : '';
  const jobsHref = `${prefix}/jobs`;
  const homeTab = role === 'jobseeker' ? 'home' : 'overview';

  const navigateToTab = (tab: string) => {
    const query = tab === homeTab ? '' : `?tab=${encodeURIComponent(tab)}`;
    router.push(`${prefix}/workspace${query}`);
  };

  if (role === 'employer') {
    return (
      <WorkspaceShell
        activeTab=""
        onSelectTab={navigateToTab}
        profile="profile"
        notifications="notifications"
        settingsCurrent={activeNav === 'settings'}
        headerOnly={headerOnly}
        activeHref={activeNav === 'jobs' ? jobsHref : undefined}
        primary={[
          { id: 'overview', label: nav('navOverview'), icon: Home },
          { id: 'manage-jobs', label: nav('navVacancies'), icon: Briefcase },
          { id: 'applicants', label: nav('navApplicants'), icon: Users },
          { id: 'messages', label: nav('navMessages'), icon: MessageSquare },
        ]}
        more={[
          { id: 'post-job', label: emp('tabPostJob') },
          { id: 'qr-code', label: emp('tabWalkinPoster') },
          { id: 'profile', label: nav('navProfile') },
        ]}
      >
        {children}
      </WorkspaceShell>
    );
  }

  if (role === 'institution') {
    return (
      <WorkspaceShell
        activeTab=""
        onSelectTab={navigateToTab}
        profile="profile"
        notifications="notifications"
        settingsCurrent={activeNav === 'settings'}
        headerOnly={headerOnly}
        activeHref={activeNav === 'jobs' ? jobsHref : undefined}
        primary={[
          { id: 'overview', label: nav('navOverview'), icon: Home },
          { id: 'students', label: nav('navStudents'), icon: Users },
          { id: 'inquiries', label: nav('navInquiries'), icon: Mail },
          { id: 'messages', label: nav('navMessages'), icon: MessageSquare },
        ]}
        more={[
          { id: 'cms', label: inst('tabCms') },
          { id: 'bulk-import', label: inst('tabBulkImport') },
          { id: 'profile', label: nav('navProfile') },
        ]}
      >
        {children}
      </WorkspaceShell>
    );
  }

  return (
    <WorkspaceShell
      activeTab=""
      onSelectTab={navigateToTab}
      profile="profile"
      notifications="notifications"
      settingsCurrent={activeNav === 'settings'}
      headerOnly={headerOnly}
      activeHref={activeNav === 'jobs' ? jobsHref : undefined}
      primary={[
        { id: 'home', label: nav('home'), icon: Home },
        { id: 'jobs', label: nav('findJobs'), icon: Search, href: jobsHref },
        { id: 'my-jobs', label: nav('navMyJobs'), icon: Briefcase },
        { id: 'messages', label: nav('navMessages'), icon: MessageSquare },
        { id: 'profile', label: nav('navProfile'), icon: User },
      ]}
    >
      {children}
    </WorkspaceShell>
  );
}
