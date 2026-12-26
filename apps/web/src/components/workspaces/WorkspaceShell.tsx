'use client';

import React from 'react';
import { WorkspaceAccountMenu } from '../layout/WorkspaceAccountMenu';
import { useWorkspaceSignOut } from '../layout/useWorkspaceSignOut';
import { useApp } from '../../context/AppContext';
import Link from 'next/link';
import { useLocale, useTranslations } from 'next-intl';
import { JobsClickLogo } from '@indian-job-portal/ui';
import { Bell, Menu, type LucideIcon } from 'lucide-react';
import type { ClientRole } from '@indian-job-portal/validation';
import { LanguageSwitcher } from '../language-switcher';
import { getAvatarInitial } from '../../lib/display-identity';

const ROLE_LABEL_KEYS: Record<ClientRole, 'jobseeker' | 'employer' | 'institution' | 'msmeDept' | 'admin'> = {
  jobseeker: 'jobseeker',
  employer: 'employer',
  institution: 'institution',
  msme_dept: 'msmeDept',
  platform_admin: 'admin',
} as const;

interface WorkspaceShellProps<T extends string> {
  activeTab: T;
  onSelectTab: (tab: T) => void;
  profile: T;
  notifications: T;
  userName?: string;
  avatarUrl?: string;
  hasUnreadNotifications?: boolean;
  settingsCurrent?: boolean;
  headerOnly?: boolean;
  activeHref?: string;
  primary: readonly { id: T; label: string; icon: LucideIcon; href?: string }[];
  more?: readonly { id: T; label: string }[];
  children?: React.ReactNode;
}

export function WorkspaceShell<T extends string>({
  activeTab,
  onSelectTab,
  profile,
  notifications,
  primary,
  more,
  userName,
  avatarUrl,
  hasUnreadNotifications,
  settingsCurrent = false,
  headerOnly = false,
  activeHref,
  children,
}: WorkspaceShellProps<T>) {
  const nav = useTranslations('Navigation');
  const tRoles = useTranslations('Roles');
  const selected = more?.find((item) => item.id === activeTab);
  const app = useApp();
  const roleLabel = app.currentUserRole ? tRoles(ROLE_LABEL_KEYS[app.currentUserRole]) : undefined;
  const { signingOutAll, handleSignOutAll } = useWorkspaceSignOut(app);
  const locale = useLocale();
  const homeHref = locale === 'hi' ? '/hi' : '/';
  const initial = getAvatarInitial(userName, app.currentUserRole);

  const focusRing =
    'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-charcoal';

  const header = (
      <header className="sticky top-0 z-40 border-b border-gray-200 bg-white">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-1 px-3 sm:px-6 lg:px-8">
          {/* Brand */}
          <Link
            href={homeHref}
            className={`flex min-h-11 shrink-0 items-center rounded-md ${focusRing}`}
            aria-label={nav('home')}
          >
            <JobsClickLogo variant="full" size="sm" className="sm:[&_svg]:h-9" />
          </Link>

          <nav
            aria-label={nav('workspaceSections')}
            className="fixed inset-x-0 bottom-0 grid grid-cols-5 border-t border-gray-200 bg-white pb-[env(safe-area-inset-bottom)] lg:static lg:flex lg:h-full lg:items-stretch lg:border-0 lg:pb-0"
          >
            {primary.map(({ id, label, icon: Icon, href }) => {
              const current = href ? activeHref === href : !activeHref && activeTab === id;
              const classes =
                'flex min-h-[60px] min-w-0 flex-col items-center justify-center gap-1 border-t-2 px-0.5 text-[11px] font-medium lg:flex-row lg:gap-2 lg:border-b-2 lg:border-t-0 lg:px-3 lg:text-sm xl:px-4 ' +
                focusRing +
                (current
                  ? ' border-[#C2410C] text-[#C2410C]'
                  : ' border-transparent text-gray-600 hover:bg-gray-50') +
                (id === profile ? ' lg:hidden' : '');
              const content = (
                <>
                  <Icon aria-hidden="true" className="size-5 shrink-0 lg:size-4" />
                  <span className="max-w-full truncate">{label}</span>
                </>
              );
              return href ? (
                <Link
                  key={href}
                  href={href}
                  aria-current={current ? 'page' : undefined}
                  className={classes}
                >
                  {content}
                </Link>
              ) : (
                <button
                  key={id}
                  type="button"
                  aria-current={current ? 'page' : undefined}
                  onClick={() => onSelectTab(id)}
                  className={classes}
                >
                  {content}
                </button>
              );
            })}
            {more && (
              <label
                className={
                  'relative flex min-w-0 flex-col items-center justify-center gap-1 border-t-2 text-[11px] font-medium focus-within:ring-2 lg:max-w-36 lg:flex-row lg:gap-2 lg:border-b-2 lg:border-t-0 lg:px-3 lg:text-sm ' +
                  (selected
                    ? 'border-[#C2410C] text-[#C2410C]'
                    : 'border-transparent text-gray-600 hover:bg-gray-50')
                }
              >
                <Menu aria-hidden="true" className="size-5 shrink-0 lg:size-4" />
                <span className="max-w-full truncate">{selected?.label ?? nav('more')}</span>
                <select
                  aria-label={nav('workspaceSections')}
                  value={selected?.id ?? ''}
                  onChange={(event) => {
                    const item = more.find((x) => x.id === event.target.value);
                    if (item) onSelectTab(item.id);
                  }}
                  className="absolute inset-0 size-full cursor-pointer opacity-0"
                >
                  <option value="" disabled>
                    {nav('more')}
                  </option>
                  {more.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.label}
                    </option>
                  ))}
                </select>
              </label>
            )}
          </nav>
          {/* Right Controls: Language, Notifications, Avatar */}
          <div className="flex shrink-0 items-center gap-0 sm:gap-2">
            <LanguageSwitcher className="px-1 sm:px-2.5" />

            <button
              type="button"
              onClick={() => onSelectTab(notifications)}
              aria-label={nav('navNotifications')}
              aria-current={!activeHref && !settingsCurrent && activeTab === notifications ? 'page' : undefined}
              className={`relative grid size-11 place-items-center rounded-full text-gray-600 transition-colors hover:bg-gray-100 cursor-pointer ${focusRing} ${
                !activeHref && !settingsCurrent && activeTab === notifications ? 'bg-orange-50 text-[#C2410C]' : ''
              }`}
            >
              <Bell className="h-5 w-5" aria-hidden="true" />
              {hasUnreadNotifications && (
                <span
                  aria-hidden="true"
                  className="absolute right-2.5 top-2.5 h-2 w-2 rounded-full bg-[#C2410C] ring-2 ring-white"
                />
              )}
            </button>

            <WorkspaceAccountMenu
              roleLabel={roleLabel}
              settingsHref={locale === 'hi' ? '/hi/workspace/settings' : '/workspace/settings'}
              settingsCurrent={settingsCurrent}
              profileCurrent={!activeHref && !settingsCurrent && activeTab === profile}
              busy={signingOutAll}
              onSignOut={() => app.logout()}
              onSignOutAll={handleSignOutAll}
              onProfile={() => onSelectTab(profile)}
              profileLabel={nav('navProfile')}
              avatar={
                <span className="grid size-10 place-items-center overflow-hidden rounded-full border border-orange-100 bg-[#FFF0E5] text-sm font-bold text-[#C2410C]">
                  {avatarUrl ? (
                    <img src={avatarUrl} alt="" className="size-full object-cover" />
                  ) : (
                    initial
                  )}
                </span>
              }
            />
          </div>
        </div>
      </header>
  );

  if (headerOnly) {
    return header;
  }

  return (
    <div className="min-h-screen bg-[#F9FAFB] text-charcoal flex flex-col">
      {header}

      {/* Main Content Area (bottom padding clears mobile bottom nav) */}
      <div className="mx-auto w-full max-w-7xl flex-1 px-4 py-4 sm:px-6 lg:px-8 lg:py-5">
        {children}
      </div>
    </div>
  );
}
