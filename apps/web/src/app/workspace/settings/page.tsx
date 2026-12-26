'use client';

import React from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  Briefcase,
  ChevronRight,
  Compass,
  FileText,
  Languages,
  Lock,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { LanguageSwitcher } from '../../../components/language-switcher';

export default function WorkspaceSettingsPage() {
  const navT = useTranslations('Navigation');
  const t = useTranslations('AccountSettings');
  const locale = useLocale();
  const prefix = locale === 'hi' ? '/hi' : '';

  const navItems = [
    { href: '#preferences', label: t('navPreferences'), Icon: Languages },
    { href: '#privacy', label: t('navPrivacy'), Icon: ShieldCheck },
    { href: '#security', label: t('navSecurity'), Icon: Lock },
    { href: '#workspace', label: t('navWorkspace'), Icon: Compass },
  ] as const;

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6 sm:py-10">
      {/* Page Header */}
      <header className="mb-8 space-y-3">
        <Link
          href={`${prefix}/workspace`}
          className="inline-flex min-h-10 items-center gap-1.5 rounded-lg px-1 text-sm font-semibold text-slate-600 transition-colors hover:text-slate-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-charcoal"
        >
          <ArrowLeft aria-hidden="true" className="size-4" />
          <span>{navT('myWorkspace')}</span>
        </Link>
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
            {navT('accountSettings')}
          </h1>
          <p className="mt-1.5 max-w-2xl text-sm leading-relaxed text-slate-600">
            {t('subtitle')}
          </p>
        </div>
      </header>

      {/* Two-Column Settings Layout */}
      <div className="grid grid-cols-1 gap-8 lg:grid-cols-[220px_minmax(0,1fr)] lg:items-start">
        {/* Section Anchor Navigation */}
        <nav
          aria-label={navT('accountSettings')}
          className="flex gap-1.5 overflow-x-auto pb-1 lg:sticky lg:top-24 lg:flex-col lg:gap-1 lg:overflow-visible lg:pb-0"
        >
          {navItems.map(({ href, label, Icon }) => (
            <a
              key={href}
              href={href}
              className="inline-flex min-h-11 shrink-0 items-center gap-2.5 rounded-xl px-3.5 text-sm font-medium text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-charcoal"
            >
              <Icon aria-hidden="true" className="size-4 shrink-0 text-slate-400" />
              <span>{label}</span>
            </a>
          ))}
        </nav>

        {/* Settings Groups */}
        <main className="min-w-0 space-y-6">
          {/* 1. Display & Language */}
          <section
            id="preferences"
            aria-labelledby="settings-preferences-heading"
            className="scroll-mt-24 overflow-hidden rounded-3xl border border-slate-200/80 bg-white shadow-card"
          >
            <div className="border-b border-slate-100 px-5 py-5 sm:px-7">
              <h2
                id="settings-preferences-heading"
                className="text-base font-semibold tracking-tight text-slate-900"
              >
                {t('preferencesHeading')}
              </h2>
              <p className="mt-1 text-xs leading-relaxed text-slate-500">
                {t('preferencesDesc')}
              </p>
            </div>
            <div className="flex flex-col gap-4 px-5 py-5 sm:flex-row sm:items-center sm:justify-between sm:px-7">
              <div className="flex items-start gap-3.5">
                <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-orange-50 text-[#C2410C]">
                  <Languages aria-hidden="true" className="size-5" />
                </span>
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-sm font-semibold text-slate-900">
                      {navT('displayLanguage')}
                    </p>
                    <span className="inline-flex items-center rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-[11px] font-medium text-slate-600">
                      {locale === 'hi' ? t('currentLocaleHi') : t('currentLocaleEn')}
                    </span>
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-slate-500">
                    {t('languageRowDesc')}
                  </p>
                </div>
              </div>
              <div className="shrink-0 sm:pl-4">
                <LanguageSwitcher className="border border-slate-200 bg-white shadow-xs hover:bg-slate-50" />
              </div>
            </div>
          </section>

          {/* 2. Privacy & Consent */}
          <section
            id="privacy"
            aria-labelledby="settings-privacy-heading"
            className="scroll-mt-24 overflow-hidden rounded-3xl border border-slate-200/80 bg-white shadow-card"
          >
            <div className="border-b border-slate-100 px-5 py-5 sm:px-7">
              <h2
                id="settings-privacy-heading"
                className="text-base font-semibold tracking-tight text-slate-900"
              >
                {t('privacyHeading')}
              </h2>
              <p className="mt-1 text-xs leading-relaxed text-slate-500">
                {t('privacyDesc')}
              </p>
            </div>
            <div className="divide-y divide-slate-100">
              <Link
                href={`${prefix}/privacy`}
                className="flex min-h-16 items-center justify-between gap-4 px-5 py-4 transition-colors hover:bg-slate-50/80 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-charcoal sm:px-7"
              >
                <div className="flex items-start gap-3.5">
                  <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-sky-50 text-sky-700">
                    <ShieldCheck aria-hidden="true" className="size-5" />
                  </span>
                  <div>
                    <p className="text-sm font-semibold text-slate-900">{navT('privacy')}</p>
                    <p className="mt-0.5 text-xs leading-relaxed text-slate-500">
                      {t('privacyPolicyDesc')}
                    </p>
                  </div>
                </div>
                <ChevronRight aria-hidden="true" className="size-4 shrink-0 text-slate-400" />
              </Link>

              <div className="flex items-start justify-between gap-4 px-5 py-5 sm:px-7">
                <div className="flex items-start gap-3.5">
                  <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-emerald-50 text-emerald-700">
                    <Lock aria-hidden="true" className="size-5" />
                  </span>
                  <div>
                    <p className="text-sm font-semibold text-slate-900">
                      {t('aadhaarPolicyTitle')}
                    </p>
                    <p className="mt-0.5 text-xs leading-relaxed text-slate-500">
                      {t('aadhaarPolicyDesc')}
                    </p>
                  </div>
                </div>
                <span className="inline-flex shrink-0 items-center rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-800">
                  {t('badgeEnforced')}
                </span>
              </div>
            </div>
          </section>

          {/* 3. Contact Privacy Shield */}
          <section
            id="security"
            aria-labelledby="settings-security-heading"
            className="scroll-mt-24 overflow-hidden rounded-3xl border border-emerald-200/80 bg-emerald-50/40 shadow-xs"
          >
            <div className="flex flex-col gap-4 px-5 py-5 sm:flex-row sm:items-start sm:justify-between sm:px-7">
              <div className="flex items-start gap-3.5">
                <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-white text-emerald-700 shadow-xs ring-1 ring-emerald-200/80">
                  <ShieldCheck aria-hidden="true" className="size-5" />
                </span>
                <div>
                  <h2
                    id="settings-security-heading"
                    className="text-sm font-semibold text-emerald-950"
                  >
                    {t('phoneProtectionTitle')}
                  </h2>
                  <p className="mt-1 text-xs leading-relaxed text-emerald-900/85">
                    {t('phoneProtectionDesc')}
                  </p>
                </div>
              </div>
              <span className="inline-flex w-fit shrink-0 items-center gap-1.5 rounded-full border border-emerald-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-emerald-800">
                <span aria-hidden="true" className="size-1.5 rounded-full bg-emerald-600" />
                {t('statusActive')}
              </span>
            </div>
          </section>

          {/* 4. Quick Links */}
          <section
            id="workspace"
            aria-labelledby="settings-workspace-heading"
            className="scroll-mt-24 overflow-hidden rounded-3xl border border-slate-200/80 bg-white shadow-card"
          >
            <div className="border-b border-slate-100 px-5 py-5 sm:px-7">
              <h2
                id="settings-workspace-heading"
                className="text-base font-semibold tracking-tight text-slate-900"
              >
                {t('sessionTitle')}
              </h2>
              <p className="mt-1 text-xs leading-relaxed text-slate-500">
                {t('sessionDesc')}
              </p>
            </div>
            <div className="divide-y divide-slate-100">
              <Link
                href={`${prefix}/workspace?tab=profile`}
                className="flex min-h-16 items-center justify-between gap-4 px-5 py-4 transition-colors hover:bg-slate-50/80 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-charcoal sm:px-7"
              >
                <div className="flex items-start gap-3.5">
                  <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-orange-50 text-[#C2410C]">
                    <FileText aria-hidden="true" className="size-5" />
                  </span>
                  <div>
                    <p className="text-sm font-semibold text-slate-900">
                      {t('openProfileLink')}
                    </p>
                    <p className="mt-0.5 text-xs leading-relaxed text-slate-500">
                      {t('openProfileDesc')}
                    </p>
                  </div>
                </div>
                <ChevronRight aria-hidden="true" className="size-4 shrink-0 text-slate-400" />
              </Link>

              <Link
                href={`${prefix}/jobs`}
                className="flex min-h-16 items-center justify-between gap-4 px-5 py-4 transition-colors hover:bg-slate-50/80 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-charcoal sm:px-7"
              >
                <div className="flex items-start gap-3.5">
                  <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-slate-100 text-slate-700">
                    <Briefcase aria-hidden="true" className="size-5" />
                  </span>
                  <div>
                    <p className="text-sm font-semibold text-slate-900">{navT('findJobs')}</p>
                    <p className="mt-0.5 text-xs leading-relaxed text-slate-500">
                      {t('exploreJobsDesc')}
                    </p>
                  </div>
                </div>
                <ChevronRight aria-hidden="true" className="size-4 shrink-0 text-slate-400" />
              </Link>

              <Link
                href={`${prefix}/how-it-works`}
                className="flex min-h-16 items-center justify-between gap-4 px-5 py-4 transition-colors hover:bg-slate-50/80 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-charcoal sm:px-7"
              >
                <div className="flex items-start gap-3.5">
                  <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-slate-100 text-slate-700">
                    <Sparkles aria-hidden="true" className="size-5" />
                  </span>
                  <div>
                    <p className="text-sm font-semibold text-slate-900">{navT('howItWorks')}</p>
                    <p className="mt-0.5 text-xs leading-relaxed text-slate-500">
                      {t('howItWorksDesc')}
                    </p>
                  </div>
                </div>
                <ChevronRight aria-hidden="true" className="size-4 shrink-0 text-slate-400" />
              </Link>
            </div>
          </section>
        </main>
      </div>
    </div>
  );
}
