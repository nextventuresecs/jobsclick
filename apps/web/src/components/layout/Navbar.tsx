'use client';

import React, { useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useLocale, useTranslations } from 'next-intl';
import { JobsClickLogo, Button } from '@indian-job-portal/ui';
import { Menu, X, Briefcase, LayoutDashboard } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { LanguageSwitcher } from '../language-switcher';
import { useWorkspaceSignOut } from './useWorkspaceSignOut';
import { WorkspaceAccountMenu } from './WorkspaceAccountMenu';
import { getAvatarInitial } from '../../lib/display-identity';
import type { ClientRole } from '@indian-job-portal/validation';

interface NavbarProps {
  readonly onOpenAuth?: (role?: string) => void;
  readonly workspace?: boolean;
}

const NAV_LINKS = [
  { path: '/jobs', labelKey: 'findJobs' },
  { path: '/company', labelKey: 'companies' },
  { path: '/how-it-works', labelKey: 'howItWorks' },
  { path: '/institutions', labelKey: 'institutions' },
] as const;

const WORKSPACE_LINKS = [
  { path: '/workspace', labelKey: 'myWorkspace' },
  NAV_LINKS[0],
] as const;

const ROLE_LABEL_KEYS: Record<ClientRole, 'jobseeker' | 'employer' | 'institution' | 'msmeDept' | 'admin'> = {
  jobseeker: 'jobseeker',
  employer: 'employer',
  institution: 'institution',
  msme_dept: 'msmeDept',
  platform_admin: 'admin',
} as const;

const focusRing =
  'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-charcoal';

export const Navbar: React.FC<NavbarProps> = ({ onOpenAuth, workspace = false }) => {
  const t = useTranslations('Navigation');
  const tRoles = useTranslations('Roles');
  const locale = useLocale();
  const pathname = usePathname();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const mobileMenuButton = useRef<HTMLButtonElement>(null);
  const links = workspace ? WORKSPACE_LINKS : NAV_LINKS;

  // Safe context access with fallback
  const app = (() => {
    try {
      return useApp();
    } catch {
      return null;
    }
  })();

  const handleOpenAuth = (role: ClientRole = 'jobseeker') => {
    if (onOpenAuth) {
      onOpenAuth(role);
    } else if (app) {
      app.openAuthModal(role);
    }
  };

  const isActive = (path: string) => {
    const localPath = pathname.replace(/^\/hi(?=\/|$)/, '') || '/';
    return localPath === path || (path !== '/workspace' && localPath.startsWith(`${path}/`));
  };
  const localHref = (path: string) => (locale === 'hi' ? '/hi' + (path === '/' ? '' : path) : path);

  const { signingOutAll, handleSignOutAll } = useWorkspaceSignOut(app);

  return (
    <header
      className={workspace
        ? 'relative z-40 border-b border-surface-border bg-white'
        : 'sticky top-0 z-40 border-b border-surface-border bg-white/95 backdrop-blur-md'}
      onKeyDown={(event) => {
        if (event.key === 'Escape' && mobileMenuOpen) {
          setMobileMenuOpen(false);
          mobileMenuButton.current?.focus();
        }
      }}
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="flex h-16 items-center justify-between gap-2 xl:gap-4">
          {/* Zone 1: Brand Wordmark */}
          <Link
            href={localHref('/')}
            className={'flex min-h-12 shrink-0 items-center rounded-md text-left ' + focusRing}
            aria-label={t('home')}
          >
            <JobsClickLogo variant="full" size="sm" className="sm:[&_svg]:h-9" />
          </Link>

          {/* Zone 2: Navigation Links */}
          <nav className="hidden items-center gap-1.5 text-sm font-medium xl:flex">
            {links.map(({ path, labelKey }) => {
              const active = isActive(path);
              return (
                <Link
                  key={path}
                  href={localHref(path)}
                  aria-current={active ? 'page' : undefined}
                  className={`inline-flex min-h-11 items-center whitespace-nowrap rounded-lg px-2 py-2 transition-colors duration-150 xl:px-3 ${focusRing} ${
                    active
                      ? 'bg-brand-orange-subtle font-semibold text-brand-orange'
                      : 'text-gray-text hover:bg-gray-soft hover:text-brand-orange'
                  }`}
                >
                  {t(labelKey)}
                </Link>
              );
            })}
          </nav>

          {/* Zone 3: Right Actions (Auth + Language + Avatar) */}
          <div className="flex shrink-0 items-center gap-2 xl:gap-3">
            {app?.isAuthenticated && !workspace ? (
              <Link
                href={localHref('/workspace')}
                className={
                  'hidden min-h-10 items-center gap-1.5 whitespace-nowrap rounded-xl border border-orange-200 bg-[#FFF0E5] px-3.5 text-sm font-semibold text-[#C2410C] transition-colors duration-150 hover:border-orange-300 hover:bg-orange-100 xl:inline-flex ' +
                  focusRing
                }
              >
                <LayoutDashboard aria-hidden="true" className="h-4 w-4 shrink-0" />
                <span>{t('myWorkspace')}</span>
              </Link>
            ) : !workspace ? (
              <div className="hidden items-center gap-2.5 xl:flex">
                <button
                  type="button"
                  onClick={() => handleOpenAuth('jobseeker')}
                  className={
                    'min-h-11 cursor-pointer whitespace-nowrap rounded-lg px-3 py-2 text-sm font-medium text-gray-text transition-colors duration-150 hover:bg-gray-soft hover:text-charcoal-dark ' +
                    focusRing
                  }
                >
                  {t('signIn')}
                </button>

                <Button
                  variant="primary"
                  size="sm"
                  onClick={() => handleOpenAuth('employer')}
                  className="inline-flex items-center gap-1.5 whitespace-nowrap px-4 font-semibold shadow-xs"
                >
                  <Briefcase aria-hidden="true" className="h-3.5 w-3.5" />
                  <span>{t('postJob')}</span>
                </Button>
              </div>
            ) : null}

            {!workspace && (
              <span aria-hidden="true" className="hidden h-5 w-px bg-gray-200 xl:block" />
            )}

            <div className="flex items-center gap-1 sm:gap-2">
              <LanguageSwitcher />
              {app?.isAuthenticated && (
                <WorkspaceAccountMenu
                  roleLabel={app.currentUserRole ? tRoles(ROLE_LABEL_KEYS[app.currentUserRole]) : undefined}
                  profileHref={localHref('/workspace?tab=profile')}
                  profileLabel={t('navProfile')}
                  settingsHref={localHref('/workspace/settings')}
                  settingsCurrent={isActive('/workspace/settings')}
                  busy={signingOutAll}
                  onSignOut={() => app.logout()}
                  onSignOutAll={handleSignOutAll}
                  avatar={
                    <span className="grid size-10 place-items-center overflow-hidden rounded-full border border-orange-100 bg-[#FFF0E5] text-sm font-bold text-[#C2410C]">
                      {getAvatarInitial(undefined, app.currentUserRole)}
                    </span>
                  }
                />
              )}
              <button
                ref={mobileMenuButton}
                type="button"
                onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
                className={
                  'grid size-11 place-items-center rounded-lg text-gray-text motion-safe:transition-colors duration-150 hover:bg-gray-soft xl:hidden ' +
                  focusRing
                }
                aria-label={t('toggleMenu')}
                aria-expanded={mobileMenuOpen}
                aria-controls={mobileMenuOpen ? 'mobile-navigation' : undefined}
              >
                {mobileMenuOpen ? (
                  <X aria-hidden="true" className="h-6 w-6" />
                ) : (
                  <Menu aria-hidden="true" className="h-6 w-6" />
                )}
              </button>
            </div>
          </div>
        </div>
        {workspace && app?.isAuthenticated && app.currentUserRole && (
          <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 border-t border-surface-border py-2 text-sm xl:hidden">
            <span className="inline-flex items-center gap-2 font-semibold text-charcoal-dark">
              <LayoutDashboard aria-hidden="true" className="size-4 shrink-0 text-brand-orange" />
              {t('myWorkspace')}
            </span>
            <span className="font-medium text-gray-text">{tRoles(ROLE_LABEL_KEYS[app.currentUserRole])}</span>
          </div>
        )}
      </div>

      {/* Mobile Drawer Menu & Backdrop */}
      {mobileMenuOpen && (
        <>
          {!workspace && <div
            aria-hidden="true"
            onClick={() => setMobileMenuOpen(false)}
            className="fixed inset-x-0 top-16 bottom-0 z-30 bg-charcoal-dark/25 backdrop-blur-xs xl:hidden"
          />}
          <nav
            id="mobile-navigation"
            className="relative z-40 max-h-[calc(100dvh-4rem)] space-y-1 overflow-y-auto border-b border-surface-border bg-white px-4 pt-3 pb-6 shadow-lg sm:px-6 xl:hidden"
          >
            {links.map(({ path, labelKey }) => {
              const active = isActive(path);
              return (
                <Link
                  key={path}
                  href={localHref(path)}
                  aria-current={active ? 'page' : undefined}
                  onClick={() => setMobileMenuOpen(false)}
                  className={`flex min-h-12 items-center rounded-xl px-4 py-2.5 text-base font-medium transition-colors duration-150 ${focusRing} ${
                    active
                      ? 'bg-brand-orange-subtle font-semibold text-brand-orange'
                      : 'text-charcoal hover:bg-gray-soft'
                  }`}
                >
                  {t(labelKey)}
                </Link>
              );
            })}

            {!workspace && <div className="flex flex-col gap-2.5 border-t border-surface-border pt-3">
              {app?.isAuthenticated && app?.currentUserRole && (
                <div className="w-full rounded-xl border border-orange-200 bg-orange-50 px-3 py-2 text-center text-xs font-semibold text-orange-950">
                  {tRoles(ROLE_LABEL_KEYS[app.currentUserRole])}
                </div>
              )}

              {app?.isAuthenticated ? (
                <div className="grid grid-cols-2 gap-2.5">
                  <Link
                    href={localHref('/workspace')}
                    onClick={() => setMobileMenuOpen(false)}
                    className={
                      'flex min-h-12 items-center justify-center rounded-xl bg-charcoal-dark px-3 py-2.5 text-center text-sm font-semibold text-white ' +
                      focusRing
                    }
                  >
                    {t('myWorkspace')}
                  </Link>
                  <button
                    type="button"
                    disabled={signingOutAll}
                    onClick={() => {
                      setMobileMenuOpen(false);
                      app.logout();
                    }}
                    className={
                      'flex min-h-12 items-center justify-center rounded-xl bg-red-50 px-3 py-2.5 text-center text-sm font-semibold text-error ' +
                      focusRing
                    }
                  >
                    {t('signOut')}
                  </button>
                  <button
                    type="button"
                    onClick={handleSignOutAll}
                    disabled={signingOutAll}
                    className={`col-span-2 min-h-12 rounded-xl px-3 py-2.5 text-center text-sm font-semibold text-error hover:bg-red-50 ${focusRing}`}
                  >
                    {t('signOutAll')}
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      handleOpenAuth('jobseeker');
                    }}
                    className={
                      'flex min-h-12 w-full items-center justify-center rounded-xl bg-gray-soft px-3 py-2.5 text-center text-sm font-semibold text-charcoal transition-colors duration-150 hover:bg-gray-light ' +
                      focusRing
                    }
                  >
                    {t('signIn')}
                  </button>
                  <Button
                    variant="primary"
                    size="md"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      handleOpenAuth('employer');
                    }}
                    className="w-full text-center"
                  >
                    {t('postJob')}
                  </Button>
                </div>
              )}
            </div>}
          </nav>
        </>
      )}
    </header>
  );
};
