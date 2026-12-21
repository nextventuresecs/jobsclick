'use client';

import React from 'react';
import { useTranslations } from 'next-intl';
import { MessageSquare, ShieldCheck } from 'lucide-react';

export function SeekerMessagesTab() {
  const t = useTranslations('SeekerWorkspace');

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#111827]">
            {t('messagesHeading')}
          </h1>
          <p className="mt-1 text-sm text-gray-600">{t('messagesSubheading')}</p>
        </div>
        <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-800">
          <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
          <span>{t('messagesPrivacyBadge')}</span>
        </span>
      </div>

      <div className="rounded-2xl border border-dashed border-gray-300 bg-white px-6 py-12 text-center">
        <div className="mx-auto grid size-12 place-items-center rounded-2xl bg-orange-50 text-[#C2410C]">
          <MessageSquare className="h-6 w-6" aria-hidden="true" />
        </div>
        <h2 className="mt-3 text-base font-bold text-[#111827]">
          {t('messagesEmptyTitle')}
        </h2>
        <p className="mx-auto mt-1.5 max-w-md text-sm text-gray-600">
          {t('messagesEmptyDesc')}
        </p>
      </div>
    </div>
  );
}
