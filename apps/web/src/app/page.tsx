import React from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { getLocale, getTranslations } from 'next-intl/server';
import { Button, CATEGORY_CONFIGS } from '@indian-job-portal/ui';
import {
  ArrowRight,
  BadgeCheck,
  Briefcase,
  Building2,
  ChevronDown,
  ClipboardCheck,
  Factory,
  GraduationCap,
  IndianRupee,
  MapPin,
  Search,
  ShieldCheck,
  Smartphone,
} from 'lucide-react';
import { HireWorkersAction, MobileJobsAction } from '../components/home-marketing-actions';
import { Navbar } from '../components/layout/Navbar';
import { Footer } from '../components/layout/Footer';
import { mapApiJobToJobItem, type ApiJobPayload } from '../lib/job-mapper';

const INDUSTRY_CATEGORIES = [
  'technology',
  'manufacturing',
  'sales_operations',
  'logistics_supply',
  'creative_services',
  'healthcare_services',
] as const;

const POPULAR_CATEGORIES = [
  'manufacturing',
  'technology',
  'sales_operations',
  'logistics_supply',
] as const;

const TRUST_METRICS = [
  { titleKey: 'privacyFeature', descKey: 'privacyFeatureDesc', Icon: ShieldCheck },
  { titleKey: 'costFeature', descKey: 'costFeatureDesc', Icon: IndianRupee },
  { titleKey: 'govFeature', descKey: 'govFeatureDesc', Icon: BadgeCheck },
] as const;

const HOW_IT_WORKS_STEPS = [
  { number: '01', titleKey: 'step1Title', descKey: 'step1Desc', Icon: Smartphone },
  { number: '02', titleKey: 'step2Title', descKey: 'step2Desc', Icon: ClipboardCheck },
  { number: '03', titleKey: 'step3Title', descKey: 'step3Desc', Icon: ShieldCheck },
] as const;

const FAQ_ITEMS = [
  { title: 'faqPrivacy', answer: 'faqPrivacyAnswer' },
  { title: 'faqNext', answer: 'faqNextAnswer' },
] as const;

const container = 'mx-auto w-full max-w-6xl px-4 sm:px-6 lg:px-8';
const focusRing =
  'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-charcoal';
const roleCardClass =
  'group flex min-h-14 w-full items-center justify-between gap-4 rounded-2xl border border-surface-border bg-white p-5 text-left shadow-card transition-all duration-150 hover:border-brand-orange/40 hover:shadow-card-hover active:bg-brand-orange-subtle ' +
  focusRing;

async function getRecentJobs() {
  const apiUrl = process.env['API_URL'] || 'http://localhost:3001';

  try {
    const response = await fetch(apiUrl + '/jobs?limit=4', {
      headers: { Accept: 'application/json' },
      next: { revalidate: 30 },
      signal: AbortSignal.timeout(2500),
    });
    if (!response.ok) return null;

    const data = (await response.json()) as { readonly jobs?: readonly ApiJobPayload[] } | null;
    if (!Array.isArray(data?.jobs)) return null;

    return data.jobs.slice(0, 4).flatMap((job) => {
      if (!job?.title) return [];
      const item = mapApiJobToJobItem(job);
      if (!item.id) return [];

      return [
        {
          id: item.id,
          title: item.title,
          companyName: job.companyName,
          city: job.city,
          district: job.district,
          salaryMin: item.salaryMin,
          salaryMax: item.salaryMax,
        },
      ];
    });
  } catch {
    return null;
  }
}

export async function generateMetadata(): Promise<Metadata> {
  const [locale, t] = await Promise.all([getLocale(), getTranslations('HomePage')]);

  return {
    title: t('seoTitle'),
    description: t('intro'),
    alternates: {
      canonical: locale === 'hi' ? '/hi' : '/',
      languages: { en: '/', hi: '/hi', 'x-default': '/' },
    },
  };
}

export default async function HomePage() {
  const [locale, t, catT, jobsT, jobs] = await Promise.all([
    getLocale(),
    getTranslations('HomePage'),
    getTranslations('Categories'),
    getTranslations('JobsPage'),
    getRecentJobs(),
  ]);
  const localePrefix = locale === 'hi' ? '/hi' : '';
  const jobsPath = localePrefix + '/jobs';
  const numberFormat = new Intl.NumberFormat(locale + '-IN');

  return (
    <div className="flex min-h-screen flex-col bg-gray-soft text-charcoal">
      <a
        href="#home-main"
        className="sr-only focus-visible:not-sr-only focus-visible:fixed focus-visible:left-4 focus-visible:top-4 focus-visible:z-50 focus-visible:min-h-12 focus-visible:rounded-md focus-visible:bg-white focus-visible:px-4 focus-visible:py-3 focus-visible:outline focus-visible:outline-2 focus-visible:outline-charcoal"
      >
        {t('skipLink')}
      </a>
      <Navbar />

      <main id="home-main" tabIndex={-1} className="flex-1 scroll-mt-20 outline-none">
        {/* Hero Section */}
        <section className="border-b border-surface-border bg-gradient-to-b from-brand-orange-subtle/60 via-white to-white">
          <div className={container + ' space-y-6 py-10 sm:py-14 lg:py-16'}>
            <div className="inline-flex items-center gap-2 rounded-full border border-brand-orange/20 bg-brand-orange-subtle px-3.5 py-1.5 text-xs font-semibold text-brand-orange">
              <ShieldCheck aria-hidden="true" className="h-4 w-4 shrink-0" />
              <span>{t('badge')}</span>
            </div>

            <div className="space-y-4">
              <h1 className="max-w-4xl min-w-0 break-words text-balance text-3xl font-extrabold leading-tight tracking-tight text-charcoal-dark sm:text-5xl lg:text-6xl">
                {t('heroTitlePrefix')}{' '}
                <span className="text-brand-orange">{t('heroTitleHighlight')}</span>
              </h1>
              <p className="max-w-2xl text-base leading-relaxed text-gray-text sm:text-lg">
                {t('heroDescription')}
              </p>
            </div>

            {/* Elevated Search Card */}
            <form
              id="home-job-search"
              action={jobsPath}
              method="GET"
              className="rounded-2xl border border-surface-border bg-white p-3 shadow-card sm:p-4"
            >
              <div className="grid items-end gap-3 sm:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)_auto]">
                <div className="min-w-0 space-y-1.5">
                  <label
                    htmlFor="home-search-keyword"
                    className="block text-xs font-semibold uppercase tracking-wide text-gray-muted"
                  >
                    {t('keywordLabel')}
                  </label>
                  <div className="relative flex items-center">
                    <Search
                      aria-hidden="true"
                      className="pointer-events-none absolute left-3.5 h-5 w-5 text-gray-muted"
                    />
                    <input
                      id="home-search-keyword"
                      name="keyword"
                      type="search"
                      enterKeyHint="search"
                      placeholder={t('searchKeywordPlaceholder')}
                      className={
                        'min-h-12 w-full rounded-xl border border-surface-border bg-surface-muted pl-11 pr-3 py-2.5 text-base text-charcoal placeholder:text-gray-muted transition-colors duration-150 focus:border-brand-orange focus:bg-white ' +
                        focusRing
                      }
                    />
                  </div>
                </div>

                <div className="min-w-0 space-y-1.5">
                  <label
                    htmlFor="home-search-city"
                    className="block text-xs font-semibold uppercase tracking-wide text-gray-muted"
                  >
                    {t('cityLabel')}
                  </label>
                  <div className="relative flex items-center">
                    <MapPin
                      aria-hidden="true"
                      className="pointer-events-none absolute left-3.5 h-5 w-5 text-gray-muted"
                    />
                    <input
                      id="home-search-city"
                      name="city"
                      type="text"
                      enterKeyHint="search"
                      placeholder={t('searchLocationPlaceholder')}
                      className={
                        'min-h-12 w-full rounded-xl border border-surface-border bg-surface-muted pl-11 pr-3 py-2.5 text-base text-charcoal placeholder:text-gray-muted transition-colors duration-150 focus:border-brand-orange focus:bg-white ' +
                        focusRing
                      }
                    />
                  </div>
                </div>

                <Button type="submit" variant="primary" size="lg" className="w-full sm:w-auto">
                  <Search aria-hidden="true" className="h-5 w-5 shrink-0" />
                  <span>{t('searchButton')}</span>
                </Button>
              </div>
            </form>

            {/* Popular Quick-Search Chips */}
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-semibold uppercase tracking-wide text-gray-muted">
                {t('popular')}:
              </span>
              {POPULAR_CATEGORIES.map((category) => (
                <Link
                  key={category}
                  href={jobsPath + '?category=' + category}
                  className={
                    'inline-flex min-h-11 items-center rounded-full border border-surface-border bg-white px-3.5 py-1.5 text-xs font-semibold text-charcoal motion-safe:transition-colors duration-150 hover:border-brand-orange/40 hover:bg-brand-orange-subtle hover:text-brand-orange active:bg-brand-orange-subtle ' +
                    focusRing
                  }
                >
                  {catT(category)}
                </Link>
              ))}
            </div>

            {/* Trust Metric Pills */}
            <div className="grid gap-3 pt-2 sm:grid-cols-3">
              {TRUST_METRICS.map(({ titleKey, descKey, Icon }) => (
                <div
                  key={titleKey}
                  className="flex items-center gap-3 rounded-xl border border-surface-border bg-white/90 px-4 py-3 shadow-xs"
                >
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-brand-orange-subtle text-brand-orange">
                    <Icon aria-hidden="true" className="h-5 w-5" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-charcoal-dark">{t(titleKey)}</p>
                    <p className="text-xs text-gray-muted">{t(descKey)}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Role Entry */}
        <section aria-labelledby="home-role-heading" className={container + ' space-y-5 py-10 sm:py-12'}>
          <h2 id="home-role-heading" className="text-2xl font-bold text-charcoal-dark">
            {t('chooseRole')}
          </h2>
          <ul className="grid gap-4 sm:grid-cols-3">
            <li>
              <Link href={jobsPath} className={roleCardClass}>
                <span className="flex min-w-0 items-center gap-3.5">
                  <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-brand-orange-subtle text-brand-orange transition-colors duration-150 group-hover:bg-brand-orange group-hover:text-white">
                    <Search aria-hidden="true" className="h-6 w-6" />
                  </span>
                  <span className="text-base font-bold text-charcoal-dark">{t('findWork')}</span>
                </span>
                <ArrowRight
                  aria-hidden="true"
                  className="h-5 w-5 shrink-0 text-gray-muted transition-transform duration-150 group-hover:translate-x-0.5 group-hover:text-brand-orange"
                />
              </Link>
            </li>
            <li>
              <HireWorkersAction
                label={t('hireWorkers')}
                workspacePath={localePrefix + '/workspace'}
              />
            </li>
            <li>
              <Link href={localePrefix + '/institutions'} className={roleCardClass}>
                <span className="flex min-w-0 items-center gap-3.5">
                  <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-brand-orange-subtle text-brand-orange transition-colors duration-150 group-hover:bg-brand-orange group-hover:text-white">
                    <GraduationCap aria-hidden="true" className="h-6 w-6" />
                  </span>
                  <span className="text-base font-bold text-charcoal-dark">{t('college')}</span>
                </span>
                <ArrowRight
                  aria-hidden="true"
                  className="h-5 w-5 shrink-0 text-gray-muted transition-transform duration-150 group-hover:translate-x-0.5 group-hover:text-brand-orange"
                />
              </Link>
            </li>
          </ul>
        </section>

        {/* Industry Categories Grid */}
        <section
          aria-labelledby="home-categories-heading"
          className="border-y border-surface-border bg-white"
        >
          <div className={container + ' space-y-6 py-10 sm:py-12'}>
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div className="space-y-1">
                <h2
                  id="home-categories-heading"
                  className="text-2xl font-bold text-charcoal-dark"
                >
                  {catT('subtitle')}
                </h2>
                <p className="max-w-2xl text-sm text-gray-text sm:text-base">
                  {catT('description')}
                </p>
              </div>
              <Link
                href={jobsPath}
                className={
                  'inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-brand-orange hover:text-brand-orange-hover ' +
                  focusRing
                }
              >
                <span>{t('browseAllJobs')}</span>
                <ArrowRight aria-hidden="true" className="h-4 w-4" />
              </Link>
            </div>

            <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {INDUSTRY_CATEGORIES.map((categoryKey) => {
                const theme = CATEGORY_CONFIGS[categoryKey];
                return (
                  <li key={categoryKey}>
                    <Link
                      href={jobsPath + '?category=' + categoryKey}
                      aria-labelledby={`home-cat-${categoryKey}`}
                      className={`group flex h-full flex-col justify-between rounded-2xl border border-surface-border bg-white p-5 shadow-card transition-all duration-150 hover:shadow-card-hover ${theme.hoverBorderClass} ${focusRing}`}
                    >
                      <div className="space-y-3">
                        <div className="flex items-center justify-between gap-3">
                          <span
                            aria-hidden="true"
                            className={`inline-flex h-10 w-10 items-center justify-center rounded-xl border ${theme.bg} ${theme.text} ${theme.border}`}
                          >
                            {theme.icon}
                          </span>
                          <ArrowRight
                            aria-hidden="true"
                            className="h-4 w-4 text-gray-muted transition-transform duration-150 group-hover:translate-x-0.5 group-hover:text-charcoal-dark"
                          />
                        </div>
                        <h3 id={`home-cat-${categoryKey}`} className="text-base font-bold text-charcoal-dark">
                          {catT(categoryKey)}
                        </h3>
                        <p className="text-xs leading-relaxed text-gray-muted">
                          {catT(`${categoryKey}Examples`)}
                        </p>
                      </div>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        </section>

        {/* How JobsClick Works */}
        <section aria-labelledby="home-steps-heading" className={container + ' space-y-6 py-10 sm:py-12'}>
          <div className="space-y-1">
            <h2 id="home-steps-heading" className="text-2xl font-bold text-charcoal-dark">
              {t('howItWorksHeading')}
            </h2>
            <p className="max-w-2xl text-sm text-gray-text sm:text-base">
              {t('howItWorksSubheading')}
            </p>
          </div>
          <ol className="grid gap-4 sm:grid-cols-3">
            {HOW_IT_WORKS_STEPS.map(({ number, titleKey, descKey, Icon }) => (
              <li
                key={titleKey}
                className="flex flex-col justify-between rounded-2xl border border-surface-border bg-white p-6 shadow-card"
              >
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-brand-orange-subtle text-sm font-extrabold text-brand-orange">
                      {number}
                    </span>
                    <Icon aria-hidden="true" className="h-5 w-5 text-gray-muted" />
                  </div>
                  <div className="space-y-1.5">
                    <h3 className="text-base font-bold text-charcoal-dark">{t(titleKey)}</h3>
                    <p className="text-sm leading-relaxed text-gray-text">{t(descKey)}</p>
                  </div>
                </div>
              </li>
            ))}
          </ol>
        </section>

        {/* Featured Opportunities */}
        <section
          aria-labelledby="home-recent-jobs"
          className="border-t border-surface-border bg-white"
        >
          <div className={container + ' space-y-6 py-10 sm:py-12'}>
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div className="space-y-1">
                <h2 id="home-recent-jobs" className="text-2xl font-bold text-charcoal-dark">
                  {t('featuredHeading')}
                </h2>
                <p className="max-w-2xl text-sm text-gray-text sm:text-base">
                  {t('featuredSubheading')}
                </p>
              </div>
              <Link
                href={jobsPath}
                className={
                  'inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-brand-orange hover:text-brand-orange-hover ' +
                  focusRing
                }
              >
                <span>{t('browseAllJobs')}</span>
                <ArrowRight aria-hidden="true" className="h-4 w-4" />
              </Link>
            </div>

            {jobs?.length ? (
              <ul className="grid gap-4 sm:grid-cols-2">
                {jobs.map((job) => (
                  <li key={job.id}>
                    <Link
                      href={jobsPath + '/' + encodeURIComponent(job.id)}
                      className={
                        'group flex h-full flex-col justify-between rounded-2xl border border-surface-border bg-white p-5 shadow-card transition-all duration-150 hover:border-brand-orange/40 hover:shadow-card-hover ' +
                        focusRing
                      }
                    >
                      <div className="space-y-3">
                        <div className="flex items-start justify-between gap-3">
                          <h3 className="break-words text-lg font-bold leading-snug text-charcoal-dark group-hover:text-brand-orange transition-colors duration-150">
                            {job.title}
                          </h3>
                          {job.salaryMin > 0 && job.salaryMax >= job.salaryMin && (
                            <span className="shrink-0 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-800">
                              {jobsT('monthlySalary', {
                                min: numberFormat.format(job.salaryMin),
                                max: numberFormat.format(job.salaryMax),
                              })}
                            </span>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-sm text-gray-text">
                          {job.companyName && (
                            <span className="inline-flex items-center gap-1.5">
                              <Building2
                                aria-hidden="true"
                                className="h-4 w-4 shrink-0 text-gray-muted"
                              />
                              <span>{job.companyName}</span>
                            </span>
                          )}
                          {(job.city || job.district) && (
                            <span className="inline-flex items-center gap-1.5">
                              <MapPin
                                aria-hidden="true"
                                className="h-4 w-4 shrink-0 text-gray-muted"
                              />
                              <span>{job.city || job.district}</span>
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="mt-4 flex items-center justify-between border-t border-surface-border pt-3 text-sm font-semibold text-brand-orange">
                        <span>{t('viewDetailsApply')}</span>
                        <ArrowRight
                          aria-hidden="true"
                          className="h-4 w-4 transition-transform duration-150 group-hover:translate-x-0.5"
                        />
                      </div>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <div className="rounded-2xl border border-dashed border-gray-300 bg-surface-muted p-8 text-center sm:p-10">
                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-brand-orange-subtle text-brand-orange">
                  <Briefcase aria-hidden="true" className="h-6 w-6" />
                </div>
                <h3 className="mt-4 text-lg font-bold text-charcoal-dark">
                  {t('emptyFeaturedTitle')}
                </h3>
                <p className="mx-auto mt-1.5 max-w-md text-sm leading-relaxed text-gray-text">
                  {t(jobs === null ? 'recentJobsUnavailable' : 'emptyFeaturedDesc')}
                </p>
                <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
                  <Link
                    href={jobsPath}
                    className={
                      'inline-flex min-h-11 items-center gap-2 rounded-xl bg-brand-orange px-5 py-2.5 text-sm font-semibold text-white shadow-xs transition-colors duration-150 hover:bg-brand-orange-hover ' +
                      focusRing
                    }
                  >
                    <span>{t('browseAllJobs')}</span>
                    <ArrowRight aria-hidden="true" className="h-4 w-4" />
                  </Link>
                  <Link
                    href={localePrefix + '/company'}
                    className={
                      'inline-flex min-h-11 items-center gap-2 rounded-xl border border-surface-border bg-white px-5 py-2.5 text-sm font-semibold text-charcoal transition-colors duration-150 hover:bg-gray-surface ' +
                      focusRing
                    }
                  >
                    <span>{t('browseEmployers')}</span>
                  </Link>
                </div>
              </div>
            )}
          </div>
        </section>

        {/* MSME Spotlight & Safety Banner */}
        <section aria-labelledby="home-msme-heading" className={container + ' space-y-5 py-10 sm:py-12'}>
          <div className="rounded-2xl border border-surface-border bg-white p-6 shadow-card sm:p-8">
            <div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
              <div className="space-y-3 max-w-2xl">
                <div className="inline-flex items-center gap-2 rounded-full border border-brand-orange/20 bg-brand-orange-subtle px-3 py-1 text-xs font-semibold text-brand-orange">
                  <Factory aria-hidden="true" className="h-3.5 w-3.5" />
                  <span>{t('msmeBadge')}</span>
                </div>
                <h2 id="home-msme-heading" className="text-2xl font-bold text-charcoal-dark">
                  {t('msmeTitle')}
                </h2>
                <p className="text-sm leading-relaxed text-gray-text sm:text-base">
                  {t('msmeDescription')}
                </p>
              </div>
              <div className="shrink-0">
                <Link
                  href={localePrefix + '/company'}
                  className={
                    'inline-flex min-h-12 items-center gap-2 rounded-xl border border-surface-border bg-surface-muted px-5 py-3 text-sm font-semibold text-charcoal-dark transition-colors duration-150 hover:border-brand-orange/40 hover:bg-brand-orange-subtle hover:text-brand-orange ' +
                    focusRing
                  }
                >
                  <span>{t('browseEmployers')}</span>
                  <ArrowRight aria-hidden="true" className="h-4 w-4" />
                </Link>
              </div>
            </div>
          </div>

          <div
            aria-labelledby="home-safety-heading"
            className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-brand-orange/20 bg-brand-orange-subtle p-5 sm:p-6"
          >
            <div className="flex items-start gap-3.5">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white text-brand-orange shadow-xs">
                <ShieldCheck aria-hidden="true" className="h-5 w-5" />
              </span>
              <div>
                <h3 id="home-safety-heading" className="text-lg font-bold text-charcoal-dark">
                  {t('safetyHeading')}
                </h3>
                <p className="mt-0.5 text-sm leading-relaxed text-gray-text">{t('noPay')}</p>
              </div>
            </div>
            <Link
              href={localePrefix + '/how-it-works'}
              className={
                'inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-white px-4 py-2 text-sm font-semibold text-brand-orange shadow-xs transition-colors duration-150 hover:bg-brand-orange hover:text-white ' +
                focusRing
              }
            >
              <span>{t('helpLink')}</span>
              <ArrowRight aria-hidden="true" className="h-4 w-4" />
            </Link>
          </div>
        </section>

        {/* Common Questions (FAQ) */}
        <section
          aria-labelledby="home-faq-heading"
          className="border-t border-surface-border bg-white"
        >
          <div className={container + ' py-10 sm:py-12'}>
            <div className="grid gap-8 lg:grid-cols-12">
              <div className="space-y-4 lg:col-span-5">
                <h2 id="home-faq-heading" className="text-2xl font-bold text-charcoal-dark">
                  {t('faqHeading')}
                </h2>
                <p className="text-sm leading-relaxed text-gray-text sm:text-base">
                  {t('howItWorksSubheading')}
                </p>
                <div className="flex flex-wrap gap-3 pt-1">
                  <Link
                    href={localePrefix + '/how-it-works'}
                    className={
                      'inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-surface-border bg-surface-muted px-4 py-2 text-sm font-semibold text-charcoal transition-colors duration-150 hover:border-brand-orange/40 hover:text-brand-orange ' +
                      focusRing
                    }
                  >
                    <span>{t('helpLink')}</span>
                    <ArrowRight aria-hidden="true" className="h-4 w-4" />
                  </Link>
                  <Link
                    href={localePrefix + '/workspace'}
                    className={
                      'inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-surface-border bg-surface-muted px-4 py-2 text-sm font-semibold text-charcoal transition-colors duration-150 hover:border-brand-orange/40 hover:text-brand-orange ' +
                      focusRing
                    }
                  >
                    <span>{t('institutionLogin')}</span>
                    <ArrowRight aria-hidden="true" className="h-4 w-4" />
                  </Link>
                </div>
              </div>

              <div className="space-y-3 lg:col-span-7">
                {FAQ_ITEMS.map(({ title, answer }) => (
                  <details
                    key={title}
                    className="group rounded-2xl border border-surface-border bg-white shadow-xs transition-colors duration-150 open:border-brand-orange/30"
                  >
                    <summary
                      className={
                        'flex min-h-12 cursor-pointer items-center justify-between gap-4 rounded-2xl px-5 py-4 text-base font-semibold text-charcoal-dark hover:bg-surface-muted ' +
                        focusRing
                      }
                    >
                      <span>{t(title)}</span>
                      <ChevronDown
                        aria-hidden="true"
                        className="h-5 w-5 shrink-0 text-gray-muted transition-transform duration-150 group-open:rotate-180 group-open:text-brand-orange"
                      />
                    </summary>
                    <p className="px-5 pb-4 text-sm leading-relaxed text-gray-text">
                      {t(answer)}
                    </p>
                  </details>
                ))}
              </div>
            </div>
          </div>
        </section>
      </main>

      <div id="home-footer">
        <Footer />
      </div>
      <MobileJobsAction href={jobsPath} label={t('findWork')} />
    </div>
  );
}
