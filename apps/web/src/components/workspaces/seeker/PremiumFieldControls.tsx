'use client';

import React from 'react';
import { Award, Building2, Calendar, ChevronDown, GraduationCap } from 'lucide-react';

interface PremiumSelectOption {
  readonly value: string;
  readonly label: string;
}

interface PremiumSelectProps {
  readonly id: string;
  readonly label: string;
  readonly value: string;
  readonly onChange: (value: string) => void;
  readonly options: readonly PremiumSelectOption[];
  readonly placeholder?: string;
  readonly required?: boolean;
  readonly disabled?: boolean;
  readonly className?: string;
}

/**
 * Refined native-backed select with custom chevron affordance,
 * crisp hairline border, soft shadow, and high-contrast focus ring.
 */
export function PremiumSelect({
  id,
  label,
  value,
  onChange,
  options,
  placeholder,
  required,
  disabled,
  className = '',
}: PremiumSelectProps) {
  return (
    <div className={className}>
      <label htmlFor={id} className="mb-1.5 block text-xs font-semibold text-slate-700">
        {label} {required && <span className="text-red-500">*</span>}
      </label>
      <div className="relative">
        <select
          id={id}
          value={value}
          required={required}
          disabled={disabled}
          onChange={(e) => onChange(e.target.value)}
          className="min-h-11 w-full appearance-none rounded-xl border border-slate-200 bg-white py-2.5 pl-3.5 pr-10 text-sm font-medium text-slate-900 shadow-xs transition-all hover:border-slate-300 focus:border-[#C2410C] focus:outline-none focus:ring-2 focus:ring-[#C2410C]/20 disabled:cursor-not-allowed disabled:bg-slate-50 disabled:text-slate-400 cursor-pointer"
        >
          {placeholder !== undefined && <option value="">{placeholder}</option>}
          {options.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>
        <ChevronDown
          aria-hidden="true"
          className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
        />
      </div>
    </div>
  );
}

interface PremiumDateFieldProps {
  readonly id: string;
  readonly label: string;
  readonly value: string;
  readonly onChange: (value: string) => void;
  readonly type?: 'date' | 'month';
  readonly autoComplete?: string;
  readonly disabled?: boolean;
  readonly required?: boolean;
  readonly className?: string;
}

/**
 * Refined date / month picker input with leading calendar icon,
 * tabular numerals, crisp hairline border, and smooth focus ring.
 */
export function PremiumDateField({
  id,
  label,
  value,
  onChange,
  type = 'date',
  autoComplete,
  disabled,
  required,
  className = '',
}: PremiumDateFieldProps) {
  return (
    <div className={className}>
      <label htmlFor={id} className="mb-1.5 block text-xs font-semibold text-slate-700">
        {label} {required && <span className="text-red-500">*</span>}
      </label>
      <div className="relative">
        <Calendar
          aria-hidden="true"
          className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
        />
        <input
          id={id}
          type={type}
          autoComplete={autoComplete}
          value={value}
          disabled={disabled}
          required={required}
          onChange={(e) => onChange(e.target.value)}
          className="min-h-11 w-full rounded-xl border border-slate-200 bg-white py-2.5 pl-10 pr-3.5 text-sm font-medium tabular-nums text-slate-900 shadow-xs transition-all hover:border-slate-300 focus:border-[#C2410C] focus:outline-none focus:ring-2 focus:ring-[#C2410C]/20 disabled:cursor-not-allowed disabled:bg-slate-50 disabled:text-slate-400"
        />
      </div>
    </div>
  );
}

interface EntityLogoPlaceholderProps {
  readonly kind: 'company' | 'institution' | 'certification';
  readonly name?: string;
  readonly logoUrl?: string;
  readonly size?: 'sm' | 'md' | 'lg';
}

const ENTITY_TONE = {
  company: 'border-orange-200/70 bg-orange-50/80 text-[#C2410C]',
  institution: 'border-sky-200/70 bg-sky-50/80 text-sky-700',
  certification: 'border-emerald-200/70 bg-emerald-50/80 text-emerald-700',
} as const;

const SIZE_CLASS = {
  sm: 'size-9 rounded-lg text-xs',
  md: 'size-11 rounded-xl text-sm',
  lg: 'size-12 rounded-xl text-sm',
} as const;

function getMonogram(name?: string): string {
  if (!name) return '';
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return '';
  if (words.length === 1) return (words[0] ?? '').slice(0, 2).toUpperCase();
  return `${words[0]?.[0] ?? ''}${words[1]?.[0] ?? ''}`.toUpperCase();
}

/**
 * Clean LinkedIn-style square emblem placeholder for companies,
 * institutions, and certification issuers. Displays the monogram
 * when a name is typed, or a crisp domain icon otherwise.
 */
export function EntityLogoPlaceholder({
  kind,
  name,
  logoUrl,
  size = 'md',
}: EntityLogoPlaceholderProps) {
  const monogram = getMonogram(name);
  const tone = ENTITY_TONE[kind];
  const dims = SIZE_CLASS[size];

  if (logoUrl) {
    return (
      <div
        className={`grid shrink-0 place-items-center overflow-hidden border border-slate-200/80 bg-white shadow-xs ${dims}`}
      >
        <img src={logoUrl} alt={name || kind} className="h-full w-full object-cover" />
      </div>
    );
  }

  return (
    <div
      aria-hidden="true"
      className={`grid shrink-0 place-items-center border font-bold tracking-tight shadow-xs ${tone} ${dims}`}
    >
      {monogram ? (
        <span>{monogram}</span>
      ) : kind === 'company' ? (
        <Building2 className="h-4 w-4" />
      ) : kind === 'institution' ? (
        <GraduationCap className="h-4 w-4" />
      ) : (
        <Award className="h-4 w-4" />
      )}
    </div>
  );
}
