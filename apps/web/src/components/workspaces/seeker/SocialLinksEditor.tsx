'use client';

import React, { useId, useState } from 'react';
import { useTranslations } from 'next-intl';
import { Check, Copy, ExternalLink, Globe, X } from 'lucide-react';
import { safeHttpUrl } from '../../../lib/safe-url';
import type {
  EmploymentTypeValue,
  NoticePeriodValue,
  SeekerProfileExtras,
  WorkModeValue,
} from './profileExtras';
import { InlineFieldError } from './InlineFieldError';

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

export function formatSocialDisplayUrl(href: string): string {
  try {
    const parsed = new URL(href);
    const host = parsed.hostname.replace(/^www\./i, '');
    const path = parsed.pathname.replace(/\/+$/, '');
    return path && path !== '/' ? `${host}${path}` : host;
  } catch {
    return href.replace(/^https?:\/\/(www\.)?/i, '').replace(/\/+$/, '');
  }
}

interface SocialLinksFieldsProps {
  readonly extras: SeekerProfileExtras;
  readonly onChange: (patch: Partial<SeekerProfileExtras>) => void;
  readonly errors?: Record<string, string>;
}

export function SocialLinksFields({ extras, onChange, errors }: SocialLinksFieldsProps) {
  const t = useTranslations('SeekerWorkspace');
  const id = useId();
  const inputClass =
    'min-h-11 min-w-0 w-full rounded-xl border border-slate-200 bg-white py-2.5 pl-11 pr-10 text-sm text-slate-900 transition-colors placeholder:text-slate-400 hover:border-slate-300 focus:border-[#C2410C] focus:outline-none focus:ring-2 focus:ring-[#C2410C]/20';
  const errorBorderClass = 'border-red-400 focus:border-red-500 focus:ring-red-500/20';
  const labelClass = 'mb-1.5 block text-xs font-semibold text-slate-700';

  const items = [
    {
      key: 'linkedinUrl' as const,
      label: t('socialLinkedIn'),
      placeholder: 'linkedin.com/in/your-name',
      icon: <LinkedInIcon className="h-4 w-4 text-[#0A66C2]" />,
    },
    {
      key: 'githubUrl' as const,
      label: t('socialGitHub'),
      placeholder: 'github.com/your-username',
      icon: <GitHubIcon className="h-4 w-4 text-slate-800" />,
    },
    {
      key: 'portfolioUrl' as const,
      label: t('socialPortfolio'),
      placeholder: 'your-portfolio.in',
      icon: <Globe className="h-4 w-4 text-emerald-700" aria-hidden="true" />,
    },
    {
      key: 'twitterUrl' as const,
      label: t('socialX'),
      placeholder: 'x.com/your-handle',
      icon: <XIcon className="h-3.5 w-3.5 text-slate-900" />,
    },
    {
      key: 'instagramUrl' as const,
      label: t('socialInstagram'),
      placeholder: 'instagram.com/your-handle',
      icon: <InstagramIcon className="h-4 w-4 text-[#E1306C]" />,
    },
  ] as const;

  return (
    <div className="space-y-4">
      <p className="text-xs leading-relaxed text-slate-500">{t('socialAutoHttpsHint')}</p>
      <div className="space-y-4">
        {items.map((item) => {
          const val = extras[item.key] ?? '';
          const errorMsg = errors?.[item.key];
          const errorId = `${id}-${item.key}-err`;
          return (
            <div key={item.key}>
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
                  value={val}
                  onChange={(e) => onChange({ [item.key]: e.target.value })}
                  placeholder={item.placeholder}
                  aria-invalid={Boolean(errorMsg)}
                  aria-describedby={errorMsg ? errorId : undefined}
                  className={`${inputClass} ${errorMsg ? errorBorderClass : ''}`}
                />
                {val && (
                  <button
                    type="button"
                    aria-label={`${t('socialClearLink')} ${item.label}`}
                    onClick={() => onChange({ [item.key]: '' })}
                    className="absolute right-1.5 top-1/2 grid size-8 -translate-y-1/2 place-items-center rounded-lg text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C2410C]/25"
                  >
                    <X className="h-4 w-4" aria-hidden="true" />
                  </button>
                )}
              </div>
              <InlineFieldError id={errorId} message={errorMsg} />
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function LinkedInCareerExtrasFields({ extras, onChange }: SocialLinksFieldsProps) {
  const t = useTranslations('SeekerWorkspace');

  const employmentOptions: ReadonlyArray<{ value: Exclude<EmploymentTypeValue, ''>; label: string }> = [
    { value: 'full_time', label: t('empFullTime') },
    { value: 'part_time', label: t('empPartTime') },
    { value: 'contract', label: t('empContract') },
    { value: 'internship', label: t('empInternship') },
    { value: 'apprenticeship', label: t('empApprenticeship') },
    { value: 'freelance', label: t('empFreelance') },
  ];

  const workModeOptions: ReadonlyArray<{ value: Exclude<WorkModeValue, ''>; label: string }> = [
    { value: 'onsite', label: t('workModeOnsite') },
    { value: 'hybrid', label: t('workModeHybrid') },
    { value: 'remote', label: t('workModeRemote') },
  ];

  const noticeOptions: ReadonlyArray<{ value: Exclude<NoticePeriodValue, ''>; label: string }> = [
    { value: 'immediate', label: t('noticeImmediate') },
    { value: '15_days', label: t('notice15Days') },
    { value: '30_days', label: t('notice30Days') },
    { value: '60_days', label: t('notice60Days') },
    { value: 'serving', label: t('noticeServing') },
  ];

  const selectedEmpTypes: Exclude<EmploymentTypeValue, ''>[] =
    extras.employmentTypes?.length > 0
      ? extras.employmentTypes
      : extras.employmentType
        ? [extras.employmentType]
        : [];

  const selectedWorkModes: Exclude<WorkModeValue, ''>[] =
    extras.workModes?.length > 0
      ? extras.workModes
      : extras.workMode
        ? [extras.workMode]
        : [];

  const toggleEmpType = (value: Exclude<EmploymentTypeValue, ''>) => {
    const next = selectedEmpTypes.includes(value)
      ? selectedEmpTypes.filter((v) => v !== value)
      : [...selectedEmpTypes, value];
    onChange({ employmentTypes: next, employmentType: next[0] ?? '' });
  };

  const toggleWorkMode = (value: Exclude<WorkModeValue, ''>) => {
    const next = selectedWorkModes.includes(value)
      ? selectedWorkModes.filter((v) => v !== value)
      : [...selectedWorkModes, value];
    onChange({ workModes: next, workMode: next[0] ?? '' });
  };

  const chipClass = (active: boolean) =>
    `inline-flex min-h-11 items-center gap-1.5 rounded-xl border px-3.5 text-sm font-medium transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C2410C]/25 ${
      active
        ? 'border-[#C2410C] bg-orange-50 text-[#9A3412]'
        : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50'
    }`;

  return (
    <div className="space-y-6">
      <fieldset className="space-y-2.5">
        <legend className="text-xs font-semibold text-slate-700">
          {t('employmentTypeLabel')}
        </legend>
        <div className="flex flex-wrap gap-2">
          {employmentOptions.map((opt) => {
            const active = selectedEmpTypes.includes(opt.value);
            return (
              <button
                key={opt.value}
                type="button"
                aria-pressed={active}
                onClick={() => toggleEmpType(opt.value)}
                className={chipClass(active)}
              >
                {active && <Check className="h-4 w-4 shrink-0" aria-hidden="true" />}
                <span>{opt.label}</span>
              </button>
            );
          })}
        </div>
      </fieldset>

      <fieldset className="space-y-2.5 border-t border-slate-100 pt-5">
        <legend className="text-xs font-semibold text-slate-700">
          {t('workModeLabel')}
        </legend>
        <div className="flex flex-wrap gap-2">
          {workModeOptions.map((opt) => {
            const active = selectedWorkModes.includes(opt.value);
            return (
              <button
                key={opt.value}
                type="button"
                aria-pressed={active}
                onClick={() => toggleWorkMode(opt.value)}
                className={chipClass(active)}
              >
                {active && <Check className="h-4 w-4 shrink-0" aria-hidden="true" />}
                <span>{opt.label}</span>
              </button>
            );
          })}
        </div>
      </fieldset>

      <fieldset className="space-y-2.5 border-t border-slate-100 pt-5">
        <legend className="text-xs font-semibold text-slate-700">
          {t('noticePeriodLabel')}
        </legend>
        <div className="flex flex-wrap gap-2">
          {noticeOptions.map((opt) => {
            const active = extras.noticePeriod === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                aria-pressed={active}
                onClick={() => onChange({ noticePeriod: active ? '' : opt.value })}
                className={chipClass(active)}
              >
                {active && <Check className="h-4 w-4 shrink-0" aria-hidden="true" />}
                <span>{opt.label}</span>
              </button>
            );
          })}
        </div>
      </fieldset>
    </div>
  );
}

interface SocialLinksStripProps {
  readonly extras: SeekerProfileExtras;
  readonly compact?: boolean;
  readonly variant?: 'pills' | 'cards';
}

export function SocialLinksStrip({
  extras,
  compact = false,
  variant = 'pills',
}: SocialLinksStripProps) {
  const t = useTranslations('SeekerWorkspace');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const entries = [
    {
      key: 'linkedin',
      label: t('socialLinkedIn'),
      href: safeHttpUrl(extras.linkedinUrl),
      icon: <LinkedInIcon className="h-4 w-4 text-[#0A66C2]" />,
      tint: 'bg-sky-50',
    },
    {
      key: 'github',
      label: t('socialGitHub'),
      href: safeHttpUrl(extras.githubUrl),
      icon: <GitHubIcon className="h-4 w-4 text-slate-900" />,
      tint: 'bg-slate-100',
    },
    {
      key: 'portfolio',
      label: t('socialPortfolio'),
      href: safeHttpUrl(extras.portfolioUrl),
      icon: <Globe className="h-4 w-4 text-emerald-700" aria-hidden="true" />,
      tint: 'bg-emerald-50',
    },
    {
      key: 'twitter',
      label: t('socialX'),
      href: safeHttpUrl(extras.twitterUrl),
      icon: <XIcon className="h-3.5 w-3.5 text-slate-900" />,
      tint: 'bg-slate-100',
    },
    {
      key: 'instagram',
      label: t('socialInstagram'),
      href: safeHttpUrl(extras.instagramUrl),
      icon: <InstagramIcon className="h-4 w-4 text-[#E1306C]" />,
      tint: 'bg-rose-50',
    },
  ].filter((item): item is typeof item & { href: string } => Boolean(item.href));

  if (entries.length === 0) return null;

  const handleCopy = async (key: string, href: string) => {
    if (!navigator.clipboard?.writeText) return;
    try {
      await navigator.clipboard.writeText(href);
      setCopiedKey(key);
      setTimeout(() => {
        setCopiedKey((prev) => (prev === key ? null : prev));
      }, 2000);
    } catch {
      // Clipboard permission denied
    }
  };

  if (variant === 'cards') {
    return (
      <div className="divide-y divide-slate-100">
        {entries.map((item) => {
          const copied = copiedKey === item.key;
          return (
            <div
              key={item.key}
              className="flex items-center justify-between gap-3 py-3 first:pt-1 last:pb-1"
            >
              <a
                href={item.href}
                target="_blank"
                rel="noopener noreferrer"
                className="group flex min-w-0 flex-1 items-center gap-3 rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C2410C]/25"
              >
                <span className={`grid size-10 shrink-0 place-items-center rounded-xl ${item.tint}`}>
                  {item.icon}
                </span>
                <span className="min-w-0">
                  <span className="block text-sm font-semibold text-slate-900 group-hover:text-[#C2410C]">
                    {item.label}
                  </span>
                  <span className="block truncate text-xs text-slate-500">
                    {formatSocialDisplayUrl(item.href)}
                  </span>
                </span>
              </a>

              <div className="flex shrink-0 items-center gap-1">
                <button
                  type="button"
                  aria-label={`${copied ? t('socialCopied') : t('socialCopyLink')} ${item.label}`}
                  title={copied ? t('socialCopied') : t('socialCopyLink')}
                  onClick={() => void handleCopy(item.key, item.href)}
                  className="inline-flex size-10 items-center justify-center rounded-full text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C2410C]/25"
                >
                  {copied ? (
                    <Check className="h-4 w-4 text-emerald-600" aria-hidden="true" />
                  ) : (
                    <Copy className="h-4 w-4" aria-hidden="true" />
                  )}
                </button>
                <a
                  href={item.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={`${t('socialOpenLink')} ${item.label}`}
                  title={t('socialOpenLink')}
                  className="inline-flex size-10 items-center justify-center rounded-full text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C2410C]/25"
                >
                  <ExternalLink className="h-4 w-4" aria-hidden="true" />
                </a>
              </div>
            </div>
          );
        })}
      </div>
    );
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      {entries.map((item) => (
        <a
          key={item.key}
          href={item.href}
          target="_blank"
          rel="noopener noreferrer"
          className={`inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white font-semibold text-slate-700 transition-colors hover:border-slate-300 hover:bg-slate-50 hover:text-slate-900 ${
            compact ? 'min-h-8 px-2.5 text-xs' : 'min-h-9 px-3 text-xs'
          }`}
        >
          {item.icon}
          <span>{item.label}</span>
        </a>
      ))}
    </div>
  );
}
