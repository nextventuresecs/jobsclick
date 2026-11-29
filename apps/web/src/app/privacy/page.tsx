import React from 'react';
import { ShieldCheck } from 'lucide-react';
import { Navbar } from '@/components/layout/Navbar';
import { Footer } from '@/components/layout/Footer';
import { ErasureRequestSection } from '@/components/privacy/ErasureRequestSection';

export default function PrivacyPolicyPage() {
  return (
    <div className="flex min-h-screen flex-col bg-gray-soft text-charcoal">
      <Navbar />

      <main className="mx-auto w-full max-w-4xl flex-1 px-4 py-10 sm:px-6 lg:px-8 lg:py-12">
        <div className="mb-8 space-y-3">
          <div className="inline-flex items-center gap-2 rounded-full border border-emerald-200 bg-emerald-50 px-3.5 py-1.5 text-xs font-semibold text-emerald-800">
            <ShieldCheck aria-hidden="true" className="h-4 w-4 shrink-0" />
            <span>DPDP Act 2023 Compliant</span>
          </div>
          <h1 className="text-3xl font-extrabold tracking-tight text-charcoal-dark sm:text-4xl">
            Privacy Policy &amp; DPDP Disclosures
          </h1>
        </div>

        <div className="space-y-6 rounded-2xl border border-surface-border bg-white p-6 leading-relaxed text-gray-text shadow-card sm:p-8">
          <section className="space-y-2">
            <h2 className="text-xl font-bold text-charcoal-dark">
              1. Data Protection &amp; Digital Personal Data Protection (DPDP)
            </h2>
            <p className="text-sm sm:text-base">
              The Indian Job Portal platform complies with Digital Personal Data Protection (DPDP) principles. We collect personal data strictly with explicit consent for job matching and platform verification.
            </p>
          </section>

          <section className="space-y-2 border-t border-surface-border pt-6">
            <h2 className="text-xl font-bold text-charcoal-dark">
              2. Candidate Privacy Protection (Hard Invariant #1)
            </h2>
            <p className="text-sm sm:text-base">
              Employers and third parties never see a job seeker&apos;s phone number or email address on candidate profiles. All initial contact happens exclusively through verified platform messaging.
            </p>
          </section>

          <section className="space-y-2 border-t border-surface-border pt-6">
            <h2 className="text-xl font-bold text-charcoal-dark">
              3. Aadhaar &amp; APAAR Identity Verification (Hard Invariant #8)
            </h2>
            <p className="text-sm sm:text-base">
              Aadhaar and APAAR ID submission is entirely optional. Full Aadhaar numbers are <strong>never stored</strong> on our servers. Only the last 4 digits are recorded alongside verification status flags after user consent is logged.
            </p>
          </section>

          <ErasureRequestSection />
        </div>
      </main>

      <Footer />
    </div>
  );
}
