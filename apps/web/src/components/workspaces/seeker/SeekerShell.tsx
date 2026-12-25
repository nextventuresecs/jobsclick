'use client';
import React from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { Briefcase, Home, MessageSquare, Search, User } from 'lucide-react';
import { WorkspaceShell } from '../WorkspaceShell';
export type SeekerNavTab =
  'home' | 'my-jobs' | 'messages' | 'profile' | 'cv-preview' | 'notifications';

interface SeekerShellProps {
  readonly activeTab: SeekerNavTab;
  readonly onSelectTab: (tab: SeekerNavTab) => void;
  readonly userName?: string;
  readonly avatarUrl?: string;
  readonly hasUnreadNotifications?: boolean;
  readonly children: React.ReactNode;
}

export function SeekerShell(props: SeekerShellProps) {
  const t = useTranslations('SeekerWorkspace');
  const locale = useLocale();
  return (
    <WorkspaceShell<SeekerNavTab>
      {...props}
      activeTab={props.activeTab === 'cv-preview' ? 'profile' : props.activeTab}
      profile="profile"
      notifications="notifications"
      primary={[
        { id: 'home', label: t('navHome'), icon: Home },
        {
          id: 'home',
          label: t('navFindJobs'),
          icon: Search,
          href: locale === 'hi' ? '/hi/jobs' : '/jobs',
        },
        { id: 'my-jobs', label: t('navMyJobs'), icon: Briefcase },
        { id: 'messages', label: t('navMessages'), icon: MessageSquare },
        { id: 'profile', label: t('navProfile'), icon: User },
      ]}
    />
  );
}
