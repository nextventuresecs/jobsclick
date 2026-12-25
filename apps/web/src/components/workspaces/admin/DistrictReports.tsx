'use client';

import React, { useState, useMemo, useEffect } from 'react';
import { useTranslations } from 'next-intl';
import {
  BarChart2,
  Building2,
  Briefcase,
  CheckCircle,
  ShieldCheck,
  Search,
  ArrowUpDown,
} from 'lucide-react';
import type { DistrictReportItem } from '@indian-job-portal/validation';

export interface DistrictReportsProps {
  readonly initialData?: DistrictReportItem[];
}

export function DistrictReports({ initialData }: DistrictReportsProps) {
  const t = useTranslations('DistrictReports');
  const [data, setData] = useState<DistrictReportItem[]>(initialData ?? []);
  const [isLoading, setIsLoading] = useState(!initialData);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState<'district' | 'msmes' | 'jobs' | 'hires'>('hires');
  const [sortAsc, setSortAsc] = useState(false);

  useEffect(() => {
    if (initialData) {
      setData(initialData);
      setIsLoading(false);
      return;
    }

    let isMounted = true;
    const abortCtrl = new AbortController();
    setIsLoading(true);
    setLoadError(null);

    fetch('/api/bff/admin/reports/district-employment', {
      credentials: 'include',
      cache: 'no-store',
      signal: abortCtrl.signal,
    })
      .then(async (res) => {
        if (!res.ok) {
          throw new Error(`Failed to load district reports (${res.status})`);
        }
        return res.json();
      })
      .then((payload) => {
        if (!isMounted) return;
        const rows = Array.isArray(payload) ? payload : Array.isArray(payload?.data) ? payload.data : [];
        setData(rows as DistrictReportItem[]);
      })
      .catch((err) => {
        if (!isMounted || err?.name === 'AbortError') return;
        setLoadError(err instanceof Error ? err.message : t('loadError'));
      })
      .finally(() => {
        if (isMounted) setIsLoading(false);
      });

    return () => {
      isMounted = false;
      abortCtrl.abort();
    };
  }, [initialData]);

  // Totals
  const totals = useMemo(() => {
    return data.reduce(
      (acc, item) => ({
        msmes: acc.msmes + item.onboardedMsmes,
        jobs: acc.jobs + item.activeJobs,
        hires: acc.hires + item.totalHires,
      }),
      { msmes: 0, jobs: 0, hires: 0 },
    );
  }, [data]);

  // Max values for relative bar chart scaling
  const maxHires = useMemo(() => Math.max(...data.map((d) => d.totalHires), 1), [data]);
  const maxJobs = useMemo(() => Math.max(...data.map((d) => d.activeJobs), 1), [data]);

  const filteredAndSorted = useMemo(() => {
    let result = data.filter((item) =>
      item.district.toLowerCase().includes(searchQuery.trim().toLowerCase()),
    );

    result = [...result].sort((a, b) => {
      let valA: string | number = a.district;
      let valB: string | number = b.district;

      if (sortBy === 'msmes') {
        valA = a.onboardedMsmes;
        valB = b.onboardedMsmes;
      } else if (sortBy === 'jobs') {
        valA = a.activeJobs;
        valB = b.activeJobs;
      } else if (sortBy === 'hires') {
        valA = a.totalHires;
        valB = b.totalHires;
      }

      if (typeof valA === 'string') {
        return sortAsc
          ? valA.localeCompare(valB as string)
          : (valB as string).localeCompare(valA);
      }
      return sortAsc
        ? (valA as number) - (valB as number)
        : (valB as number) - (valA as number);
    });

    return result;
  }, [data, searchQuery, sortBy, sortAsc]);

  const toggleSort = (column: 'district' | 'msmes' | 'jobs' | 'hires') => {
    if (sortBy === column) {
      setSortAsc(!sortAsc);
    } else {
      setSortBy(column);
      setSortAsc(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="bg-gradient-to-r from-blue-50 to-indigo-50 rounded-2xl p-6 border border-blue-200">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-blue-600 text-white flex items-center justify-center font-bold">
              <BarChart2 className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-gray-900">{t('title')}</h2>
              <p className="text-xs text-gray-600 mt-0.5">{t('subtitle')}</p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 text-xs text-blue-800 bg-blue-100/60 px-3 py-1.5 rounded-xl border border-blue-200 self-start sm:self-auto">
            <ShieldCheck className="w-4 h-4 text-blue-700" />
            <span className="font-semibold">{t('privacyNotice')}</span>
          </div>
        </div>
      </div>

      {loadError && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-700" role="alert">
          {loadError}
        </div>
      )}

      {isLoading && (
        <div className="rounded-xl border border-blue-100 bg-blue-50/50 px-4 py-3 text-xs text-blue-700">
          {t('loading')}
        </div>
      )}

      {/* Aggregate KPI Stat Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
        {/* Total Districts */}
        <div className="bg-white p-5 rounded-2xl border border-gray-200 shadow-xs">
          <span className="text-xs font-semibold text-gray-500">{t('statTotalDistricts')}</span>
          <p className="text-2xl font-bold text-gray-900 mt-1">{data.length}</p>
          <span className="text-[11px] text-gray-400 mt-1 block">{t('activeDistrictClusters')}</span>
        </div>

        {/* Total MSMEs */}
        <div className="bg-white p-5 rounded-2xl border border-gray-200 shadow-xs">
          <span className="text-xs font-semibold text-gray-500 flex items-center gap-1">
            <Building2 className="w-3.5 h-3.5 text-orange-600" />
            {t('statTotalMsmes')}
          </span>
          <p className="text-2xl font-bold text-gray-900 mt-1">
            {totals.msmes.toLocaleString('en-IN')}
          </p>
          <span className="text-[11px] text-emerald-600 font-semibold mt-1 block">
            {t('udyamVerifiedCategorized')}
          </span>
        </div>

        {/* Total Active Jobs */}
        <div className="bg-white p-5 rounded-2xl border border-gray-200 shadow-xs">
          <span className="text-xs font-semibold text-gray-500 flex items-center gap-1">
            <Briefcase className="w-3.5 h-3.5 text-blue-600" />
            {t('statTotalJobs')}
          </span>
          <p className="text-2xl font-bold text-gray-900 mt-1">
            {totals.jobs.toLocaleString('en-IN')}
          </p>
          <span className="text-[11px] text-blue-600 font-semibold mt-1 block">
            {t('liveOpenings')}
          </span>
        </div>

        {/* Verified Hires */}
        <div className="bg-white p-5 rounded-2xl border border-gray-200 shadow-xs">
          <span className="text-xs font-semibold text-gray-500 flex items-center gap-1">
            <CheckCircle className="w-3.5 h-3.5 text-emerald-600" />
            {t('statTotalHires')}
          </span>
          <p className="text-2xl font-bold text-emerald-700 mt-1">
            {totals.hires.toLocaleString('en-IN')}
          </p>
          <span className="text-[11px] text-emerald-600 font-semibold mt-1 block">
            {t('conversionRate', { rate: ((totals.hires / Math.max(totals.jobs, 1)) * 100).toFixed(1) })}
          </span>
        </div>
      </div>

      {/* Visual Chart Bars & Data Table Container */}
      <div className="overflow-hidden rounded-2xl border border-surface-border bg-white shadow-card">
        {/* Table Controls */}
        <div className="flex flex-col items-center justify-between gap-3 border-b border-gray-light p-4 sm:flex-row">
          <div className="relative w-full sm:w-72">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-muted" aria-hidden="true" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={t('searchPlaceholder')}
              aria-label={t('searchPlaceholder')}
              className="min-h-11 w-full rounded-xl border border-surface-border bg-gray-surface pl-10 pr-3.5 py-2 text-xs text-charcoal placeholder:text-gray-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
            />
          </div>

          <div className="text-xs font-medium text-gray-muted">
            {t('showingCount', { filtered: filteredAndSorted.length, total: data.length })}
          </div>
        </div>

        {/* Table / Visualization */}
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left">
            <thead>
              <tr className="border-b border-gray-light bg-gray-surface text-xs font-semibold uppercase tracking-wider text-gray-muted">
                <th
                  scope="col"
                  onClick={() => toggleSort('district')}
                  className="py-3 px-4 cursor-pointer hover:bg-gray-100 transition-colors"
                >
                  <div className="flex items-center gap-1">
                    <span>{t('colDistrict')}</span>
                    <ArrowUpDown className="w-3 h-3 text-gray-400" />
                  </div>
                </th>
                <th
                  scope="col"
                  onClick={() => toggleSort('msmes')}
                  className="py-3 px-4 cursor-pointer hover:bg-gray-100 transition-colors"
                >
                  <div className="flex items-center gap-1">
                    <span>{t('colMsmes')}</span>
                    <ArrowUpDown className="w-3 h-3 text-gray-400" />
                  </div>
                </th>
                <th
                  scope="col"
                  onClick={() => toggleSort('jobs')}
                  className="py-3 px-4 cursor-pointer hover:bg-gray-100 transition-colors"
                >
                  <div className="flex items-center gap-1">
                    <span>{t('colJobs')}</span>
                    <ArrowUpDown className="w-3 h-3 text-gray-400" />
                  </div>
                </th>
                <th
                  scope="col"
                  onClick={() => toggleSort('hires')}
                  className="py-3 px-4 cursor-pointer hover:bg-gray-100 transition-colors"
                >
                  <div className="flex items-center gap-1">
                    <span>{t('colHires')}</span>
                    <ArrowUpDown className="w-3 h-3 text-gray-400" />
                  </div>
                </th>
                <th scope="col" className="py-3 px-4">
                  <span>{t('colImpact')}</span>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 text-xs text-gray-700">
              {filteredAndSorted.map((item) => {
                const hireBarPercent = Math.round((item.totalHires / maxHires) * 100);
                const jobBarPercent = Math.round((item.activeJobs / maxJobs) * 100);

                return (
                  <tr key={item.district} className="hover:bg-blue-50/30 transition-colors">
                    {/* District */}
                    <td className="py-3.5 px-4 font-bold text-gray-900">
                      {item.district}
                    </td>

                    {/* Onboarded MSMEs */}
                    <td className="py-3.5 px-4">
                      <span className="font-semibold text-gray-800">
                        {item.onboardedMsmes.toLocaleString('en-IN')}
                      </span>
                    </td>

                    {/* Active Jobs */}
                    <td className="py-3.5 px-4">
                      <span className="font-semibold text-blue-700">
                        {item.activeJobs.toLocaleString('en-IN')}
                      </span>
                    </td>

                    {/* Total Hires */}
                    <td className="py-3.5 px-4">
                      <div className="flex items-center gap-1.5">
                        <span className="font-bold text-emerald-700">
                          {item.displayHires ?? item.totalHires.toLocaleString('en-IN')}
                        </span>
                        {item.suppressedHires && (
                          <span
                            title="Statistical Disclosure Control: masked to protect privacy in low-volume districts"
                            className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-semibold bg-amber-50 text-amber-700 border border-amber-200"
                          >
                            SDC
                          </span>
                        )}
                      </div>
                    </td>

                    {/* Visual Progress Bar */}
                    <td className="py-3.5 px-4 w-72">
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between text-[10px] text-gray-500 font-mono">
                          <span>{t('hiresShort')} {item.totalHires}</span>
                          <span>{t('jobsShort')} {item.activeJobs}</span>
                        </div>
                        {/* Dual bar: Blue = Open Jobs, Green = Realized Hires */}
                        <div className="h-2.5 w-full bg-gray-100 rounded-full overflow-hidden flex">
                          <div
                            className="bg-emerald-500 h-full transition-all duration-500 rounded-l-full"
                            style={{ width: `${Math.min(100, hireBarPercent)}%` }}
                            title={`Hires: ${item.totalHires}`}
                          />
                          <div
                            className="bg-blue-300 h-full transition-all duration-500 rounded-r-full"
                            style={{ width: `${Math.max(0, jobBarPercent - hireBarPercent)}%` }}
                            title={`Remaining Active Openings: ${Math.max(0, item.activeJobs - item.totalHires)}`}
                          />
                        </div>
                      </div>
                    </td>
                  </tr>
                );
              })}
              {filteredAndSorted.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-8 px-4 text-center text-xs text-gray-muted">
                    {t('showingCount', { filtered: 0, total: data.length })}
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
