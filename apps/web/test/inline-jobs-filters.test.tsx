import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const hookState: { states: unknown[]; idx: number } = { states: [], idx: 0 };

vi.mock('react', async () => {
  const actual = await vi.importActual<typeof import('react')>('react');
  const useState = (initial: unknown) => {
    const i = hookState.idx++;
    if (!(i in hookState.states)) {
      hookState.states[i] = typeof initial === 'function' ? (initial as () => unknown)() : initial;
    }
    const setState = (next: unknown) => {
      hookState.states[i] =
        typeof next === 'function' ? (next as (prev: unknown) => unknown)(hookState.states[i]) : next;
    };
    return [hookState.states[i], setState];
  };
  return {
    ...actual,
    default: { ...actual, useState },
    useState,
  };
});

vi.mock('next/link', () => ({
  default: ({ children, ...props }: { children: React.ReactNode; href: string }) =>
    React.createElement('a', props, children),
}));

import { InlineJobsFilters } from '../src/components/jobs/InlineJobsFilters';

function findElements(
  node: React.ReactNode,
  predicate: (el: React.ReactElement<Record<string, unknown>>) => boolean,
  found: Array<React.ReactElement<Record<string, unknown>>> = [],
): Array<React.ReactElement<Record<string, unknown>>> {
  if (!node || typeof node !== 'object') return found;
  if (Array.isArray(node)) {
    for (const child of node) findElements(child, predicate, found);
    return found;
  }
  if (React.isValidElement(node)) {
    const el = node as React.ReactElement<Record<string, unknown>>;
    if (predicate(el)) found.push(el);
    findElements(el.props['children'] as React.ReactNode, predicate, found);
  }
  return found;
}

function render(hasActiveFilters = true) {
  hookState.idx = 0;
  return InlineJobsFilters({
    jobsPath: '/jobs',
    filterLabel: 'Filters',
    applyFiltersLabel: 'Apply filters',
    resetFiltersLabel: 'Reset filters',
    closeFiltersLabel: 'Close filters',
    sectorsLabel: 'Sectors',
    allCategoriesLabel: 'All Sectors',
    jobTypeLabel: 'Job Type',
    allTypesLabel: 'All Types',
    minimumPayLabel: 'Minimum monthly pay',
    anyPayLabel: 'Any pay',
    selectedCategory: 'manufacturing',
    selectedEmploymentType: '',
    selectedMinPay: '',
    categoryOptions: [{ value: 'manufacturing', label: 'Manufacturing' }],
    employmentOptions: [{ value: 'Full-time', label: 'Full-time' }],
    minPayOptions: [{ value: '10000', label: '₹10,000+' }],
    activeCount: hasActiveFilters ? 1 : 0,
    hasActiveFilters,
  });
}

describe('InlineJobsFilters', () => {
  beforeEach(() => {
    hookState.states = [];
    hookState.idx = 0;
  });

  it('uses distinct keys between Filters toggle and Apply filters submit to prevent click-through submit, and expands selects inline', () => {
    const collapsed = render(true);
    const toggleBtn = findElements(collapsed, (el) => el.type === 'button')[0];
    expect(toggleBtn).toBeDefined();
    expect(toggleBtn!.props['type']).toBe('button');
    expect(toggleBtn!.key).toBe('filters-toggle');

    const preventDefault = vi.fn();
    (toggleBtn!.props['onClick'] as (e: { preventDefault: () => void }) => void)({
      preventDefault,
    });
    expect(preventDefault).toHaveBeenCalledTimes(1);

    const expanded = render(true);
    const applyBtn = findElements(expanded, (el) => el.type === 'button')[0];
    expect(applyBtn).toBeDefined();
    expect(applyBtn!.props['type']).toBe('submit');
    expect(applyBtn!.key).toBe('filters-apply');
    expect(applyBtn!.key).not.toBe(toggleBtn!.key);

    const seqWrapper = findElements(expanded, (el) => el.props['className'] === 'contents');
    expect(seqWrapper).toHaveLength(1);
    const selects = findElements(seqWrapper[0], (el) => el.type === 'select');
    expect(selects).toHaveLength(3);

    // Clicking Close collapses back to the Filters toggle pill
    const closeBtn = findElements(
      expanded,
      (el) => el.type === 'button' && el.props['aria-label'] === 'Close filters',
    )[0];
    expect(closeBtn).toBeDefined();
    expect(closeBtn!.props['type']).toBe('button');
    const closePreventDefault = vi.fn();
    (closeBtn!.props['onClick'] as (e: { preventDefault: () => void }) => void)({
      preventDefault: closePreventDefault,
    });
    expect(closePreventDefault).toHaveBeenCalledTimes(1);

    const reCollapsed = render(true);
    const toggleAgain = findElements(reCollapsed, (el) => el.type === 'button')[0];
    expect(toggleAgain!.key).toBe('filters-toggle');
  });
});
