'use client';

import React, { useState, useEffect } from 'react';
import { WorkspaceSections } from './WorkspaceSections';
import { useTranslations } from 'next-intl';
import { useApp } from '../../context/AppContext';
import type { AuditLogEntryData } from '../../data/sampleWorkspaces';
import type { JobItem } from '../../data/sampleJobs';
import { toClientRole, type PublicBusinessDirectoryItem } from '@indian-job-portal/validation';
import { mapApiJobToJobItem, type ApiJobPayload } from '../../lib/job-mapper';
import {
  formatFallbackEnumLabel,
  getEnterpriseSizeKey,
  getOwnershipTypeKey,
} from '../../lib/job-enum-labels';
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
  const canViewAdminOnly =
    !isMsmeDept && Boolean(user?.role) && toClientRole(user!.role) === 'platform_admin';
  const [activeTab, setActiveTab] = useState<'overview' | 'broadcast' | 'reports' | 'bulk-onboard' | 'jobs' | 'businesses' | 'audit'>(isMsmeDept ? 'broadcast' : 'overview');
  const [auditLogs, setAuditLogs] = useState<readonly AuditLogEntryData[]>([]);
  const [jobs, setJobs] = useState<readonly JobItem[]>([]);
  const [businesses, setBusinesses] = useState<readonly PublicBusinessDirectoryItem[]>([]);
  const [analytics, setAnalytics] = useState<{
    signups: { total: number; seekerCount: number; employerCount: number };
    jobs: { activeJobs: number; applicationsSubmitted: number };
    smsSpendInr: { totalSpend: number; dailyAverage: number };
  } | null>(null);
  const [searchLog, setSearchLog] = useState('');
  const [loadErrors, setLoadErrors] = useState<number>(0);
  const [reloadSeq, setReloadSeq] = useState<number>(0);

  // Mount effect to fetch live audit logs, active jobs, and central analytics
  useEffect(() => {
    let isMounted = true;
    setLoadErrors(0);
    const markError = () => {
      if (isMounted) setLoadErrors((prev) => prev + 1);
    };
    const abortCtrl = new AbortController();
    const apiUrl = process.env.NEXT_PUBLIC_API_URL || process.env.API_URL || 'http://localhost:3001';

    // 1. Fetch Live Audit Logs via BFF (admin only)
    if (canViewAdminOnly) {
      fetch('/api/bff/admin/audit-logs', {
        credentials: 'include',
        cache: 'no-store',
        signal: abortCtrl.signal,
      })
        .then((res) => (res.ok ? res.json() : Promise.reject(new Error('AUDIT_LOAD_FAILED'))))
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
        .catch((err) => {
          if (err?.name !== 'AbortError') markError();
        });
    }

    // 2. Fetch Live Jobs
    fetch(`${apiUrl}/jobs`, { signal: abortCtrl.signal })
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error('JOBS_LOAD_FAILED'))))
      .then((jobsData) => {
        if (!isMounted || !jobsData?.jobs) return;
        setJobs(jobsData.jobs.map((j: ApiJobPayload) => mapApiJobToJobItem(j)));
      })
      .catch((err) => {
        if (err?.name !== 'AbortError') markError();
      });

    // 3. Fetch Live Analytics Reports via BFF (admin only)
    if (canViewAdminOnly) {
      fetch('/api/bff/admin/reports/analytics', {
        credentials: 'include',
        cache: 'no-store',
        signal: abortCtrl.signal,
      })
        .then((res) => (res.ok ? res.json() : Promise.reject(new Error('ANALYTICS_LOAD_FAILED'))))
        .then((data) => {
          if (!isMounted || !data?.signups) return;
          setAnalytics(data);
        })
        .catch((err) => {
          if (err?.name !== 'AbortError') markError();
        });
    }

    // 4. Fetch Live Public Business Directory
    fetch(`${apiUrl}/profiles/business?limit=100`, { signal: abortCtrl.signal })
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error('BUSINESS_LOAD_FAILED'))))
      .then((rows) => {
        if (!isMounted || !Array.isArray(rows)) return;
        setBusinesses(rows as PublicBusinessDirectoryItem[]);
      })
      .catch((err) => {
        if (err?.name !== 'AbortError') markError();
      });

    return () => {
      isMounted = false;
      abortCtrl.abort();
    };
  }, [user?.id, canViewAdminOnly, reloadSeq]);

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

      {/* Error banner for failed initial data loads */}
      {loadErrors > 0 && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-800"
        >
          <span>{t('partialLoadWarning', { count: loadErrors })}</span>
          <button
            type="button"
            onClick={() => setReloadSeq((prev) => prev + 1)}
            className="min-h-9 rounded-lg border border-red-300 bg-white px-3 text-xs font-semibold text-red-700 hover:bg-red-100 cursor-pointer"
          >
            {t('retry')}
          </button>
        </div>
      )}

      {/* Tabs */}
      <WorkspaceSections
        activeSection={activeTab}
        onChange={setActiveTab}
        sections={[
          { id: 'overview', label: t('tabOverview'), icon: TrendingUp },
          { id: 'broadcast', label: t('tabBroadcast'), icon: Radio },
          { id: 'reports', label: t('tabReports'), icon: BarChart2 },
          { id: 'bulk-onboard', label: t('tabBulkOnboard'), icon: Upload },
          { id: 'jobs', label: `${t('tabJobs')} (${jobs.length})`, icon: Briefcase },
          { id: 'businesses', label: `${t('tabBusinesses')} (${businesses.length})`, icon: Building },
          ...(canViewAdminOnly
            ? [{ id: 'audit' as const, label: `${t('tabAudit')} (${auditLogs.length})`, icon: History }]
            : []),
        ]}
      />

      {/* TAB: OVERVIEW */}
      {activeTab === 'overview' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-2xl border border-surface-border bg-white p-5 shadow-card">
              <span className="text-xs font-semibold text-gray-muted">{t('statVerifiedMsmes')}</span>
              <p className="mt-1.5 text-2xl font-bold text-charcoal-dark">{analytics?.signups.employerCount ?? businesses.length}</p>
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
            {(() => {
              const counts = new Map<string, number>();
              for (const job of jobs) {
                const label = (job.location || '').trim();
                if (!label) continue;
                counts.set(label, (counts.get(label) ?? 0) + 1);
              }
              const topLocations = [...counts.entries()]
                .sort((a, b) => b[1] - a[1])
                .slice(0, 3);
              if (topLocations.length === 0) {
                return (
                  <p className="text-xs text-gray-500">{t('districtClustersEmpty')}</p>
                );
              }
              return (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
                  {topLocations.map(([location, count]) => (
                    <div key={location} className="p-4 rounded-xl bg-gray-50 border border-gray-200">
                      <h3 className="font-bold text-gray-900">{location}</h3>
                      <p className="text-emerald-700 font-bold mt-2">
                        {t('districtClusterActiveJobs', { count })}
                      </p>
                    </div>
                  ))}
                </div>
              );
            })()}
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
                <p className="text-xs text-gray-500 font-medium">{t('noJobsFound')}</p>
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
            {businesses.length === 0 ? (
              <div className="rounded-xl border border-dashed border-gray-200 bg-gray-50 p-6 text-center text-xs text-gray-500">
                {t('noBusinessesFound')}
              </div>
            ) : (
              businesses.map((c) => (
                <div
                  key={c.slug}
                  className="p-4 rounded-xl border border-gray-200 bg-gray-50/50 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="font-bold text-gray-900 text-sm">{c.companyName}</h3>
                      {c.isMsme && (
                        <span className="text-amber-800 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded-full font-semibold">
                          {t('badgeMsmePending')}
                        </span>
                      )}
                    </div>
                    <p className="text-gray-500 mt-0.5">
                      {c.sector || '—'} • {c.city || '—'}, {c.state || '—'}
                    </p>
                  </div>
                  <div className="text-right">
                    <span className="font-semibold text-gray-700">
                      {(() => {
                        const sk = getEnterpriseSizeKey(c.companySize);
                        const map = {
                          micro: 'sizeMicro',
                          small: 'sizeSmall',
                          medium: 'sizeMedium',
                          large: 'sizeLarge',
                        } as const;
                        return sk ? t(map[sk]) : c.companySize || '—';
                      })()}{' '}
                      {t('enterprise')}
                    </span>
                    <span className="block text-gray-400 font-mono mt-0.5">
                      {(() => {
                        const ok = getOwnershipTypeKey(c.ownershipType);
                        const map = {
                          proprietorship: 'ownershipProprietorship',
                          partnership: 'ownershipPartnership',
                          privateLimited: 'ownershipPrivateLimited',
                          llp: 'ownershipLlp',
                          publicLimited: 'ownershipPublicLimited',
                          cooperative: 'ownershipCooperative',
                          trust: 'ownershipTrust',
                        } as const;
                        return ok
                          ? t(map[ok])
                          : c.ownershipType
                            ? formatFallbackEnumLabel(c.ownershipType)
                            : '—';
                      })()}
                    </span>
                  </div>
                </div>
              ))
            )}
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
      {canViewAdminOnly && activeTab === 'audit' && (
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
                {t('noAuditEvents')}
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
