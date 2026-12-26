import React from 'react';
import Link from 'next/link';
import { getLocale, getTranslations } from 'next-intl/server';
import { Navbar } from '../../components/layout/Navbar';
import { Footer } from '../../components/layout/Footer';
import {
  SAMPLE_INSTITUTIONS,
  InstitutionProfileData,
} from '../../data/sampleWorkspaces';
import { safeJsonLd } from '../../lib/safe-json-ld';
import {
  Search,
  MapPin,
  GraduationCap,
  CheckCircle2,
  ArrowRight,
  RotateCcw,
  Award,
  Users,
  FileSpreadsheet,
} from 'lucide-react';

interface InstitutionsPageProps {
  readonly searchParams?: Promise<{
    readonly query?: string;
    readonly type?: string;
  }>;
}

export const metadata = {
  title: 'Affiliated Technical Institutions & ITIs Directory — JobsClick',
  description:
    'Directory of Government ITIs, State Polytechnics, and Vocational Training Centers partnered with JobsClick for industrial campus placements.',
};

const INSTITUTION_TYPES: readonly {
  readonly key: string;
  readonly label: string;
}[] = [
  { key: '', label: 'All Institutions' },
  { key: 'iti', label: 'Industrial Training Institutes (ITI)' },
  { key: 'polytechnic', label: 'Polytechnic Institutes' },
  { key: 'vocational_training', label: 'Vocational & Skill Centers' },
] as const;

const INSTITUTION_TYPE_META: Record<
  string,
  { readonly badgeClass: string; readonly label: string }
> = {
  iti: {
    badgeClass: 'bg-blue-50 text-blue-700 border-blue-200',
    label: 'Government ITI',
  },
  polytechnic: {
    badgeClass: 'bg-purple-50 text-purple-700 border-purple-200',
    label: 'State Polytechnic',
  },
  vocational_training: {
    badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
    label: 'Vocational Center',
  },
} as const;

const DEFAULT_TYPE_META = {
  badgeClass: 'bg-gray-soft text-charcoal border-surface-border',
  label: 'Technical Institute',
} as const;

const focusRing =
  'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-charcoal';

export default async function InstitutionsDirectoryPage({
  searchParams,
}: InstitutionsPageProps) {
  const registration = await getTranslations('InstitutionRegistration');
  const staff = await getTranslations('InstitutionStaff');
  const localePrefix = await getLocale() === 'hi' ? '/hi' : '';
  const resolvedSearchParams = searchParams ? await searchParams : undefined;
  const query = resolvedSearchParams?.query?.trim() || '';
  const typeFilter = resolvedSearchParams?.type?.trim() || '';
  const apiUrl = process.env['API_URL'] || 'http://localhost:3001';

  let institutions: InstitutionProfileData[] = [...SAMPLE_INSTITUTIONS];

  try {
    const res = await fetch(`${apiUrl}/profiles/institution`, {
      next: { revalidate: 60 },
    });
    if (res.ok) {
      const data = await res.json();
      if (Array.isArray(data) && data.length > 0) {
        institutions = data as InstitutionProfileData[];
      }
    }
  } catch {
    // Graceful fallback to SAMPLE_INSTITUTIONS
  }

  const filteredInstitutions = institutions.filter((inst) => {
    if (typeFilter && inst.institutionType !== typeFilter) {
      return false;
    }
    if (query) {
      const q = query.toLowerCase();
      const matchName = inst.institutionName.toLowerCase().includes(q);
      const matchCity = inst.city.toLowerCase().includes(q);
      const matchDistrict = inst.district.toLowerCase().includes(q);
      const matchState = inst.state.toLowerCase().includes(q);
      const matchAffiliation = inst.affiliation.toLowerCase().includes(q);
      const matchTrades = inst.tradesOffered.some((t) =>
        t.toLowerCase().includes(q),
      );
      return (
        matchName ||
        matchCity ||
        matchDistrict ||
        matchState ||
        matchAffiliation ||
        matchTrades
      );
    }
    return true;
  });

  const totalCapacity = institutions.reduce(
    (sum, inst) => sum + (inst.annualCapacity || 0),
    0,
  );

  const siteUrl = process.env['NEXT_PUBLIC_APP_URL'] || '';
  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'ItemList',
    name: 'National Directory of Affiliated Technical Institutions and ITIs',
    description:
      'Verified vocational colleges, Government ITIs, and Polytechnics affiliated with JobsClick for industrial placements.',
    numberOfItems: filteredInstitutions.length,
    itemListElement: filteredInstitutions.map((inst, index) => ({
      '@type': 'ListItem',
      position: index + 1,
      item: {
        '@type': 'EducationalOrganization',
        name: inst.institutionName,
        identifier: inst.affiliationCode,
        address: {
          '@type': 'PostalAddress',
          streetAddress: inst.address,
          addressLocality: inst.city,
          addressRegion: inst.district,
          addressCountry: 'IN',
        },
        url: `${siteUrl}/institution/${inst.id}`,
      },
    })),
  };

  return (
    <div className="flex min-h-screen flex-col bg-gray-soft font-sans text-charcoal">
      <Navbar />

      {/* Structured SEO Schema */}
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: safeJsonLd(jsonLd) }}
      />

      {/* Hero Header */}
      <section className="border-b border-surface-border bg-gradient-to-b from-brand-orange-subtle/50 via-white to-white">
        <div className="mx-auto w-full max-w-6xl space-y-6 px-4 py-8 sm:px-6 sm:py-10">
          <header className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
            <div className="max-w-2xl space-y-2">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-brand-orange/20 bg-brand-orange-subtle px-3 py-1 text-xs font-semibold text-brand-orange">
                <GraduationCap aria-hidden="true" className="h-3.5 w-3.5" />
                <span>Placement Directorate &amp; College Network</span>
              </span>
              <h1 className="text-3xl font-bold leading-tight tracking-tight text-charcoal-dark sm:text-4xl">
                Affiliated Technical Institutions &amp; ITIs
              </h1>
              <p className="text-base leading-relaxed text-gray-text">
                Connecting Government ITIs, State Polytechnics, and Vocational Training Centers directly with verified Indian MSME employers.
              </p>
            </div>

            <div className="flex shrink-0 flex-wrap items-center gap-3">
              <Link
                href={`${localePrefix}/institutions/register`}
                className={
                  'inline-flex min-h-12 items-center gap-2 rounded-xl border border-surface-border bg-white px-4 py-2.5 text-sm font-semibold text-charcoal shadow-xs transition-colors duration-150 hover:border-brand-orange/40 hover:text-brand-orange ' +
                  focusRing
                }
              >
                <span>{registration('title')}</span>
              </Link>
              <Link
                href={`${localePrefix}/workspace`}
                className={
                  'inline-flex min-h-12 items-center gap-2 rounded-xl bg-brand-orange px-5 py-2.5 text-sm font-semibold text-white shadow-xs transition-colors duration-150 hover:bg-brand-orange-hover ' +
                  focusRing
                }
              >
                <Users aria-hidden="true" className="h-4 w-4" />
                <span>Placement Officer Login</span>
              </Link>
              <Link href={`${localePrefix}/institutions/memberships`} className="inline-flex min-h-12 items-center px-4 text-sm underline">{staff('memberships')}</Link>
            </div>
          </header>

          {/* Key Metrics Banner */}
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            <div className="rounded-2xl border border-surface-border bg-white p-4 shadow-card">
              <div className="text-2xl font-bold text-charcoal-dark">{institutions.length}+</div>
              <div className="text-xs font-medium text-gray-muted">Affiliated Campuses</div>
            </div>
            <div className="rounded-2xl border border-surface-border bg-white p-4 shadow-card">
              <div className="text-2xl font-bold text-brand-orange">
                {totalCapacity.toLocaleString('en-IN')}+
              </div>
              <div className="text-xs font-medium text-gray-muted">Annual Technical Seats</div>
            </div>
            <div className="rounded-2xl border border-surface-border bg-white p-4 shadow-card">
              <div className="text-2xl font-bold text-emerald-700">100%</div>
              <div className="text-xs font-medium text-gray-muted">DGT / State Accredited</div>
            </div>
            <div className="rounded-2xl border border-surface-border bg-white p-4 shadow-card">
              <div className="text-2xl font-bold text-blue-700">Direct</div>
              <div className="text-xs font-medium text-gray-muted">MSME Campus Linkages</div>
            </div>
          </div>

          {/* Search & Filter Controls */}
          <form
            action="/institutions"
            method="GET"
            role="search"
            aria-label="Search affiliated institutions and ITIs"
            className="space-y-4 rounded-2xl border border-surface-border bg-white p-4 shadow-card sm:p-5"
          >
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-[minmax(0,1fr)_minmax(0,16rem)_auto] sm:items-end">
              <div>
                <label htmlFor="inst-query" className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-gray-text">
                  Institute name, trade, or city
                </label>
                <div className="relative">
                  <Search
                    aria-hidden="true"
                    className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-gray-muted"
                  />
                  <input
                    id="inst-query"
                    type="search"
                    name="query"
                    defaultValue={query}
                    enterKeyHint="search"
                    placeholder="Search by institute, trade (CNC, Fitter), or city..."
                    className={
                      'min-h-12 w-full rounded-xl border border-surface-border bg-white py-2.5 pr-4 pl-10 text-base text-charcoal-dark transition-colors duration-150 focus:border-brand-orange ' +
                      focusRing
                    }
                  />
                </div>
              </div>

              <div>
                <label htmlFor="inst-type" className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-gray-text">
                  Institution Type
                </label>
                <select
                  id="inst-type"
                  name="type"
                  defaultValue={typeFilter}
                  className={
                    'min-h-12 w-full rounded-xl border border-surface-border bg-white px-3 py-2.5 text-sm text-charcoal transition-colors duration-150 focus:border-brand-orange ' +
                    focusRing
                  }
                >
                  {INSTITUTION_TYPES.map((t) => (
                    <option key={t.key} value={t.key}>
                      {t.label}
                    </option>
                  ))}
                </select>
              </div>

              <button
                type="submit"
                className={
                  'min-h-12 shrink-0 cursor-pointer rounded-xl bg-brand-orange px-6 py-2.5 text-sm font-semibold text-white shadow-xs transition-colors duration-150 hover:bg-brand-orange-hover ' +
                  focusRing
                }
              >
                Filter
              </button>
            </div>

            {/* Quick Type Filter Pills */}
            <div className="flex flex-wrap items-center gap-2 border-t border-surface-border pt-3">
              <span className="mr-1 text-xs font-semibold text-gray-muted">Quick Select:</span>
              {INSTITUTION_TYPES.map((t) => {
                const isActive = typeFilter === t.key;
                return (
                  <Link
                    key={t.key}
                    href={`/institutions?type=${t.key}${query ? `&query=${encodeURIComponent(query)}` : ''}`}
                    className={`inline-flex min-h-11 items-center rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors duration-150 ${focusRing} ${
                      isActive
                        ? 'bg-brand-orange text-white'
                        : 'bg-gray-soft text-charcoal hover:bg-gray-light'
                    }`}
                  >
                    {t.label}
                  </Link>
                );
              })}
              {(query || typeFilter) && (
                <Link
                  href="/institutions"
                  className={
                    'ml-auto inline-flex min-h-11 items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-medium text-error hover:bg-red-50 ' +
                    focusRing
                  }
                >
                  <RotateCcw aria-hidden="true" className="h-3 w-3" />
                  <span>Reset Filters</span>
                </Link>
              )}
            </div>
          </form>
        </div>
      </section>

      {/* Main List Section */}
      <main className="mx-auto w-full max-w-6xl flex-1 space-y-6 px-4 py-8 sm:px-6">
        <div className="flex items-center justify-between">
          <p role="status" aria-live="polite" className="text-sm font-medium text-gray-text">
            Showing <strong className="text-charcoal-dark">{filteredInstitutions.length}</strong>{' '}
            affiliated {filteredInstitutions.length === 1 ? 'institution' : 'institutions'}
            {query && (
              <span>
                {' '}
                matching &quot;<span className="text-brand-orange">{query}</span>&quot;
              </span>
            )}
          </p>
        </div>

        {filteredInstitutions.length === 0 ? (
          <div className="space-y-4 rounded-2xl border border-dashed border-gray-300 bg-white p-12 text-center">
            <GraduationCap aria-hidden="true" className="mx-auto h-12 w-12 text-gray-muted" />
            <h3 className="text-lg font-bold text-charcoal-dark">
              No institutions match your search
            </h3>
            <p className="mx-auto max-w-md text-sm text-gray-text">
              We couldn&apos;t find any colleges matching your criteria. Try adjusting the search keywords or resetting filters.
            </p>
            <Link
              href="/institutions"
              className={
                'inline-flex min-h-11 items-center gap-2 rounded-xl bg-brand-orange px-4 py-2 text-xs font-semibold text-white transition-colors duration-150 hover:bg-brand-orange-hover ' +
                focusRing
              }
            >
              <RotateCcw aria-hidden="true" className="h-3.5 w-3.5" />
              <span>Show All Institutions</span>
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
            {filteredInstitutions.map((inst) => {
              const typeMeta = INSTITUTION_TYPE_META[inst.institutionType] ?? DEFAULT_TYPE_META;
              return (
                <div
                  key={inst.id}
                  className="group flex flex-col justify-between overflow-hidden rounded-2xl border border-surface-border bg-white shadow-card transition-all duration-150 hover:border-brand-orange/40 hover:shadow-card-hover"
                >
                  <div className="space-y-4 p-6">
                    {/* Card Header & Badges */}
                    <div className="flex items-start justify-between gap-3">
                      <span
                        className={`inline-block rounded-lg border px-2.5 py-0.5 text-xs font-semibold ${typeMeta.badgeClass}`}
                      >
                        {typeMeta.label}
                      </span>

                      {inst.isVerified && (
                        <span className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-800">
                          <CheckCircle2 aria-hidden="true" className="h-3 w-3 text-emerald-600" />
                          <span>Verified</span>
                        </span>
                      )}
                    </div>

                    {/* Institution Title */}
                    <div>
                      <h3 className="text-lg font-bold leading-snug text-charcoal-dark transition-colors duration-150 group-hover:text-brand-orange">
                        <Link href={`/institution/${inst.id}`} className={focusRing}>
                          {inst.institutionName}
                        </Link>
                      </h3>
                      <div className="mt-1 font-mono text-xs text-gray-muted">
                        Code: {inst.affiliationCode} • Est. {inst.establishmentYear}
                      </div>
                    </div>

                    {/* Affiliation Details */}
                    <div className="flex items-center gap-1.5 text-xs text-gray-text">
                      <Award aria-hidden="true" className="h-3.5 w-3.5 shrink-0 text-brand-orange" />
                      <span className="truncate">{inst.affiliation}</span>
                    </div>

                    {/* Location & Capacity */}
                    <div className="grid grid-cols-2 gap-2 border-t border-surface-border pt-3 text-xs text-gray-text">
                      <div className="flex items-center gap-1.5 truncate">
                        <MapPin aria-hidden="true" className="h-3.5 w-3.5 shrink-0 text-gray-muted" />
                        <span className="truncate">
                          {inst.city}, {inst.state}
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5 truncate">
                        <GraduationCap
                          aria-hidden="true"
                          className="h-3.5 w-3.5 shrink-0 text-gray-muted"
                        />
                        <span>{inst.annualCapacity} seats/yr</span>
                      </div>
                    </div>

                    {/* Trades Offered Chips */}
                    <div className="space-y-1.5 border-t border-surface-border pt-3">
                      <div className="text-[11px] font-semibold uppercase tracking-wider text-gray-muted">
                        Trades &amp; Specializations
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {inst.tradesOffered.slice(0, 3).map((trade) => (
                          <span
                            key={trade}
                            className="max-w-[200px] truncate rounded-md border border-surface-border bg-surface-muted px-2 py-0.5 text-xs text-charcoal"
                          >
                            {trade}
                          </span>
                        ))}
                        {inst.tradesOffered.length > 3 && (
                          <span className="rounded-md bg-gray-soft px-1.5 py-0.5 text-xs font-medium text-gray-muted">
                            +{inst.tradesOffered.length - 3} more
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Card Action Footer */}
                  <div className="flex items-center justify-between border-t border-surface-border bg-surface-muted px-6 py-3">
                    <div className="text-xs text-gray-muted">
                      TPO: <span className="font-medium text-charcoal">{inst.contactPerson}</span>
                    </div>
                    <Link
                      href={`/institution/${inst.id}`}
                      className={
                        'inline-flex min-h-9 items-center gap-1 text-xs font-bold text-brand-orange transition-colors duration-150 hover:text-brand-orange-hover ' +
                        focusRing
                      }
                    >
                      <span>View Profile</span>
                      <ArrowRight aria-hidden="true" className="h-3 w-3" />
                    </Link>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Institutional Onboarding & Registration Steps */}
        <section
          id="institutional-onboarding"
          aria-labelledby="inst-onboarding-heading"
          className="mt-12 rounded-2xl border border-surface-border bg-white p-6 shadow-card sm:p-8"
        >
          <div className="max-w-2xl space-y-2">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-brand-orange/20 bg-brand-orange-subtle px-3 py-1 text-xs font-semibold text-brand-orange">
              <GraduationCap aria-hidden="true" className="h-3.5 w-3.5" />
              <span>Institutional Onboarding &amp; Registration</span>
            </span>
            <h2 id="inst-onboarding-heading" className="text-2xl font-bold text-charcoal-dark">
              How ITIs, Polytechnics &amp; Colleges Register
            </h2>
            <p className="text-sm leading-relaxed text-gray-text">
              {registration('signupDescription')}
            </p>
          </div>

          <ol className="mt-6 grid gap-4 md:grid-cols-3">
            <li className="rounded-xl border border-surface-border bg-surface-muted p-5">
              <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-brand-orange text-xs font-bold text-white">
                01
              </span>
              <h3 className="mt-3 text-base font-bold text-charcoal-dark">
                {registration('signupHeading')}
              </h3>
              <p className="mt-1.5 text-sm leading-relaxed text-gray-text">
                {registration('evidenceNotice')}
              </p>
            </li>
            <li className="rounded-xl border border-surface-border bg-surface-muted p-5">
              <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-brand-orange text-xs font-bold text-white">
                02
              </span>
              <h3 className="mt-3 text-base font-bold text-charcoal-dark">
                Campus Profile &amp; QR Setup
              </h3>
              <p className="mt-1.5 text-sm leading-relaxed text-gray-text">
                Sign in to your TPO Workspace to publish your trades offered, placement metrics, campus page, and downloadable Campus QR code for notice boards.
              </p>
            </li>
            <li className="rounded-xl border border-surface-border bg-surface-muted p-5">
              <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-brand-orange text-xs font-bold text-white">
                03
              </span>
              <h3 className="mt-3 text-base font-bold text-charcoal-dark">
                Bulk CSV Student Onboarding
              </h3>
              <p className="mt-1.5 text-sm leading-relaxed text-gray-text">
                Upload graduating batches via CSV into invited status (zero unsolicited SMS at import), preview invite costs, and connect students directly with verified MSMEs.
              </p>
            </li>
          </ol>
        </section>

        {/* TPO / Placement Cell Action Callout */}
        <div className="mt-12 flex flex-col items-center justify-between gap-6 rounded-2xl bg-gradient-to-r from-blue-900 to-indigo-900 p-8 text-white shadow-card md:flex-row">
          <div className="space-y-2 text-center md:text-left">
            <div className="inline-flex items-center gap-1.5 rounded-full border border-blue-700 bg-blue-800 px-3 py-1 text-xs font-semibold text-blue-200">
              <FileSpreadsheet aria-hidden="true" className="h-3.5 w-3.5" />
              <span>Bulk Student Onboarding (BULK-01)</span>
            </div>
            <h2 className="text-xl font-bold sm:text-2xl">
              Are you a Training &amp; Placement Officer (TPO)?
            </h2>
            <p className="max-w-xl text-xs leading-relaxed text-blue-100 sm:text-sm">
              Upload your graduating batch via CSV in minutes. Student profiles are safely registered in invited status without unsolicited SMS spam. Review SMS cost previews and connect your students directly to hiring MSMEs.
            </p>
          </div>

          <div className="flex shrink-0 flex-wrap items-center justify-center gap-3">
            <Link
              href="/workspace"
              className={
                'inline-flex min-h-11 items-center rounded-xl bg-brand-orange px-5 py-2.5 text-xs font-bold text-white shadow-sm transition-colors duration-150 hover:bg-brand-orange-hover sm:text-sm ' +
                focusRing
              }
            >
              Access TPO Dashboard
            </Link>
            <Link
              href="/how-it-works#institutions"
              className={
                'inline-flex min-h-11 items-center rounded-xl border border-white/25 bg-white/10 px-5 py-2.5 text-xs font-semibold text-white transition-colors duration-150 hover:bg-white/20 sm:text-sm ' +
                focusRing
              }
            >
              Learn Onboarding Steps
            </Link>
          </div>
        </div>
      </main>

      <Footer />
    </div>
  );
}
