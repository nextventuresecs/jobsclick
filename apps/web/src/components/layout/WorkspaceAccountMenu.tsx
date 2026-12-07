'use client';

import React, { useRef } from 'react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { ChevronDown, LogOut, Settings, UserRound } from 'lucide-react';

const row = 'flex min-h-11 w-full items-center gap-2 rounded-lg px-3 text-left text-sm font-medium hover:bg-gray-soft focus-visible:outline focus-visible:outline-2 focus-visible:outline-charcoal';

export function WorkspaceAccountMenu({ settingsHref, settingsCurrent, busy, onSignOut, onSignOutAll }: {
  readonly settingsHref: string;
  readonly settingsCurrent: boolean;
  readonly busy: boolean;
  readonly onSignOut: () => Promise<void>;
  readonly onSignOutAll: () => Promise<void>;
}) {
  const t = useTranslations('Navigation');
  const disclosure = useRef<HTMLDetailsElement>(null);
  const trigger = useRef<HTMLElement>(null);

  const close = () => {
    if (disclosure.current) disclosure.current.open = false;
  };

  return (
    <details
      ref={disclosure}
      className="relative"
      onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) close(); }}
      onKeyDown={(event) => {
        if (event.key !== 'Escape' || !event.currentTarget.open) return;
        event.stopPropagation();
        close();
        trigger.current?.focus();
      }}
    >
      <summary
        ref={trigger}
        aria-label={t('accountMenu')}
        className="flex min-h-11 min-w-11 cursor-pointer list-none items-center justify-center gap-2 rounded-lg border border-surface-border px-2 text-sm font-semibold text-charcoal-dark hover:bg-gray-soft focus-visible:outline focus-visible:outline-2 focus-visible:outline-charcoal sm:px-3"
      >
        <UserRound aria-hidden="true" className="size-4" />
        <span className="hidden sm:inline">{t('accountMenu')}</span>
        <ChevronDown aria-hidden="true" className="hidden size-3.5 sm:block" />
      </summary>
      <div className="absolute right-0 top-full z-50 mt-2 w-60 max-w-[calc(100vw-2rem)] rounded-xl border border-surface-border bg-white p-1.5 shadow-lg">
        <Link href={settingsHref} aria-current={settingsCurrent ? 'page' : undefined} onClick={close} className={row}>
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
