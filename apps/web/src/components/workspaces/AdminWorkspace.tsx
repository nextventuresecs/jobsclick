'use client';

import React, { useState, useEffect } from 'react';
import { useTranslations } from 'next-intl';
import { useApp } from '../../context/AppContext';
import type { AuditLogEntryData } from '../../data/sampleWorkspaces';
import type { JobItem } from '../../data/sampleJobs';
import { SAMPLE_COMPANIES } from '../../data/sampleCompanies';
import { mapApiJobToJobItem, type ApiJobPayload } from '../../lib/job-mapper';
import { CategoryBadge } from '@indian-job-portal/ui';
import { MsmeBroadcastConsole } from "./admin/MsmeBroadcastConsole";
import { DistrictReports } from "./admin/DistrictReports";
import { BulkEmployerOnboardPanel } from "./admin/BulkEmployerOnboardPanel";
import {
  Radio,
  BarChart2,
  ShieldCheck,
  Building,
  Briefcase,
  History,
  TrendingUp,
  Search,
  Lock,
  Upload,
} from 'lucide-react';

export function AdminWorkspace({ isMsmeDept = false }: { readonly isMsmeDept?: boolean }) {
  const t = useTranslations('AdminWorkspace');
  const { user } = useApp();
  const [activeTab, setActiveTab] = useState<'overview' | 'broadcast' | 'reports' | 'bulk-onboard' | 'jobs' | 'businesses' | 'audit'>(isMsmeDept ? 'broadcast' : 'overview');
  const [auditLogs, setAuditLogs] = useState<readonly AuditLogEntryData[]>([]);
  const [jobs, setJobs] = useState<readonly JobItem[]>([]);
  const [analytics, setAnalytics] = useState<{
    signups: { total: number; seekerCount: number; employerCount: number };
    jobs: { activeJobs: number; applicationsSubmitted: number };
    smsSpendInr: { totalSpend: number; dailyAverage: number };
  } | null>(null);
  const [searchLog, setSearchLog] = useState('');

  // Mount effect to fetch live audit logs, active jobs, and central analytics
  useEffect(() => {
    let isMounted = true;
    const abortCtrl = new AbortController();
    const apiUrl = process.env.NEXT_PUBLIC_API_URL || process.env.API_URL || 'http://localhost:3001';

    // 1. Fetch Live Audit Logs via BFF
    fetch('/api/bff/admin/audit-logs', {
      credentials: 'include',
      cache: 'no-store',
      signal: abortCtrl.signal,
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((logs) => {
        if (!isMounted || !Array.isArray(logs)) return;
        const mappedLogs: AuditLogEntryData[] = logs.map((l: {
          id: string;
          actorId?: string;
          action: string;
          meta?: Record<string, unknown>;
          createdAt?: string;
        }) => ({
          id: l.id,
          timestamp: (l.createdAt ? l.createdAt.split('T')[0] : '') || new Date().toISOString().split('T')[0] || '2026-10-28',
          actor: l.actorId || 'system',
          role: 'admin',
          action: l.action,
          details: l.meta ? JSON.stringify(l.meta) : 'System event recorded',
          status: 'success',
        }));
        setAuditLogs(mappedLogs);
      })
      .catch(() => {});

    // 2. Fetch Live Jobs
    fetch(`${apiUrl}/jobs`, { signal: abortCtrl.signal })
      .then((res) => (res.ok ? res.json() : null))
      .then((jobsData) => {
        if (!isMounted || !jobsData?.jobs) return;
        setJobs(jobsData.jobs.map((j: ApiJobPayload) => mapApiJobToJobItem(j)));
      })
      .catch(() => {});

    // 3. Fetch Live Analytics Reports via BFF
    fetch('/api/bff/admin/reports/analytics', {
      credentials: 'include',
      cache: 'no-store',
      signal: abortCtrl.signal,
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!isMounted || !data?.signups) return;
        setAnalytics(data);
      })
      .catch(() => {});

    return () => {
      isMounted = false;
      abortCtrl.abort();
    };
  }, [user?.id]);

  const filteredLogs = auditLogs.filter((l) => {
    if (!searchLog.trim()) return true;
    const q = searchLog.toLowerCase();
    return (
      l.actor.toLowerCase().includes(q) ||
      l.action.toLowerCase().includes(q) ||
      l.details.toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex flex-col justify-between gap-5 rounded-2xl border border-surface-border bg-white p-5 shadow-card sm:flex-row sm:items-center sm:p-6">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-xl font-bold text-charcoal-dark sm:text-2xl">
              {isMsmeDept ? t('titleMsme') : t('titleCentralOps')}
            </h1>
            <span className="inline-flex items-center gap-1 rounded-full border border-purple-200 bg-purple-50 px-2.5 py-0.5 text-[11px] font-semibold text-purple-800">
              <ShieldCheck className="h-3.5 w-3.5 text-purple-600" aria-hidden="true" />
              <span>{t('stateAuthorized')}</span>
            </span>
          </div>
          <p className="mt-1 text-xs text-gray-muted">
            {t('subheading')}
          </p>
        </div>

        <div className="font-mono text-xs text-gray-muted sm:text-right">
          <span>{t('securityProtocol')}</span>
          <span className="block font-semibold text-emerald-700">{t('candidatePiiMasked')}</span>
        </div>
      </div>

      {/* Tabs */}
      <nav aria-label="Admin workspace sections" className="flex items-center gap-1 overflow-x-auto border-b border-surface-border">
        {([
          { id: 'overview', label: t('tabOverview'), icon: TrendingUp },
          { id: 'broadcast', label: t('tabBroadcast'), icon: Radio },
          { id: 'reports', label: t('tabReports'), icon: BarChart2 },
          { id: 'bulk-onboard', label: t('tabBulkOnboard'), icon: Upload },
          { id: 'jobs', label: `${t('tabJobs')} (${jobs.length})`, icon: Briefcase },
          { id: 'businesses', label: `${t('tabBusinesses')} (${SAMPLE_COMPANIES.length})`, icon: Building },
          { id: 'audit', label: `${t('tabAudit')} (${auditLogs.length})`, icon: History },
        ] as const).map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              aria-current={isActive ? 'page' : undefined}
              className={`min-h-11 flex items-center gap-2 rounded-t-lg border-b-2 px-4 py-2.5 text-xs font-semibold whitespace-nowrap transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-orange/40 ${
                isActive
                  ? 'border-brand-orange bg-brand-orange-subtle/60 text-brand-orange'
                  : 'border-transparent text-gray-muted hover:border-gray-light hover:text-charcoal'
              }`}
            >
              <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </nav>

      {/* TAB: OVERVIEW */}
      {activeTab === 'overview' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-2xl border border-surface-border bg-white p-5 shadow-card">
              <span className="text-xs font-semibold text-gray-muted">{t('statVerifiedMsmes')}</span>
              <p className="mt-1.5 text-2xl font-bold text-charcoal-dark">{analytics?.signups.employerCount ?? SAMPLE_COMPANIES.length}</p>
              <p className="mt-1 text-xs text-gray-muted">{t('statUdyamValidated')}</p>
            </div>
            <div className="rounded-2xl border border-surface-border bg-white p-5 shadow-card">
              <span className="text-xs font-semibold text-gray-muted">{t('statActiveJobs')}</span>
              <p className="mt-1.5 text-2xl font-bold text-blue-700">{analytics?.jobs.activeJobs ?? jobs.length}</p>
              <p className="mt-1 text-xs text-gray-muted">{t('statAcrossSectors')}</p>
            </div>
            <div className="rounded-2xl border border-surface-border bg-white p-5 shadow-card">
              <span className="text-xs font-semibold text-gray-muted">{t('statAuditEvents')}</span>
              <p className="mt-1.5 text-2xl font-bold text-purple-700">{auditLogs.length}</p>
              <p className="mt-1 text-xs text-gray-muted">{t('statAppendOnly')}</p>
            </div>
            <div className="rounded-2xl border border-surface-border bg-white p-5 shadow-card">
              <span className="text-xs font-semibold text-gray-muted">{t('statHardInvariant6')}</span>
              <div className="mt-2 flex items-center gap-1.5 text-xs font-semibold text-emerald-700">
                <Lock className="h-4 w-4" aria-hidden="true" />
                <span>{t('statNonEditable')}</span>
              </div>
              <p className="mt-1 text-xs text-gray-muted">{t('statCryptoLock')}</p>
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-gray-200 p-6 shadow-xs">
            <h2 className="text-sm font-bold text-gray-900 mb-3">{t('headingDistrictClusters')}</h2>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
              <div className="p-4 rounded-xl bg-gray-50 border border-gray-200">
                <h3 className="font-bold text-gray-900">{t('puneClusterTitle')}</h3>
                <p className="text-gray-500 mt-1">{t('puneClusterSub')}</p>
                <p className="text-emerald-700 font-bold mt-2">{t('puneClusterJobs')}</p>
              </div>
              <div className="p-4 rounded-xl bg-gray-50 border border-gray-200">
                <h3 className="font-bold text-gray-900">{t('blrClusterTitle')}</h3>
                <p className="text-gray-500 mt-1">{t('blrClusterSub')}</p>
                <p className="text-purple-700 font-bold mt-2">{t('blrClusterJobs')}</p>
              </div>
              <div className="p-4 rounded-xl bg-gray-50 border border-gray-200">
                <h3 className="font-bold text-gray-900">{t('delhiClusterTitle')}</h3>
                <p className="text-gray-500 mt-1">{t('delhiClusterSub')}</p>
                <p className="text-blue-700 font-bold mt-2">{t('delhiClusterJobs')}</p>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB: JOBS */}
      {activeTab === 'jobs' && (
        <div className="bg-white rounded-2xl border border-gray-200 p-6 shadow-xs space-y-4">
          <div className="flex items-center justify-between pb-4 border-b border-gray-100">
            <div>
              <h2 className="text-base font-bold text-gray-900">{t('jobsModerationTitle')}</h2>
              <p className="text-xs text-gray-500 mt-0.5">
                {t('jobsModerationDesc')}
              </p>
            </div>
          </div>

          <div className="divide-y divide-gray-100">
            {jobs.length === 0 ? (
              <div className="text-center py-8 bg-gray-50 rounded-xl border border-dashed border-gray-200">
                <p className="text-xs text-gray-500 font-medium">No live vacancies registered on the portal yet.</p>
              </div>
            ) : (
              jobs.map((job) => (
                <div key={job.id} className="py-4 flex items-center justify-between gap-4">
                  <div>
                    <div className="flex items-center gap-2 mb-1">
                      <CategoryBadge category={job.category} />
                      <span className="text-[11px] font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full">
                        {t('badgeCompliant')}
                      </span>
                    </div>
                    <h3 className="text-sm font-bold text-gray-900">{job.title}</h3>
                    <p className="text-xs text-gray-500 mt-0.5">
                      {job.companyName} • ₹{(job.salaryMin / 1000).toFixed(0)}k - ₹{(job.salaryMax / 1000).toFixed(0)}{t('perMonth')} • {job.location}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-xs text-gray-400 font-mono">ID: {job.id}</span>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* TAB: BUSINESSES */}
      {activeTab === 'businesses' && (
        <div className="bg-white rounded-2xl border border-gray-200 p-6 shadow-xs space-y-4">
          <div className="pb-4 border-b border-gray-100">
            <h2 className="text-base font-bold text-gray-900">{t('msmeDirectoryTitle')}</h2>
            <p className="text-xs text-gray-500 mt-0.5">
              {t('msmeDirectoryDesc')}
            </p>
          </div>

          <div className="space-y-3">
            {SAMPLE_COMPANIES.map((c) => (
              <div
                key={c.id}
                className="p-4 rounded-xl border border-gray-200 bg-gray-50/50 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="font-bold text-gray-900 text-sm">{c.name}</h3>
                    <span className="text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full font-semibold">
                      {t('badgeUdyamVerified')}
                    </span>
                  </div>
                  <p className="text-gray-500 mt-0.5">
                    {t('udyamLabel')} <span className="font-mono text-gray-700 font-semibold">{c.udyamNumber}</span> • {c.sector} • {c.city}, {c.state}
                  </p>
                </div>
                <div className="text-right">
                  <span className="font-semibold text-gray-700">{c.enterpriseSize} {t('enterprise')}</span>
                  <span className="block text-gray-400 font-mono mt-0.5">{c.ownershipType}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB: MSME BROADCAST CONSOLE */}
      {activeTab === 'broadcast' && <MsmeBroadcastConsole />}

      {/* TAB: DISTRICT EMPLOYMENT REPORTS */}
      {activeTab === 'reports' && <DistrictReports />}

      {/* TAB: MSME BULK EMPLOYER ONBOARDING */}
      {activeTab === 'bulk-onboard' && <BulkEmployerOnboardPanel headingLevel="h2" />}

      {/* TAB: AUDIT LOG (Hard Invariant #6) */}
      {activeTab === 'audit' && (
        <div className="bg-white rounded-2xl border border-gray-200 p-6 shadow-xs space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-gray-100">
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base font-bold text-gray-900">{t('auditTrailTitle')}</h2>
                <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 rounded-full">
                  <Lock className="w-3.5 h-3.5 text-emerald-600" />
                  <span>{t('auditBadge')}</span>
                </span>
              </div>
              <p className="text-xs text-gray-500 mt-1">
                {t('auditTrailDesc')}
              </p>
            </div>

            <div className="relative">
              <Search className="w-3.5 h-3.5 text-gray-400 absolute left-3 top-3" />
              <input
                type="text"
                placeholder={t('searchAuditPlaceholder')}
                value={searchLog}
                onChange={(e) => setSearchLog(e.target.value)}
                className="pl-8 pr-3 py-1.5 text-xs rounded-xl border border-gray-300 focus:ring-2 focus:ring-[#F97316] focus:outline-hidden"
              />
            </div>
          </div>

          <div className="border border-gray-200 rounded-xl overflow-hidden divide-y divide-gray-100 text-xs font-mono">
            {filteredLogs.length === 0 ? (
              <div className="p-8 text-center text-gray-400 font-sans text-xs">
                No audit trail events found.
              </div>
            ) : (
              filteredLogs.map((log) => (
                <div key={log.id} className="p-4 bg-white flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="text-gray-400 font-normal">{log.timestamp}</span>
                      <span className="font-bold text-gray-900">{log.action}</span>
                      <span className="px-1.5 py-0.5 bg-gray-100 text-gray-700 rounded text-[10px] uppercase">
                        {log.role}
                      </span>
                    </div>
                    <p className="text-gray-600 font-sans text-xs">{log.details}</p>
                  </div>
                  <div className="text-right shrink-0">
                    <span className="text-[11px] font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full">
                      {t('integrityVerified')}
                    </span>
                    <span className="block text-[10px] text-gray-400 mt-1">{t('byActor')} {log.actor}</span>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
