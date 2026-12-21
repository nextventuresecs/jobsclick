'use client';

import React, { useTransition } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useLocale, useTranslations } from 'next-intl';
import { JobsClickLogo } from '@indian-job-portal/ui';
import {
  Bell,
  Briefcase,
  Home,
  Languages,
  MessageSquare,
  Search,
  User,
} from 'lucide-react';

export type SeekerNavTab =
  | 'home'
  | 'my-jobs'
  | 'messages'
  | 'profile'
  | 'cv-preview'
  | 'notifications';

interface SeekerShellProps {
  readonly activeTab: SeekerNavTab;
  readonly onSelectTab: (tab: SeekerNavTab) => void;
  readonly userName?: string;
  readonly avatarUrl?: string;
  readonly hasUnreadNotifications?: boolean;
  readonly children: React.ReactNode;
}

export function SeekerShell({
  activeTab,
  onSelectTab,
  userName,
  avatarUrl,
  hasUnreadNotifications = false,
  children,
}: SeekerShellProps) {
  const t = useTranslations('SeekerWorkspace');
  const locale = useLocale();
  const router = useRouter();
  const pathname = usePathname() || '/';
  const [isPending, startTransition] = useTransition();

  const jobsHref = locale === 'hi' ? '/hi/jobs' : '/jobs';
  const homeHref = locale === 'hi' ? '/hi' : '/';
  const initial = (userName?.trim().charAt(0) || 'U').toUpperCase();

  const isNavActive = (tab: SeekerNavTab) => {
    if (tab === 'profile') {
      return activeTab === 'profile' || activeTab === 'cv-preview';
    }
    return activeTab === tab;
  };

  const handleToggleLocale = () => {
    const nextLocale = locale === 'hi' ? 'en' : 'hi';
    document.cookie = `NEXT_LOCALE=${nextLocale}; path=/; max-age=31536000; SameSite=Lax`;
    startTransition(() => {
      if (nextLocale === 'hi' && !pathname.startsWith('/hi')) {
        router.push(pathname === '/' ? '/hi' : `/hi${pathname}`);
        return;
      }
      if (nextLocale === 'en' && pathname.startsWith('/hi')) {
        router.push(pathname.replace(/^\/hi(?:\/|$)/, '/') || '/');
        return;
      }
      router.refresh();
    });
  };

  const focusRing =
    'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-charcoal';

  return (
    <div className="min-h-screen bg-[#F9FAFB] text-charcoal flex flex-col">
      {/* Sticky Top Header (Desktop + Mobile) */}
      <header className="sticky top-0 z-40 border-b border-gray-200 bg-white/95 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
          {/* Brand */}
          <Link
            href={homeHref}
            className={`flex min-h-11 shrink-0 items-center rounded-md ${focusRing}`}
            aria-label={t('navHome')}
          >
            <JobsClickLogo variant="full" size="sm" />
          </Link>

          {/* Desktop Primary Nav */}
          <nav
            aria-label={t('navMenuAria')}
            className="hidden h-full items-center gap-1 md:flex"
          >
            <button
              type="button"
              onClick={() => onSelectTab('home')}
              aria-current={isNavActive('home') ? 'page' : undefined}
              className={`relative flex h-full min-w-[84px] items-center justify-center gap-2 px-4 text-sm font-medium transition-colors cursor-pointer ${focusRing} ${
                isNavActive('home')
                  ? 'text-[#C2410C] font-semibold'
                  : 'text-gray-600 hover:text-gray-900'
              }`}
            >
              <Home className="h-4 w-4" aria-hidden="true" />
              <span>{t('navHome')}</span>
              {isNavActive('home') && (
                <span className="absolute inset-x-2 bottom-0 h-0.5 rounded-t-full bg-[#C2410C]" />
              )}
            </button>

            <Link
              href={jobsHref}
              className={`relative flex h-full min-w-[96px] items-center justify-center gap-2 px-4 text-sm font-medium text-gray-600 transition-colors hover:text-gray-900 ${focusRing}`}
            >
              <Search className="h-4 w-4" aria-hidden="true" />
              <span>{t('navFindJobs')}</span>
            </Link>

            <button
              type="button"
              onClick={() => onSelectTab('my-jobs')}
              aria-current={isNavActive('my-jobs') ? 'page' : undefined}
              className={`relative flex h-full min-w-[92px] items-center justify-center gap-2 px-4 text-sm font-medium transition-colors cursor-pointer ${focusRing} ${
                isNavActive('my-jobs')
                  ? 'text-[#C2410C] font-semibold'
                  : 'text-gray-600 hover:text-gray-900'
              }`}
            >
              <Briefcase className="h-4 w-4" aria-hidden="true" />
              <span>{t('navMyJobs')}</span>
              {isNavActive('my-jobs') && (
                <span className="absolute inset-x-2 bottom-0 h-0.5 rounded-t-full bg-[#C2410C]" />
              )}
            </button>

            <button
              type="button"
              onClick={() => onSelectTab('messages')}
              aria-current={isNavActive('messages') ? 'page' : undefined}
              className={`relative flex h-full min-w-[96px] items-center justify-center gap-2 px-4 text-sm font-medium transition-colors cursor-pointer ${focusRing} ${
                isNavActive('messages')
                  ? 'text-[#C2410C] font-semibold'
                  : 'text-gray-600 hover:text-gray-900'
              }`}
            >
              <MessageSquare className="h-4 w-4" aria-hidden="true" />
              <span>{t('navMessages')}</span>
              {isNavActive('messages') && (
                <span className="absolute inset-x-2 bottom-0 h-0.5 rounded-t-full bg-[#C2410C]" />
              )}
            </button>
          </nav>

          {/* Right Controls: Language, Notifications, Avatar */}
          <div className="flex shrink-0 items-center gap-2 sm:gap-3">
            <button
              type="button"
              disabled={isPending}
              onClick={handleToggleLocale}
              className={`inline-flex min-h-11 items-center gap-1.5 rounded-lg px-2.5 text-sm font-medium text-gray-700 transition-colors hover:bg-gray-100 disabled:opacity-60 cursor-pointer ${focusRing}`}
              aria-label={locale === 'hi' ? 'Switch to English' : 'हिंदी भाषा चुनें'}
            >
              <Languages className="h-4 w-4 text-gray-500" aria-hidden="true" />
              <span>{locale === 'hi' ? 'English' : 'हिन्दी'}</span>
            </button>

            <button
              type="button"
              onClick={() => onSelectTab('notifications')}
              aria-label={t('navNotifications')}
              aria-current={activeTab === 'notifications' ? 'page' : undefined}
              className={`relative grid size-11 place-items-center rounded-full text-gray-600 transition-colors hover:bg-gray-100 cursor-pointer ${focusRing} ${
                activeTab === 'notifications' ? 'bg-orange-50 text-[#C2410C]' : ''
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

            <button
              type="button"
              onClick={() => onSelectTab('profile')}
              aria-label={t('navProfile')}
              aria-current={isNavActive('profile') ? 'page' : undefined}
              className={`relative grid size-10 shrink-0 place-items-center overflow-hidden rounded-full border transition-all cursor-pointer ${focusRing} ${
                isNavActive('profile')
                  ? 'border-[#C2410C] ring-2 ring-[#C2410C]/20'
                  : 'border-gray-200 hover:border-gray-300'
              }`}
            >
              {avatarUrl ? (
                <img
                  src={avatarUrl}
                  alt={userName || t('navProfile')}
                  className="h-full w-full object-cover"
                />
              ) : (
                <span className="flex h-full w-full items-center justify-center bg-[#FFF0E5] text-sm font-bold text-[#C2410C]">
                  {initial}
                </span>
              )}
            </button>
          </div>
        </div>
      </header>

      {/* Main Content Area (bottom padding clears mobile bottom nav) */}
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 pb-24 pt-5 sm:px-6 sm:pt-6 md:pb-10">
        {children}
      </main>

      {/* Persistent Mobile Bottom Navigation */}
      <nav
        aria-label={t('navMobileAria')}
        className="fixed inset-x-0 bottom-0 z-40 border-t border-gray-200 bg-white md:hidden"
        style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
      >
        <div className="grid grid-cols-5">
          {(
            [
              { id: 'home' as const, label: t('navHome'), icon: Home, href: undefined },
              { id: 'find-jobs' as const, label: t('navFindJobs'), icon: Search, href: jobsHref },
              { id: 'my-jobs' as const, label: t('navMyJobs'), icon: Briefcase, href: undefined },
              { id: 'messages' as const, label: t('navMessages'), icon: MessageSquare, href: undefined },
              { id: 'profile' as const, label: t('navProfile'), icon: User, href: undefined },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            const active = item.id !== 'find-jobs' && isNavActive(item.id);
            const commonClass = `relative flex min-h-[60px] flex-col items-center justify-center gap-1 px-1 text-[11px] font-medium transition-colors ${focusRing} ${
              active ? 'text-[#C2410C] font-semibold' : 'text-gray-500 hover:text-gray-900'
            }`;

            if (item.href) {
              return (
                <Link key={item.id} href={item.href} className={commonClass}>
                  <Icon className="h-5 w-5" aria-hidden="true" />
                  <span className="truncate max-w-full">{item.label}</span>
                </Link>
              );
            }

            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTab(item.id)}
                aria-current={active ? 'page' : undefined}
                className={`${commonClass} cursor-pointer`}
              >
                {active && (
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-3 top-0 h-0.5 rounded-b-full bg-[#C2410C]"
                  />
                )}
                <Icon className="h-5 w-5" aria-hidden="true" />
                <span className="truncate max-w-full">{item.label}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
