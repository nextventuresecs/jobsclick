'use client';

import React from 'react';
import Link from 'next/link';
import { ArrowLeft, Languages, ShieldCheck } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { LanguageSwitcher } from '../../../components/language-switcher';

export default function WorkspaceSettingsPage() {
  const t = useTranslations('Navigation');
  const prefix = useLocale() === 'hi' ? '/hi' : '';

  return (
    <div className="mx-auto max-w-3xl px-4 py-8 sm:px-6">
      <Link href={prefix + '/workspace'} className="mb-4 inline-flex min-h-11 items-center gap-2 rounded-lg px-2 text-sm font-semibold focus-visible:outline focus-visible:outline-2">
        <ArrowLeft aria-hidden="true" className="size-4" />{t('myWorkspace')}
      </Link>
      <h1 className="mb-5 text-2xl font-bold text-charcoal-dark sm:text-3xl">{t('accountSettings')}</h1>
      <div className="divide-y divide-surface-border rounded-2xl border border-surface-border bg-white px-4 shadow-card sm:px-6">
        <section className="flex flex-wrap items-center justify-between gap-3 py-4">
          <h2 className="flex items-center gap-2 font-semibold text-charcoal-dark">
            <Languages aria-hidden="true" className="size-5 text-brand-orange" />{t('displayLanguage')}
          </h2>
          <LanguageSwitcher />
        </section>
        <Link href={prefix + '/privacy'} className="flex min-h-14 items-center gap-2 rounded-lg font-semibold text-charcoal-dark underline-offset-4 hover:underline focus-visible:outline focus-visible:outline-2">
          <ShieldCheck aria-hidden="true" className="size-5 text-brand-orange" />{t('privacy')}
        </Link>
      </div>
    </div>
  );
}
