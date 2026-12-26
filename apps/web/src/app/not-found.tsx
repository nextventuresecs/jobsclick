import React from 'react';
import Link from 'next/link';
import { getLocale, getTranslations } from 'next-intl/server';
import { Briefcase, Home, SearchX } from 'lucide-react';
import { Navbar } from '../components/layout/Navbar';
import { Footer } from '../components/layout/Footer';

export default async function NotFound() {
  const [locale, t] = await Promise.all([getLocale(), getTranslations('NotFound')]);
  const prefix = locale === 'hi' ? '/hi' : '';

  return (
    <div className="flex min-h-screen flex-col bg-surface-muted text-charcoal">
      <Navbar />
      <main className="mx-auto flex w-full max-w-2xl flex-1 items-center justify-center px-4 py-16 sm:px-6">
        <div className="w-full rounded-2xl border border-surface-border bg-white p-8 text-center shadow-card sm:p-10">
          <div className="mx-auto mb-5 flex h-14 w-14 items-center justify-center rounded-2xl bg-brand-orange-subtle text-brand-orange">
            <SearchX aria-hidden="true" className="h-7 w-7" />
          </div>
          <p className="text-xs font-semibold uppercase tracking-widest text-brand-orange">
            404
          </p>
          <h1 className="mt-2 text-2xl font-bold tracking-tight text-charcoal-dark sm:text-3xl">
            {t('title')}
          </h1>
          <p className="mx-auto mt-3 max-w-md text-sm leading-relaxed text-gray-text sm:text-base">
            {t('description')}
          </p>
          <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
            <Link
              href={prefix || '/'}
              className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-brand-orange px-5 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-brand-orange-hover focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-charcoal"
            >
              <Home aria-hidden="true" className="h-4 w-4" />
              <span>{t('goHome')}</span>
            </Link>
            <Link
              href={`${prefix}/jobs`}
              className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl border border-surface-border bg-white px-5 text-sm font-semibold text-charcoal shadow-xs transition-colors hover:border-brand-orange/40 hover:text-brand-orange focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-charcoal"
            >
              <Briefcase aria-hidden="true" className="h-4 w-4" />
              <span>{t('browseJobs')}</span>
            </Link>
          </div>
        </div>
      </main>
      <Footer />
    </div>
  );
}
