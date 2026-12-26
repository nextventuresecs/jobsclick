import React from 'react';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { useLocale, useTranslations } from 'next-intl';
import { getTranslations } from 'next-intl/server';
import { ArrowLeft, Briefcase, Building2, IndianRupee, MapPin, Share2, ShieldCheck, Users } from 'lucide-react';
import { CATEGORY_CONFIGS } from '@indian-job-portal/ui';
import { isIndustryCategory, isUuid, type EmploymentType, type ExperienceLevel } from '@indian-job-portal/validation';
import { Navbar } from '../../../components/layout/Navbar';
import { Footer } from '../../../components/layout/Footer';
import type { JobItem } from '../../../data/sampleJobs';
import { mapApiJobToJobItem, type ApiJobPayload } from '../../../lib/job-mapper';
import { safeJsonLd } from '../../../lib/safe-json-ld';
import { JobApplyButton } from '../../../components/jobs/JobApplyButton';

export const revalidate = 30;

interface JobDetailPageProps {
  readonly params: Promise<{ readonly id: string }>;
}

interface JobDetailPayload extends ApiJobPayload {
  readonly isActive?: boolean;
}

const employmentLabels = {
  'Full-time': 'fullTime',
  'Part-time': 'partTime',
  Contract: 'contract',
  Apprenticeship: 'apprenticeship',
  'Shift-based': 'shiftBased',
} as const satisfies Record<EmploymentType, string>;

const experienceLabels = {
  Fresher: 'fresher',
  '1-2 Years': 'oneToTwoYears',
  '3-5 Years': 'threeToFiveYears',
  '5+ Years': 'fivePlusYears',
} as const satisfies Record<ExperienceLevel, string>;

const linkStyle =
  'inline-flex min-h-12 items-center gap-2 rounded-md px-2 text-base font-medium text-brand-orange underline underline-offset-4 hover:text-brand-orange-hover active:text-brand-orange-hover focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-charcoal';

function JobDetailUnavailable({ slug }: { readonly slug: string }) {
  const t = useTranslations('JobDetail');
  const prefix = useLocale() === 'hi' ? '/hi' : '';

  return (
    <div className="flex min-h-screen flex-col bg-surface-muted text-charcoal">
      <Navbar />
      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-12 sm:px-6">
        <div className="rounded-2xl border border-surface-border bg-white p-8 shadow-card">
          <h1 className="min-w-0 break-words text-2xl font-bold text-charcoal-dark">{t('unavailableTitle')}</h1>
          <p className="mt-2 text-base text-gray-text">{t('unavailableBody')}</p>
          <a
            className="mt-5 inline-flex min-h-12 items-center gap-2 rounded-xl border border-surface-border bg-white px-5 text-sm font-semibold text-charcoal shadow-xs hover:border-brand-orange/40 hover:text-brand-orange focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-charcoal"
            href={`${prefix}/jobs/${encodeURIComponent(slug)}`}
          >
            {t('retry')}
          </a>
        </div>
      </main>
      <Footer />
    </div>
  );
}

function JobDetailContent({
  job,
  slug,
  active,
  companyName,
  companySlug,
  canonicalUrl,
  jsonLd,
  openings,
}: {
  readonly job: JobItem;
  readonly slug: string;
  readonly active: boolean;
  readonly companyName?: string;
  readonly companySlug?: string;
  readonly canonicalUrl: string;
  readonly jsonLd: string;
  readonly openings?: number;
}) {
  const locale = useLocale();
  const t = useTranslations('JobDetail');
  const jobsT = useTranslations('JobsPage');
  const categoriesT = useTranslations('Categories');
  const prefix = locale === 'hi' ? '/hi' : '';
  const number = new Intl.NumberFormat(`${locale}-IN`);
  const pay = new Intl.NumberFormat(`${locale}-IN`, {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  });
  const salary = job.salaryMin > 0 && job.salaryMax > job.salaryMin
    ? `${pay.format(job.salaryMin)} – ${pay.format(job.salaryMax)}`
    : job.salaryMin > 0 || job.salaryMax > 0
      ? pay.format(job.salaryMin || job.salaryMax)
      : t('payUnlisted');
  const workLocation = [...new Set([job.location, job.district, job.state].filter(Boolean))].join(', ');
  const companyPath = companySlug ? `${prefix}/company/${encodeURIComponent(companySlug)}` : undefined;
  const shareUrl = new URL(canonicalUrl);
  shareUrl.pathname = prefix + shareUrl.pathname;
  const companyLabel = companyName || t('employer');
  const employmentLabel = employmentLabels[job.employmentType];
  const experienceLabel = experienceLabels[job.experienceLevel];
  const categoryTheme = isIndustryCategory(job.category) ? CATEGORY_CONFIGS[job.category] : undefined;
  const whatsappHref = `https://wa.me/?text=${encodeURIComponent(shareUrl.toString())}`;

  return (
    <div className="flex min-h-screen flex-col bg-surface-muted pb-[calc(6rem+env(safe-area-inset-bottom))] text-charcoal lg:pb-0">
      <Navbar />
      {active && <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd }} />}

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-5 sm:px-6 sm:py-8">
        <Link href={prefix + '/jobs'} className={linkStyle}>
          <ArrowLeft className="size-4" aria-hidden="true" />
          {t('back')}
        </Link>

        <div className="mt-3 grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_21rem]">
          <article className="min-w-0 space-y-7 rounded-2xl border border-surface-border bg-white p-5 shadow-card sm:p-8">
            <header className="space-y-3">
              {isIndustryCategory(job.category) && categoryTheme && (
                <span
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-semibold ${categoryTheme.bg} ${categoryTheme.text} ${categoryTheme.border}`}
                >
                  {categoryTheme.icon}
                  <span>{categoriesT(job.category)}</span>
                </span>
              )}
              <h1 className="min-w-0 break-words text-2xl font-bold tracking-tight text-charcoal-dark sm:text-4xl">
                {job.title}
              </h1>
              <div className="flex flex-wrap items-center gap-3">
                {companyPath ? (
                  <Link
                    href={companyPath}
                    className="inline-flex min-h-11 items-center gap-2 rounded-lg text-base font-semibold text-brand-orange underline underline-offset-4 hover:text-brand-orange-hover focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-charcoal"
                  >
                    <Building2 className="size-4 shrink-0" aria-hidden="true" />
                    <span>{companyLabel}</span>
                  </Link>
                ) : (
                  <p className="inline-flex items-center gap-2 break-words text-base font-semibold text-charcoal">
                    <Building2 className="size-4 shrink-0 text-gray-muted" aria-hidden="true" />
                    <span>{companyLabel}</span>
                  </p>
                )}
              </div>
            </header>

            <dl className="grid gap-3 rounded-xl border border-surface-border bg-surface-muted p-4 sm:grid-cols-2">
              <div className="rounded-lg bg-white p-3.5 shadow-xs">
                <dt className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-gray-muted">
                  <IndianRupee className="size-3.5 text-emerald-600" aria-hidden="true" />
                  <span>{t('pay')}</span>
                </dt>
                <dd className="mt-1 text-lg font-bold text-charcoal-dark">{salary}</dd>
              </div>
              <div className="rounded-lg bg-white p-3.5 shadow-xs">
                <dt className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-gray-muted">
                  <MapPin className="size-3.5 text-brand-orange" aria-hidden="true" />
                  <span>{t('place')}</span>
                </dt>
                <dd className="mt-1 break-words text-base font-semibold text-charcoal-dark">{workLocation}</dd>
              </div>
              <div className="rounded-lg bg-white p-3.5 shadow-xs">
                <dt className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-gray-muted">
                  <Briefcase className="size-3.5 text-gray-muted" aria-hidden="true" />
                  <span>{t('timing')}</span>
                </dt>
                <dd className="mt-1 text-base font-semibold text-charcoal-dark">
                  {employmentLabel ? jobsT(employmentLabel) : job.employmentType}
                </dd>
              </div>
              {openings !== undefined && (
                <div className="rounded-lg bg-white p-3.5 shadow-xs">
                  <dt className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-gray-muted">
                    <Users className="size-3.5 text-gray-muted" aria-hidden="true" />
                    <span>{t('openings')}</span>
                  </dt>
                  <dd className="mt-1 text-base font-semibold text-charcoal-dark">{number.format(openings)}</dd>
                </div>
              )}
            </dl>

            {job.description && (
              <section aria-labelledby="job-description" className="space-y-2.5">
                <h2 id="job-description" className="min-w-0 break-words text-xl font-bold text-charcoal-dark">
                  {t('description')}
                </h2>
                {job.description.length > 240 ? (
                  <details>
                    <summary className="inline-flex min-h-12 cursor-pointer items-center rounded-md py-2 font-semibold text-brand-orange underline underline-offset-4 hover:text-brand-orange-hover focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-charcoal">
                      {t('readMore')}
                    </summary>
                    <p className="mt-2 whitespace-pre-line break-words leading-relaxed text-gray-text">{job.description}</p>
                  </details>
                ) : (
                  <p className="whitespace-pre-line break-words leading-relaxed text-gray-text">{job.description}</p>
                )}
              </section>
            )}

            <section aria-labelledby="job-requirements" className="space-y-4 border-t border-surface-border pt-6">
              <h2 id="job-requirements" className="min-w-0 break-words text-xl font-bold text-charcoal-dark">
                {t('requirements')}
              </h2>
              <dl className="inline-flex items-center gap-2 rounded-lg border border-surface-border bg-surface-muted px-3.5 py-2 text-sm">
                <dt className="font-semibold text-gray-muted">{t('experience')}:</dt>
                <dd className="font-semibold text-charcoal-dark">{experienceLabel ? t(experienceLabel) : job.experienceLevel}</dd>
              </dl>
              {job.requirements.length > 0 && (
                <ul className="list-disc space-y-1.5 ps-6 text-gray-text">
                  {job.requirements.map((requirement, index) => (
                    <li key={index} className="break-words leading-relaxed">{requirement}</li>
                  ))}
                </ul>
              )}
              {job.skills.length > 0 && (
                <div className="space-y-2.5 pt-1">
                  <h3 className="min-w-0 break-words text-sm font-bold uppercase tracking-wide text-gray-muted">
                    {t('skills')}
                  </h3>
                  <ul className="flex flex-wrap gap-2">
                    {job.skills.map((skill, index) => (
                      <li
                        key={index}
                        className="min-w-0 break-words rounded-lg border border-surface-border bg-surface-muted px-3 py-1.5 text-sm font-medium text-charcoal"
                      >
                        {skill}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </section>

            {(companyName || companyPath) && (
              <section aria-labelledby="job-company" className="space-y-2 border-t border-surface-border pt-6">
                <h2 id="job-company" className="min-w-0 break-words text-xl font-bold text-charcoal-dark">
                  {t('company')}
                </h2>
                {companyName && <p className="break-words text-base text-gray-text">{companyName}</p>}
                {companyPath && <Link href={companyPath} className={linkStyle}>{t('companyLink')}</Link>}
              </section>
            )}

            <section aria-labelledby="job-privacy-mobile" className="flex gap-3 rounded-xl border border-emerald-200 bg-emerald-50/70 p-4 lg:hidden">
              <ShieldCheck className="mt-0.5 size-5 shrink-0 text-emerald-700" aria-hidden="true" />
              <div className="space-y-1">
                <h2 id="job-privacy-mobile" className="min-w-0 break-words text-base font-bold text-emerald-950">
                  {t('privacyTitle')}
                </h2>
                <p className="text-sm leading-relaxed text-emerald-900">{t('privacyBody')}</p>
              </div>
            </section>

            <div className="lg:hidden">
              <a href={whatsappHref} className={linkStyle}>
                <Share2 className="size-4" aria-hidden="true" />
                {t('share')}
              </a>
            </div>
          </article>

          <aside
            id="apply"
            tabIndex={-1}
            aria-label={t('apply')}
            className="fixed inset-x-0 bottom-0 z-20 scroll-mt-24 border-t border-surface-border bg-white px-4 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] shadow-card focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-charcoal lg:sticky lg:inset-x-auto lg:bottom-auto lg:top-24 lg:space-y-5 lg:rounded-2xl lg:border lg:p-6"
          >
            <div className="hidden space-y-1 lg:block">
              <p className="text-xs font-semibold uppercase tracking-wider text-gray-muted">{t('pay')}</p>
              <p className="text-xl font-bold text-charcoal-dark">{salary}</p>
            </div>

            {active ? (
              <JobApplyButton
                jobId={slug}
                jobTitle={job.title}
                companyName={companyLabel}
                companyId={companySlug || ''}
                size="md"
                className="w-full justify-center active:bg-brand-orange-hover"
                label={t('apply')}
              />
            ) : (
              <div className="rounded-xl border border-surface-border bg-surface-muted p-3 text-center text-sm font-medium text-gray-text">
                {t('closed')}
              </div>
            )}

            <div className="hidden space-y-4 border-t border-surface-border pt-4 lg:block">
              <div className="flex gap-3 rounded-xl border border-emerald-200 bg-emerald-50/70 p-3.5">
                <ShieldCheck className="mt-0.5 size-5 shrink-0 text-emerald-700" aria-hidden="true" />
                <div className="space-y-1">
                  <h2 className="text-sm font-bold text-emerald-950">{t('privacyTitle')}</h2>
                  <p className="text-xs leading-relaxed text-emerald-900">{t('privacyBody')}</p>
                </div>
              </div>

              <a
                href={whatsappHref}
                className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl border border-surface-border bg-white px-4 text-sm font-semibold text-charcoal shadow-xs motion-safe:transition-colors hover:border-brand-orange/40 hover:text-brand-orange focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-charcoal"
              >
                <Share2 className="size-4" aria-hidden="true" />
                <span>{t('share')}</span>
              </a>
            </div>
          </aside>
        </div>
      </main>

      <Footer />
    </div>
  );
}

export default async function JobDetailPage({ params }: JobDetailPageProps) {
  const { id: jobSlug } = await params;
  // ID-02: Public routes never redirect legacy internal IDs to public records.
  if (isUuid(jobSlug)) notFound();
  const apiUrl = process.env['API_URL'] || 'http://localhost:3001';
  let response: Response;
  let data: JobDetailPayload | null;
  try {
    response = await fetch(`${apiUrl}/jobs/${encodeURIComponent(jobSlug)}`, {
      headers: { Accept: 'application/json' },
      next: { revalidate: 30 },
    });
    data = response.ok ? (await response.json()) as JobDetailPayload | null : null;
  } catch {
    return <JobDetailUnavailable slug={jobSlug} />;
  }
  if (response.status === 404) notFound();
  if (!response.ok || !data || (!data.slug && !data.id)) {
    return <JobDetailUnavailable slug={jobSlug} />;
  }

  const job = mapApiJobToJobItem(data);
  const publicSlug = data.slug && !isUuid(data.slug) ? data.slug : jobSlug;
  const companySlug = data.companySlug && !isUuid(data.companySlug) ? data.companySlug : undefined;
  let companyName = data.companyName;
  if (!companyName && companySlug) {
    try {
      const companyResponse = await fetch(`${apiUrl}/profiles/business/${encodeURIComponent(companySlug)}`, {
        headers: { Accept: 'application/json' },
        next: { revalidate: 30 },
        signal: AbortSignal.timeout(1500),
      });
      if (companyResponse.ok) {
        const company = (await companyResponse.json()) as { readonly companyName?: unknown } | null;
        if (typeof company?.companyName === 'string') companyName = company.companyName;
      }
    } catch {
      // A failed company lookup leaves the public company link available.
    }
  }
  const baseUrl = process.env['WEB_URL'] || process.env['NEXT_PUBLIC_APP_URL'] || 'http://localhost:3000';
  const canonicalUrl = new URL(`/jobs/${encodeURIComponent(publicSlug)}`, baseUrl).toString();
  const t = await getTranslations('JobDetail');
  const organizationName = companyName || t('employer');
  const organization = {
    '@type': 'Organization',
    name: organizationName,
    ...(companySlug && { sameAs: new URL(`/company/${encodeURIComponent(companySlug)}`, baseUrl).toString() }),
  };
  const jsonLd = safeJsonLd({
    '@context': 'https://schema.org/',
    '@type': 'JobPosting',
    title: job.title,
    description: job.description,
    url: canonicalUrl,
    identifier: {
      '@type': 'PropertyValue',
      name: organizationName,
      value: publicSlug,
    },
    ...(data.createdAt && { datePosted: job.postedDate }),
    ...(data.expiryDate && { validThrough: job.expiryDate }),
    employmentType: job.employmentType.toUpperCase().replace('-', '_'),
    directApply: true,
    hiringOrganization: organization,
    jobLocation: {
      '@type': 'Place',
      address: {
        '@type': 'PostalAddress',
        addressLocality: job.location,
        addressRegion: job.state || job.district,
        addressCountry: 'IN',
      },
    },
    applicantLocationRequirements: {
      '@type': 'Country',
      name: 'IN',
    },
    ...(job.salaryMin > 0 || job.salaryMax > 0 ? {
      baseSalary: {
        '@type': 'MonetaryAmount',
        currency: 'INR',
        value: {
          '@type': 'QuantitativeValue',
          ...(job.salaryMin > 0 && { minValue: job.salaryMin }),
          ...(job.salaryMax > 0 && { maxValue: job.salaryMax }),
          unitText: 'MONTH',
        },
      },
    } : {}),
  });

  return (
    <JobDetailContent
      job={job}
      slug={publicSlug}
      active={data.isActive !== false}
      companyName={companyName}
      companySlug={companySlug}
      canonicalUrl={canonicalUrl}
      jsonLd={jsonLd}
      openings={data.openings}
    />
  );
}
