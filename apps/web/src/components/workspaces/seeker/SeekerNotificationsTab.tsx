'use client';

import React from 'react';
import { useTranslations } from 'next-intl';
import { Bell } from 'lucide-react';

export function SeekerNotificationsTab() {
  const t = useTranslations('SeekerWorkspace');

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-[#111827]">
          {t('notificationsHeading')}
        </h1>
        <p className="mt-1 text-sm text-gray-600">{t('notificationsSubheading')}</p>
      </div>

      <div className="rounded-2xl border border-dashed border-gray-300 bg-white px-6 py-12 text-center">
        <div className="mx-auto grid size-12 place-items-center rounded-2xl bg-gray-100 text-gray-500">
          <Bell className="h-6 w-6" aria-hidden="true" />
        </div>
        <h2 className="mt-3 text-base font-bold text-[#111827]">
          {t('notificationsEmptyTitle')}
        </h2>
        <p className="mx-auto mt-1.5 max-w-md text-sm text-gray-600">
          {t('notificationsEmptyDesc')}
        </p>
      </div>
    </div>
  );
}
