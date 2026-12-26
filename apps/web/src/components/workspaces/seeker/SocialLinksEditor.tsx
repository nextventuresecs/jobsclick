'use client';

import React, { useId } from 'react';
import { useTranslations } from 'next-intl';
import { Globe } from 'lucide-react';
import { safeHttpUrl } from '../../../lib/safe-url';
import type {
  EmploymentTypeValue,
  NoticePeriodValue,
  SeekerProfileExtras,
  WorkModeValue,
} from './profileExtras';
import { PremiumSelect } from './PremiumFieldControls';

function LinkedInIcon({ className = 'h-4 w-4' }: { readonly className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className={className}>
      <path d="M19 3A2 2 0 0 1 21 5v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h14Zm-.5 15.5v-5.3a3.26 3.26 0 0 0-3.26-3.26c-.85 0-1.84.52-2.28 1.3v-1.11h-2.79v8.37h2.79v-4.93c0-.77.62-1.4 1.39-1.4a1.4 1.4 0 0 1 1.4 1.4v4.93h2.75ZM6.88 8.56a1.68 1.68 0 0 0 1.68-1.68c0-.93-.75-1.69-1.68-1.69a1.69 1.69 0 0 0-1.69 1.69c0 .93.76 1.68 1.69 1.68Zm1.39 9.94v-8.37H5.5v8.37h2.77Z" />
    </svg>
  );
}

function GitHubIcon({ className = 'h-4 w-4' }: { readonly className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className={className}>
      <path d="M12 2a10 10 0 0 0-3.16 19.49c.5.09.68-.22.68-.48v-1.7c-2.78.6-3.37-1.18-3.37-1.18-.45-1.15-1.11-1.46-1.11-1.46-.91-.62.07-.61.07-.61 1 .07 1.53 1.03 1.53 1.03.9 1.53 2.34 1.09 2.91.83.09-.65.35-1.09.63-1.34-2.22-.25-4.55-1.11-4.55-4.94 0-1.09.39-1.98 1.03-2.68-.1-.25-.45-1.27.1-2.64 0 0 .84-.27 2.75 1.02a9.56 9.56 0 0 1 5 0c1.91-1.29 2.75-1.02 2.75-1.02.55 1.37.2 2.39.1 2.64.64.7 1.03 1.59 1.03 2.68 0 3.84-2.34 4.68-4.57 4.93.36.31.68.92.68 1.85v2.74c0 .27.18.58.69.48A10 10 0 0 0 12 2Z" />
    </svg>
  );
}

function XIcon({ className = 'h-3.5 w-3.5' }: { readonly className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className={className}>
      <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
    </svg>
  );
}

function InstagramIcon({ className = 'h-4 w-4' }: { readonly className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className={className}>
      <path d="M7.8 2h8.4C19.4 2 22 4.6 22 7.8v8.4a5.8 5.8 0 0 1-5.8 5.8H7.8C4.6 22 2 19.4 2 16.2V7.8A5.8 5.8 0 0 1 7.8 2m-.2 2A3.6 3.6 0 0 0 4 7.6v8.8C4 18.39 5.61 20 7.6 20h8.8a3.6 3.6 0 0 0 3.6-3.6V7.6C20 5.61 18.39 4 16.4 4H7.6m9.65 1.5a1.25 1.25 0 0 1 1.25 1.25A1.25 1.25 0 0 1 17.25 8 1.25 1.25 0 0 1 16 6.75a1.25 1.25 0 0 1 1.25-1.25M12 7a5 5 0 0 1 5 5 5 5 0 0 1-5 5 5 5 0 0 1-5-5 5 5 0 0 1 5-5m0 2a3 3 0 0 0-3 3 3 3 0 0 0 3 3 3 3 0 0 0 3-3 3 3 0 0 0-3-3Z" />
    </svg>
  );
}

interface SocialLinksFieldsProps {
  readonly extras: SeekerProfileExtras;
  readonly onChange: (patch: Partial<SeekerProfileExtras>) => void;
}

export function SocialLinksFields({ extras, onChange }: SocialLinksFieldsProps) {
  const t = useTranslations('SeekerWorkspace');
  const id = useId();
  const inputClass =
    'min-h-11 min-w-0 w-full rounded-xl border border-slate-200 bg-white py-2.5 pl-10 pr-3.5 text-sm text-slate-900 shadow-xs transition-all placeholder:text-slate-400 hover:border-slate-300 focus:border-[#C2410C] focus:outline-none focus:ring-2 focus:ring-[#C2410C]/20';
  const labelClass = 'mb-1.5 block text-xs font-semibold text-slate-700';

  const items = [
    {
      key: 'linkedinUrl' as const,
      label: t('socialLinkedIn'),
      placeholder: 'https://linkedin.com/in/your-name',
      icon: <LinkedInIcon className="h-4 w-4 text-[#0A66C2]" />,
    },
    {
      key: 'githubUrl' as const,
      label: t('socialGitHub'),
      placeholder: 'https://github.com/your-username',
      icon: <GitHubIcon className="h-4 w-4 text-slate-800" />,
    },
    {
      key: 'portfolioUrl' as const,
      label: t('socialPortfolio'),
      placeholder: 'https://your-portfolio.in',
      icon: <Globe className="h-4 w-4 text-emerald-700" aria-hidden="true" />,
    },
    {
      key: 'twitterUrl' as const,
      label: t('socialX'),
      placeholder: 'https://x.com/your-handle',
      icon: <XIcon className="h-3.5 w-3.5 text-slate-900" />,
    },
    {
      key: 'instagramUrl' as const,
      label: t('socialInstagram'),
      placeholder: 'https://instagram.com/your-handle',
      icon: <InstagramIcon className="h-4 w-4 text-[#E1306C]" />,
    },
  ] as const;

  return (
    <div className="space-y-4">
      <div className="border-b border-slate-100 pb-2.5">
        <h4 className="text-sm font-semibold tracking-tight text-slate-900">
          {t('socialLinksHeading')}
        </h4>
        <p className="mt-0.5 text-xs text-slate-500">{t('socialLinksHint')}</p>
      </div>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        {items.map((item) => (
          <div key={item.key} className={item.key === 'portfolioUrl' ? 'sm:col-span-2' : ''}>
            <label htmlFor={`${id}-${item.key}`} className={labelClass}>
              {item.label}
            </label>
            <div className="relative">
              <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2">
                {item.icon}
              </span>
              <input
                id={`${id}-${item.key}`}
                type="url"
                inputMode="url"
                value={extras[item.key]}
                onChange={(e) => onChange({ [item.key]: e.target.value })}
                placeholder={item.placeholder}
                className={inputClass}
              />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function LinkedInCareerExtrasFields({ extras, onChange }: SocialLinksFieldsProps) {
  const t = useTranslations('SeekerWorkspace');
  const id = useId();
  const inputClass =
    'min-h-11 min-w-0 w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 shadow-xs transition-all placeholder:text-slate-400 hover:border-slate-300 focus:border-[#C2410C] focus:outline-none focus:ring-2 focus:ring-[#C2410C]/20';

  return (
    <div className="space-y-4">
      <div className="border-b border-slate-100 pb-2.5">
        <h4 className="text-sm font-semibold tracking-tight text-slate-900">
          {t('careerPrefsHeading')}
        </h4>
      </div>
      <div>
        <label htmlFor={`${id}-headline`} className="mb-1.5 block text-xs font-semibold text-slate-700">
          {t('headlineLabel')}
        </label>
        <input
          id={`${id}-headline`}
          type="text"
          maxLength={140}
          value={extras.headline}
          onChange={(e) => onChange({ headline: e.target.value })}
          placeholder={t('headlinePlaceholder')}
          className={inputClass}
        />
      </div>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <PremiumSelect
          id={`${id}-employmentType`}
          label={t('employmentTypeLabel')}
          value={extras.employmentType}
          placeholder={t('selectOptionPlaceholder')}
          onChange={(val) => onChange({ employmentType: val as EmploymentTypeValue })}
          options={[
            { value: 'full_time', label: t('empFullTime') },
            { value: 'part_time', label: t('empPartTime') },
            { value: 'contract', label: t('empContract') },
            { value: 'internship', label: t('empInternship') },
            { value: 'apprenticeship', label: t('empApprenticeship') },
            { value: 'freelance', label: t('empFreelance') },
          ]}
        />
        <PremiumSelect
          id={`${id}-workMode`}
          label={t('workModeLabel')}
          value={extras.workMode}
          placeholder={t('selectOptionPlaceholder')}
          onChange={(val) => onChange({ workMode: val as WorkModeValue })}
          options={[
            { value: 'onsite', label: t('workModeOnsite') },
            { value: 'hybrid', label: t('workModeHybrid') },
            { value: 'remote', label: t('workModeRemote') },
          ]}
        />
        <PremiumSelect
          id={`${id}-noticePeriod`}
          label={t('noticePeriodLabel')}
          value={extras.noticePeriod}
          placeholder={t('selectOptionPlaceholder')}
          onChange={(val) => onChange({ noticePeriod: val as NoticePeriodValue })}
          options={[
            { value: 'immediate', label: t('noticeImmediate') },
            { value: '15_days', label: t('notice15Days') },
            { value: '30_days', label: t('notice30Days') },
            { value: '60_days', label: t('notice60Days') },
            { value: 'serving', label: t('noticeServing') },
          ]}
        />
      </div>
    </div>
  );
}

interface SocialLinksStripProps {
  readonly extras: SeekerProfileExtras;
  readonly compact?: boolean;
}

export function SocialLinksStrip({ extras, compact = false }: SocialLinksStripProps) {
  const t = useTranslations('SeekerWorkspace');
  const entries = [
    {
      key: 'linkedin',
      label: t('socialLinkedIn'),
      href: safeHttpUrl(extras.linkedinUrl),
      icon: <LinkedInIcon className="h-3.5 w-3.5 text-[#0A66C2]" />,
    },
    {
      key: 'github',
      label: t('socialGitHub'),
      href: safeHttpUrl(extras.githubUrl),
      icon: <GitHubIcon className="h-3.5 w-3.5 text-slate-900" />,
    },
    {
      key: 'portfolio',
      label: t('socialPortfolio'),
      href: safeHttpUrl(extras.portfolioUrl),
      icon: <Globe className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" />,
    },
    {
      key: 'twitter',
      label: t('socialX'),
      href: safeHttpUrl(extras.twitterUrl),
      icon: <XIcon className="h-3 w-3 text-slate-900" />,
    },
    {
      key: 'instagram',
      label: t('socialInstagram'),
      href: safeHttpUrl(extras.instagramUrl),
      icon: <InstagramIcon className="h-3.5 w-3.5 text-[#E1306C]" />,
    },
  ].filter((item): item is typeof item & { href: string } => Boolean(item.href));

  if (entries.length === 0) return null;

  return (
    <div className="flex flex-wrap items-center gap-2">
      {entries.map((item) => (
        <a
          key={item.key}
          href={item.href}
          target="_blank"
          rel="noopener noreferrer"
          className={`inline-flex items-center gap-1.5 rounded-full border border-slate-200/90 bg-white font-semibold text-slate-700 shadow-xs transition-all duration-150 hover:border-slate-300 hover:bg-slate-50 hover:text-slate-900 ${
            compact ? 'min-h-7 px-2.5 text-[11px]' : 'min-h-8 px-3 text-xs'
          }`}
        >
          {item.icon}
          <span>{item.label}</span>
        </a>
      ))}
    </div>
  );
}
