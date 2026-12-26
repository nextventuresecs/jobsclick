import React from 'react';
import Link from 'next/link';
import { useLocale, useTranslations } from 'next-intl';
import { JobsClickLogo } from '@indian-job-portal/ui';
import { Mail, MapPin, Phone, ShieldCheck } from 'lucide-react';

const SUPPORT_EMAIL = 'help@jobsclick.live';
const HELPLINE_TEL = '18002948800';

const DESTINATIONS = [
  ['/jobs', 'findJobs'],
  ['/company', 'companies'],
  ['/institutions', 'institutions'],
  ['/how-it-works', 'howItWorks'],
  ['/privacy', 'privacy'],
] as const;

const CATEGORIES = [
  'technology',
  'manufacturing',
  'sales_operations',
  'logistics_supply',
  'creative_services',
  'healthcare_services',
] as const;

const linkStyle =
  'inline-flex min-h-11 min-w-0 items-center rounded-md break-words text-sm font-medium text-gray-text underline-offset-4 transition-colors duration-150 hover:text-brand-orange hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-charcoal lg:min-h-0 lg:py-1.5';

const compactLinkStyle =
  'inline-flex min-h-11 min-w-0 items-center rounded-md text-xs font-medium text-gray-muted underline-offset-4 transition-colors duration-150 hover:text-brand-orange hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-charcoal lg:min-h-0 lg:py-1';

export const Footer: React.FC<{ readonly compact?: boolean }> = ({ compact = false }) => {
  const t = useTranslations('Footer');
  const navT = useTranslations('Navigation');
  const catT = useTranslations('Categories');
  const prefix = useLocale() === 'hi' ? '/hi' : '';

  if (compact) {
    return (
      <footer className="border-t border-surface-border bg-white">
        <div className="mx-auto flex max-w-7xl flex-col gap-x-8 gap-y-1 px-4 py-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:px-6 lg:px-8">
          <p className="text-xs text-gray-muted">
            © {new Date().getFullYear()} {t('copyright')}
          </p>
          <nav aria-label={t('workspaceLinks')} className="flex flex-wrap gap-x-5 gap-y-1">
            <Link href={prefix + '/how-it-works'} className={compactLinkStyle}>
              {navT('howItWorks')}
            </Link>
            <a href={`mailto:${SUPPORT_EMAIL}`} className={compactLinkStyle}>
              {t('contactSupport')}
            </a>
            <Link href={prefix + '/privacy'} className={compactLinkStyle}>
              {navT('privacy')}
            </Link>
          </nav>
        </div>
      </footer>
    );
  }

  return (
    <footer className="mt-12 border-t border-surface-border bg-white">
      <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8 lg:py-12">
        <div className="grid gap-8 sm:grid-cols-2 lg:grid-cols-4">
          {/* Column 1: Brand & Mission */}
          <div className="space-y-4">
            <JobsClickLogo variant="full" size="sm" />
            <p className="text-sm leading-relaxed text-gray-text">{t('tagline')}</p>
            <div className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-800">
              <ShieldCheck aria-hidden="true" className="h-3.5 w-3.5 shrink-0" />
              <span>{t('dpdpCompliance')}</span>
            </div>
          </div>

          {/* Column 2: Explore */}
          <div className="space-y-3">
            <h2 className="text-xs font-bold uppercase tracking-wider text-charcoal-dark">
              {t('forCandidates')}
            </h2>
            <ul className="space-y-0.5">
              {DESTINATIONS.map(([path, key]) => (
                <li key={path}>
                  <Link href={prefix + path} className={linkStyle}>
                    {navT(key)}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* Column 3: Industry Categories */}
          <div className="space-y-3">
            <h2 className="text-xs font-bold uppercase tracking-wider text-charcoal-dark">
              {catT('title')}
            </h2>
            <ul className="space-y-0.5">
              {CATEGORIES.map((category) => (
                <li key={category}>
                  <Link href={prefix + '/jobs?category=' + category} className={linkStyle}>
                    {catT(category)}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* Column 4: Trust & Support */}
          <div className="space-y-3">
            <h2 className="text-xs font-bold uppercase tracking-wider text-charcoal-dark">
              {t('trustSupport')}
            </h2>
            <ul className="space-y-3 text-sm text-gray-text">
              <li className="flex items-start gap-2.5">
                <MapPin aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-brand-orange" />
                <div>
                  <p className="font-semibold text-charcoal-dark">{t('panIndia')}</p>
                  <p className="text-xs text-gray-muted">{t('panIndiaSub')}</p>
                </div>
              </li>
              <li className="flex items-start gap-2.5">
                <Phone aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-brand-orange" />
                <div>
                  <p className="font-semibold text-charcoal-dark">{t('helpline')}</p>
                  <a
                    href={`tel:${HELPLINE_TEL}`}
                    className="text-xs text-gray-muted underline-offset-4 hover:text-brand-orange hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-charcoal"
                  >
                    {t('helplineNumber')}
                  </a>
                </div>
              </li>
              <li className="flex items-start gap-2.5">
                <Mail aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-brand-orange" />
                <a
                  href={`mailto:${SUPPORT_EMAIL}`}
                  className="text-xs text-gray-muted underline-offset-4 hover:text-brand-orange hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-charcoal"
                >
                  {t('supportEmail')}
                </a>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-10 flex flex-col gap-2 border-t border-surface-border pt-6 text-xs text-gray-muted sm:flex-row sm:items-center sm:justify-between">
          <p>
            © {new Date().getFullYear()} {t('copyright')}
          </p>
          <p>{t('privacyPromise')}</p>
        </div>
      </div>
    </footer>
  );
};
