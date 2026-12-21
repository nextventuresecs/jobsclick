import React from 'react';
import Link from 'next/link';
import { getLocale, getTranslations } from 'next-intl/server';
import { Button } from '@indian-job-portal/ui';
import { employmentTypeSchema, type EmploymentType } from '@indian-job-portal/validation';
import {
  BadgeCheck,
  Banknote,
  Briefcase,
  Cpu,
  HeartPulse,
  MapPin,
  Palette,
  Search,
  ShoppingBag,
  SlidersHorizontal,
  Truck,
  Wrench,
  X,
} from 'lucide-react';
import { Navbar } from '../../components/layout/Navbar';
import { Footer } from '../../components/layout/Footer';
import { SaveSearchAlertModal } from '../../components/jobs/SaveSearchAlertModal';
import type { JobItem } from '../../data/sampleJobs';
import { mapApiJobToJobItem, type ApiJobPayload } from '../../lib/job-mapper';

export const revalidate = 30;

interface JobsPageProps {
  readonly searchParams?: Promise<Record<string, string | string[] | undefined>>;
}

const CATEGORIES = [
  'technology',
  'manufacturing',
  'sales_operations',
  'logistics_supply',
  'creative_services',
  'healthcare_services',
] as const;

const EMPLOYMENT_LABELS = {
  'Full-time': 'fullTime',
  'Part-time': 'partTime',
  Apprenticeship: 'apprenticeship',
  Contract: 'contract',
  'Shift-based': 'shiftBased',
} as const satisfies Record<EmploymentType, string>;

const MIN_PAY_CHOICES = [10000, 20000, 35000];
const PAGE_SIZE = 20;

const GENERIC_COMPANY_FALLBACKS = new Set([
  'verified enterprise',
  'verified msme enterprise',
  'employer',
  '',
]);

const focusClass =
  'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-charcoal';
const fieldClass =
  'min-h-11 w-full min-w-0 rounded-xl border border-gray-200 bg-white px-3 text-sm text-charcoal sm:text-[15px] ' +
  focusClass;

function param(value: string | string[] | undefined) {
  return (Array.isArray(value) ? value[0] : value)?.trim() ?? '';
}

function getCategoryVisual(category: JobItem['category']) {
  switch (category) {
    case 'technology':
      return { bg: 'bg-blue-50 text-blue-600', Icon: Cpu };
    case 'healthcare_services':
      return { bg: 'bg-rose-50 text-rose-600', Icon: HeartPulse };
    case 'logistics_supply':
      return { bg: 'bg-emerald-50 text-emerald-600', Icon: Truck };
    case 'sales_operations':
      return { bg: 'bg-amber-50 text-amber-600', Icon: ShoppingBag };
    case 'creative_services':
      return { bg: 'bg-purple-50 text-purple-600', Icon: Palette };
    case 'manufacturing':
    default:
      return { bg: 'bg-sky-50 text-sky-600', Icon: Wrench };
  }
}

export default async function JobsListPage({ searchParams }: JobsPageProps) {
  const [resolvedSearchParams, locale, t, categoryT] = await Promise.all([
    searchParams ? Promise.resolve(searchParams) : Promise.resolve(undefined),
    getLocale(),
    getTranslations('JobsPage'),
    getTranslations('Categories'),
  ]);

  const jobsPath = locale === 'hi' ? '/hi/jobs' : '/jobs';
  const number = new Intl.NumberFormat(locale + '-IN');
  const date = new Intl.DateTimeFormat(locale + '-IN', {
    day: 'numeric',
    month: 'short',
    timeZone: 'Asia/Kolkata',
  });
  const relativeDate = new Intl.RelativeTimeFormat(locale + '-IN', { numeric: 'auto' });
  const now = Date.now();

  const keyword = param(resolvedSearchParams?.keyword);
  const city = param(resolvedSearchParams?.city);
  const category = CATEGORIES.find((key) => key === param(resolvedSearchParams?.category)) ?? '';
  const type = employmentTypeSchema.safeParse(param(resolvedSearchParams?.employmentType));
  const employmentType = type.success ? type.data : '';
  const rawPay = Number(param(resolvedSearchParams?.minPay));
  const minPay = Number.isFinite(rawPay) && rawPay > 0 ? rawPay : 0;
  const page = Number(param(resolvedSearchParams?.page));
  const pageNumber = Number.isSafeInteger(page) && page > 1 && page <= 10000 ? page : 1;
  const offset = (pageNumber - 1) * PAGE_SIZE;

  const filters = {
    keyword,
    city,
    category,
    employmentType,
    minPay: minPay ? String(minPay) : '',
  };
  const activeFilterCount = Object.values(filters).filter(Boolean).length;
  const active = activeFilterCount > 0;
  const advancedFilterCount = [category, employmentType, minPay ? String(minPay) : ''].filter(Boolean).length;

  const href = (values: Record<string, string | number>) => {
    const query = new URLSearchParams();
    for (const [key, value] of Object.entries(values)) {
      if (value) query.set(key, String(value));
    }
    const qs = query.toString();
    return qs ? jobsPath + '?' + qs : jobsPath;
  };

  let jobs: JobItem[] | null = null;
  let total: number | undefined;
  try {
    const query = new URLSearchParams({ limit: String(PAGE_SIZE), offset: String(offset) });
    if (keyword) query.set('keyword', keyword);
    if (city) query.set('city', city);
    if (category) query.set('category', category);
    if (employmentType) query.set('employmentType', employmentType);
    if (minPay) query.set('minPay', String(minPay));
    const apiUrl = process.env['API_URL'] || 'http://localhost:3001';
    const response = await fetch(apiUrl + '/jobs?' + query, {
      headers: { Accept: 'application/json' },
      next: { revalidate: 30 },
    });
    if (response.ok) {
      const data = (await response.json()) as { jobs?: ApiJobPayload[]; total?: number } | null;
      if (Array.isArray(data?.jobs)) {
        // JOB-05 (ENABLE_P2_FEATURED_PROMOTIONS) is P2-gated off by default; when enabled, promoted-first ordering is handled server-side.
        jobs = data.jobs
          .filter((job) => typeof job?.slug === 'string' && job.slug.length > 0)
          .map((job) => mapApiJobToJobItem(job, t('employer')));
        if (typeof data.total === 'number' && Number.isSafeInteger(data.total) && data.total >= 0) {
          total = data.total;
        }
      }
    }
  } catch {
    jobs = null;
  }

  const activeFilters = [
    { key: 'keyword', label: keyword },
    { key: 'city', label: city },
    { key: 'category', label: category ? categoryT(category) : '' },
    {
      key: 'employmentType',
      label: employmentType ? t('selectedType', { type: t(EMPLOYMENT_LABELS[employmentType]) }) : '',
    },
    { key: 'minPay', label: minPay ? t('payFrom', { min: number.format(minPay) }) : '' },
  ];
  const count = jobs?.length ?? 0;

  return (
    <div className="min-h-screen bg-[#F9FAFB] text-charcoal flex flex-col">
      <Navbar />
      <a
        href="#job-results"
        className={
          'sr-only focus:not-sr-only focus:inline-flex focus:min-h-12 focus:items-center focus:bg-white focus:px-4 ' +
          focusClass
        }
      >
        {t('skipToResults')}
      </a>

      <main className="mx-auto w-full max-w-6xl flex-1 space-y-4 px-4 py-4 sm:space-y-5 sm:px-6 sm:py-6">
        {/* Compact Search-First Header */}
        <form
          action={jobsPath}
          method="GET"
          role="search"
          className="rounded-2xl border border-gray-200 bg-white p-2.5 shadow-xs sm:p-3"
        >
          <h1 className="sr-only">{t('heading')}</h1>
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:gap-2">
            <div className="flex min-w-0 flex-1 items-center gap-2 rounded-xl border border-gray-200 bg-[#F9FAFB] px-3 focus-within:border-[#C2410C] focus-within:bg-white">
              <Search aria-hidden="true" className="h-4 w-4 shrink-0 text-gray-400" />
              <label htmlFor="jobs-keyword" className="sr-only">
                {t('keywordLabel')}
              </label>
              <input
                id="jobs-keyword"
                type="search"
                name="keyword"
                defaultValue={keyword}
                placeholder={t('searchPlaceholder')}
                enterKeyHint="search"
                className="h-11 w-full min-w-0 bg-transparent text-sm text-charcoal placeholder:text-gray-400 focus:outline-none sm:text-[15px]"
              />
            </div>

            <div className="flex items-center gap-2 sm:flex-[0.65]">
              <div className="flex min-w-0 flex-1 items-center gap-2 rounded-xl border border-gray-200 bg-[#F9FAFB] px-3 focus-within:border-[#C2410C] focus-within:bg-white">
                <MapPin aria-hidden="true" className="h-4 w-4 shrink-0 text-gray-400" />
                <label htmlFor="jobs-city" className="sr-only">
                  {t('cityLabel')}
                </label>
                <input
                  id="jobs-city"
                  name="city"
                  defaultValue={city}
                  placeholder={t('cityPlaceholder')}
                  enterKeyHint="search"
                  className="h-11 w-full min-w-0 bg-transparent text-sm text-charcoal placeholder:text-gray-400 focus:outline-none sm:text-[15px]"
                />
              </div>

              <button
                type="submit"
                aria-label={t('searchJobs')}
                className={
                  'inline-flex h-11 min-w-11 shrink-0 items-center justify-center gap-2 rounded-xl bg-[#C2410C] px-4 text-sm font-semibold text-white transition-colors hover:bg-[#9A3412] cursor-pointer sm:px-5 ' +
                  focusClass
                }
              >
                <Search aria-hidden="true" className="h-4 w-4" />
                <span className="hidden sm:inline">{t('searchJobs')}</span>
              </button>
            </div>
          </div>

          {/* Collapsible Advanced Filters (always collapsed by default on mobile) */}
          <details className="mt-2 border-t border-gray-100 pt-2">
            <summary
              className={
                'inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-lg px-2 text-sm font-semibold text-gray-700 hover:bg-gray-50 ' +
                focusClass
              }
            >
              <SlidersHorizontal aria-hidden="true" className="h-4 w-4 text-gray-500" />
              <span>{t('filterLabel')}</span>
              {advancedFilterCount > 0 && (
                <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-[#C2410C] px-1.5 text-[11px] font-bold text-white">
                  {advancedFilterCount}
                </span>
              )}
            </summary>

            <div className="mt-3 grid gap-3 sm:grid-cols-3">
              <div>
                <label htmlFor="jobs-category" className="mb-1.5 block text-xs font-semibold text-gray-700">
                  {t('sectorsLabel')}
                </label>
                <select id="jobs-category" name="category" defaultValue={category} className={fieldClass}>
                  <option value="">{t('allCategories')}</option>
                  {CATEGORIES.map((key) => (
                    <option key={key} value={key}>
                      {categoryT(key)}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="jobs-type" className="mb-1.5 block text-xs font-semibold text-gray-700">
                  {t('jobTypeLabel')}
                </label>
                <select
                  id="jobs-type"
                  name="employmentType"
                  defaultValue={employmentType}
                  className={fieldClass}
                >
                  <option value="">{t('allTypes')}</option>
                  {Object.entries(EMPLOYMENT_LABELS).map(([key, label]) => (
                    <option key={key} value={key}>
                      {t(label)}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="jobs-pay" className="mb-1.5 block text-xs font-semibold text-gray-700">
                  {t('minimumPay')}
                </label>
                <select id="jobs-pay" name="minPay" defaultValue={filters.minPay} className={fieldClass}>
                  <option value="">{t('anyPay')}</option>
                  {minPay > 0 && !MIN_PAY_CHOICES.includes(minPay) && (
                    <option value={minPay}>{t('payFrom', { min: number.format(minPay) })}</option>
                  )}
                  {MIN_PAY_CHOICES.map((value) => (
                    <option key={value} value={value}>
                      {t('payFrom', { min: number.format(value) })}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div className="mt-3 flex items-center gap-2">
              <Button type="submit" variant="outline" size="sm">
                {t('applyFilters')}
              </Button>
              {active && (
                <Link
                  href={jobsPath}
                  className={'inline-flex min-h-9 items-center px-2 text-xs font-semibold text-gray-600 hover:text-gray-900 ' + focusClass}
                >
                  {t('resetFilters')}
                </Link>
              )}
            </div>
          </details>
        </form>

        {/* Horizontally Scrollable Quick Filter Chips */}
        <div
          aria-label={t('filterLabel')}
          className="flex items-center gap-2 overflow-x-auto pb-1"
        >
          <Link
            href={href({ ...filters, employmentType: '', page: '' })}
            className={
              'inline-flex min-h-9 shrink-0 items-center rounded-full px-3.5 text-xs font-semibold transition-colors ' +
              focusClass +
              ' ' +
              (!employmentType
                ? 'bg-[#111827] text-white'
                : 'border border-gray-200 bg-white text-gray-700 hover:border-gray-300')
            }
          >
            {t('allTypes')}
          </Link>
          {(['Full-time', 'Apprenticeship', 'Contract', 'Shift-based'] as const).map((typeValue) => {
            const selected = employmentType === typeValue;
            return (
              <Link
                key={typeValue}
                href={href({ ...filters, employmentType: selected ? '' : typeValue, page: '' })}
                className={
                  'inline-flex min-h-9 shrink-0 items-center rounded-full px-3.5 text-xs font-semibold transition-colors ' +
                  focusClass +
                  ' ' +
                  (selected
                    ? 'bg-[#111827] text-white'
                    : 'border border-gray-200 bg-white text-gray-700 hover:border-gray-300')
                }
              >
                {t(EMPLOYMENT_LABELS[typeValue])}
              </Link>
            );
          })}
          {MIN_PAY_CHOICES.slice(0, 2).map((payValue) => {
            const selected = minPay === payValue;
            return (
              <Link
                key={payValue}
                href={href({ ...filters, minPay: selected ? '' : payValue, page: '' })}
                className={
                  'inline-flex min-h-9 shrink-0 items-center rounded-full px-3.5 text-xs font-semibold transition-colors ' +
                  focusClass +
                  ' ' +
                  (selected
                    ? 'bg-[#111827] text-white'
                    : 'border border-gray-200 bg-white text-gray-700 hover:border-gray-300')
                }
              >
                {t('payFrom', { min: number.format(payValue) })}
              </Link>
            );
          })}
        </div>

        {/* Results Section (immediately visible above the fold on mobile) */}
        <section aria-labelledby="job-results" className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="min-w-0">
              <h2 id="job-results" tabIndex={-1} className="sr-only">
                {t('resultsTitle')}
              </h2>
              <p role="status" className="text-sm font-medium text-gray-700">
                {jobs === null
                  ? null
                  : total === undefined || !count
                    ? t.rich('resultsCount', {
                        count: number.format(count),
                        strong: (value) => <strong className="text-[#111827]">{value}</strong>,
                      })
                    : t('pageCount', {
                        start: number.format(offset + 1),
                        end: number.format(offset + count),
                        total: number.format(total),
                      })}
              </p>
            </div>
            <SaveSearchAlertModal
              currentKeyword={keyword}
              currentCity={city}
              currentCategory={category}
            />
          </div>

          {active && (
            <ul aria-label={t('activeFilters')} className="flex flex-wrap gap-2">
              {activeFilters
                .filter(({ label }) => label)
                .map(({ key, label }) => (
                  <li key={key} className="min-w-0 max-w-full">
                    <Link
                      href={href({ ...filters, [key]: '' })}
                      className={
                        'inline-flex min-h-9 max-w-full items-center gap-1.5 break-words rounded-full border border-orange-200 bg-orange-50 px-3 text-xs font-semibold text-[#9A3412] hover:bg-orange-100 ' +
                        focusClass
                      }
                    >
                      <span>{t('removeFilter', { filter: label })}</span>
                      <X aria-hidden="true" className="h-3.5 w-3.5 shrink-0" />
                    </Link>
                  </li>
                ))}
            </ul>
          )}

          {jobs === null ? (
            <div className="rounded-2xl border border-gray-200 bg-white p-6">
              <h3 className="text-base font-bold text-[#111827]">{t('searchUnavailable')}</h3>
              <p className="mt-1.5 text-sm text-gray-600">{t('searchUnavailableHelp')}</p>
              <form action={jobsPath} method="GET">
                {Object.entries(filters)
                  .filter(([, value]) => value)
                  .map(([name, value]) => (
                    <input key={name} type="hidden" name={name} value={value} />
                  ))}
                {pageNumber > 1 && <input type="hidden" name="page" value={pageNumber} />}
                <Button type="submit" variant="outline" className="mt-4">
                  {t('retrySearch')}
                </Button>
              </form>
            </div>
          ) : count > 0 ? (
            <ul className="grid gap-3 md:grid-cols-2">
              {jobs.map((job) => {
                const detailPath = jobsPath + '/' + encodeURIComponent(job.id);
                const categoryKey = CATEGORIES.find((key) => key === job.category);
                const posted = new Date(job.postedDate);
                const ageHours = Math.max(0, Math.floor((now - posted.valueOf()) / 3_600_000));
                const { bg, Icon } = getCategoryVisual(job.category);
                const hasRealCompany =
                  Boolean(job.companyName) &&
                  !GENERIC_COMPANY_FALLBACKS.has(job.companyName.trim().toLowerCase());
                const tags = [
                  job.employmentType ? t(EMPLOYMENT_LABELS[job.employmentType]) : '',
                  ...job.skills.slice(0, 2),
                ].filter(Boolean);

                return (
                  <li
                    key={job.id}
                    className="group relative min-w-0 rounded-2xl border border-gray-200 bg-white p-4 transition-all hover:border-gray-300 hover:shadow-sm sm:p-5"
                  >
                    <div className="flex items-start gap-3.5">
                      <div
                        aria-hidden="true"
                        className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${bg}`}
                      >
                        <Icon className="h-5 w-5" />
                      </div>

                      <div className="min-w-0 flex-1">
                        <h3 className="break-words text-[16px] font-bold leading-snug text-[#111827]">
                          <Link
                            href={detailPath}
                            className={
                              'rounded after:absolute after:inset-0 after:rounded-2xl hover:text-[#C2410C] ' +
                              focusClass
                            }
                          >
                            {job.title}
                          </Link>
                        </h3>
                        <p className="mt-0.5 flex items-center gap-1.5 text-sm text-gray-600">
                          <span className="truncate font-medium">{job.companyName}</span>
                          {hasRealCompany && (
                            <BadgeCheck
                              aria-hidden="true"
                              className="h-4 w-4 shrink-0 text-blue-600"
                            />
                          )}
                        </p>
                      </div>
                    </div>

                    <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-sm text-gray-600">
                      <span className="inline-flex items-center gap-1.5">
                        <MapPin aria-hidden="true" className="h-4 w-4 shrink-0 text-gray-400" />
                        <span>{job.district || job.location}</span>
                      </span>
                      <span className="inline-flex items-center gap-1.5 font-semibold text-[#111827]">
                        <Banknote aria-hidden="true" className="h-4 w-4 shrink-0 text-gray-400" />
                        <span>
                          {job.salaryMin > 0 && job.salaryMax > 0
                            ? t('monthlySalary', {
                                min: number.format(job.salaryMin),
                                max: number.format(job.salaryMax),
                              })
                            : t('payUnlisted')}
                        </span>
                      </span>
                      {categoryKey && (
                        <span className="inline-flex items-center gap-1.5 text-xs text-gray-500">
                          <Briefcase aria-hidden="true" className="h-3.5 w-3.5 shrink-0 text-gray-400" />
                          <span>{categoryT(categoryKey)}</span>
                        </span>
                      )}
                    </div>

                    <div className="mt-3 flex items-center justify-between gap-3">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {tags.slice(0, 3).map((tag) => (
                          <span
                            key={tag}
                            className="rounded-lg bg-gray-100 px-2.5 py-1 text-xs font-medium text-gray-700"
                          >
                            {tag}
                          </span>
                        ))}
                      </div>

                      {Number.isFinite(posted.valueOf()) && (
                        <time
                          dateTime={job.postedDate}
                          title={date.format(posted)}
                          className="shrink-0 text-xs font-medium text-gray-500"
                        >
                          {ageHours < 24
                            ? relativeDate.format(-ageHours, 'hour')
                            : ageHours < 720
                              ? relativeDate.format(-Math.floor(ageHours / 24), 'day')
                              : date.format(posted)}
                        </time>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          ) : (
            <div className="rounded-2xl border border-dashed border-gray-300 bg-white p-8 text-center">
              <h3 className="text-base font-bold text-[#111827]">{t('emptyTitle')}</h3>
              <p className="mt-1.5 text-sm text-gray-600">{t('emptyDescription')}</p>
              {active && (
                <Link
                  href={jobsPath}
                  className={
                    'mt-4 inline-flex min-h-11 items-center rounded-xl border border-gray-200 bg-white px-4 text-sm font-semibold text-[#111827] hover:bg-gray-50 ' +
                    focusClass
                  }
                >
                  {t('clearAllFilters')}
                </Link>
              )}
            </div>
          )}

          <div className="flex flex-wrap gap-3 pt-2">
            {pageNumber > 1 && (
              <Link
                rel="prev"
                href={href({ ...filters, page: pageNumber > 2 ? pageNumber - 1 : '' })}
                className={
                  'inline-flex min-h-11 items-center rounded-xl border border-gray-200 bg-white px-4 text-sm font-semibold text-[#111827] hover:bg-gray-50 ' +
                  focusClass
                }
              >
                {t('previousJobs')}
              </Link>
            )}
            {total !== undefined && offset + count < total && count > 0 && pageNumber < 10000 && (
              <Link
                rel="next"
                href={href({ ...filters, page: pageNumber + 1 })}
                className={
                  'inline-flex min-h-11 items-center rounded-xl border border-gray-200 bg-white px-4 text-sm font-semibold text-[#111827] hover:bg-gray-50 ' +
                  focusClass
                }
              >
                {t('nextJobs')}
              </Link>
            )}
          </div>
        </section>
      </main>
      <Footer />
    </div>
  );
}
