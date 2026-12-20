import React from 'react';
import Link from 'next/link';
import { getLocale, getTranslations } from 'next-intl/server';
import { Button, CATEGORY_CONFIGS, getCategoryCardBorderClass } from '@indian-job-portal/ui';
import { experienceLevelSchema, postedDaysSchema, employmentTypeSchema, type EmploymentType } from '@indian-job-portal/validation';
import {
  ArrowRight,
  Briefcase,
  Building2,
  ChevronLeft,
  ChevronRight,
  Clock,
  IndianRupee,
  MapPin,
  RotateCcw,
  Search,
  ShieldCheck,
  X,
} from 'lucide-react';
import { Navbar } from '../../components/layout/Navbar';
import { Footer } from '../../components/layout/Footer';
import { SaveSearchAlertModal } from '../../components/jobs/SaveSearchAlertModal';
import { JobsFilterPanel, type SectorGroup } from '../../components/jobs/JobsFilterPanel';
import type { JobItem } from '../../data/sampleJobs';
import { mapApiJobToJobItem, type ApiJobPayload } from '../../lib/job-mapper';

export const revalidate = 30;

interface JobsPageProps {
  readonly searchParams?: Promise<Record<string, string | string[] | undefined>>;
}

const CATEGORIES = [
  'technology', 'manufacturing', 'sales_operations',
  'logistics_supply', 'creative_services', 'healthcare_services',
] as const;

type CoreCategory = (typeof CATEGORIES)[number];

const EXTENDED_SECTORS = {
  finance_banking: { parent: 'sales_operations' },
  accounting_audit: { parent: 'sales_operations' },
  hr_admin: { parent: 'sales_operations' },
  bpo_support: { parent: 'sales_operations' },
  retail_ecommerce: { parent: 'sales_operations' },
  construction_infra: { parent: 'manufacturing' },
  automotive_ev: { parent: 'manufacturing' },
  telecom_networking: { parent: 'technology' },
  education_training: { parent: 'creative_services' },
  media_marketing: { parent: 'creative_services' },
  hospitality_travel: { parent: 'healthcare_services' },
  pharma_biotech: { parent: 'healthcare_services' },
  agriculture_agritech: { parent: 'logistics_supply' },
} as const satisfies Record<string, { readonly parent: CoreCategory }>;

type ExtendedSectorKey = keyof typeof EXTENDED_SECTORS;

function isCoreCategory(value: string): value is CoreCategory {
  return (CATEGORIES as readonly string[]).includes(value);
}

function isExtendedSector(value: string): value is ExtendedSectorKey {
  return Object.prototype.hasOwnProperty.call(EXTENDED_SECTORS, value);
}

const EMPLOYMENT_LABELS = {
  'Full-time': 'fullTime',
  'Part-time': 'partTime',
  Apprenticeship: 'apprenticeship',
  Contract: 'contract',
  'Shift-based': 'shiftBased',
} as const satisfies Record<EmploymentType, string>;
const MIN_PAY_CHOICES = [10000, 20000, 35000];
const PAGE_SIZE = 20;
const focusClass = 'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-charcoal';
const fieldClass = 'min-h-12 w-full min-w-0 rounded-xl border border-surface-border bg-white px-3.5 text-base text-charcoal placeholder:text-gray-muted motion-safe:transition-colors focus-visible:border-brand-orange ' + focusClass;

function param(value: string | string[] | undefined) {
  return (Array.isArray(value) ? value[0] : value)?.trim() ?? '';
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
  const date = new Intl.DateTimeFormat(locale + '-IN', { dateStyle: 'medium', timeZone: 'Asia/Kolkata' });
  const relativeDate = new Intl.RelativeTimeFormat(locale + '-IN', { numeric: 'auto' });
  const now = Date.now();
  const keyword = param(resolvedSearchParams?.keyword);
  const city = param(resolvedSearchParams?.city);
  const rawCategory = param(resolvedSearchParams?.category);
  const category = isCoreCategory(rawCategory) || isExtendedSector(rawCategory) ? rawCategory : '';
  const apiCategory = isCoreCategory(category)
    ? category
    : isExtendedSector(category)
      ? EXTENDED_SECTORS[category].parent
      : '';
  const type = employmentTypeSchema.safeParse(param(resolvedSearchParams?.employmentType));
  const employmentType = type.success ? type.data : '';
  const experienceLevel = experienceLevelSchema.safeParse(param(resolvedSearchParams?.experienceLevel)).data ?? '';
  const postedDays = postedDaysSchema.safeParse(param(resolvedSearchParams?.postedDays)).data ?? '';
  const extraFilters = [
    { name: 'experienceLevel', label: t('experienceFilter'), selected: experienceLevel,
      options: experienceLevelSchema.options.map((value, index) => ({ value, label: t('exp' + index) })) },
    { name: 'postedDays', label: t('dateFilter'), selected: postedDays,
      options: postedDaysSchema.options.map(value => ({ value, label: t('days' + value) })) },
  ];
  const rawPay = Number(param(resolvedSearchParams?.minPay));
  const minPay = Number.isFinite(rawPay) && rawPay > 0 ? rawPay : 0;
  const page = Number(param(resolvedSearchParams?.page));
  const pageNumber = Number.isSafeInteger(page) && page > 1 && page <= 10000 ? page : 1;
  const offset = (pageNumber - 1) * PAGE_SIZE;
  const filters = { keyword, city, category, employmentType, experienceLevel, postedDays, minPay: minPay ? String(minPay) : '' };
  const active = Object.values(filters).some(Boolean);
  const sectorGroups: readonly SectorGroup[] = [
    {
      label: t('sectorGroup13'),
      options: CATEGORIES.map((key) => ({ value: key, label: categoryT(key) })),
    },
    {
      label: t('sectorGroup14'),
      options: [
        { value: 'finance_banking', label: t('finance_banking') },
        { value: 'accounting_audit', label: t('accounting_audit') },
        { value: 'hr_admin', label: t('hr_admin') },
        { value: 'bpo_support', label: t('bpo_support') },
        { value: 'retail_ecommerce', label: t('retail_ecommerce') },
      ],
    },
    {
      label: t('sectorGroup15'),
      options: [
        { value: 'construction_infra', label: t('construction_infra') },
        { value: 'automotive_ev', label: t('automotive_ev') },
        { value: 'telecom_networking', label: t('telecom_networking') },
        { value: 'education_training', label: t('education_training') },
        { value: 'media_marketing', label: t('media_marketing') },
        { value: 'hospitality_travel', label: t('hospitality_travel') },
        { value: 'pharma_biotech', label: t('pharma_biotech') },
        { value: 'agriculture_agritech', label: t('agriculture_agritech') },
      ],
    },
  ];
  const employmentOptions = Object.entries(EMPLOYMENT_LABELS).map(([value, labelKey]) => ({
    value,
    label: t(labelKey),
  }));
  const minPayOptions = [
    ...(minPay > 0 && !MIN_PAY_CHOICES.includes(minPay)
      ? [{ value: String(minPay), label: t('payFrom', { min: number.format(minPay) }) }]
      : []),
    ...MIN_PAY_CHOICES.map((value) => ({
      value: String(value),
      label: t('payFrom', { min: number.format(value) }),
    })),
  ];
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
    if (apiCategory) query.set('category', apiCategory);
    if (employmentType) query.set('employmentType', employmentType);
    if (postedDays) query.set('postedDays', postedDays);
    if (experienceLevel) query.set('experienceLevel', experienceLevel);
    if (minPay) query.set('minPay', String(minPay));
    const apiUrl = process.env['API_URL'] || process.env['NEXT_PUBLIC_API_URL'] || 'http://localhost:3001';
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

  const categoryLabel = isCoreCategory(category)
    ? categoryT(category)
    : isExtendedSector(category)
      ? t(category)
      : '';

  const activeFilters = [
    ...extraFilters.map(filter => ({
      key: filter.name, label: filter.options.find(option => option.value === filter.selected)?.label ?? '',
    })),
    { key: 'keyword', label: keyword },
    { key: 'city', label: city },
    { key: 'category', label: categoryLabel },
    { key: 'employmentType', label: employmentType ? t('selectedType', { type: t(EMPLOYMENT_LABELS[employmentType]) }) : '' },
    { key: 'minPay', label: minPay ? t('payFrom', { min: number.format(minPay) }) : '' },
  ];
  const count = jobs?.length ?? 0;

  return (
    <div className="flex min-h-screen flex-col bg-surface-muted text-charcoal">
      <Navbar />
      <a href="#job-results" className={'sr-only focus:not-sr-only focus:inline-flex focus:min-h-12 focus:items-center focus:bg-white focus:px-4 ' + focusClass}>
        {t('skipToResults')}
      </a>

      <section className="border-b border-surface-border bg-gradient-to-b from-brand-orange-subtle/50 via-white to-white">
        <div className="mx-auto w-full max-w-6xl space-y-6 px-4 py-8 sm:px-6 sm:py-10">
          <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            <div className="max-w-2xl">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-brand-orange/20 bg-brand-orange-subtle px-3 py-1 text-xs font-semibold text-brand-orange">
                <Briefcase aria-hidden="true" className="h-3.5 w-3.5" />
                {t('directoryLabel')}
              </span>
              <h1 className="mt-3 break-words text-3xl font-bold leading-tight tracking-tight text-charcoal-dark sm:text-4xl">
                {t('heading')}
              </h1>
              <p className="mt-2 text-base leading-relaxed text-gray-text">{t('subheading')}</p>
            </div>
            <div className="shrink-0">
              <SaveSearchAlertModal currentKeyword={keyword} currentCity={city} currentCategory={category} />
            </div>
          </header>

          <form
            action={jobsPath}
            method="GET"
            role="search"
            aria-label={t('heading')}
            className="space-y-5 rounded-2xl border border-surface-border bg-white p-4 shadow-card sm:p-6"
          >
            <div className="grid gap-4 sm:grid-cols-[minmax(0,1.6fr)_minmax(0,1.25fr)_auto] sm:items-end">
              <div>
                <label htmlFor="jobs-keyword" className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-gray-text">
                  {t('keywordLabel')}
                </label>
                <div className="relative">
                  <Search
                    aria-hidden="true"
                    className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-muted"
                  />
                  <input
                    id="jobs-keyword"
                    type="search"
                    name="keyword"
                    defaultValue={keyword}
                    placeholder={t('searchPlaceholder')}
                    enterKeyHint="search"
                    className={fieldClass + ' pl-10'}
                  />
                </div>
              </div>
              <div>
                <label htmlFor="jobs-city" className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-gray-text">
                  {t('cityLabel')}
                </label>
                <div className="relative">
                  <MapPin
                    aria-hidden="true"
                    className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-muted"
                  />
                  <input
                    id="jobs-city"
                    type="text"
                    name="city"
                    defaultValue={city}
                    placeholder={t('cityPlaceholder')}
                    enterKeyHint="search"
                    className={fieldClass + ' pl-10'}
                  />
                </div>
              </div>
              <Button type="submit" className="min-h-12 w-full rounded-xl px-6 sm:w-auto">
                <Search aria-hidden="true" className="h-4 w-4" />
                {t('searchJobs')}
              </Button>
            </div>

            <JobsFilterPanel
              filterLabel={t('filterLabel')}
              sectorsLabel={t('sectorsLabel').replace(/:$/, '')}
              allCategoriesLabel={t('allCategories')}
              jobTypeLabel={t('jobTypeLabel').replace(/:$/, '')}
              allTypesLabel={t('allTypes')}
              minimumPayLabel={t('minimumPay')}
              anyPayLabel={t('anyPay')}
              applyFiltersLabel={t('applyFilters')}
              resetFiltersLabel={t('resetFilters')}
              jobsPath={jobsPath}
              extraFilters={extraFilters}
              anyValue={t('anyValue')}
              selectedCategory={category}
              selectedEmploymentType={employmentType}
              selectedMinPay={filters.minPay}
              hasActiveSearchOrFilter={active}
              sectorGroups={sectorGroups}
              employmentOptions={employmentOptions}
              minPayOptions={minPayOptions}
            />
          </form>
        </div>
      </section>

      <main className="mx-auto w-full max-w-6xl flex-1 space-y-6 px-4 py-7 sm:px-6 sm:py-8">
        <section aria-labelledby="job-results" className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 id="job-results" tabIndex={-1} className="text-xl font-bold text-charcoal-dark">
                {t('resultsTitle')}
              </h2>
              <p role="status" aria-live="polite" className="mt-0.5 text-sm text-gray-text">
                {jobs === null ? null : total === undefined || !count
                  ? t.rich('resultsCount', { count: number.format(count), strong: (value) => <strong className="text-charcoal-dark">{value}</strong> })
                  : t('pageCount', { start: number.format(offset + 1), end: number.format(offset + count), total: number.format(total) })}
              </p>
            </div>
          </div>

          {active && (
            <div className="flex flex-wrap items-center gap-2">
              <ul aria-label={t('activeFilters')} className="flex flex-wrap gap-2">
                {activeFilters.filter(({ label }) => label).map(({ key, label }) => (
                  <li key={key} className="max-w-full min-w-0">
                    <Link
                      href={href({ ...filters, [key]: '' })}
                      className={'inline-flex min-h-11 max-w-full items-center gap-1.5 break-words rounded-full border border-brand-orange/30 bg-brand-orange-subtle px-3.5 text-sm font-medium text-charcoal motion-safe:transition-colors hover:bg-brand-orange-light ' + focusClass}
                    >
                      <span>{t('removeFilter', { filter: label })}</span>
                      <X aria-hidden="true" className="h-3.5 w-3.5 shrink-0 text-brand-orange" />
                    </Link>
                  </li>
                ))}
              </ul>
              <Link
                href={jobsPath}
                className={'inline-flex min-h-11 items-center gap-1.5 rounded-full border border-surface-border bg-white px-3.5 text-sm font-semibold text-gray-text shadow-xs hover:border-gray-muted hover:text-charcoal ' + focusClass}
              >
                <RotateCcw aria-hidden="true" className="h-3.5 w-3.5" />
                {t('clearAllFilters')}
              </Link>
            </div>
          )}

          {jobs === null ? (
            <div className="rounded-2xl border border-dashed border-gray-300 bg-white p-8 text-center shadow-xs sm:p-10">
              <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-brand-orange-subtle text-brand-orange">
                <Briefcase aria-hidden="true" className="h-6 w-6" />
              </div>
              <h3 className="text-lg font-bold text-charcoal-dark">{t('searchUnavailable')}</h3>
              <p className="mx-auto mt-2 max-w-md text-sm text-gray-text">{t('searchUnavailableHelp')}</p>
              <form action={jobsPath} method="GET" className="mt-5 flex justify-center">
                {Object.entries(filters).filter(([, value]) => value).map(([name, value]) => (
                  <input key={name} type="hidden" name={name} value={value} />
                ))}
                {pageNumber > 1 && <input type="hidden" name="page" value={pageNumber} />}
                <Button type="submit" variant="outline" className="min-h-12 rounded-xl">
                  <RotateCcw aria-hidden="true" className="h-4 w-4" />
                  {t('retrySearch')}
                </Button>
              </form>
            </div>
          ) : count > 0 ? (
            <ul className="grid gap-4 md:grid-cols-2">
              {jobs.map((job) => {
                const detailPath = jobsPath + '/' + encodeURIComponent(job.id);
                const categoryKey = CATEGORIES.find((key) => key === job.category);
                const categoryTheme = categoryKey ? CATEGORY_CONFIGS[categoryKey] : undefined;
                const posted = new Date(job.postedDate);
                const ageHours = Math.max(0, Math.floor((now - posted.valueOf()) / 3_600_000));
                const employmentKey = EMPLOYMENT_LABELS[job.employmentType];
                const hasSalary = job.salaryMin > 0 && job.salaryMax > 0;
                return (
                  <li
                    key={job.id}
                    className={'group relative flex min-w-0 flex-col justify-between rounded-2xl border border-surface-border bg-white p-5 shadow-card motion-safe:transition-all duration-200 hover:border-brand-orange/40 hover:shadow-card-hover ' + getCategoryCardBorderClass(job.category)}
                  >
                    <div className="space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        {categoryKey && categoryTheme ? (
                          <span
                            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-semibold ${categoryTheme.bg} ${categoryTheme.text} ${categoryTheme.border}`}
                          >
                            {categoryTheme.icon}
                            <span>{categoryT(categoryKey)}</span>
                          </span>
                        ) : (
                          <span />
                        )}
                        <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-800">
                          <ShieldCheck aria-hidden="true" className="h-3.5 w-3.5 text-emerald-600" />
                          <span>{t('employer')}</span>
                        </span>
                      </div>

                      <div>
                        <h3 className="break-words text-xl font-bold leading-snug text-charcoal-dark">
                          <Link
                            href={detailPath}
                            className={'rounded-md after:absolute after:inset-0 after:rounded-2xl motion-safe:transition-colors group-hover:text-brand-orange ' + focusClass}
                          >
                            {job.title}
                          </Link>
                        </h3>
                        <p className="mt-1 flex items-center gap-1.5 break-words text-sm font-medium text-gray-text">
                          <Building2 aria-hidden="true" className="h-4 w-4 shrink-0 text-gray-muted" />
                          <span>{job.companyName}</span>
                        </p>
                      </div>

                      <div
                        className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-sm font-bold ${
                          hasSalary
                            ? 'border-emerald-200 bg-emerald-50/80 text-emerald-900'
                            : 'border-surface-border bg-surface-muted text-gray-text'
                        }`}
                      >
                        <IndianRupee aria-hidden="true" className={`h-4 w-4 shrink-0 ${hasSalary ? 'text-emerald-700' : 'text-gray-muted'}`} />
                        <span>
                          {hasSalary
                            ? t('monthlySalary', { min: number.format(job.salaryMin), max: number.format(job.salaryMax) })
                            : t('payUnlisted')}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-gray-text">
                        <span className="inline-flex items-center gap-1 rounded-lg border border-surface-border bg-surface-muted px-2.5 py-1">
                          <MapPin aria-hidden="true" className="h-3.5 w-3.5 shrink-0 text-brand-orange" />
                          <span className="break-words">{job.district || job.location}</span>
                        </span>
                        {employmentKey && (
                          <span className="inline-flex items-center gap-1 rounded-lg border border-surface-border bg-surface-muted px-2.5 py-1">
                            <Briefcase aria-hidden="true" className="h-3.5 w-3.5 shrink-0 text-gray-muted" />
                            <span>{t(employmentKey)}</span>
                          </span>
                        )}
                        {Number.isFinite(posted.valueOf()) && (
                          <span className="inline-flex items-center gap-1 rounded-lg border border-surface-border bg-surface-muted px-2.5 py-1">
                            <Clock aria-hidden="true" className="h-3.5 w-3.5 shrink-0 text-gray-muted" />
                            <time dateTime={job.postedDate} title={date.format(posted)}>
                              {ageHours < 24 ? relativeDate.format(-ageHours, 'hour')
                                : ageHours < 720 ? relativeDate.format(-Math.floor(ageHours / 24), 'day')
                                  : date.format(posted)}
                            </time>
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="mt-5 flex items-center justify-end border-t border-surface-border pt-4">
                      <Link
                        href={detailPath + '#apply'}
                        aria-label={t('applyToJob', { job: job.title })}
                        className={'relative z-10 inline-flex min-h-12 items-center gap-2 rounded-xl bg-brand-orange px-4 text-sm font-semibold text-white shadow-xs motion-safe:transition-colors hover:bg-brand-orange-hover ' + focusClass}
                      >
                        <span>{t('viewAndApply')}</span>
                        <ArrowRight aria-hidden="true" className="h-4 w-4" />
                      </Link>
                    </div>
                  </li>
                );
              })}
            </ul>
          ) : (
            <div className="rounded-2xl border border-surface-border bg-white p-8 text-center shadow-card sm:p-10">
              <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-brand-orange-subtle text-brand-orange">
                <Search aria-hidden="true" className="h-6 w-6" />
              </div>
              <h3 className="text-lg font-bold text-charcoal-dark">{t('emptyTitle')}</h3>
              <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-gray-text">{t('emptyDescription')}</p>
              {active && (
                <div className="mt-5 flex justify-center">
                  <Link
                    href={jobsPath}
                    className={'inline-flex min-h-12 items-center gap-2 rounded-xl border border-surface-border bg-white px-5 text-sm font-semibold text-charcoal shadow-xs hover:border-brand-orange/40 hover:text-brand-orange ' + focusClass}
                  >
                    <RotateCcw aria-hidden="true" className="h-4 w-4" />
                    {t('clearAllFilters')}
                  </Link>
                </div>
              )}
            </div>
          )}

          {(pageNumber > 1 || (total !== undefined && offset + count < total && count > 0 && pageNumber < 10000)) && (
            <nav aria-label={t('resultsTitle')} className="flex flex-wrap items-center justify-between gap-3 pt-2">
              <div>
                {pageNumber > 1 && (
                  <Link
                    rel="prev"
                    href={href({ ...filters, page: pageNumber > 2 ? pageNumber - 1 : '' })}
                    className={'inline-flex min-h-12 items-center gap-2 rounded-xl border border-surface-border bg-white px-5 text-sm font-semibold text-charcoal shadow-xs motion-safe:transition-colors hover:border-brand-orange/40 hover:text-brand-orange ' + focusClass}
                  >
                    <ChevronLeft aria-hidden="true" className="h-4 w-4" />
                    <span>{t('previousJobs')}</span>
                  </Link>
                )}
              </div>
              <div>
                {total !== undefined && offset + count < total && count > 0 && pageNumber < 10000 && (
                  <Link
                    rel="next"
                    href={href({ ...filters, page: pageNumber + 1 })}
                    className={'inline-flex min-h-12 items-center gap-2 rounded-xl border border-surface-border bg-white px-5 text-sm font-semibold text-charcoal shadow-xs motion-safe:transition-colors hover:border-brand-orange/40 hover:text-brand-orange ' + focusClass}
                  >
                    <span>{t('nextJobs')}</span>
                    <ChevronRight aria-hidden="true" className="h-4 w-4" />
                  </Link>
                )}
              </div>
            </nav>
          )}
        </section>
      </main>
      <Footer />
    </div>
  );
}
