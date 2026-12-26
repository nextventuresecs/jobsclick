import React from 'react';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import { Navbar } from '../../../components/layout/Navbar';
import { Footer } from '../../../components/layout/Footer';
import type { CompanyItem } from '../../../data/sampleCompanies';
import type { JobItem } from '../../../data/sampleJobs';
import { mapApiJobToJobItem, type ApiJobPayload } from '../../../lib/job-mapper';
import { safeJsonLd } from '../../../lib/safe-json-ld';
import { publicPageMetadata } from '../../../lib/public-page-metadata';
import {
  CategoryBadge,
  getCategoryCardBorderClass,
  Button,
} from '@indian-job-portal/ui';
import type { JobCategory } from '@indian-job-portal/validation';
import { isUuid } from '@indian-job-portal/validation';
import { ProfileQrShareCard } from '../../../components/common/ProfileQrShareCard';
import {
  ArrowLeft,
  MapPin,
  ShieldCheck,
  QrCode,
  Briefcase,
  IndianRupee,
  Clock,
} from 'lucide-react';

function formatOwnershipLabel(value: string): string {
  return value
    .split('_')
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1).toLowerCase())
    .join(' ');
}

function formatLocationPair(city: string, district: string): string {
  const parts = [city, district]
    .map((v) => v.trim())
    .filter((v) => v.length > 0 && v.toLowerCase() !== 'national');
  return [...new Set(parts)].join(', ');
}

interface CompanyPageProps {
  readonly params: Promise<{
    readonly id: string;
  }>;
}

async function loadCompany(companySlug: string) {
  // ID-02: Old UUID URLs return 404, not a redirect, to avoid confirming internal IDs.
  if (isUuid(companySlug)) {
    notFound();
  }
  const apiUrl = process.env['API_URL'] || 'http://localhost:3001';

  interface BusinessProfileApiResponse {
    readonly slug?: string;
    readonly companyName?: string;
    readonly sector?: string;
    readonly companySize?: CompanyItem['enterpriseSize'];
    readonly ownershipType?: CompanyItem['ownershipType'];
    readonly address?: string;
    readonly city?: string;
    readonly district?: string;
    readonly state?: string;
    readonly description?: string;
    readonly udyamNumber?: string;
    readonly isMsme?: boolean;
    readonly verified?: boolean;
    readonly activeJobsCount?: number;
  }

  const res = await fetch(`${apiUrl}/profiles/business/${encodeURIComponent(companySlug)}`, {
    next: { revalidate: 60 },
  });

  if (res.status === 404) {
    notFound();
  }

  if (!res.ok) {
    throw new Error(`Failed to load company profile (${res.status} ${res.statusText})`);
  }

  const data = (await res.json()) as BusinessProfileApiResponse | null;
  if (!data || !data.companyName) {
    notFound();
  }

  const company: CompanyItem = {
    id: data.slug || companySlug,
    slug: data.slug || companySlug,
    name: data.companyName,
    sector: data.sector || 'Manufacturing',
    enterpriseSize: data.companySize || 'Small',
    ownershipType: data.ownershipType || 'Private Limited',
    address: data.address || '',
    city: data.city || '',
    district: data.district || '',
    state: data.state || '',
    description: data.description || '',
    udyamNumber: data.udyamNumber || '',
    isMsme: Boolean(data.isMsme),
    verified: Boolean(data.verified),
    activeJobsCount: data.activeJobsCount || 0,
  };
  return company;
}

export async function generateMetadata({ params }: CompanyPageProps) {
  const { id } = await params;
  const company = await loadCompany(id);
  return publicPageMetadata(
    '/company/' + encodeURIComponent(company.slug || id),
    company.name,
    company.description || undefined,
  );
}

export default async function PublicCompanyPage({ params }: CompanyPageProps) {
  const { id: companySlug } = await params;
  const company = await loadCompany(companySlug);
  const tDetail = await getTranslations('CompanyDetail');
  const apiUrl = process.env['API_URL'] || 'http://localhost:3001';

  // Active jobs for this enterprise (live from API)
  let activeJobs: JobItem[] = [];
  try {
    const jobsRes = await fetch(`${apiUrl}/jobs?companyId=${encodeURIComponent(company.slug || companySlug)}`, {
      headers: { Accept: 'application/json' },
      next: { revalidate: 30 },
    });
    if (jobsRes.ok) {
      const jobsData = (await jobsRes.json()) as { readonly jobs?: readonly ApiJobPayload[] } | null;
      if (jobsData && Array.isArray(jobsData.jobs)) {
        activeJobs = jobsData.jobs.map((j) => mapApiJobToJobItem(j, company.name));
      }
    }
  } catch {
    activeJobs = [];
  }

  // JSON-LD structured data for Google indexing (Hard Invariant #9 / EMP-02 / ID-02)
  const baseUrl = process.env['WEB_URL'] || 'http://localhost:3000';
  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'Organization',
    name: company.name,
    url: `${baseUrl}/company/${encodeURIComponent(company.slug || company.id)}`,
    address: {
      '@type': 'PostalAddress',
      streetAddress: company.address,
      addressLocality: company.city,
      addressRegion: company.district,
      addressCountry: 'IN',
    },
  };

  return (
    <div className="flex min-h-screen flex-col bg-surface-muted font-sans text-charcoal">
      <Navbar />

      {/* Structured SEO Data for Google */}
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: safeJsonLd(jsonLd) }}
      />

      <main className="mx-auto w-full max-w-5xl flex-1 space-y-6 px-4 py-7 sm:px-6 sm:py-9 lg:px-8">
        {/* Back Link */}
        <Link
          href="/company"
          className="inline-flex min-h-11 items-center gap-2 rounded-lg px-2 text-sm font-semibold text-gray-text motion-safe:transition-colors hover:text-brand-orange focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-charcoal"
        >
          <ArrowLeft aria-hidden="true" className="h-4 w-4" />
          <span>Back to Companies Directory</span>
        </Link>

        {/* Hero Card */}
        <div className="overflow-hidden rounded-2xl border border-surface-border bg-white shadow-card">
          <div className="relative flex min-h-[11rem] flex-col justify-end bg-gradient-to-r from-charcoal-dark via-slate-800 to-orange-950 p-6 text-white sm:p-8">
            <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
              <div>
                {company.verified && company.isMsme ? (
                  <div className="mb-2.5 inline-flex items-center gap-1.5 rounded-full border border-emerald-400/30 bg-emerald-500/20 px-3 py-1 text-xs font-semibold text-emerald-200">
                    <ShieldCheck aria-hidden="true" className="h-3.5 w-3.5" />
                    <span>{tDetail('verifiedMsmeEnterprise')}</span>
                  </div>
                ) : company.isMsme ? (
                  <div className="mb-2.5 inline-flex items-center gap-1.5 rounded-full border border-amber-400/30 bg-amber-500/20 px-3 py-1 text-xs font-semibold text-amber-100">
                    <ShieldCheck aria-hidden="true" className="h-3.5 w-3.5" />
                    <span>{tDetail('msmePendingBadge')}</span>
                  </div>
                ) : (
                  <div className="mb-2.5 inline-flex items-center gap-1.5 rounded-full border border-white/25 bg-white/10 px-3 py-1 text-xs font-semibold text-gray-100">
                    <span>{tDetail('registeredEmployer')}</span>
                  </div>
                )}
                <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">
                  {company.name}
                </h1>
                <p className="mt-1 text-sm text-gray-200">{company.sector}</p>
              </div>

              <a
                href="#qr-section"
                className="inline-flex min-h-11 shrink-0 cursor-pointer items-center gap-2 self-start rounded-xl bg-white px-4 text-xs font-bold text-charcoal-dark shadow-md motion-safe:transition-colors hover:bg-gray-soft focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white sm:self-auto"
              >
                <QrCode aria-hidden="true" className="h-4 w-4 text-brand-orange" />
                <span>View Profile QR</span>
              </a>
            </div>
          </div>

          {/* Info Grid */}
          <div className="space-y-6 p-6 sm:p-8">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div className="rounded-xl border border-surface-border bg-surface-muted p-3.5">
                <span className="block text-xs font-medium text-gray-muted">Enterprise Size</span>
                <span className="mt-1 block text-sm font-bold text-charcoal-dark">
                  {company.enterpriseSize} Enterprise
                </span>
              </div>
              <div className="rounded-xl border border-surface-border bg-surface-muted p-3.5">
                <span className="block text-xs font-medium text-gray-muted">Ownership</span>
                <span className="mt-1 block text-sm font-bold text-charcoal-dark">
                  {formatOwnershipLabel(company.ownershipType)}
                </span>
              </div>
              <div className="rounded-xl border border-surface-border bg-surface-muted p-3.5">
                <span className="block text-xs font-medium text-gray-muted">Industrial Hub</span>
                <span className="mt-1 block text-sm font-bold text-charcoal-dark">
                  {formatLocationPair(company.city, company.district) || company.state || 'India'}
                </span>
              </div>
              <div className="rounded-xl border border-surface-border bg-surface-muted p-3.5">
                <span className="block text-xs font-medium text-gray-muted">Udyam Registration</span>
                <span className="mt-1 block truncate font-mono text-sm font-bold text-charcoal-dark">
                  {company.verified && company.isMsme
                    ? (company.udyamNumber || tDetail('verifiedShort'))
                    : company.isMsme
                      ? tDetail('pendingVerification')
                      : tDetail('notProvided')}
                </span>
              </div>
            </div>

            <div className="space-y-2 border-t border-surface-border pt-6">
              <h2 className="text-xs font-bold uppercase tracking-wider text-gray-muted">
                About the Enterprise
              </h2>
              <p className="text-sm leading-relaxed text-gray-text">
                {company.description}
              </p>
            </div>

            <div className="space-y-2">
              <h2 className="text-xs font-bold uppercase tracking-wider text-gray-muted">
                Registered Facility Address
              </h2>
              <p className="flex items-start gap-2 text-sm text-gray-text">
                <MapPin aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-brand-orange" />
                <span>{company.address}, {company.city}, {company.district}, {company.state}</span>
              </p>
            </div>

            {/* EMP-03 Dynamic Company QR Code Section */}
            <div id="qr-section" className="pt-2">
              <ProfileQrShareCard
                title={company.name}
                subtitle={`${company.sector} • ${company.enterpriseSize} Enterprise`}
                path={`/company/${company.slug || company.id}`}
                badgeText="Storefront & Factory Gate Digital QR"
                description="Print or display this official QR code at your industrial facility entrance, reception, or recruitment kiosk. Candidates can scan with any smartphone camera to view verified company credentials and apply directly."
                downloadFileName={`${company.name}-recruitment-qr`}
                isMsme={Boolean(company.isMsme)}
                udyamVerified={Boolean(company.verified && company.isMsme)}
                udyamOrAffiliation={company.udyamNumber}
                locationText={`${company.city}, ${company.district}`}
              />
            </div>
          </div>
        </div>

        {/* Active Job Openings from this Company */}
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 text-xl font-bold text-charcoal-dark">
              <Briefcase aria-hidden="true" className="h-5 w-5 text-brand-orange" />
              <span>Active Job Vacancies ({activeJobs.length})</span>
            </h2>
            <Link
              href="/jobs"
              className="inline-flex min-h-11 items-center rounded-lg px-2 text-sm font-semibold text-brand-orange hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-charcoal"
            >
              View all portal jobs
            </Link>
          </div>

          {activeJobs.length > 0 ? (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {activeJobs.map((job) => {
                const borderClass = getCategoryCardBorderClass(job.category as JobCategory);
                return (
                  <div
                    key={job.id}
                    className={`flex flex-col justify-between rounded-2xl border border-surface-border bg-white p-5 shadow-card motion-safe:transition-all duration-200 hover:border-brand-orange/40 hover:shadow-card-hover ${borderClass}`}
                  >
                    <div>
                      <div className="mb-3 flex items-start justify-between gap-2">
                        <Link
                          href={`/jobs/${job.id}`}
                          className="text-base font-bold text-charcoal-dark motion-safe:transition-colors hover:text-brand-orange focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-charcoal"
                        >
                          {job.title}
                        </Link>
                        <CategoryBadge category={job.category as JobCategory} size="sm" />
                      </div>

                      <div className="mb-3 flex flex-wrap items-center gap-2 text-xs text-gray-text">
                        <span className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1 font-semibold text-emerald-900">
                          <IndianRupee aria-hidden="true" className="h-3.5 w-3.5 text-emerald-700" />
                          ₹{job.salaryMin.toLocaleString('en-IN')} - ₹{job.salaryMax.toLocaleString('en-IN')}/mo
                        </span>
                        <span className="inline-flex items-center rounded-lg border border-surface-border bg-surface-muted px-2.5 py-1 font-medium">
                          {job.employmentType}
                        </span>
                      </div>

                      <p className="mb-4 line-clamp-2 text-sm leading-relaxed text-gray-text">
                        {job.description}
                      </p>
                    </div>

                    <div className="flex items-center justify-between gap-3 border-t border-surface-border pt-3.5 text-xs">
                      <span className="flex items-center gap-1.5 text-gray-muted">
                        <Clock aria-hidden="true" className="h-3.5 w-3.5" />
                        <span>{job.postedDate}</span>
                      </span>
                      <Link href={`/jobs/${job.id}`}>
                        <Button variant="primary" size="sm" className="min-h-11 rounded-xl px-4 font-semibold">
                          View & Apply
                        </Button>
                      </Link>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="rounded-2xl border border-surface-border bg-white p-10 text-center shadow-card">
              <div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-2xl bg-brand-orange-subtle text-brand-orange">
                <Briefcase aria-hidden="true" className="h-5 w-5" />
              </div>
              <p className="text-sm font-medium text-gray-text">
                Currently no active vacancies listed for this company.
              </p>
              <Link
                href="/jobs"
                className="mt-4 inline-flex min-h-11 items-center rounded-xl border border-surface-border bg-white px-4 text-xs font-semibold text-charcoal shadow-xs hover:border-brand-orange/40 hover:text-brand-orange"
              >
                Explore other jobs
              </Link>
            </div>
          )}
        </section>
      </main>

      <Footer />
    </div>
  );
}
