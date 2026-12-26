'use client';

import React, { useEffect, useRef } from 'react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { ChevronDown, LogOut, Settings, ShieldCheck, UserRound } from 'lucide-react';

const row = 'flex min-h-12 min-w-12 w-full items-center gap-2 rounded-lg px-3 text-left text-base font-medium transition-colors hover:bg-gray-soft focus-visible:outline focus-visible:outline-2 focus-visible:outline-charcoal cursor-pointer';
const activeRow = ' bg-orange-50 text-[#C2410C] font-semibold hover:bg-orange-50';

export function WorkspaceAccountMenu({ avatar, roleLabel, onProfile, profileHref, profileLabel, profileCurrent = false, settingsHref, settingsCurrent, busy, onSignOut, onSignOutAll }: {
  readonly avatar?: React.ReactNode;
  readonly roleLabel?: string;
  readonly onProfile?: () => void;
  readonly profileHref?: string;
  readonly profileLabel?: string;
  readonly profileCurrent?: boolean;
  readonly settingsHref: string;
  readonly settingsCurrent: boolean;
  readonly busy: boolean;
  readonly onSignOut: () => Promise<void>;
  readonly onSignOutAll: () => Promise<void>;
}) {
  const t = useTranslations('Navigation');
  const disclosure = useRef<HTMLDetailsElement>(null);
  const trigger = useRef<HTMLElement>(null);

  useEffect(() => {
    function dismissOutsidePointer(event: PointerEvent) {
      const menu = disclosure.current;
      if (menu?.open && event.target instanceof Node && !menu.contains(event.target)) {
        menu.open = false;
      }
    }

    function dismissOnEscape(event: KeyboardEvent) {
      const menu = disclosure.current;
      if (!menu?.open || event.key !== 'Escape') return;
      event.preventDefault();
      const active = document.activeElement;
      const shouldRestoreFocus =
        active !== null && (menu.contains(active) || active === document.body);
      menu.open = false;
      if (shouldRestoreFocus) trigger.current?.focus();
    }

    document.addEventListener('pointerdown', dismissOutsidePointer, true);
    document.addEventListener('keydown', dismissOnEscape);
    return () => {
      document.removeEventListener('pointerdown', dismissOutsidePointer, true);
      document.removeEventListener('keydown', dismissOnEscape);
    };
  }, []);

  const close = () => {
    if (disclosure.current) disclosure.current.open = false;
  };

  return (
    <details
      ref={disclosure}
      className="relative"
      onBlur={(event) => {
        // Safari may leave focus unset when an action inside the menu is clicked.
        const next = event.relatedTarget;
        if (next && !event.currentTarget.contains(next)) close();
      }}
    >
      <summary
        ref={trigger}
        aria-label={t('accountMenu')}
        className={avatar ? "grid size-12 cursor-pointer list-none place-items-center rounded-full focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-charcoal" : "flex min-h-12 min-w-12 cursor-pointer list-none items-center justify-center gap-2 rounded-lg border border-surface-border px-2 text-base font-semibold text-charcoal-dark hover:bg-gray-soft focus-visible:outline focus-visible:outline-2 focus-visible:outline-charcoal sm:px-3"}
      >
        {avatar ?? <>
        <UserRound aria-hidden="true" className="size-4" />
        <span className="hidden sm:inline">{t('accountMenu')}</span>
        <ChevronDown aria-hidden="true" className="hidden size-3.5 sm:block" />
        </>}
      </summary>
      <div className="absolute right-0 top-full z-50 mt-2 w-60 max-w-[calc(100vw-2rem)] rounded-xl border border-surface-border bg-white p-1.5 shadow-lg">
        {roleLabel && (
          <div className="mb-1 flex items-center gap-1.5 border-b border-surface-border px-3 py-2 text-xs font-semibold text-gray-600">
            <ShieldCheck aria-hidden="true" className="size-3.5 shrink-0 text-[#C2410C]" />
            <span className="truncate">{roleLabel}</span>
          </div>
        )}
        {profileLabel && profileHref ? (
          <Link
            href={profileHref}
            aria-current={profileCurrent ? 'page' : undefined}
            onClick={close}
            className={row + (profileCurrent ? activeRow : '')}
          >
            <UserRound aria-hidden="true" className="size-4 shrink-0" />{profileLabel}
          </Link>
        ) : onProfile && profileLabel ? (
          <button
            type="button"
            aria-current={profileCurrent ? 'page' : undefined}
            className={row + (profileCurrent ? activeRow : '')}
            onClick={() => { close(); onProfile(); }}
          >
            <UserRound aria-hidden="true" className="size-4 shrink-0" />{profileLabel}
          </button>
        ) : null}
        <Link
          href={settingsHref}
          aria-current={settingsCurrent ? 'page' : undefined}
          onClick={close}
          className={row + (settingsCurrent ? activeRow : '')}
        >
          <Settings aria-hidden="true" className="size-4 shrink-0" />{t('accountSettings')}
        </Link>
        <div className="mt-1 border-t border-surface-border pt-1">
          <button type="button" disabled={busy} onClick={onSignOut} className={row}>
            <LogOut aria-hidden="true" className="size-4 shrink-0" />{t('signOut')}
          </button>
          <button type="button" disabled={busy} onClick={onSignOutAll} className={row + ' text-error'}>
            {t('signOutAll')}
          </button>
        </div>
      </div>
    </details>
  );
}
