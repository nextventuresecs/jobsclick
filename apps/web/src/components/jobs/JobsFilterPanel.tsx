'use client';

import React from 'react';
import Link from 'next/link';
import { RotateCcw, SlidersHorizontal } from 'lucide-react';

export interface SectorOption {
  readonly value: string;
  readonly label: string;
}

export interface SectorGroup {
  readonly label: string;
  readonly options: readonly SectorOption[];
}

export interface SelectOption {
  readonly value: string;
  readonly label: string;
}

interface JobsFilterPanelProps {
  readonly extraFilters: readonly { name: string; label: string; selected: string; options: readonly SelectOption[] }[];
  readonly anyValue: string;
  readonly filterLabel: string;
  readonly sectorsLabel: string;
  readonly allCategoriesLabel: string;
  readonly jobTypeLabel: string;
  readonly allTypesLabel: string;
  readonly minimumPayLabel: string;
  readonly anyPayLabel: string;
  readonly applyFiltersLabel: string;
  readonly resetFiltersLabel: string;
  readonly jobsPath: string;
  readonly selectedCategory: string;
  readonly selectedEmploymentType: string;
  readonly selectedMinPay: string;
  readonly hasActiveSearchOrFilter: boolean;
  readonly sectorGroups: readonly SectorGroup[];
  readonly employmentOptions: readonly SelectOption[];
  readonly minPayOptions: readonly SelectOption[];
}

const focusClass =
  'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-charcoal';
const selectClass =
  'h-12 w-full min-w-0 cursor-pointer rounded-xl border border-surface-border bg-surface-muted px-3.5 py-0 text-sm font-medium leading-[46px] text-charcoal motion-safe:transition-colors hover:border-gray-300 focus-visible:border-brand-orange focus-visible:bg-white ' +
  focusClass;

export function JobsFilterPanel({
  extraFilters, anyValue, filterLabel,
  sectorsLabel,
  allCategoriesLabel,
  jobTypeLabel,
  allTypesLabel,
  minimumPayLabel,
  anyPayLabel,
  applyFiltersLabel,
  resetFiltersLabel,
  jobsPath,
  selectedCategory,
  selectedEmploymentType,
  selectedMinPay,
  hasActiveSearchOrFilter,
  sectorGroups,
  employmentOptions,
  minPayOptions,
}: JobsFilterPanelProps) {
  return (
    <div className="border-t border-surface-border pt-3.5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <span className="inline-flex items-center gap-2 text-sm font-semibold text-charcoal-dark">
          <SlidersHorizontal aria-hidden="true" className="h-4 w-4 text-brand-orange" />
          {filterLabel}
        </span>

        {hasActiveSearchOrFilter && (
          <Link
            href={jobsPath}
            className={
              'inline-flex min-h-11 items-center gap-1.5 rounded-xl px-3 text-xs font-semibold text-brand-orange hover:bg-brand-orange-subtle ' +
              focusClass
            }
          >
            <RotateCcw aria-hidden="true" className="h-3.5 w-3.5" />
            <span>{resetFiltersLabel}</span>
          </Link>
        )}
      </div>

      <fieldset
        className="mt-3"
      >
        <legend className="sr-only">{filterLabel}</legend>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 lg:items-end">
          <div>
            <label
              htmlFor="jobs-category"
              className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-gray-text"
            >
              {sectorsLabel}
            </label>
            <select
              id="jobs-category"
              name="category"
              defaultValue={selectedCategory}
              className={selectClass}
            >
              <option value="">{allCategoriesLabel}</option>
              {sectorGroups.map((group) => (
                <optgroup key={group.label} label={group.label}>
                  {group.options.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="jobs-type"
              className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-gray-text"
            >
              {jobTypeLabel}
            </label>
            <select
              id="jobs-type"
              name="employmentType"
              defaultValue={selectedEmploymentType}
              className={selectClass}
            >
              <option value="">{allTypesLabel}</option>
              {employmentOptions.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="jobs-pay"
              className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-gray-text"
            >
              {minimumPayLabel}
            </label>
            <select
              id="jobs-pay"
              name="minPay"
              defaultValue={selectedMinPay}
              className={selectClass}
            >
              <option value="">{anyPayLabel}</option>
              {minPayOptions.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          {extraFilters.map(filter => (
            <label key={filter.name} className="block min-w-0">
              <span className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-gray-text">{filter.label}</span>
              <select className={selectClass} name={filter.name} defaultValue={filter.selected}>
                <option value="">{anyValue}</option>
                {filter.options.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
              </select>
            </label>
          ))}
          <button
            type="submit"
            className={
              'inline-flex h-12 w-full cursor-pointer items-center justify-center rounded-xl bg-charcoal-dark px-5 text-sm font-semibold text-white shadow-xs motion-safe:transition-colors hover:bg-black lg:w-auto ' +
              focusClass
            }
          >
            {applyFiltersLabel}
          </button>
        </div>
      </fieldset>
    </div>
  );
}
