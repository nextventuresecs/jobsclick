import React from 'react';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Navbar } from '../../../components/layout/Navbar';
import { Footer } from '../../../components/layout/Footer';
import type { InstitutionProfileData } from '../../../data/sampleWorkspaces';
import { ProfileQrShareCard } from '../../../components/common/ProfileQrShareCard';
import { PublicInstitutionTabs } from '../../../components/workspaces/institution/PublicInstitutionTabs';
import { safeJsonLd } from '../../../lib/safe-json-ld';
import { publicPageMetadata } from '../../../lib/public-page-metadata';
import { safeHttpUrl } from '../../../lib/safe-url';
import type { InstitutionCmsInput } from '@indian-job-portal/validation';
import { isUuid } from '@indian-job-portal/validation';
import {
  ArrowLeft,
  Award,
  MapPin,
  CheckCircle2,
  Briefcase,
  Mail,
  Phone,
  Globe,
  QrCode,
} from 'lucide-react';

interface InstitutionPageProps {
  readonly params: Promise<{
    readonly id: string;
  }>;
}

const emptyCmsData: InstitutionCmsInput = {
  courses: [],
  subjects: [],
  feeStructure: [],
  departments: [],
  faculty: [],
  welcomeText: '',
};

async function loadInstitution(institutionSlug: string) {
  // ID-02: Old UUID URLs return 404, not a redirect, to avoid confirming internal IDs.
  if (isUuid(institutionSlug)) {
    notFound();
  }
  const apiUrl = process.env['API_URL'] || 'http://localhost:3001';

  const profileRes = await fetch(`${apiUrl}/profiles/institution/${encodeURIComponent(institutionSlug)}`, {
    next: { revalidate: 60 },
  });

  if (profileRes.status === 404) {
    notFound();
  }

  if (!profileRes.ok) {
    throw new Error(`Failed to load institution profile (${profileRes.status} ${profileRes.statusText})`);
  }

  const data = await profileRes.json();
  if (!data || !data.institutionName) {
    notFound();
  }

  const institution: InstitutionProfileData = {
    id: data.slug || institutionSlug,
    slug: data.slug || institutionSlug,
    institutionName: data.institutionName,
    institutionType: (data.institutionType as InstitutionProfileData['institutionType']) || 'iti',
    affiliation: data.affiliation || '',
    affiliationCode: data.affiliationCode || '',
    city: data.city || '',
    district: data.district || '',
    state: data.state || '',
    address: data.address || '',
    pincode: data.pincode || '',
    establishmentYear: Number(data.establishmentYear) || 1990,
    principalName: data.principalName || '',
    tradesOffered: Array.isArray(data.tradesOffered) ? data.tradesOffered : [],
    annualCapacity: data.annualCapacity || 0,
    contactPerson: data.contactPerson || '',
    contactDesignation: data.contactDesignation || '',
    contactEmail: data.contactEmail || '',
    contactPhone: data.contactPhone || '',
    website: data.website || '',
    about: data.about || '',
    isVerified: Boolean(data.verified || data.isVerified),
    isOnboardingComplete: true,
  };
  return institution;
}

export async function generateMetadata({ params }: InstitutionPageProps) {
  const { id } = await params;
  const institution = await loadInstitution(id);
  return publicPageMetadata(
    '/institution/' + encodeURIComponent(institution.slug || id),
    institution.institutionName,
    institution.about || undefined,
  );
}

export default async function PublicInstitutionPage({ params }: InstitutionPageProps) {
  const { id: institutionSlug } = await params;
  // Reject internal identifiers before requesting any public endpoint.
  if (isUuid(institutionSlug)) notFound();
  const apiUrl = process.env['API_URL'] || 'http://localhost:3001';
  const [institution, cmsRes] = await Promise.all([
    loadInstitution(institutionSlug),
    fetch(`${apiUrl}/profiles/institution/${encodeURIComponent(institutionSlug)}/cms`, {
      next: { revalidate: 60 },
    }),
  ]);
  let cmsData: InstitutionCmsInput = emptyCmsData;
  if (cmsRes.ok) {
    const cmsJson = await cmsRes.json();
    if (cmsJson && typeof cmsJson === 'object') {
      cmsData = cmsJson;
    }
  }

  // Schema.org JSON-LD for Google indexing (ID-02)
  const baseUrl = process.env['WEB_URL'] || 'http://localhost:3000';
  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'EducationalOrganization',
    name: institution.institutionName,
    url: `${baseUrl}/institution/${encodeURIComponent(institution.slug || institution.id)}`,
    identifier: institution.affiliationCode,
    foundingDate: institution.establishmentYear?.toString(),
    address: {
      '@type': 'PostalAddress',
      streetAddress: institution.address,
      addressLocality: institution.city,
      addressRegion: institution.district,
      postalCode: institution.pincode,
      addressCountry: 'IN',
    },
    sameAs: institution.website || undefined,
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
          href="/"
          className="inline-flex min-h-11 items-center gap-2 rounded-lg px-2 text-sm font-semibold text-gray-text motion-safe:transition-colors hover:text-brand-orange focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-charcoal"
        >
          <ArrowLeft aria-hidden="true" className="h-4 w-4" />
          <span>Back to National Portal Home</span>
        </Link>

        {/* Hero Card */}
        <div className="overflow-hidden rounded-2xl border border-surface-border bg-white shadow-card">
          <div className="relative flex min-h-[12rem] flex-col justify-end bg-gradient-to-r from-charcoal-dark via-indigo-950 to-orange-950 p-6 text-white sm:p-8">
            <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
              <div className="space-y-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-blue-400/30 bg-blue-500/20 px-3 py-1 text-xs font-semibold text-blue-200">
                    <Award aria-hidden="true" className="h-3.5 w-3.5" />
                    <span>State Accredited Technical Institute</span>
                  </span>
                  {institution.isVerified && (
                    <span className="inline-flex items-center gap-1 rounded-full border border-emerald-400/30 bg-emerald-500/20 px-3 py-1 text-xs font-semibold text-emerald-200">
                      <CheckCircle2 aria-hidden="true" className="h-3.5 w-3.5 text-emerald-300" />
                      <span>Verified Onboarding</span>
                    </span>
                  )}
                </div>
                <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">
                  {institution.institutionName}
                </h1>
                <p className="flex flex-wrap items-center gap-2 text-xs text-gray-200 sm:text-sm">
                  <span>{institution.affiliation}</span>
                  <span aria-hidden="true">•</span>
                  <span className="font-mono text-orange-300">{institution.affiliationCode}</span>
                  <span aria-hidden="true">•</span>
                  <span>Est. {institution.establishmentYear}</span>
                </p>
              </div>

              <a
                href="#qr-section"
                className="inline-flex min-h-11 shrink-0 cursor-pointer items-center gap-2 self-start rounded-xl bg-white px-4 text-xs font-bold text-charcoal-dark shadow-md motion-safe:transition-colors hover:bg-gray-soft focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white sm:self-auto"
              >
                <QrCode aria-hidden="true" className="h-4 w-4 text-brand-orange" />
                <span>View Campus QR</span>
              </a>
            </div>
          </div>

          {/* Quick Metrics Bar */}
          <div className="space-y-8 p-6 sm:p-8">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div className="rounded-xl border border-surface-border bg-surface-muted p-3.5">
                <span className="block text-xs font-medium text-gray-muted">Institution Type</span>
                <span className="mt-1 block text-sm font-bold uppercase text-charcoal-dark">
                  {institution.institutionType}
                </span>
              </div>
              <div className="rounded-xl border border-surface-border bg-surface-muted p-3.5">
                <span className="block text-xs font-medium text-gray-muted">Affiliation Code</span>
                <span className="mt-1 block truncate font-mono text-sm font-bold text-charcoal-dark">
                  {institution.affiliationCode}
                </span>
              </div>
              <div className="rounded-xl border border-surface-border bg-surface-muted p-3.5">
                <span className="block text-xs font-medium text-gray-muted">Annual Intake</span>
                <span className="mt-1 block text-sm font-bold text-charcoal-dark">
                  {institution.annualCapacity} Students/Yr
                </span>
              </div>
              <div className="rounded-xl border border-surface-border bg-surface-muted p-3.5">
                <span className="block text-xs font-medium text-gray-muted">Campus District</span>
                <span className="mt-1 block text-sm font-bold text-charcoal-dark">
                  {institution.city}, {institution.state}
                </span>
              </div>
            </div>

            {/* MANDATED STANDARD TABS: Courses, Subjects, Fee Structure, Inquiry Form, Departments, Faculty (INT-02, INT-03) */}
            <div className="pt-1">
              <PublicInstitutionTabs institution={institution} cmsData={cmsData} />
            </div>

            {/* Campus & Placement Cell Contact */}
            <div className="grid grid-cols-1 gap-5 border-t border-surface-border pt-6 sm:grid-cols-2">
              <div className="space-y-3 rounded-2xl border border-surface-border bg-surface-muted p-5 text-sm">
                <h2 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-charcoal-dark">
                  <MapPin aria-hidden="true" className="h-4 w-4 text-brand-orange" />
                  <span>Campus Physical Address</span>
                </h2>
                <p className="leading-relaxed text-gray-text">
                  {institution.address}, {institution.city}, {institution.district},{' '}
                  {institution.state} - {institution.pincode}
                </p>
                {safeHttpUrl(institution.website) ? (
                  <div className="flex items-center gap-2 border-t border-surface-border pt-3 text-xs">
                    <Globe aria-hidden="true" className="h-4 w-4 shrink-0 text-gray-muted" />
                    <a
                      href={safeHttpUrl(institution.website)!}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="truncate font-semibold text-brand-orange hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-charcoal"
                    >
                      {institution.website}
                    </a>
                  </div>
                ) : institution.website ? (
                  <div className="flex items-center gap-2 border-t border-surface-border pt-3 text-xs text-gray-muted">
                    <Globe aria-hidden="true" className="h-4 w-4 shrink-0" />
                    <span className="truncate">{institution.website}</span>
                  </div>
                ) : null}
              </div>

              <div className="space-y-3 rounded-2xl border border-surface-border bg-surface-muted p-5 text-sm">
                <h2 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-charcoal-dark">
                  <Briefcase aria-hidden="true" className="h-4 w-4 text-blue-600" />
                  <span>Training & Placement Cell (TPO)</span>
                </h2>
                <div>
                  <p className="font-bold text-charcoal-dark">{institution.contactPerson}</p>
                  <p className="text-xs text-gray-muted">{institution.contactDesignation}</p>
                </div>
                <div className="space-y-1.5 pt-1 text-xs text-gray-text">
                  <p className="flex items-center gap-2">
                    <Mail aria-hidden="true" className="h-3.5 w-3.5 shrink-0 text-gray-muted" />
                    <span className="break-all">{institution.contactEmail}</span>
                  </p>
                  <p className="flex items-center gap-2">
                    <Phone aria-hidden="true" className="h-3.5 w-3.5 shrink-0 text-gray-muted" />
                    <span className="font-mono">{institution.contactPhone}</span>
                  </p>
                </div>
              </div>
            </div>

            {/* Direct QR & Shareable Card */}
            <div id="qr-section" className="pt-2">
              <ProfileQrShareCard
                title={institution.institutionName}
                subtitle={`${institution.affiliation} • Established ${institution.establishmentYear}`}
                path={`/institution/${institution.slug || institution.id}`}
                badgeText="Campus Placement & Verification QR"
                description="Print or display this official QR code at campus recruitment fairs, entrance boards, or placement brochures. Employers scan to verify credentials and recruit batches directly."
                downloadFileName={`${institution.institutionName}-campus-qr`}
                isInstitution={true}
                udyamOrAffiliation={institution.affiliationCode}
                locationText={`${institution.city}, ${institution.state}`}
              />
            </div>
          </div>
        </div>
      </main>

      <Footer />
    </div>
  );
}
