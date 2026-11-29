import React from 'react';
import Link from 'next/link';
import { Navbar } from '../../components/layout/Navbar';
import { Footer } from '../../components/layout/Footer';
import { safeJsonLd } from '../../lib/safe-json-ld';
import {
  Smartphone,
  ShieldCheck,
  CheckCircle2,
  Briefcase,
  Building2,
  GraduationCap,
  FileSpreadsheet,
  QrCode,
  Lock,
  ArrowRight,
  Users,
  EyeOff,
  Coins,
  Sparkles,
  type LucideIcon,
} from 'lucide-react';

export const metadata = {
  title: 'How It Works — JobsClick | Indian Job Portal for MSMEs & Skilled Workforce',
  description:
    'Learn how JobsClick connects Indian job seekers, verified MSMEs, and technical training institutions (ITIs & Polytechnics) through transparent, privacy-first hiring.',
};

interface StepItem {
  readonly step: number;
  readonly title: string;
  readonly description: string;
  readonly footerLabel: string;
  readonly footerVariant: 'default' | 'emerald';
  readonly Icon: LucideIcon;
  readonly FooterIcon: LucideIcon;
}

const CANDIDATE_STEPS: readonly StepItem[] = [
  {
    step: 1,
    title: 'Instant Mobile OTP',
    description:
      'Sign in with your 10-digit mobile number and receive a fast SMS OTP. No password memorization, optimized for low-bandwidth 4G phones.',
    footerLabel: 'Turnstile bot-protected',
    footerVariant: 'default',
    Icon: Smartphone,
    FooterIcon: CheckCircle2,
  },
  {
    step: 2,
    title: 'Verified Trade Profile',
    description:
      'Add your technical trade (Electrician, Fitter, CNC, Welder, COPA), certifications, and experience. Optional Aadhaar verification records only the last 4 digits.',
    footerLabel: 'Hard Invariant #8: No full Aadhaar stored',
    footerVariant: 'emerald',
    Icon: ShieldCheck,
    FooterIcon: Lock,
  },
  {
    step: 3,
    title: '1-Click Direct Apply',
    description:
      "Browse verified openings by sector, trade, salary, and district. Apply with a single click. Your profile is instantly submitted to the employer's pipeline.",
    footerLabel: 'Transparent salary & shift info',
    footerVariant: 'default',
    Icon: Briefcase,
    FooterIcon: CheckCircle2,
  },
  {
    step: 4,
    title: 'Guaranteed Privacy',
    description:
      'Recruiters never see your phone number or email. You receive interview invitations and updates securely inside your dashboard. Or scan QR codes at factory gates for walk-in drives.',
    footerLabel: 'Hard Invariant #1: Masked contact',
    footerVariant: 'emerald',
    Icon: EyeOff,
    FooterIcon: Lock,
  },
] as const;

const EMPLOYER_STEPS: readonly StepItem[] = [
  {
    step: 1,
    title: 'Udyam Registration',
    description:
      'Sign in and verify your MSME credentials using your Udyam registration number, GSTIN, or PAN. Get an official verified enterprise badge.',
    footerLabel: 'Verified business trust score',
    footerVariant: 'default',
    Icon: Building2,
    FooterIcon: CheckCircle2,
  },
  {
    step: 2,
    title: 'Post Trade Openings',
    description:
      'Publish openings specifying required ITI trades, experience, monthly wages, overtime terms, and plant location. Vacancies appear immediately in search.',
    footerLabel: 'JobPosting Schema.org indexed',
    footerVariant: 'default',
    Icon: Briefcase,
    FooterIcon: CheckCircle2,
  },
  {
    step: 3,
    title: 'Masked ATS Pipeline',
    description:
      'Review applicant qualifications, vocational certificates, and trade experience in your workspace ATS. Contact details remain masked to protect applicant privacy.',
    footerLabel: 'Masked phone: +91 ••••• ••120',
    footerVariant: 'emerald',
    Icon: Lock,
    FooterIcon: EyeOff,
  },
  {
    step: 4,
    title: 'QR Posters & In-App Chat',
    description:
      'Send interview invitations and status changes directly in the portal. Generate and print QR code posters for factory gates to capture local walk-in candidates.',
    footerLabel: 'Factory gate walk-in poster generator',
    footerVariant: 'default',
    Icon: QrCode,
    FooterIcon: QrCode,
  },
] as const;

const INSTITUTION_STEPS: readonly StepItem[] = [
  {
    step: 1,
    title: 'Directorate Onboarding',
    description:
      'Register with your DGT, NCVT, AICTE, or State Directorate affiliation codes. Set up your official Training & Placement Cell (TPO) profile.',
    footerLabel: 'Affiliation code verification',
    footerVariant: 'default',
    Icon: GraduationCap,
    FooterIcon: CheckCircle2,
  },
  {
    step: 2,
    title: 'Bulk Batch Import (CSV)',
    description:
      'Upload student rosters with names, mobile numbers, trades, and roll numbers via CSV (BULK-01). Candidates are safely registered in invited status.',
    footerLabel: 'Hard Invariant #2: No SMS on import',
    footerVariant: 'emerald',
    Icon: FileSpreadsheet,
    FooterIcon: Lock,
  },
  {
    step: 3,
    title: 'SMS Cost Preview',
    description:
      'Dispatch invite SMS in controlled batches with a full cost preview beforehand. Students click their unique invite link to claim their pre-filled profile and trade badges.',
    footerLabel: 'Zero unsolicited spam',
    footerVariant: 'emerald',
    Icon: Coins,
    FooterIcon: CheckCircle2,
  },
  {
    step: 4,
    title: 'Placement Tracking',
    description:
      'Track how many students from each trade have secured apprenticeships or full-time roles with verified MSMEs. Generate official directorate compliance summaries.',
    footerLabel: 'Trade-wise employment analytics',
    footerVariant: 'default',
    Icon: Sparkles,
    FooterIcon: CheckCircle2,
  },
] as const;

const INVARIANTS = [
  {
    code: '#1',
    title: 'Zero Contact Exposure',
    description:
      'Recruiters never see candidate phone numbers or emails. All communications are mediated securely within the platform.',
    badgeClass: 'bg-emerald-100 text-emerald-800',
  },
  {
    code: '#2',
    title: 'Invited State on Import',
    description:
      'Bulk student imports never trigger instant SMS blasts. Invitations are dispatched in batches with transparent cost previews.',
    badgeClass: 'bg-blue-100 text-blue-800',
  },
  {
    code: '#8',
    title: 'Minimal Identity Storage',
    description:
      'Full 12-digit Aadhaar numbers are never stored or logged. Only the last 4 digits and verification flags are retained with consent.',
    badgeClass: 'bg-purple-100 text-purple-800',
  },
  {
    code: '#8a',
    title: 'Full Hindi & English Parity',
    description:
      'Complete bilingual support at launch, with Devanagari fonts embedded in generated PDFs and mobile-first 4G optimization.',
    badgeClass: 'bg-orange-100 text-orange-800',
  },
] as const;

const focusRing =
  'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-charcoal';

function StepCard({ item }: { readonly item: StepItem }) {
  const { step, title, description, footerLabel, footerVariant, Icon, FooterIcon } = item;
  const footerColor = footerVariant === 'emerald' ? 'text-emerald-700' : 'text-gray-muted';
  const footerIconColor = footerVariant === 'emerald' ? 'text-emerald-600' : 'text-emerald-600';

  return (
    <div className="flex flex-col rounded-2xl border border-surface-border bg-white p-6 shadow-card transition-shadow duration-150 hover:shadow-card-hover">
      <div className="mb-4 flex h-10 w-10 items-center justify-center rounded-xl border border-brand-orange/20 bg-brand-orange-subtle text-base font-extrabold text-brand-orange">
        {step}
      </div>
      <div className="mb-2 flex items-center gap-2">
        <Icon aria-hidden="true" className="h-5 w-5 shrink-0 text-charcoal" />
        <h3 className="text-base font-bold text-charcoal-dark">{title}</h3>
      </div>
      <p className="flex-1 text-sm leading-relaxed text-gray-text">{description}</p>
      <div
        className={`mt-4 flex items-center gap-1.5 border-t border-surface-border pt-4 text-xs font-medium ${footerColor}`}
      >
        <FooterIcon aria-hidden="true" className={`h-3.5 w-3.5 shrink-0 ${footerIconColor}`} />
        <span>{footerLabel}</span>
      </div>
    </div>
  );
}

export default function HowItWorksPage() {
  const siteUrl = process.env['NEXT_PUBLIC_APP_URL'] || '';
  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'WebPage',
    name: 'How JobsClick Works - Candidate, Employer, and Institution Workflows',
    description:
      'Step-by-step guide for blue and grey collar job seekers, MSME employers, and vocational colleges to connect directly without middlemen.',
    url: `${siteUrl}/how-it-works`,
    publisher: {
      '@type': 'Organization',
      name: 'JobsClick India',
      url: siteUrl,
    },
    mainEntity: [
      {
        '@type': 'HowTo',
        name: 'How Job Seekers Find Verified MSME Employment',
        step: [
          {
            '@type': 'HowToStep',
            name: 'Instant OTP Sign-in',
            text: 'Sign in instantly with your mobile number and OTP. No passwords or complicated forms.',
          },
          {
            '@type': 'HowToStep',
            name: 'Build Verified Trade Profile',
            text: 'Add your ITI or Polytechnic trades, certificates, and job preferences. Aadhaar verification stores only last 4 digits.',
          },
          {
            '@type': 'HowToStep',
            name: '1-Click Direct Application',
            text: 'Apply directly to verified MSME job postings with transparent salaries.',
          },
          {
            '@type': 'HowToStep',
            name: 'Protected Privacy & In-Platform Chat',
            text: 'Employers never see your phone or email. Communicate and receive interview requests securely in-platform.',
          },
        ],
      },
      {
        '@type': 'HowTo',
        name: 'How MSME Employers Hire Certified Technical Talent',
        step: [
          {
            '@type': 'HowToStep',
            name: 'Udyam Enterprise Verification',
            text: 'Register with your Udyam or GSTIN number to earn a verified employer badge.',
          },
          {
            '@type': 'HowToStep',
            name: 'Post Transparent Job Openings',
            text: 'Specify trades, monthly wage, shift timings, and factory location.',
          },
          {
            '@type': 'HowToStep',
            name: 'Review Applicants with Masked ATS',
            text: 'Assess skills, certifications, and experience with candidate contact details masked.',
          },
          {
            '@type': 'HowToStep',
            name: 'In-Platform Interviews & Walk-in QR Posters',
            text: 'Schedule interviews in-app and print factory gate QR code posters for local walk-in candidates.',
          },
        ],
      },
      {
        '@type': 'HowTo',
        name: 'How Technical Institutions & ITIs Manage Campus Placements',
        step: [
          {
            '@type': 'HowToStep',
            name: 'Placement Directorate Verification',
            text: 'Register with DGT, NCVT, AICTE, or State Directorate affiliation codes.',
          },
          {
            '@type': 'HowToStep',
            name: 'Bulk Batch Onboarding (CSV)',
            text: 'Upload student rosters via CSV in minutes. Students enter the invited state.',
          },
          {
            '@type': 'HowToStep',
            name: 'Controlled Invites with SMS Cost Preview',
            text: 'Preview SMS costs and dispatch batch invitations without unsolicited spam.',
          },
          {
            '@type': 'HowToStep',
            name: 'Placement Tracking & Industry Linkage',
            text: 'Monitor employment metrics, connect students to verified MSMEs, and fulfill placement reports.',
          },
        ],
      },
    ],
  };

  return (
    <div className="flex min-h-screen flex-col bg-gray-soft font-sans text-charcoal">
      <Navbar />

      {/* Structured SEO Schema */}
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: safeJsonLd(jsonLd) }}
      />

      {/* Hero Banner */}
      <section className="border-b border-surface-border bg-gradient-to-b from-brand-orange-subtle/60 via-white to-white pt-12 pb-14">
        <div className="mx-auto max-w-7xl space-y-4 px-4 text-center sm:px-6 lg:px-8">
          <div className="inline-flex items-center gap-2 rounded-full border border-brand-orange/20 bg-brand-orange-subtle px-3.5 py-1.5 text-xs font-semibold text-brand-orange">
            <Sparkles aria-hidden="true" className="h-3.5 w-3.5" />
            <span>National Employment &amp; Skill Verification Ecosystem</span>
          </div>

          <h1 className="mx-auto max-w-4xl text-3xl font-extrabold tracking-tight text-charcoal-dark sm:text-4xl lg:text-5xl">
            How JobsClick Bridges India’s{' '}
            <span className="text-brand-orange">Skilled Workforce</span> &amp; MSMEs
          </h1>

          <p className="mx-auto max-w-2xl text-base leading-relaxed text-gray-text sm:text-lg">
            A transparent, privacy-protected platform connecting certified ITI, Polytechnic, and
            vocational talent directly with verified industrial enterprises — without recruitment brokers.
          </p>

          {/* Quick Jump Buttons */}
          <div className="flex flex-wrap items-center justify-center gap-3 pt-4">
            <a
              href="#candidates"
              className={
                'inline-flex min-h-11 items-center gap-2 rounded-xl border border-surface-border bg-white px-4 py-2 text-sm font-semibold text-charcoal shadow-xs transition-all duration-150 hover:border-brand-orange/40 hover:text-brand-orange ' +
                focusRing
              }
            >
              <Users aria-hidden="true" className="h-4 w-4 text-brand-orange" />
              <span>For Job Seekers</span>
            </a>
            <a
              href="#employers"
              className={
                'inline-flex min-h-11 items-center gap-2 rounded-xl border border-surface-border bg-white px-4 py-2 text-sm font-semibold text-charcoal shadow-xs transition-all duration-150 hover:border-brand-orange/40 hover:text-brand-orange ' +
                focusRing
              }
            >
              <Building2 aria-hidden="true" className="h-4 w-4 text-brand-orange" />
              <span>For MSME Employers</span>
            </a>
            <a
              href="#institutions"
              className={
                'inline-flex min-h-11 items-center gap-2 rounded-xl border border-surface-border bg-white px-4 py-2 text-sm font-semibold text-charcoal shadow-xs transition-all duration-150 hover:border-brand-orange/40 hover:text-brand-orange ' +
                focusRing
              }
            >
              <GraduationCap aria-hidden="true" className="h-4 w-4 text-brand-orange" />
              <span>For Colleges &amp; ITIs</span>
            </a>
          </div>
        </div>
      </section>

      {/* Main Content */}
      <main className="mx-auto w-full max-w-7xl flex-1 space-y-16 px-4 py-12 sm:px-6 lg:px-8">
        {/* Section 1: Candidates */}
        <section id="candidates" className="scroll-mt-24 space-y-8">
          <div className="flex flex-col justify-between gap-4 border-b border-surface-border pb-4 md:flex-row md:items-end">
            <div>
              <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-brand-orange">
                <Users aria-hidden="true" className="h-4 w-4" />
                <span>Job Seeker &amp; Graduate Journey</span>
              </div>
              <h2 className="mt-1 text-2xl font-bold text-charcoal-dark sm:text-3xl">
                Your Direct Route to Verified Employment
              </h2>
            </div>
            <p className="max-w-md text-sm text-gray-text">
              No recruitment commissions. 100% free for candidates. Your personal phone and email are never exposed to recruiters.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-4">
            {CANDIDATE_STEPS.map((item) => (
              <StepCard key={item.step} item={item} />
            ))}
          </div>

          <div className="flex flex-col items-start justify-between gap-4 rounded-2xl border border-emerald-200 bg-emerald-50 p-5 sm:flex-row sm:items-center">
            <div className="flex items-start gap-3">
              <ShieldCheck aria-hidden="true" className="mt-0.5 h-6 w-6 shrink-0 text-emerald-600" />
              <div>
                <h4 className="text-sm font-bold text-emerald-900">
                  Hard Invariant #1: Zero Contact Leakage Guarantee
                </h4>
                <p className="mt-0.5 text-xs text-emerald-800">
                  Employers and third parties never see your raw contact info. You will never receive unsolicited marketing spam or cold calls from recruiters.
                </p>
              </div>
            </div>
            <Link
              href="/jobs"
              className={
                'inline-flex min-h-11 shrink-0 items-center gap-2 rounded-xl bg-emerald-700 px-4 py-2 text-xs font-semibold text-white shadow-xs transition-colors duration-150 hover:bg-emerald-800 ' +
                focusRing
              }
            >
              <span>Explore Verified Jobs</span>
              <ArrowRight aria-hidden="true" className="h-3.5 w-3.5" />
            </Link>
          </div>
        </section>

        {/* Section 2: Employers */}
        <section id="employers" className="scroll-mt-24 space-y-8">
          <div className="flex flex-col justify-between gap-4 border-b border-surface-border pb-4 md:flex-row md:items-end">
            <div>
              <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-brand-orange">
                <Building2 aria-hidden="true" className="h-4 w-4" />
                <span>MSME &amp; Industrial Employer Journey</span>
              </div>
              <h2 className="mt-1 text-2xl font-bold text-charcoal-dark sm:text-3xl">
                Hire Certified Tradespeople Directly
              </h2>
            </div>
            <p className="max-w-md text-sm text-gray-text">
              Fill production shifts faster with certified ITI and polytechnic candidates from nearby districts. No recruitment agency commission fees.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-4">
            {EMPLOYER_STEPS.map((item) => (
              <StepCard key={item.step} item={item} />
            ))}
          </div>

          <div className="flex flex-col items-start justify-between gap-4 rounded-2xl border border-brand-orange/20 bg-brand-orange-subtle p-5 sm:flex-row sm:items-center">
            <div className="flex items-start gap-3">
              <Building2 aria-hidden="true" className="mt-0.5 h-6 w-6 shrink-0 text-brand-orange" />
              <div>
                <h4 className="text-sm font-bold text-charcoal-dark">
                  Ready to post a vacancy for your manufacturing or service unit?
                </h4>
                <p className="mt-0.5 text-xs text-gray-text">
                  Publish openings in under 2 minutes. Reach candidates certified by NCVT and State Technical Boards across your district.
                </p>
              </div>
            </div>
            <Link
              href="/workspace"
              className={
                'inline-flex min-h-11 shrink-0 items-center gap-2 rounded-xl bg-brand-orange px-4 py-2 text-xs font-semibold text-white shadow-xs transition-colors duration-150 hover:bg-brand-orange-hover ' +
                focusRing
              }
            >
              <span>Access Employer Dashboard</span>
              <ArrowRight aria-hidden="true" className="h-3.5 w-3.5" />
            </Link>
          </div>
        </section>

        {/* Section 3: Institutions */}
        <section id="institutions" className="scroll-mt-24 space-y-8">
          <div className="flex flex-col justify-between gap-4 border-b border-surface-border pb-4 md:flex-row md:items-end">
            <div>
              <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-brand-orange">
                <GraduationCap aria-hidden="true" className="h-4 w-4" />
                <span>Institution &amp; Placement Cell Journey</span>
              </div>
              <h2 className="mt-1 text-2xl font-bold text-charcoal-dark sm:text-3xl">
                Bridge Your Graduating Batches with Local Industry
              </h2>
            </div>
            <p className="max-w-md text-sm text-gray-text">
              For Government ITIs, Polytechnics, and Vocational Training Centers. Streamline campus drives, bulk onboard students, and track placement metrics.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-4">
            {INSTITUTION_STEPS.map((item) => (
              <StepCard key={item.step} item={item} />
            ))}
          </div>

          <div className="flex flex-col items-start justify-between gap-4 rounded-2xl border border-blue-200 bg-blue-50 p-5 sm:flex-row sm:items-center">
            <div className="flex items-start gap-3">
              <GraduationCap aria-hidden="true" className="mt-0.5 h-6 w-6 shrink-0 text-blue-600" />
              <div>
                <h4 className="text-sm font-bold text-blue-900">
                  Explore the National Directory of Affiliated Colleges &amp; ITIs
                </h4>
                <p className="mt-0.5 text-xs text-blue-800">
                  Browse affiliated vocational centers, check annual capacity, and discover trades offered across industrial districts.
                </p>
              </div>
            </div>
            <Link
              href="/institutions"
              className={
                'inline-flex min-h-11 shrink-0 items-center gap-2 rounded-xl bg-blue-700 px-4 py-2 text-xs font-semibold text-white shadow-xs transition-colors duration-150 hover:bg-blue-800 ' +
                focusRing
              }
            >
              <span>View Institution Directory</span>
              <ArrowRight aria-hidden="true" className="h-3.5 w-3.5" />
            </Link>
          </div>
        </section>

        {/* Section 4: Architectural Invariants & Trust Grid */}
        <section className="space-y-6 rounded-2xl border border-surface-border bg-white p-6 shadow-card sm:p-8">
          <div className="mx-auto max-w-2xl space-y-2 text-center">
            <h2 className="text-2xl font-bold text-charcoal-dark">
              Built on Uncompromising Privacy &amp; Trust Invariants
            </h2>
            <p className="text-sm text-gray-text">
              JobsClick enforces strict architectural invariants to ensure safety, dignity, and regulatory compliance under India&apos;s Digital Personal Data Protection (DPDP) Act.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-6 pt-4 sm:grid-cols-2 lg:grid-cols-4">
            {INVARIANTS.map(({ code, title, description, badgeClass }) => (
              <div
                key={code}
                className="space-y-2 rounded-xl border border-surface-border bg-surface-muted p-4"
              >
                <div
                  className={`flex h-8 w-8 items-center justify-center rounded-lg text-xs font-bold ${badgeClass}`}
                >
                  {code}
                </div>
                <h3 className="text-sm font-bold text-charcoal-dark">{title}</h3>
                <p className="text-xs leading-relaxed text-gray-text">{description}</p>
              </div>
            ))}
          </div>
        </section>

        {/* Section 5: Bottom Navigation CTA */}
        <section className="flex flex-col items-center justify-between gap-6 rounded-2xl bg-gradient-to-r from-brand-orange to-amber-600 p-8 text-white shadow-card sm:p-10 md:flex-row">
          <div className="space-y-2 text-center md:text-left">
            <h2 className="text-2xl font-extrabold tracking-tight sm:text-3xl">
              Ready to Join India’s Verified Job Network?
            </h2>
            <p className="max-w-xl text-sm text-orange-50 sm:text-base">
              Whether you are looking for certified tradespeople, searching for your next job, or placing a graduating batch — JobsClick gets you there directly.
            </p>
          </div>

          <div className="flex shrink-0 flex-wrap items-center justify-center gap-3">
            <Link
              href="/jobs"
              className={
                'inline-flex min-h-11 items-center rounded-xl bg-white px-5 py-2.5 text-sm font-bold text-brand-orange shadow-sm transition-colors duration-150 hover:bg-brand-orange-subtle ' +
                focusRing
              }
            >
              Browse Jobs
            </Link>
            <Link
              href="/workspace"
              className={
                'inline-flex min-h-11 items-center rounded-xl border border-white/30 bg-black/20 px-5 py-2.5 text-sm font-semibold text-white transition-colors duration-150 hover:bg-black/30 ' +
                focusRing
              }
            >
              Open Workspace
            </Link>
            <Link
              href="/institutions"
              className={
                'inline-flex min-h-11 items-center rounded-xl border border-white/30 bg-black/20 px-5 py-2.5 text-sm font-semibold text-white transition-colors duration-150 hover:bg-black/30 ' +
                focusRing
              }
            >
              Institutions Directory
            </Link>
          </div>
        </section>
      </main>

      <Footer />
    </div>
  );
}
