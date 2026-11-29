import React from 'react';
import Link from 'next/link';
import { Navbar } from '../../components/layout/Navbar';
import { Footer } from '../../components/layout/Footer';
import type { CompanyItem } from '../../data/sampleCompanies';
import { Button } from '@indian-job-portal/ui';
import {
  MapPin,
  ShieldCheck,
  ArrowRight,
  Search,
  Briefcase,
  Building2,
  RotateCcw,
} from 'lucide-react';

interface CompanyPageProps {
  readonly searchParams?: Promise<{
    readonly query?: string;
    readonly sector?: string;
  }>;
}

export default async function CompaniesDirectoryPage({ searchParams }: CompanyPageProps) {
  const resolvedSearchParams = searchParams ? await searchParams : undefined;
  const query = resolvedSearchParams?.query?.trim() || '';
  const sector = resolvedSearchParams?.sector?.trim() || '';
  const apiUrl = process.env['API_URL'] || 'http://localhost:3001';

  let companies: CompanyItem[] = [];

interface RawBusinessRecord {
  readonly id: string;
  readonly name?: string;
  readonly companyName?: string;
  readonly sector?: string;
  readonly companySize?: CompanyItem['enterpriseSize'];
  readonly enterpriseSize?: CompanyItem['enterpriseSize'];
  readonly ownershipType?: CompanyItem['ownershipType'];
  readonly address?: string;
  readonly city?: string;
  readonly district?: string;
  readonly state?: string;
  readonly description?: string;
  readonly udyamNumber?: string;
  readonly verified?: boolean;
  readonly activeJobsCount?: number;
}

  try {
    const res = await fetch(`${apiUrl}/profiles/business`, {
      next: { revalidate: 60 },
      signal: AbortSignal.timeout(2500),
    });
    if (res.ok) {
      const data = await res.json();
      if (Array.isArray(data)) {
        companies = (data as readonly RawBusinessRecord[]).map((b) => ({
          id: b.id,
          name: b.name || b.companyName || 'Verified Enterprise',
          sector: b.sector || 'Manufacturing',
          enterpriseSize: b.companySize || b.enterpriseSize || 'Small',
          ownershipType: b.ownershipType || 'Private Limited',
          address: b.address || 'Industrial Area',
          city: b.city || 'India',
          district: b.district || 'National',
          state: b.state || 'India',
          description: b.description || 'Registered MSME employer.',
          udyamNumber: b.udyamNumber || '',
          verified: Boolean(b.verified),
          activeJobsCount: b.activeJobsCount || 0,
        }));
      }
    }
  } catch {
    companies = [];
  }

  const filteredCompanies = companies.filter((c) => {
    if (query) {
      const q = query.toLowerCase();
      const matchName = c.name.toLowerCase().includes(q);
      const matchSector = c.sector.toLowerCase().includes(q);
      const matchCity = c.city.toLowerCase().includes(q);
      if (!matchName && !matchSector && !matchCity) return false;
    }
    if (sector && sector !== 'all') {
      if (!c.sector.toLowerCase().includes(sector.toLowerCase())) return false;
    }
    return true;
  });

  return (
    <div className="flex min-h-screen flex-col bg-surface-muted font-sans text-charcoal">
      <Navbar />

      <section className="border-b border-surface-border bg-gradient-to-b from-brand-orange-subtle/50 via-white to-white">
        <div className="mx-auto w-full max-w-6xl space-y-6 px-4 py-8 sm:px-6 sm:py-10">
          <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            <div className="max-w-2xl">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-brand-orange/20 bg-brand-orange-subtle px-3 py-1 text-xs font-semibold text-brand-orange">
                <Building2 aria-hidden="true" className="h-3.5 w-3.5" />
                National MSME Business Directory
              </span>
              <h1 className="mt-3 text-3xl font-bold leading-tight tracking-tight text-charcoal-dark sm:text-4xl">
                Verified MSMEs &amp; Industrial Employers
              </h1>
              <p className="mt-2 text-base leading-relaxed text-gray-text">
                Explore verified manufacturing plants, tech enterprises, and logistics providers hiring across major Indian industrial clusters and technology parks.
              </p>
            </div>
            <span className="inline-flex w-fit items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3.5 py-1.5 text-xs font-semibold text-emerald-800">
              <ShieldCheck aria-hidden="true" className="h-4 w-4 text-emerald-600" />
              <span>100% Udyam Verified Network</span>
            </span>
          </header>

          {/* Search Bar */}
          <form
            action="/company"
            method="GET"
            role="search"
            aria-label="Search verified MSME companies"
            className="rounded-2xl border border-surface-border bg-white p-4 shadow-card sm:p-5"
          >
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end">
              <div>
                <label htmlFor="company-query" className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-gray-text">
                  Company name, sector, or city
                </label>
                <div className="relative">
                  <Search
                    aria-hidden="true"
                    className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-muted"
                  />
                  <input
                    id="company-query"
                    type="search"
                    name="query"
                    defaultValue={query}
                    enterKeyHint="search"
                    placeholder="Search by company name, sector, or city (e.g. Pune, Aarya, IT)..."
                    className="min-h-12 w-full rounded-xl border border-surface-border bg-white pl-10 pr-3.5 text-base text-charcoal placeholder:text-gray-muted focus-visible:border-brand-orange focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-charcoal"
                  />
                </div>
              </div>

              <div className="flex items-center gap-2">
                <Button type="submit" variant="primary" size="md" className="min-h-12 flex-1 rounded-xl px-6 font-semibold sm:flex-initial">
                  <Search aria-hidden="true" className="h-4 w-4" />
                  <span>Search Directory</span>
                </Button>
                {(query || sector) && (
                  <Link
                    href="/company"
                    className="inline-flex min-h-12 min-w-12 items-center justify-center rounded-xl border border-surface-border bg-white text-gray-text shadow-xs motion-safe:transition-colors hover:border-brand-orange/40 hover:text-brand-orange focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-charcoal"
                    title="Reset filters"
                    aria-label="Reset filters"
                  >
                    <RotateCcw aria-hidden="true" className="h-4 w-4" />
                  </Link>
                )}
              </div>
            </div>
          </form>
        </div>
      </section>

      <main className="mx-auto w-full max-w-6xl flex-1 space-y-6 px-4 py-7 sm:px-6 sm:py-8">
        {/* Directory Counter */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-sm text-gray-text">
          <span role="status" aria-live="polite">
            Showing <strong className="text-charcoal-dark">{filteredCompanies.length}</strong> verified MSMEs
          </span>
        </div>

        {/* Company Cards Grid */}
        {filteredCompanies.length > 0 ? (
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
            {filteredCompanies.map((comp) => (
              <div
                key={comp.id}
                className="group flex flex-col justify-between rounded-2xl border border-surface-border bg-white p-6 shadow-card motion-safe:transition-all duration-200 hover:border-brand-orange/40 hover:shadow-card-hover"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <Link
                        href={`/company/${comp.id}`}
                        className="block break-words text-lg font-bold text-charcoal-dark motion-safe:transition-colors group-hover:text-brand-orange focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-charcoal"
                      >
                        {comp.name}
                      </Link>
                      <p className="mt-0.5 text-xs font-medium text-gray-muted">{comp.sector}</p>
                    </div>
                    {comp.verified && (
                      <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-800">
                        <ShieldCheck aria-hidden="true" className="h-3.5 w-3.5 text-emerald-600" />
                        <span>Verified MSME</span>
                      </span>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 text-xs text-gray-text">
                    <span className="inline-flex items-center gap-1 rounded-lg border border-surface-border bg-surface-muted px-2.5 py-1 font-medium">
                      <MapPin aria-hidden="true" className="h-3.5 w-3.5 text-brand-orange" />
                      {comp.city}, {comp.district}
                    </span>
                    <span className="inline-flex items-center rounded-lg border border-surface-border bg-surface-muted px-2.5 py-1 font-medium">
                      {comp.enterpriseSize} Enterprise
                    </span>
                    <span className="inline-flex items-center rounded-lg border border-surface-border bg-surface-muted px-2.5 py-1">
                      {comp.ownershipType}
                    </span>
                  </div>

                  <p className="line-clamp-2 text-sm leading-relaxed text-gray-text">
                    {comp.description}
                  </p>

                  {comp.udyamNumber && (
                    <div className="font-mono text-xs text-gray-muted">
                      Udyam: {comp.udyamNumber}
                    </div>
                  )}
                </div>

                <div className="mt-5 flex items-center justify-between gap-3 border-t border-surface-border pt-4">
                  <div className="flex items-center gap-1.5 text-xs font-medium text-gray-text">
                    <Briefcase aria-hidden="true" className="h-4 w-4 text-gray-muted" />
                    <span>
                      <strong className="font-mono text-charcoal-dark">{comp.activeJobsCount}</strong> Active Openings
                    </span>
                  </div>
                  <Link
                    href={`/company/${comp.id}`}
                    className="inline-flex min-h-11 items-center gap-1.5 rounded-xl px-3 text-xs font-semibold text-brand-orange motion-safe:transition-colors hover:bg-brand-orange-subtle hover:text-brand-orange-hover focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-charcoal"
                  >
                    <span>View Profile & QR</span>
                    <ArrowRight aria-hidden="true" className="h-3.5 w-3.5" />
                  </Link>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="rounded-2xl border border-surface-border bg-white p-10 text-center shadow-card">
            <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-brand-orange-subtle text-brand-orange">
              <Building2 aria-hidden="true" className="h-6 w-6" />
            </div>
            <h2 className="text-lg font-bold text-charcoal-dark">No matching companies found</h2>
            <p className="mx-auto mt-1.5 max-w-md text-sm text-gray-text">
              Try searching with a different company name, sector, or city, or reset your filters to browse all verified MSMEs.
            </p>
            {(query || sector) && (
              <div className="mt-5 flex justify-center">
                <Link
                  href="/company"
                  className="inline-flex min-h-12 items-center gap-2 rounded-xl border border-surface-border bg-white px-5 text-sm font-semibold text-charcoal shadow-xs hover:border-brand-orange/40 hover:text-brand-orange focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-charcoal"
                >
                  <RotateCcw aria-hidden="true" className="h-4 w-4" />
                  <span>Reset Filters</span>
                </Link>
              </div>
            )}
          </div>
        )}
      </main>

      <Footer />
    </div>
  );
}
