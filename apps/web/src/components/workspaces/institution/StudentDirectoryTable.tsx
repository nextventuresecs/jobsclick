'use client';

import React, { useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';
import { Button } from '@indian-job-portal/ui';
import type { InstitutionStudentApplication } from '@indian-job-portal/validation';
import type { StudentRecordData } from '../../../data/sampleWorkspaces';
import { Search, PlusCircle, Upload, Share2, Users } from 'lucide-react';
import { StudentResume } from './StudentResume';
import { InstitutionMessages } from '../InstitutionMessages';

function StudentApplications({ studentId }: { readonly studentId: string }) {
  const t = useTranslations('InstitutionStudentActivity');
  const [result, setResult] = useState<InstitutionStudentApplication[] | 'error' | null>(null);

  useEffect(() => {
    const request = new AbortController();
    fetch(`/api/bff/profiles/institution/students/${encodeURIComponent(studentId)}/applications`, {
      signal: request.signal,
      cache: 'no-store',
    })
      .then(async (response) => {
        if (!response.ok) throw new Error('Student activity unavailable');
        const data: InstitutionStudentApplication[] = await response.json();
        if (!request.signal.aborted) setResult(data);
      })
      .catch(() => {
        if (!request.signal.aborted) setResult('error');
      });
    return () => request.abort();
  }, [studentId]);

  if (result === null) {
    return (
      <p role="status" className="text-xs text-gray-muted">
        {t('loading')}
      </p>
    );
  }
  if (result === 'error') {
    return (
      <p role="alert" className="text-xs text-red-700">
        {t('error')}
      </p>
    );
  }
  if (!result.length) {
    return <p className="text-xs text-gray-muted">{t('empty')}</p>;
  }
  return (
    <ul className="space-y-1 rounded-xl border border-surface-border bg-white p-3 text-xs text-charcoal">
      {result.map(({ id, jobTitle, status }) => (
        <li key={id}>
          {jobTitle ?? t('unknownJob')} · {t('status', { status })}
        </li>
      ))}
    </ul>
  );
}

interface StudentDirectoryTableProps {
  readonly students: readonly StudentRecordData[];
  readonly totalStudentsCount: number;
  readonly studentSearch: string;
  readonly setStudentSearch: (val: string) => void;
  readonly streamFilter: string;
  readonly setStreamFilter: (val: string) => void;
  readonly statusFilter: string;
  readonly setStatusFilter: (val: string) => void;
  readonly isAddingStudent: boolean;
  readonly onToggleAddStudent: () => void;
  readonly onOpenBulkImport: () => void;
  readonly onMessage?: (id:string)=>void;
  readonly onShareCandidate: (st: StudentRecordData) => void;
}

export function StudentDirectoryTable({
  students,
  totalStudentsCount,
  studentSearch,
  setStudentSearch,
  streamFilter,
  setStreamFilter,
  statusFilter,
  setStatusFilter,
  isAddingStudent,
  onToggleAddStudent,
  onOpenBulkImport,
  onShareCandidate, onMessage,
}: StudentDirectoryTableProps) {
  const t = useTranslations('InstitutionWorkspace');
  const inboxT = useTranslations('workspaceInbox');
  const tp = useTranslations('institutionPolish');
  const activity = useTranslations('InstitutionStudentActivity');
  const workspace = useTranslations('InstitutionStudentWorkspace');
  const [openPanel, setOpenPanel] = useState<{
    id: string;
    panel: 'applications' | 'resume' | 'messages';
  } | null>(null);

  const hasActiveFilters =
    Boolean(studentSearch.trim()) || streamFilter !== 'all' || statusFilter !== 'all';

  const handleClearFilters = () => {
    setStudentSearch('');
    setStreamFilter('all');
    setStatusFilter('all');
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col justify-between gap-4 border-b border-gray-100 pb-4 sm:flex-row sm:items-center">
        <div>
          <h2 className="text-base font-bold text-charcoal-dark">
            {t('studentsHeading')} ({totalStudentsCount})
          </h2>
          <p className="mt-0.5 text-xs text-gray-muted">{t('studentsSubheading')}</p>
        </div>
        <div className="grid grid-cols-2 gap-2 sm:flex sm:items-center">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onToggleAddStudent}
            className="inline-flex min-h-11 items-center justify-center gap-1.5"
          >
            <PlusCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{isAddingStudent ? t('cancel') : t('btnAddStudent')}</span>
          </Button>
          <Button
            type="button"
            variant="primary"
            size="sm"
            onClick={onOpenBulkImport}
            className="inline-flex min-h-11 items-center justify-center gap-1.5"
          >
            <Upload className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{t('btnBulkUploadCsv')}</span>
          </Button>
        </div>
      </div>

      {/* Search & Filters */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
        <div className="relative sm:col-span-6">
          <label htmlFor="student-directory-search" className="sr-only">
            {tp('searchLabel')}
          </label>
          <Search
            className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-muted"
            aria-hidden="true"
          />
          <input
            id="student-directory-search"
            type="search"
            value={studentSearch}
            onChange={(e) => setStudentSearch(e.target.value)}
            placeholder={t('searchStudentPlaceholder')}
            className="min-h-11 w-full rounded-xl border border-surface-border bg-white py-2 pl-10 pr-4 text-xs text-charcoal placeholder:text-gray-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600"
          />
        </div>

        <select
          aria-label={tp('filterStreamLabel')}
          value={streamFilter}
          onChange={(e) => setStreamFilter(e.target.value)}
          className="min-h-11 rounded-xl border border-surface-border bg-white px-3.5 py-2 text-xs font-medium text-charcoal focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 sm:col-span-3"
        >
          <option value="all">{t('filterAllStreams')}</option>
          <option value="mechanical">{tp('streamMechanical')}</option>
          <option value="electrical">{tp('streamElectrical')}</option>
          <option value="machinist">{tp('streamMachinist')}</option>
          <option value="computer">{tp('streamComputer')}</option>
          <option value="civil">{tp('streamCivil')}</option>
        </select>

        <select
          aria-label={tp('filterStatusLabel')}
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="min-h-11 rounded-xl border border-surface-border bg-white px-3.5 py-2 text-xs font-medium text-charcoal focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 sm:col-span-3"
        >
          <option value="all">{t('filterAllStatuses')}</option>
          <option value="Available">{tp('statusAvailable')}</option>
          <option value="Placed">{tp('statusPlaced')}</option>
          <option value="In Process">{tp('statusInProcess')}</option>
        </select>
      </div>

      {totalStudentsCount > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-gray-muted">
          <span className="tabular-nums">
            {tp('showingCount', { shown: students.length, total: totalStudentsCount })}
          </span>
          {hasActiveFilters && (
            <button
              type="button"
              onClick={handleClearFilters}
              className="font-semibold text-brand-orange hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-charcoal"
            >
              {tp('clearFilters')}
            </button>
          )}
        </div>
      )}

      {/* Students List */}
      <div className="space-y-3">
        {students.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-gray-light bg-gray-surface px-4 py-10 text-center">
            <Users className="mb-2 h-8 w-8 text-gray-muted" aria-hidden="true" />
            <h3 className="text-xs font-bold text-charcoal-dark">
              {totalStudentsCount === 0 ? tp('emptyRosterTitle') : tp('emptyFilterTitle')}
            </h3>
            <p className="mt-1 max-w-sm text-xs text-gray-muted">
              {totalStudentsCount === 0 ? tp('emptyRosterDesc') : tp('emptyFilterDesc')}
            </p>
            {totalStudentsCount > 0 && hasActiveFilters && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleClearFilters}
                className="mt-4 min-h-11"
              >
                {tp('clearFilters')}
              </Button>
            )}
          </div>
        ) : (
          students.map((st) => (
            <div
              key={st.id}
              className="flex flex-col justify-between gap-3 rounded-xl border border-surface-border bg-gray-surface/70 p-4 motion-safe:transition-colors hover:bg-white sm:flex-row sm:items-center"
            >
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-sm font-bold text-charcoal-dark">{st.studentName}</h3>
                  <span className="rounded border border-gray-light bg-gray-soft px-2 py-0.5 font-mono text-[11px] text-gray-muted">
                    {tp('rollPrefix')} {st.rollNumber}
                  </span>
                </div>
                <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-gray-muted">
                  <span>{st.stream}</span>
                  <span aria-hidden="true">•</span>
                  <span>{tp('batchOf', { year: st.passingYear })}</span>
                  <span aria-hidden="true">•</span>
                  <span className="font-mono">
                    {st.state === 'invited' ? tp('stateInvited') : tp('stateActive')}
                  </span>
                </p>
                {st.state === 'active' && openPanel?.id === st.id && (
                  <div className="mt-3">
                    {openPanel.panel === 'applications' && (
                      <StudentApplications studentId={st.id} />
                    )}
                    {openPanel.panel === 'resume' && <StudentResume studentId={st.id} />}
                    {openPanel.panel === 'messages' && <InstitutionMessages studentId={st.id} />}
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {st.state === 'active' &&
                  (['applications', 'resume', 'messages'] as const).map((panel) => {
                    const expanded = openPanel?.id === st.id && openPanel.panel === panel;
                    return (
                      <button
                        key={panel}
                        type="button"
                        aria-expanded={expanded}
                        onClick={() => setOpenPanel(expanded ? null : { id: st.id, panel })}
                        className="inline-flex min-h-11 items-center rounded-lg px-2 text-xs font-medium text-teal-700 underline hover:text-teal-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-charcoal"
                      >
                        {panel === 'applications' ? activity(panel) : workspace(panel)}
                      </button>
                    );
                  })}
                <span
                  className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                    st.profileCompleted
                      ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                      : 'border-amber-200 bg-amber-50 text-amber-800'
                  }`}
                >
                  {st.profileCompleted ? tp('profileComplete') : tp('profilePending')}
                </span>

                <span
                  className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${
                    st.placementStatus === 'Placed'
                      ? 'bg-emerald-100 text-emerald-900'
                      : st.placementStatus === 'In Process'
                      ? 'bg-purple-100 text-purple-900'
                      : 'bg-blue-100 text-blue-900'
                  }`}
                >
                  {st.placementStatus === 'Placed'
                    ? tp('statusPlaced')
                    : st.placementStatus === 'In Process'
                    ? tp('statusInProcess')
                    : tp('statusAvailable')}
                </span>

                {onMessage && <Button type="button" variant="outline" size="sm" onClick={()=>onMessage(st.id)}>{inboxT('messages')}</Button>}
                <button
                  type="button"
                  onClick={() => onShareCandidate(st)}
                  aria-label={tp('shareCandidateAria', { name: st.studentName })}
                  title={tp('shareCandidateTitle')}
                  className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg border border-surface-border text-gray-text motion-safe:transition-colors hover:bg-gray-soft hover:text-teal-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-charcoal"
                >
                  <Share2 className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
