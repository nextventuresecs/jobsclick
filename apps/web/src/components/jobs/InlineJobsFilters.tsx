'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { ChevronDown, SlidersHorizontal, X } from 'lucide-react';

export interface InlineFilterOption {
  readonly value: string;
  readonly label: string;
}

interface InlineJobsFiltersProps {
  readonly jobsPath: string;
  readonly filterLabel: string;
  readonly applyFiltersLabel: string;
  readonly resetFiltersLabel: string;
  readonly closeFiltersLabel: string;
  readonly sectorsLabel: string;
  readonly allCategoriesLabel: string;
  readonly jobTypeLabel: string;
  readonly allTypesLabel: string;
  readonly minimumPayLabel: string;
  readonly anyPayLabel: string;
  readonly selectedCategory: string;
  readonly selectedEmploymentType: string;
  readonly selectedMinPay: string;
  readonly categoryOptions: readonly InlineFilterOption[];
  readonly employmentOptions: readonly InlineFilterOption[];
  readonly minPayOptions: readonly InlineFilterOption[];
  readonly activeCount: number;
  readonly hasActiveFilters: boolean;
}

const pillSelectClass =
  'min-h-12 h-12 cursor-pointer appearance-none rounded-full border border-[#E8C8AB] bg-white/95 pl-3.5 pr-8 text-xs font-semibold text-[#5C3A21] shadow-xs transition-colors hover:border-[#D7A981] hover:bg-white focus:border-[#C2410C] focus:outline-none focus:ring-2 focus:ring-[#C2410C]/20';

export function InlineJobsFilters({
  jobsPath,
  filterLabel,
  applyFiltersLabel,
  resetFiltersLabel,
  closeFiltersLabel,
  sectorsLabel,
  allCategoriesLabel,
  jobTypeLabel,
  allTypesLabel,
  minimumPayLabel,
  anyPayLabel,
  selectedCategory,
  selectedEmploymentType,
  selectedMinPay,
  categoryOptions,
  employmentOptions,
  minPayOptions,
  activeCount,
  hasActiveFilters,
}: InlineJobsFiltersProps) {
  const [open, setOpen] = useState(false);

  return (
    <div className="relative z-10 mt-3 flex flex-wrap items-center gap-2 lg:max-w-[78%]">
      {!open ? (
        <button
          key="filters-toggle"
          type="button"
          aria-expanded={false}
          onClick={(e) => {
            e.preventDefault();
            setOpen(true);
          }}
          className="inline-flex min-h-12 shrink-0 cursor-pointer items-center gap-2 rounded-full border border-[#E8C8AB] bg-white/90 px-3.5 text-xs font-semibold text-[#5C3A21] shadow-xs transition-colors hover:bg-white focus:border-[#C2410C] focus:outline-none focus:ring-2 focus:ring-[#C2410C]/20"
        >
          <SlidersHorizontal aria-hidden="true" className="h-3.5 w-3.5 text-[#C2410C]" />
          <span>{filterLabel}</span>
          {activeCount > 0 && (
            <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-[#C2410C] px-1.5 text-[11px] font-bold text-white">
              {activeCount}
            </span>
          )}
        </button>
      ) : (
        /* Filter button converts into Apply filters button (distinct key prevents click-through form submit) */
        <button
          key="filters-apply"
          type="submit"
          className="inline-flex min-h-12 shrink-0 cursor-pointer items-center justify-center rounded-full bg-[#C2410C] px-4 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-[#9A3412] focus:outline-none focus:ring-2 focus:ring-[#C2410C]/30 focus:ring-offset-1"
        >
          {applyFiltersLabel}
        </button>
      )}

      {/* Keep selects mounted inside the GET form so SSR/search preserve active filters */}
      <div className={open ? 'contents' : 'hidden'}>
        {/* Filter options in a horizontal sequence to the right, pill layout without icons */}
        <div className="relative shrink-0">
          <label htmlFor="jobs-category" className="sr-only">
            {sectorsLabel}
          </label>
          <select
            id="jobs-category"
            name="category"
            defaultValue={selectedCategory}
            className={pillSelectClass}
          >
            <option value="">{allCategoriesLabel}</option>
            {categoryOptions.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
          <ChevronDown
            aria-hidden="true"
            className="pointer-events-none absolute right-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#8C5A34]"
          />
        </div>

        <div className="relative shrink-0">
          <label htmlFor="jobs-type" className="sr-only">
            {jobTypeLabel}
          </label>
          <select
            id="jobs-type"
            name="employmentType"
            defaultValue={selectedEmploymentType}
            className={pillSelectClass}
          >
            <option value="">{allTypesLabel}</option>
            {employmentOptions.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
          <ChevronDown
            aria-hidden="true"
            className="pointer-events-none absolute right-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#8C5A34]"
          />
        </div>

        <div className="relative shrink-0">
          <label htmlFor="jobs-pay" className="sr-only">
            {minimumPayLabel}
          </label>
          <select
            id="jobs-pay"
            name="minPay"
            defaultValue={selectedMinPay}
            className={pillSelectClass}
          >
            <option value="">{anyPayLabel}</option>
            {minPayOptions.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
          <ChevronDown
            aria-hidden="true"
            className="pointer-events-none absolute right-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#8C5A34]"
          />
        </div>

        {/* Reset filters at end of sequence without any border or background */}
        {hasActiveFilters && (
          <Link
            href={jobsPath}
            className="inline-flex min-h-12 shrink-0 items-center px-2 text-xs font-semibold text-[#5C3A21] transition-colors hover:text-[#111827] focus:outline-none focus:ring-2 focus:ring-[#C2410C]/25 rounded-full"
          >
            {resetFiltersLabel}
          </Link>
        )}

        {/* Close expanded filter sequence */}
        <button
          key="filters-close"
          type="button"
          aria-label={closeFiltersLabel}
          title={closeFiltersLabel}
          onClick={(e) => {
            e.preventDefault();
            setOpen(false);
          }}
          className="inline-flex size-12 shrink-0 cursor-pointer items-center justify-center rounded-full text-[#5C3A21] transition-colors hover:bg-white/80 hover:text-[#111827] focus:outline-none focus:ring-2 focus:ring-[#C2410C]/25"
        >
          <X aria-hidden="true" className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
