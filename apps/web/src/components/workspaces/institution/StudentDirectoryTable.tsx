'use client';

import React, { useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';
import { Button } from '@indian-job-portal/ui';
import type { StudentRecordData } from '../../../data/sampleWorkspaces';
import { Search, PlusCircle, Upload, Share2 } from 'lucide-react';
import { StudentResume } from './StudentResume';
import { InstitutionMessages } from '../InstitutionMessages';

type StudentApplication = { id: string; jobTitle: string | null; status: string };

function StudentApplications({ studentId }: { studentId: string }) {
  const t = useTranslations('InstitutionStudentActivity');
  const [result, setResult] = useState<StudentApplication[] | 'error' | null>(null);

  useEffect(() => {
    const request = new AbortController();
    fetch(`/api/bff/profiles/institution/students/${encodeURIComponent(studentId)}/applications`, {
      signal: request.signal,
      cache: 'no-store',
    }).then(async (response) => {
      if (!response.ok) throw new Error('Student activity unavailable');
      const data: StudentApplication[] = await response.json();
      if (!request.signal.aborted) setResult(data);
    }).catch(() => {
      if (!request.signal.aborted) setResult('error');
    });
    return () => request.abort();
  }, [studentId]);

  if (result === null) return <p role="status">{t('loading')}</p>;
  if (result === 'error') return <p role="alert">{t('error')}</p>;
  if (!result.length) return <p>{t('empty')}</p>;
  return <ul className="space-y-1">{result.map(({ id, jobTitle, status }) => (
    <li key={id}>{jobTitle ?? t('unknownJob')} · {t('status', { status })}</li>
  ))}</ul>;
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
  onShareCandidate,
}: StudentDirectoryTableProps) {
  const activity = useTranslations('InstitutionStudentActivity');
  const workspace = useTranslations('InstitutionStudentWorkspace');
  const [open, setOpen] = useState<{ id: string; panel: 'applications' | 'resume' | 'messages' } | null>(null);
  const t = useTranslations('InstitutionWorkspace');

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-4 border-b border-gray-100 gap-4">
        <div>
          <h2 className="text-base font-bold text-gray-900">{t('studentsHeading')} ({totalStudentsCount})</h2>
          <p className="text-xs text-gray-500 mt-0.5">{t('studentsSubheading')}</p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onToggleAddStudent}
            className="inline-flex items-center gap-1.5"
          >
            <PlusCircle className="w-4 h-4" />
            <span>{isAddingStudent ? t('cancel') : t('btnAddStudent')}</span>
          </Button>
          <Button
            type="button"
            variant="primary"
            size="sm"
            onClick={onOpenBulkImport}
            className="inline-flex items-center gap-1.5"
          >
            <Upload className="w-4 h-4" />
            <span>{t('btnBulkUploadCsv')}</span>
          </Button>
        </div>
      </div>

      {/* Search & Filters */}
      <div className="flex flex-col gap-3 sm:flex-row">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-muted" aria-hidden="true" />
          <input
            type="text"
            value={studentSearch}
            onChange={(e) => setStudentSearch(e.target.value)}
            placeholder={t('searchStudentPlaceholder')}
            className="min-h-11 w-full rounded-xl border border-surface-border bg-white pl-10 pr-4 py-2 text-xs text-charcoal placeholder:text-gray-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600"
          />
        </div>

        <select
          aria-label="Filter by stream"
          value={streamFilter}
          onChange={(e) => setStreamFilter(e.target.value)}
          className="min-h-11 rounded-xl border border-surface-border bg-white px-3.5 py-2 text-xs font-medium text-charcoal focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600"
        >
          <option value="all">{t('filterAllStreams')}</option>
          <option value="mechanical">Mechanical & Automobile</option>
          <option value="electrical">Electrical & Electronics</option>
          <option value="machinist">Machinist & Fitter</option>
          <option value="computer">Computer & IT (COPA/BCA)</option>
          <option value="civil">Civil & Surveying</option>
        </select>

        <select
          aria-label="Filter by status"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="min-h-11 rounded-xl border border-surface-border bg-white px-3.5 py-2 text-xs font-medium text-charcoal focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600"
        >
          <option value="all">{t('filterAllStatuses')}</option>
          <option value="Available">Available for Placement</option>
          <option value="Placed">Placed</option>
          <option value="In Process">Interview in Process</option>
        </select>
      </div>

      {/* Students List */}
      <div className="space-y-3">
        {students.length === 0 ? (
          <div className="rounded-xl border border-dashed border-gray-light bg-gray-surface px-4 py-10 text-center text-xs font-medium text-gray-muted">
            No students match your active filters or search criteria.
          </div>
        ) : (
          students.map((st) => (
            <div
              key={st.id}
              className="flex flex-col justify-between gap-3 rounded-xl border border-surface-border bg-gray-surface/70 p-4 transition-colors duration-150 hover:bg-white sm:flex-row sm:items-center"
            >
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-sm font-bold text-gray-900">{st.studentName}</h3>
                  <span className="text-[11px] font-mono text-gray-500 bg-gray-100 px-2 py-0.5 rounded border border-gray-200">
                    Roll: {st.rollNumber}
                  </span>
                </div>
                <p className="text-xs text-gray-500 mt-1 flex flex-wrap items-center gap-2">
                  <span>{st.stream}</span>
                  <span>•</span>
                  <span>Batch of {st.passingYear}</span>
                  <span>•</span>
                  <span className="font-mono text-gray-400">
                    {st.state === 'invited' ? 'Invited (Pending OTP Claim)' : 'Active Profile'}
                  </span>
                </p>
                {st.state === 'active' && open?.id === st.id && <div className="mt-2 text-sm">
                  {open.panel === 'applications' && <StudentApplications studentId={st.id} />}
                  {open.panel === 'resume' && <StudentResume studentId={st.id} />}
                  {open.panel === 'messages' && <InstitutionMessages studentId={st.id} />}
                </div>}
              </div>

              <div className="flex flex-wrap items-center gap-3 shrink-0">
                {st.state === 'active' && (['applications', 'resume', 'messages'] as const).map((panel) => {
                  const expanded = open?.id === st.id && open.panel === panel;
                  return <button key={panel} type="button" className="min-h-11 text-sm underline" aria-expanded={expanded}
                    onClick={() => setOpen(expanded ? null : { id: st.id, panel })}>
                    {panel === 'applications' ? activity(panel) : workspace(panel)}
                  </button>;
                })}
                <span
                  className={`text-[11px] font-semibold px-2.5 py-0.5 rounded-full ${
                    st.profileCompleted
                      ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                      : 'bg-amber-50 text-amber-800 border border-amber-200'
                  }`}
                >
                  {st.profileCompleted ? 'Profile Complete' : 'Profile Pending'}
                </span>

                <span
                  className={`text-xs font-bold px-2.5 py-0.5 rounded-full ${
                    st.placementStatus === 'Placed'
                      ? 'bg-emerald-100 text-emerald-900'
                      : st.placementStatus === 'In Process'
                      ? 'bg-purple-100 text-purple-900'
                      : 'bg-blue-100 text-blue-900'
                  }`}
                >
                  {st.placementStatus}
                </span>

                <button
                  type="button"
                  onClick={() => onShareCandidate(st)}
                  className="p-1.5 rounded-lg border border-gray-200 text-gray-600 hover:text-teal-700 hover:bg-gray-100 transition-colors"
                  title="Share Profile Link to Employer (PII Protected)"
                >
                  <Share2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
