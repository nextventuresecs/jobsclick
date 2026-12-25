'use client';

import React, { useState, useMemo, useEffect } from 'react';
import { useTranslations } from 'next-intl';
import { Button } from '@indian-job-portal/ui';
import type {
  InstitutionProfileData,
  StudentRecordData,
  CorporateTieUpData,
  PlacementApplicationRecord,
} from '../../../data/sampleWorkspaces';
import {
  filterStudentsMultiSelect,
  maskContactNumber,
  maskEmailAddress,
} from './studentUtils';
import {
  Users,
  Briefcase,
  Building2,
  Award,
  Search,
  Filter,
  CheckCircle2,
  Clock,
  ShieldCheck,
  PlusCircle,
  X,
  FileCheck,
  CheckSquare,
  Square,
  Sparkles,
  Send,
  FileText,
  Printer,
} from 'lucide-react';

interface PlacementDashboardProps {
  readonly institution: InstitutionProfileData;
  readonly students: readonly StudentRecordData[];
  readonly onUpdateStudents?: (students: readonly StudentRecordData[]) => void;
  readonly tieUps?: readonly CorporateTieUpData[];
  readonly onUpdateTieUps?: (tieUps: readonly CorporateTieUpData[]) => void;
  readonly applications?: readonly PlacementApplicationRecord[];
  readonly onUpdateApplications?: (applications: readonly PlacementApplicationRecord[]) => void;
}

const modalInputClass =
  'min-h-11 w-full rounded-xl border border-gray-300 bg-white px-3 py-2 text-xs text-charcoal-dark focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500';

export function PlacementDashboard({
  institution,
  students,
  onUpdateStudents,
  tieUps: externalTieUps,
  onUpdateTieUps,
  applications: externalApplications,
  onUpdateApplications,
}: PlacementDashboardProps) {
  const t = useTranslations('PlacementDashboard');
  const tp = useTranslations('institutionPolish');

  // Local student state with fallback if parent didn't pass update callback
  const [localStudentList, setLocalStudentList] = useState<readonly StudentRecordData[]>(students);
  useEffect(() => {
    setLocalStudentList(students);
  }, [students]);

  const studentList = onUpdateStudents ? students : localStudentList;
  const updateStudents = (newStudents: readonly StudentRecordData[]) => {
    if (onUpdateStudents) {
      onUpdateStudents(newStudents);
    } else {
      setLocalStudentList(newStudents);
    }
  };

  // Corporate Tie-Ups state (lifted or local fallback)
  const [localTieUps, setLocalTieUps] = useState<readonly CorporateTieUpData[]>([]);
  const tieUps = externalTieUps ?? localTieUps;
  const updateTieUps = (newTieUps: readonly CorporateTieUpData[]) => {
    if (onUpdateTieUps) {
      onUpdateTieUps(newTieUps);
    } else {
      setLocalTieUps(newTieUps);
    }
  };

  // Placement Applications Pipeline state (lifted or local fallback)
  const [localApplications, setLocalApplications] = useState<readonly PlacementApplicationRecord[]>([]);
  const applications = externalApplications ?? localApplications;
  const updateApplications = (newApps: readonly PlacementApplicationRecord[]) => {
    if (onUpdateApplications) {
      onUpdateApplications(newApps);
    } else {
      setLocalApplications(newApps);
    }
  };

  // Sub-tab selection
  const [activeSubTab, setActiveSubTab] = useState<'readiness' | 'tieups' | 'pipeline'>('readiness');

  // Multi-select filter states
  const [selectedTrades, setSelectedTrades] = useState<string[]>([]);
  const [selectedYears, setSelectedYears] = useState<string[]>([]);
  const [selectedGrades, setSelectedGrades] = useState<string[]>([]);
  const [selectedSkills, setSelectedSkills] = useState<string[]>([]);
  const [readinessStatus, setReadinessStatus] = useState<
    'all' | 'profile_completed' | 'pending_otp' | 'available' | 'placed' | 'in_process'
  >('all');
  const [searchQuery, setSearchQuery] = useState('');

  // Selected student rows for batch actions
  const [selectedStudentIds, setSelectedStudentIds] = useState<string[]>([]);

  // Batch sharing modal state
  const [isShareBatchModalOpen, setIsShareBatchModalOpen] = useState(false);
  const [shareCompanyId, setShareCompanyId] = useState(tieUps[0]?.id ?? '');

  useEffect(() => {
    if (!shareCompanyId && tieUps.length > 0) {
      setShareCompanyId(tieUps[0]!.id);
    }
  }, [tieUps, shareCompanyId]);

  const [shareDriveSubject, setShareDriveSubject] = useState('');
  const [batchSuccessMessage, setBatchSuccessMessage] = useState<string | null>(null);

  // Brochure modal state
  const [isBrochureModalOpen, setIsBrochureModalOpen] = useState(false);

  // Pipeline filter state
  const [pipelineStageFilter, setPipelineStageFilter] = useState<
    'all' | 'applied' | 'shortlisted' | 'interview' | 'offered' | 'placed'
  >('all');

  // Modal forms
  const [isEmpanelModalOpen, setIsEmpanelModalOpen] = useState(false);
  const [newCompanyName, setNewCompanyName] = useState('');
  const [newSector, setNewSector] = useState('');
  const [newPreferredTrades, setNewPreferredTrades] = useState('');
  const [newContactPerson, setNewContactPerson] = useState('');

  // Close open dialogs on Escape key
  useEffect(() => {
    if (!isEmpanelModalOpen && !isShareBatchModalOpen && !isBrochureModalOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsEmpanelModalOpen(false);
        setIsShareBatchModalOpen(false);
        setIsBrochureModalOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isEmpanelModalOpen, isShareBatchModalOpen, isBrochureModalOpen]);

  // Available filter options derived DYNAMICALLY from institution courses and enrolled student roster
  const availableTrades = useMemo(() => {
    const set = new Set<string>();
    if (institution.tradesOffered) {
      institution.tradesOffered.forEach((tr) => set.add(tr));
    }
    studentList.forEach((s) => {
      if (s.trade) set.add(s.trade);
      if (s.stream) set.add(s.stream);
    });
    return Array.from(set).sort();
  }, [institution.tradesOffered, studentList]);

  const availableYears = useMemo(() => {
    const set = new Set<string>();
    studentList.forEach((s) => {
      if (s.passingYear) set.add(s.passingYear);
    });
    return Array.from(set).sort();
  }, [studentList]);

  const availableGrades = useMemo(() => {
    const set = new Set<string>();
    studentList.forEach((s) => {
      if (s.grade) set.add(s.grade);
    });
    return Array.from(set).sort();
  }, [studentList]);

  const availableSkills = useMemo(() => {
    const set = new Set<string>();
    studentList.forEach((s) => {
      s.skills?.forEach((sk) => set.add(sk));
    });
    return Array.from(set).sort();
  }, [studentList]);

  const STAGE_LABEL_MAP: Record<PlacementApplicationRecord['stage'], string> = useMemo(
    () => ({
      applied: t('stageBadgeApplied'),
      shortlisted: t('stageBadgeShortlisted'),
      interview: t('stageBadgeInterview'),
      offered: t('stageBadgeOffered'),
      placed: t('stageBadgePlaced'),
      rejected: t('stageBadgeRejected'),
    }),
    [t],
  );

  const STAGE_STYLE_MAP: Record<PlacementApplicationRecord['stage'], string> = {
    placed: 'bg-emerald-100 text-emerald-900 border border-emerald-300',
    offered: 'bg-purple-100 text-purple-900 border border-purple-300',
    interview: 'bg-blue-100 text-blue-900 border border-blue-300',
    shortlisted: 'bg-amber-100 text-amber-900 border border-amber-300',
    rejected: 'bg-red-100 text-red-900 border border-red-300',
    applied: 'bg-gray-100 text-gray-800 border border-gray-300',
  };

  const STATUS_LABEL_MAP: Record<StudentRecordData['placementStatus'], string> = useMemo(
    () => ({
      Available: t('statusAvailable'),
      Placed: t('statusPlaced'),
      'In Process': t('statusInProcess'),
    }),
    [t],
  );

  const STATUS_STYLE_MAP: Record<StudentRecordData['placementStatus'], string> = {
    Placed: 'text-emerald-700',
    'In Process': 'text-purple-700',
    Available: 'text-blue-700',
  };

  const filteredStudents = useMemo(() => {
    return filterStudentsMultiSelect(studentList, {
      trades: selectedTrades,
      passingYears: selectedYears,
      grades: selectedGrades,
      skills: selectedSkills,
      readinessStatus,
      search: searchQuery,
    });
  }, [studentList, selectedTrades, selectedYears, selectedGrades, selectedSkills, readinessStatus, searchQuery]);

  const filteredApplications = useMemo(() => {
    if (pipelineStageFilter === 'all') return applications;
    return applications.filter((app) => app.stage === pipelineStageFilter);
  }, [applications, pipelineStageFilter]);

  const totalEnrolled = studentList.length;
  const profileReadyCount = studentList.filter((s) => s.profileCompleted).length;
  const activeTieUpsCount = tieUps.filter(
    (tu) => tu.partnershipStatus === 'active' || tu.partnershipStatus === 'mou_signed',
  ).length;
  const totalOffersCount = applications.filter(
    (a) => a.stage === 'offered' || a.stage === 'placed',
  ).length;

  const toggleSelection = (list: string[], setList: (vals: string[]) => void, item: string) => {
    if (list.includes(item)) {
      setList(list.filter((x) => x !== item));
    } else {
      setList([...list, item]);
    }
  };

  const handleResetFilters = () => {
    setSelectedTrades([]);
    setSelectedYears([]);
    setSelectedGrades([]);
    setSelectedSkills([]);
    setReadinessStatus('all');
    setSearchQuery('');
    setSelectedStudentIds([]);
  };

  const handleSelectAllFiltered = () => {
    if (selectedStudentIds.length === filteredStudents.length) {
      setSelectedStudentIds([]);
    } else {
      setSelectedStudentIds(filteredStudents.map((s) => s.id));
    }
  };

  const handleToggleStudent = (id: string) => {
    if (selectedStudentIds.includes(id)) {
      setSelectedStudentIds(selectedStudentIds.filter((sid) => sid !== id));
    } else {
      setSelectedStudentIds([...selectedStudentIds, id]);
    }
  };

  const handleEmpanelSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCompanyName.trim()) return;

    const preferredTrades = newPreferredTrades
      ? newPreferredTrades.split(',').map((tr) => tr.trim()).filter(Boolean)
      : [];

    try {
      const res = await fetch('/api/bff/placement/tie-ups', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          companyName: newCompanyName.trim(),
          sector: newSector.trim() || 'Manufacturing',
          preferredTrades: preferredTrades.length > 0 ? preferredTrades : ['General'],
          contactPerson: newContactPerson.trim() || 'HR Coordinator',
        }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        setBatchSuccessMessage(err?.message || `Failed to create partner tie-up (${res.status})`);
        return;
      }
      const created = (await res.json()) as Partial<CorporateTieUpData>;
      const newTieUp: CorporateTieUpData = {
        id: created.id || crypto.randomUUID(),
        institutionId: created.institutionId || institution.id,
        employerId: created.employerId || '',
        companyName: created.companyName || newCompanyName.trim(),
        sector: created.sector || newSector.trim() || 'Manufacturing',
        partnershipStatus: created.partnershipStatus || 'mou_signed',
        preferredTrades: created.preferredTrades || preferredTrades,
        activeCampusDrives: created.activeCampusDrives ?? 0,
        totalOffersIssued: created.totalOffersIssued ?? 0,
        partneredSince: created.partneredSince || new Date().toISOString().split('T')[0] || '2026-10-21',
        contactPerson: created.contactPerson || newContactPerson.trim() || '',
      };

      updateTieUps([newTieUp, ...tieUps]);
      setShareCompanyId(newTieUp.id);
      setIsEmpanelModalOpen(false);
      setNewCompanyName('');
      setNewSector('');
      setNewPreferredTrades('');
      setNewContactPerson('');
    } catch {
      setBatchSuccessMessage('Unable to create partner tie-up. Please try again.');
    }
  };

  const handleAdvanceStage = async (appId: string) => {
    const targetApp = applications.find((a) => a.id === appId);
    if (!targetApp) return;

    const nextStageMap: Record<PlacementApplicationRecord['stage'], PlacementApplicationRecord['stage']> = {
      applied: 'shortlisted',
      shortlisted: 'interview',
      interview: 'offered',
      offered: 'placed',
      placed: 'placed',
      rejected: 'rejected',
    };
    const next = nextStageMap[targetApp.stage];

    try {
      const res = await fetch(`/api/bff/placement/pipeline/${encodeURIComponent(appId)}/stage`, {
        method: 'PATCH',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ stage: next }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        setBatchSuccessMessage(err?.message || `Failed to update stage (${res.status})`);
        return;
      }

      const nextApps = applications.map((app) => {
        if (app.id !== appId) return app;
        return {
          ...app,
          stage: next,
          updatedAt: new Date().toISOString().split('T')[0] ?? '2026-10-21',
        };
      });
      updateApplications(nextApps);

      if (next === 'placed') {
        updateStudents(
          studentList.map((st) =>
            st.id === targetApp.studentId ? { ...st, placementStatus: 'Placed' } : st,
          ),
        );
      }
    } catch {
      setBatchSuccessMessage('Unable to update candidate stage. Please try again.');
    }
  };

  const handleRejectStage = async (appId: string) => {
    const targetApp = applications.find((a) => a.id === appId);
    if (!targetApp) return;

    try {
      const res = await fetch(`/api/bff/placement/pipeline/${encodeURIComponent(appId)}/stage`, {
        method: 'PATCH',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ stage: 'rejected' }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        setBatchSuccessMessage(err?.message || `Failed to reject candidate (${res.status})`);
        return;
      }

      const nextApps = applications.map((app) => {
        if (app.id !== appId) return app;
        return {
          ...app,
          stage: 'rejected' as const,
          updatedAt: new Date().toISOString().split('T')[0] ?? '2026-10-21',
        };
      });
      updateApplications(nextApps);

      const hasOtherActive = nextApps.some(
        (a) => a.studentId === targetApp.studentId && a.stage !== 'rejected' && a.stage !== 'placed',
      );
      if (!hasOtherActive) {
        updateStudents(
          studentList.map((st) =>
            st.id === targetApp.studentId ? { ...st, placementStatus: 'Available' } : st,
          ),
        );
      }
    } catch {
      setBatchSuccessMessage('Unable to update candidate stage. Please try again.');
    }
  };

  const handleShareBatchSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const selectedCompany = tieUps.find((tu) => tu.id === shareCompanyId) || tieUps[0];
    if (!selectedCompany || selectedStudentIds.length === 0) return;

    const driveSubject = shareDriveSubject.trim() || 'Campus Drive';

    try {
      const res = await fetch('/api/bff/placement/batch-share', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          partnerId: selectedCompany.id,
          driveSubject,
          studentIds: selectedStudentIds,
        }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        setBatchSuccessMessage(err?.message || `Failed to share candidate batch (${res.status})`);
        return;
      }

      const targetStudents = studentList.filter((s) => selectedStudentIds.includes(s.id));
      const nowStr = new Date().toISOString().split('T')[0] ?? '2026-10-21';

      const newApps: PlacementApplicationRecord[] = targetStudents.map((st) => ({
        id: crypto.randomUUID(),
        studentId: st.id,
        studentName: st.studentName,
        rollNumber: st.rollNumber,
        trade: st.trade || st.stream,
        passingYear: st.passingYear,
        grade: st.grade || '',
        jobId: `campus-job-${selectedCompany.id}`,
        jobTitle: `${driveSubject} Trainee`,
        companyName: selectedCompany.companyName,
        isPartneredEmployer: true,
        stage: 'applied',
        updatedAt: nowStr,
      }));

      updateApplications([...newApps, ...applications]);
      updateStudents(
        studentList.map((st) =>
          selectedStudentIds.includes(st.id) && st.placementStatus === 'Available'
            ? { ...st, placementStatus: 'In Process' }
            : st,
        ),
      );

      setBatchSuccessMessage(
        t('toastBatchShared', {
          count: selectedStudentIds.length,
          company: selectedCompany.companyName,
        }),
      );
      setSelectedStudentIds([]);
      setIsShareBatchModalOpen(false);
      setShareDriveSubject('');
    } catch {
      setBatchSuccessMessage('Unable to share candidate batch. Please try again.');
    }
  };

  return (
    <div className="space-y-5 sm:space-y-6">
      {/* Header Banner */}
      <div className="relative overflow-hidden rounded-2xl bg-gradient-to-r from-slate-900 via-indigo-950 to-orange-950 p-5 text-white shadow-md sm:p-7">
        <div className="relative z-10 flex flex-col justify-between gap-5 md:flex-row md:items-center">
          <div className="space-y-2">
            <div className="inline-flex items-center gap-2 rounded-full border border-orange-500/30 bg-orange-500/20 px-3 py-1 text-xs font-semibold text-orange-200">
              <Sparkles className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>{institution.affiliationCode || t('defaultAffiliation')}</span>
            </div>
            <h2 className="text-xl font-black tracking-tight sm:text-2xl">{t('title')}</h2>
            <p className="max-w-2xl text-xs text-gray-200 sm:text-sm">{t('subheading')}</p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                setActiveSubTab('tieups');
                setIsEmpanelModalOpen(true);
              }}
              className="inline-flex min-h-11 items-center gap-1.5 border-white/25 bg-white/10 text-xs font-bold text-white hover:bg-white/20"
            >
              <Building2 className="h-4 w-4 shrink-0 text-orange-300" aria-hidden="true" />
              <span>{t('btnEmpanelPartner')}</span>
            </Button>
          </div>
        </div>
      </div>

      {/* Executive Metrics Strip */}
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <div className="rounded-xl border border-surface-border bg-white p-4 shadow-card">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-gray-muted">{t('statTotalStudents')}</span>
            <Users className="h-4 w-4 shrink-0 text-blue-600" aria-hidden="true" />
          </div>
          <p className="mt-2 text-2xl font-extrabold tabular-nums text-charcoal-dark">{totalEnrolled}</p>
          <span className="mt-0.5 block text-[11px] text-gray-muted">{t('statTotalStudentsDesc')}</span>
        </div>

        <div className="rounded-xl border border-surface-border bg-white p-4 shadow-card">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-gray-muted">{t('statProfileReady')}</span>
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" aria-hidden="true" />
          </div>
          <p className="mt-2 text-2xl font-extrabold tabular-nums text-emerald-700">
            {profileReadyCount}{' '}
            <span className="text-xs font-medium text-gray-muted">
              ({totalEnrolled > 0 ? Math.round((profileReadyCount / totalEnrolled) * 100) : 0}%)
            </span>
          </p>
          <span className="mt-0.5 block text-[11px] text-gray-muted">{t('statProfileReadyDesc')}</span>
        </div>

        <div className="rounded-xl border border-surface-border bg-white p-4 shadow-card">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-gray-muted">{t('statActiveTieUps')}</span>
            <Building2 className="h-4 w-4 shrink-0 text-orange-600" aria-hidden="true" />
          </div>
          <p className="mt-2 text-2xl font-extrabold tabular-nums text-orange-700">{activeTieUpsCount}</p>
          <span className="mt-0.5 block text-[11px] text-gray-muted">{t('statActiveTieUpsDesc')}</span>
        </div>

        <div className="rounded-xl border border-surface-border bg-white p-4 shadow-card">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-gray-muted">{t('statOffersIssued')}</span>
            <Award className="h-4 w-4 shrink-0 text-purple-600" aria-hidden="true" />
          </div>
          <p className="mt-2 text-2xl font-extrabold tabular-nums text-purple-700">{totalOffersCount}</p>
          <span className="mt-0.5 block text-[11px] text-gray-muted">{t('statOffersIssuedDesc')}</span>
        </div>
      </div>

      {/* Sub-Tabs Navigation */}
      <div role="tablist" aria-label={t('title')} className="flex gap-2 overflow-x-auto border-b border-gray-200">
        <button
          type="button"
          role="tab"
          aria-selected={activeSubTab === 'readiness'}
          onClick={() => setActiveSubTab('readiness')}
          className={`flex min-h-11 cursor-pointer items-center gap-2 whitespace-nowrap border-b-2 px-4 py-2.5 text-xs font-bold motion-safe:transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-charcoal ${
            activeSubTab === 'readiness'
              ? 'border-orange-500 bg-orange-50/40 text-orange-700'
              : 'border-transparent text-gray-muted hover:border-gray-300 hover:text-charcoal-dark'
          }`}
        >
          <Users className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{t('subTabReadiness')} ({filteredStudents.length})</span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeSubTab === 'tieups'}
          onClick={() => setActiveSubTab('tieups')}
          className={`flex min-h-11 cursor-pointer items-center gap-2 whitespace-nowrap border-b-2 px-4 py-2.5 text-xs font-bold motion-safe:transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-charcoal ${
            activeSubTab === 'tieups'
              ? 'border-orange-500 bg-orange-50/40 text-orange-700'
              : 'border-transparent text-gray-muted hover:border-gray-300 hover:text-charcoal-dark'
          }`}
        >
          <Building2 className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{t('subTabTieUps')} ({tieUps.length})</span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeSubTab === 'pipeline'}
          onClick={() => setActiveSubTab('pipeline')}
          className={`flex min-h-11 cursor-pointer items-center gap-2 whitespace-nowrap border-b-2 px-4 py-2.5 text-xs font-bold motion-safe:transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-charcoal ${
            activeSubTab === 'pipeline'
              ? 'border-orange-500 bg-orange-50/40 text-orange-700'
              : 'border-transparent text-gray-muted hover:border-gray-300 hover:text-charcoal-dark'
          }`}
        >
          <Briefcase className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{t('subTabPipeline')} ({applications.length})</span>
        </button>
      </div>

      {/* SUB-TAB 1: STUDENT ROSTER & READINESS */}
      {activeSubTab === 'readiness' && (
        <div role="tabpanel" className="space-y-5">
          {/* Multi-Select Filter Panel */}
          <div className="space-y-4 rounded-2xl border border-surface-border bg-white p-4 shadow-card sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-gray-100 pb-3">
              <div className="flex items-center gap-2 text-xs font-bold text-charcoal-dark">
                <Filter className="h-4 w-4 shrink-0 text-orange-600" aria-hidden="true" />
                <span>{t('multiSelectFilterTitle')}</span>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleResetFilters}
                className="min-h-11 text-xs text-gray-text hover:text-charcoal-dark"
              >
                {t('btnResetFilters')}
              </Button>
            </div>

            {/* Search Input & Readiness Dropdown */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="relative sm:col-span-2">
                <label htmlFor="placement-candidate-search" className="sr-only">
                  {tp('searchAriaLabel')}
                </label>
                <Search
                  className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-muted"
                  aria-hidden="true"
                />
                <input
                  id="placement-candidate-search"
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={t('searchPlaceholder')}
                  className="min-h-11 w-full rounded-xl border border-gray-300 py-2 pl-9 pr-3 text-xs text-charcoal-dark focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500"
                />
              </div>

              <div>
                <select
                  aria-label={tp('readinessAriaLabel')}
                  value={readinessStatus}
                  onChange={(e) => setReadinessStatus(e.target.value as typeof readinessStatus)}
                  className="min-h-11 w-full rounded-xl border border-gray-300 bg-white px-3 py-2 text-xs text-charcoal-dark focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500"
                >
                  <option value="all">{t('readinessAll')}</option>
                  <option value="profile_completed">{t('readinessComplete')}</option>
                  <option value="pending_otp">{t('readinessPending')}</option>
                  <option value="available">{t('readinessAvailable')}</option>
                  <option value="placed">{t('readinessPlaced')}</option>
                  <option value="in_process">{t('readinessInProcess')}</option>
                </select>
              </div>
            </div>

            {/* Trade Multi-Select Pills */}
            {availableTrades.length > 0 && (
              <div className="space-y-1.5">
                <span className="block text-[11px] font-bold uppercase tracking-wider text-gray-muted">
                  {t('filterTrades')}
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {availableTrades.map((trade) => {
                    const isSelected = selectedTrades.includes(trade);
                    return (
                      <button
                        key={trade}
                        type="button"
                        aria-pressed={isSelected}
                        onClick={() => toggleSelection(selectedTrades, setSelectedTrades, trade)}
                        className={`min-h-9 cursor-pointer rounded-lg border px-2.5 py-1 text-xs font-medium motion-safe:transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-charcoal ${
                          isSelected
                            ? 'border-orange-600 bg-orange-500 text-white shadow-xs'
                            : 'border-surface-border bg-gray-surface text-gray-text hover:bg-gray-soft'
                        }`}
                      >
                        {trade}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Passing Year & Grade Multi-Select Pills */}
            {(availableYears.length > 0 || availableGrades.length > 0) && (
              <div className="grid grid-cols-1 gap-4 pt-1 md:grid-cols-2">
                {availableYears.length > 0 && (
                  <div className="space-y-1.5">
                    <span className="block text-[11px] font-bold uppercase tracking-wider text-gray-muted">
                      {t('filterYears')}
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      {availableYears.map((year) => {
                        const isSelected = selectedYears.includes(year);
                        return (
                          <button
                            key={year}
                            type="button"
                            aria-pressed={isSelected}
                            onClick={() => toggleSelection(selectedYears, setSelectedYears, year)}
                            className={`min-h-9 cursor-pointer rounded-lg border px-2.5 py-1 text-xs font-medium motion-safe:transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-charcoal ${
                              isSelected
                                ? 'border-blue-700 bg-blue-600 text-white shadow-xs'
                                : 'border-surface-border bg-gray-surface text-gray-text hover:bg-gray-soft'
                            }`}
                          >
                            {year}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {availableGrades.length > 0 && (
                  <div className="space-y-1.5">
                    <span className="block text-[11px] font-bold uppercase tracking-wider text-gray-muted">
                      {t('filterGrades')}
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      {availableGrades.map((grade) => {
                        const isSelected = selectedGrades.includes(grade);
                        return (
                          <button
                            key={grade}
                            type="button"
                            aria-pressed={isSelected}
                            onClick={() => toggleSelection(selectedGrades, setSelectedGrades, grade)}
                            className={`min-h-9 cursor-pointer rounded-lg border px-2.5 py-1 text-xs font-medium motion-safe:transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-charcoal ${
                              isSelected
                                ? 'border-emerald-700 bg-emerald-600 text-white shadow-xs'
                                : 'border-surface-border bg-gray-surface text-gray-text hover:bg-gray-soft'
                            }`}
                          >
                            {grade}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Technical Skills Multi-Select Tag Cloud */}
            {availableSkills.length > 0 && (
              <div className="space-y-1.5 pt-1">
                <span className="block text-[11px] font-bold uppercase tracking-wider text-gray-muted">
                  {t('filterSkills')}
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {availableSkills.map((skill) => {
                    const isSelected = selectedSkills.includes(skill);
                    return (
                      <button
                        key={skill}
                        type="button"
                        aria-pressed={isSelected}
                        onClick={() => toggleSelection(selectedSkills, setSelectedSkills, skill)}
                        className={`min-h-9 cursor-pointer rounded-full border px-2.5 py-1 text-xs motion-safe:transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-charcoal ${
                          isSelected
                            ? 'border-purple-700 bg-purple-600 font-semibold text-white shadow-xs'
                            : 'border-purple-200 bg-purple-50 font-medium text-purple-700 hover:bg-purple-100'
                        }`}
                      >
                        + {skill}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* Action Toolbar */}
          <div className="flex flex-col justify-between gap-3 rounded-xl border border-surface-border bg-gray-surface p-3.5 sm:flex-row sm:items-center">
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                aria-label={tp('selectAllAriaLabel')}
                onClick={handleSelectAllFiltered}
                className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-lg px-2 text-xs font-semibold text-gray-text hover:text-charcoal-dark focus-visible:outline focus-visible:outline-2 focus-visible:outline-charcoal"
              >
                {selectedStudentIds.length === filteredStudents.length && filteredStudents.length > 0 ? (
                  <CheckSquare className="h-4 w-4 shrink-0 text-orange-600" aria-hidden="true" />
                ) : (
                  <Square className="h-4 w-4 shrink-0 text-gray-muted" aria-hidden="true" />
                )}
                <span>
                  {selectedStudentIds.length === filteredStudents.length && filteredStudents.length > 0
                    ? t('btnClearSelection')
                    : t('btnSelectAll')}
                </span>
              </button>

              {selectedStudentIds.length > 0 && (
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-full border border-orange-200 bg-orange-100 px-2.5 py-0.5 text-xs font-bold text-orange-800">
                    {t('candidatesSelected', { count: selectedStudentIds.length })}
                  </span>
                  <Button
                    type="button"
                    size="sm"
                    className="inline-flex min-h-11 items-center gap-1.5 bg-orange-600 px-3 text-xs text-white shadow-xs hover:bg-orange-700"
                    onClick={() => setIsShareBatchModalOpen(true)}
                  >
                    <Send className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>{t('btnShareBatch')}</span>
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="inline-flex min-h-11 items-center gap-1.5 border-gray-300 px-3 text-xs text-gray-text hover:bg-gray-soft"
                    onClick={() => setIsBrochureModalOpen(true)}
                  >
                    <FileText className="h-3.5 w-3.5 shrink-0 text-blue-600" aria-hidden="true" />
                    <span>{t('btnGenerateBrochure')}</span>
                  </Button>
                </div>
              )}
            </div>

            <div
              className="inline-flex items-center gap-1.5 self-start rounded-lg border border-surface-border bg-white px-2.5 py-1.5 text-[11px] text-gray-muted sm:self-auto"
              title={t('contactMaskedTooltip')}
            >
              <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-emerald-600" aria-hidden="true" />
              <span>{t('piiMaskedBadge')}</span>
            </div>
          </div>

          {batchSuccessMessage && (
            <div
              role="status"
              className="flex items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs font-semibold text-emerald-900"
            >
              <div className="flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" aria-hidden="true" />
                <span>{batchSuccessMessage}</span>
              </div>
              <button
                type="button"
                aria-label={tp('closeModalAria')}
                onClick={() => setBatchSuccessMessage(null)}
                className="inline-flex min-h-11 min-w-11 cursor-pointer items-center justify-center rounded-lg text-emerald-700 hover:bg-emerald-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-charcoal"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          )}

          {/* Candidates Roster Table */}
          <div className="overflow-hidden rounded-2xl border border-surface-border bg-white shadow-card">
            {filteredStudents.length === 0 ? (
              <div className="space-y-2 px-4 py-12 text-center">
                <Users className="mx-auto h-8 w-8 text-gray-muted" aria-hidden="true" />
                <p className="text-xs font-medium text-gray-muted">{t('noStudentsFound')}</p>
                <button
                  type="button"
                  onClick={handleResetFilters}
                  className="inline-flex min-h-11 cursor-pointer items-center text-xs font-bold text-orange-700 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-charcoal"
                >
                  {t('btnResetFilters')}
                </button>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-gray-200 bg-gray-surface text-[11px] font-bold uppercase tracking-wider text-gray-muted">
                    <tr>
                      <th scope="col" className="w-12 px-4 py-3">#</th>
                      <th scope="col" className="px-4 py-3">{t('colCandidate')}</th>
                      <th scope="col" className="px-4 py-3">{t('colTrade')}</th>
                      <th scope="col" className="px-4 py-3">{t('colBatchGrade')}</th>
                      <th scope="col" className="px-4 py-3">{t('colSkills')}</th>
                      <th scope="col" className="px-4 py-3">{t('colStatus')}</th>
                      <th scope="col" className="px-4 py-3">{t('colContact')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {filteredStudents.map((st) => {
                      const isChecked = selectedStudentIds.includes(st.id);
                      return (
                        <tr
                          key={st.id}
                          className={`motion-safe:transition-colors hover:bg-gray-surface/80 ${
                            isChecked ? 'bg-orange-50/40' : ''
                          }`}
                        >
                          <td className="px-4 py-3">
                            <button
                              type="button"
                              aria-pressed={isChecked}
                              aria-label={tp('selectStudentAria', { name: st.studentName })}
                              onClick={() => handleToggleStudent(st.id)}
                              className="inline-flex min-h-11 min-w-11 cursor-pointer items-center justify-center rounded-lg text-gray-muted hover:text-orange-600 focus-visible:outline focus-visible:outline-2 focus-visible:outline-charcoal"
                            >
                              {isChecked ? (
                                <CheckSquare className="h-4 w-4 text-orange-600" aria-hidden="true" />
                              ) : (
                                <Square className="h-4 w-4" aria-hidden="true" />
                              )}
                            </button>
                          </td>
                          <td className="px-4 py-3">
                            <div className="font-bold text-charcoal-dark">{st.studentName}</div>
                            <div className="font-mono text-[11px] text-gray-muted">{st.rollNumber}</div>
                          </td>
                          <td className="px-4 py-3">
                            <span className="font-semibold text-charcoal">{st.trade || st.stream}</span>
                          </td>
                          <td className="px-4 py-3">
                            <div className="font-medium text-gray-text">
                              {t('batchYear', { year: st.passingYear })}
                            </div>
                            {st.grade && (
                              <span className="mt-0.5 inline-block rounded border border-emerald-200 bg-emerald-50 px-1.5 py-0.5 text-[11px] font-bold text-emerald-700">
                                {st.grade}
                              </span>
                            )}
                          </td>
                          <td className="px-4 py-3">
                            <div className="flex max-w-xs flex-wrap gap-1">
                              {st.skills && st.skills.length > 0 ? (
                                st.skills.slice(0, 3).map((sk, idx) => (
                                  <span
                                    key={`${sk}-${idx}`}
                                    className="rounded-full border border-purple-100 bg-purple-50 px-2 py-0.5 text-[10px] font-medium text-purple-700"
                                  >
                                    {sk}
                                  </span>
                                ))
                              ) : (
                                <span className="text-[11px] italic text-gray-muted">
                                  {t('selfAssessmentPending')}
                                </span>
                              )}
                              {st.skills && st.skills.length > 3 && (
                                <span className="self-center text-[10px] text-gray-muted">
                                  +{st.skills.length - 3}
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="px-4 py-3">
                            <div className="space-y-1">
                              <span
                                className={`inline-block rounded-full border px-2 py-0.5 text-[10px] font-bold ${
                                  st.profileCompleted
                                    ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                                    : 'border-amber-200 bg-amber-50 text-amber-800'
                                }`}
                              >
                                {st.profileCompleted ? t('statusVerified') : t('statusPendingClaim')}
                              </span>
                              <span
                                className={`block text-[11px] font-bold ${
                                  STATUS_STYLE_MAP[st.placementStatus] || 'text-blue-700'
                                }`}
                              >
                                {STATUS_LABEL_MAP[st.placementStatus] || st.placementStatus}
                              </span>
                            </div>
                          </td>
                          <td className="px-4 py-3">
                            <div className="space-y-0.5">
                              <span className="block font-mono text-[11px] text-gray-text">
                                {maskContactNumber(st.phone, 'institution')}
                              </span>
                              <span className="block font-mono text-[10px] text-gray-muted">
                                {maskEmailAddress(st.email, 'institution')}
                              </span>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* SUB-TAB 2: CORPORATE MSME TIE-UPS */}
      {activeSubTab === 'tieups' && (
        <div role="tabpanel" className="space-y-5">
          <div className="flex flex-col justify-between gap-4 border-b border-gray-100 pb-2 sm:flex-row sm:items-center">
            <div>
              <h2 className="text-base font-bold text-charcoal-dark">{t('tieUpsHeading')}</h2>
              <p className="mt-0.5 text-xs text-gray-muted">{t('tieUpsSubheading')}</p>
            </div>
            <Button
              type="button"
              variant="primary"
              size="sm"
              onClick={() => setIsEmpanelModalOpen(true)}
              className="inline-flex min-h-11 items-center gap-1.5 self-start sm:self-auto"
            >
              <PlusCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{t('btnEmpanelPartner')}</span>
            </Button>
          </div>

          {tieUps.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-gray-light bg-gray-surface px-4 py-12 text-center">
              <Building2 className="mb-2 h-8 w-8 text-gray-muted" aria-hidden="true" />
              <h3 className="text-sm font-bold text-charcoal-dark">{tp('emptyTieUpsTitle')}</h3>
              <p className="mt-1 max-w-md text-xs text-gray-muted">{tp('emptyTieUpsDesc')}</p>
              <Button
                type="button"
                variant="primary"
                size="sm"
                onClick={() => setIsEmpanelModalOpen(true)}
                className="mt-4 inline-flex min-h-11 items-center gap-1.5"
              >
                <PlusCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{t('btnEmpanelPartner')}</span>
              </Button>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {tieUps.map((tieUp) => (
                <div
                  key={tieUp.id}
                  className="space-y-4 rounded-2xl border border-surface-border bg-white p-5 shadow-card"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-sm font-bold text-charcoal-dark">{tieUp.companyName}</h3>
                        <span
                          className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${
                            tieUp.partnershipStatus === 'active'
                              ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                              : tieUp.partnershipStatus === 'mou_signed'
                              ? 'border-blue-200 bg-blue-50 text-blue-800'
                              : 'border-amber-200 bg-amber-50 text-amber-800'
                          }`}
                        >
                          {tieUp.partnershipStatus === 'active'
                            ? t('statusActive')
                            : tieUp.partnershipStatus === 'mou_signed'
                            ? t('statusMouSigned')
                            : t('statusPending')}
                        </span>
                      </div>
                      <p className="text-xs text-gray-muted">{tieUp.sector}</p>
                    </div>
                  </div>

                  {tieUp.preferredTrades.length > 0 && (
                    <div className="space-y-1.5 pt-1">
                      <span className="block text-[11px] font-bold uppercase tracking-wider text-gray-muted">
                        {t('colPreferredTrades')}
                      </span>
                      <div className="flex flex-wrap gap-1">
                        {tieUp.preferredTrades.map((trade, idx) => (
                          <span
                            key={`${trade}-${idx}`}
                            className="rounded-lg border border-orange-200 bg-orange-50 px-2 py-0.5 text-[11px] font-medium text-orange-900"
                          >
                            {trade}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="grid grid-cols-2 gap-2 border-t border-gray-100 pt-2 text-xs">
                    <div>
                      <span className="block text-[11px] text-gray-muted">{t('activeDrives')}</span>
                      <span className="font-bold tabular-nums text-charcoal-dark">
                        {t('activeDrivesCount', { count: tieUp.activeCampusDrives })}
                      </span>
                    </div>
                    <div>
                      <span className="block text-[11px] text-gray-muted">{t('offersIssued')}</span>
                      <span className="font-bold tabular-nums text-purple-700">
                        {t('offersCount', { count: tieUp.totalOffersIssued })}
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-gray-100 pt-2 text-[11px] text-gray-muted">
                    <span>
                      {t('liaisonPrefix')}: {tieUp.contactPerson || '—'}
                    </span>
                    <span className="font-medium text-orange-700">
                      {t('sincePrefix')} {tieUp.partneredSince}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* SUB-TAB 3: LIVE CAMPUS PLACEMENT PIPELINE */}
      {activeSubTab === 'pipeline' && (
        <div role="tabpanel" className="space-y-5">
          <div className="flex flex-col justify-between gap-4 border-b border-gray-100 pb-2 sm:flex-row sm:items-center">
            <div>
              <h2 className="text-base font-bold text-charcoal-dark">{t('pipelineHeading')}</h2>
              <p className="mt-0.5 text-xs text-gray-muted">{t('pipelineSubheading')}</p>
            </div>
          </div>

          {/* Stage Filter Buttons */}
          <div className="flex flex-wrap gap-2">
            {([
              { id: 'all', label: t('pipelineStageAll', { count: applications.length }) },
              {
                id: 'applied',
                label: t('pipelineStageApplied', {
                  count: applications.filter((a) => a.stage === 'applied').length,
                }),
              },
              {
                id: 'shortlisted',
                label: t('pipelineStageShortlisted', {
                  count: applications.filter((a) => a.stage === 'shortlisted').length,
                }),
              },
              {
                id: 'interview',
                label: t('pipelineStageInterview', {
                  count: applications.filter((a) => a.stage === 'interview').length,
                }),
              },
              {
                id: 'offered',
                label: t('pipelineStageOffered', {
                  count: applications.filter((a) => a.stage === 'offered').length,
                }),
              },
              {
                id: 'placed',
                label: t('pipelineStagePlaced', {
                  count: applications.filter((a) => a.stage === 'placed').length,
                }),
              },
            ] as const).map((stage) => {
              const isActive = pipelineStageFilter === stage.id;
              return (
                <button
                  key={stage.id}
                  type="button"
                  aria-pressed={isActive}
                  onClick={() => setPipelineStageFilter(stage.id)}
                  className={`min-h-10 cursor-pointer rounded-xl border px-3 py-1.5 text-xs font-bold motion-safe:transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-charcoal ${
                    isActive
                      ? 'border-orange-600 bg-orange-500 text-white shadow-xs'
                      : 'border-surface-border bg-white text-gray-text hover:bg-gray-surface'
                  }`}
                >
                  {stage.label}
                </button>
              );
            })}
          </div>

          {/* Pipeline Applications List */}
          <div className="space-y-3">
            {filteredApplications.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-gray-light bg-gray-surface p-8 text-center text-xs text-gray-muted">
                {t('noApplicationsFound')}
              </div>
            ) : (
              filteredApplications.map((app) => (
                <div
                  key={app.id}
                  className="flex flex-col justify-between gap-4 rounded-xl border border-surface-border bg-white p-4 shadow-card md:flex-row md:items-center"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-bold text-charcoal-dark">{app.studentName}</span>
                      <span className="rounded border border-gray-light bg-gray-soft px-2 py-0.5 font-mono text-[11px] text-gray-muted">
                        {app.rollNumber}
                      </span>
                      <span className="text-xs font-semibold text-gray-text">
                        {app.trade} ({app.passingYear})
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 pt-0.5">
                      <span className="text-xs font-bold text-charcoal">{app.jobTitle}</span>
                      <span aria-hidden="true" className="text-xs text-gray-muted">•</span>
                      <span className="text-xs text-gray-text">{app.companyName}</span>
                      {app.isPartneredEmployer && (
                        <span className="inline-flex items-center gap-1 rounded-full border border-blue-200 bg-blue-50 px-2 py-0.5 text-[10px] font-bold text-blue-800">
                          <CheckCircle2 className="h-3 w-3 shrink-0 text-blue-600" aria-hidden="true" />
                          <span>{t('campusPartnerBadge')}</span>
                        </span>
                      )}
                    </div>

                    {app.interviewDate && (
                      <div className="flex items-center gap-1.5 pt-1 text-[11px] text-purple-700">
                        <Clock className="h-3.5 w-3.5 shrink-0 text-purple-600" aria-hidden="true" />
                        <span>{t('interviewPrefix')}: {app.interviewDate}</span>
                      </div>
                    )}

                    {app.offerPackage && (
                      <div className="flex items-center gap-1.5 pt-1 text-[11px] font-bold text-emerald-800">
                        <FileCheck className="h-3.5 w-3.5 shrink-0 text-emerald-600" aria-hidden="true" />
                        <span>{t('packagePrefix')}: {app.offerPackage}</span>
                      </div>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                    <span
                      className={`rounded-full px-3 py-1 text-xs font-extrabold uppercase tracking-wider ${
                        STAGE_STYLE_MAP[app.stage] || 'border border-gray-300 bg-gray-100 text-gray-800'
                      }`}
                    >
                      {STAGE_LABEL_MAP[app.stage] || app.stage}
                    </span>

                    {app.stage !== 'placed' && app.stage !== 'rejected' && (
                      <div className="flex items-center gap-1.5">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => handleRejectStage(app.id)}
                          className="min-h-11 border-red-200 text-xs text-red-600 hover:bg-red-50 hover:text-red-700"
                        >
                          {t('btnRejectStage')}
                        </Button>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => handleAdvanceStage(app.id)}
                          className="min-h-11 text-xs font-bold text-gray-text hover:text-orange-700"
                        >
                          {app.stage === 'offered' ? t('btnMarkPlaced') : t('btnUpdateStage')}
                        </Button>
                      </div>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* MODAL: EMPANEL NEW CORPORATE PARTNER */}
      {isEmpanelModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="empanel-modal-title"
          onClick={() => setIsEmpanelModalOpen(false)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md space-y-5 rounded-2xl border border-surface-border bg-white p-6 shadow-xl"
          >
            <div className="flex items-center justify-between border-b border-gray-100 pb-3">
              <div className="flex items-center gap-2">
                <Building2 className="h-5 w-5 shrink-0 text-orange-600" aria-hidden="true" />
                <h3 id="empanel-modal-title" className="text-base font-bold text-charcoal-dark">
                  {t('modalEmpanelTitle')}
                </h3>
              </div>
              <button
                type="button"
                aria-label={tp('closeModalAria')}
                onClick={() => setIsEmpanelModalOpen(false)}
                className="inline-flex min-h-11 min-w-11 cursor-pointer items-center justify-center rounded-lg text-gray-muted hover:bg-gray-soft hover:text-charcoal-dark focus-visible:outline focus-visible:outline-2 focus-visible:outline-charcoal"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>

            <p className="text-xs leading-relaxed text-gray-muted">{t('modalEmpanelDesc')}</p>

            <form onSubmit={handleEmpanelSubmit} className="space-y-4 text-xs">
              <div>
                <label htmlFor="empanel-company-name" className="mb-1 block font-bold text-gray-text">
                  {t('labelCompanyName')}
                </label>
                <input
                  id="empanel-company-name"
                  type="text"
                  required
                  value={newCompanyName}
                  onChange={(e) => setNewCompanyName(e.target.value)}
                  placeholder={t('placeholderCompanyName')}
                  className={modalInputClass}
                />
              </div>

              <div>
                <label htmlFor="empanel-sector" className="mb-1 block font-bold text-gray-text">
                  {t('labelSector')}
                </label>
                <input
                  id="empanel-sector"
                  type="text"
                  value={newSector}
                  onChange={(e) => setNewSector(e.target.value)}
                  placeholder={t('placeholderSector')}
                  className={modalInputClass}
                />
              </div>

              <div>
                <label htmlFor="empanel-trades" className="mb-1 block font-bold text-gray-text">
                  {t('labelPreferredTrades')}
                </label>
                <input
                  id="empanel-trades"
                  type="text"
                  value={newPreferredTrades}
                  onChange={(e) => setNewPreferredTrades(e.target.value)}
                  placeholder={t('placeholderPreferredTrades')}
                  className={modalInputClass}
                />
              </div>

              <div>
                <label htmlFor="empanel-contact" className="mb-1 block font-bold text-gray-text">
                  {t('labelContactPerson')}
                </label>
                <input
                  id="empanel-contact"
                  type="text"
                  value={newContactPerson}
                  onChange={(e) => setNewContactPerson(e.target.value)}
                  placeholder={t('placeholderContactPerson')}
                  className={modalInputClass}
                />
              </div>

              <div className="flex items-center justify-end gap-2 border-t border-gray-100 pt-3">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setIsEmpanelModalOpen(false)}
                  className="min-h-11"
                >
                  {t('btnCancel')}
                </Button>
                <Button type="submit" variant="primary" size="sm" className="min-h-11">
                  {t('btnSubmitEmpanel')}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: SHARE CANDIDATE BATCH WITH PARTNER */}
      {isShareBatchModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="share-batch-modal-title"
          onClick={() => setIsShareBatchModalOpen(false)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg space-y-5 rounded-2xl border border-surface-border bg-white p-6 shadow-xl"
          >
            <div className="flex items-center justify-between border-b border-gray-100 pb-3">
              <div className="flex items-center gap-2">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-orange-100 text-orange-600">
                  <Send className="h-4 w-4" aria-hidden="true" />
                </div>
                <h3 id="share-batch-modal-title" className="text-sm font-bold text-charcoal-dark">
                  {t('modalShareBatchTitle')}
                </h3>
              </div>
              <button
                type="button"
                aria-label={tp('closeModalAria')}
                onClick={() => setIsShareBatchModalOpen(false)}
                className="inline-flex min-h-11 min-w-11 cursor-pointer items-center justify-center rounded-lg text-gray-muted hover:bg-gray-soft hover:text-charcoal-dark focus-visible:outline focus-visible:outline-2 focus-visible:outline-charcoal"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>

            <p className="text-xs leading-relaxed text-gray-muted">{t('modalShareBatchDesc')}</p>

            {tieUps.length === 0 ? (
              <div className="space-y-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-950">
                <p className="font-medium">{tp('noPartnerForShare')}</p>
                <div className="flex items-center justify-end gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setIsShareBatchModalOpen(false)}
                    className="min-h-11"
                  >
                    {t('btnCancel')}
                  </Button>
                  <Button
                    type="button"
                    variant="primary"
                    size="sm"
                    className="min-h-11"
                    onClick={() => {
                      setIsShareBatchModalOpen(false);
                      setActiveSubTab('tieups');
                      setIsEmpanelModalOpen(true);
                    }}
                  >
                    {tp('goEmpanelFirst')}
                  </Button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleShareBatchSubmit} className="space-y-4 text-xs">
                <div>
                  <label htmlFor="share-batch-partner" className="mb-1 block font-bold text-gray-text">
                    {t('labelSelectPartner')}
                  </label>
                  <select
                    id="share-batch-partner"
                    value={shareCompanyId}
                    onChange={(e) => setShareCompanyId(e.target.value)}
                    className={modalInputClass}
                  >
                    {tieUps.map((tu) => (
                      <option key={tu.id} value={tu.id}>
                        {tu.companyName} ({tu.sector})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="share-batch-subject" className="mb-1 block font-bold text-gray-text">
                    {t('labelCampusDriveSubject')}
                  </label>
                  <input
                    id="share-batch-subject"
                    type="text"
                    required
                    value={shareDriveSubject}
                    onChange={(e) => setShareDriveSubject(e.target.value)}
                    placeholder={t('placeholderDriveSubject')}
                    className={modalInputClass}
                  />
                </div>

                <div className="space-y-1 rounded-xl border border-orange-200 bg-orange-50 p-3 text-[11px] text-orange-900">
                  <span className="block font-bold">
                    {t('candidatesSelected', { count: selectedStudentIds.length })}
                  </span>
                  <span className="block text-gray-text">{t('contactMaskedTooltip')}</span>
                </div>

                <div className="flex items-center justify-end gap-2 border-t border-gray-100 pt-3">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setIsShareBatchModalOpen(false)}
                    className="min-h-11"
                  >
                    {t('btnCancel')}
                  </Button>
                  <Button
                    type="submit"
                    size="sm"
                    className="min-h-11 bg-orange-600 font-bold text-white hover:bg-orange-700"
                  >
                    <Send className="mr-1 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    {t('btnDispatchBatch')}
                  </Button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* MODAL: VERIFIED CANDIDATE BROCHURE PREVIEW / EXPORT (PII MASKED FOR EMPLOYERS) */}
      {isBrochureModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="brochure-modal-title"
          onClick={() => setIsBrochureModalOpen(false)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs print:static print:inset-auto print:bg-white print:p-0"
        >
          <style>{`
            @media print {
              body * {
                visibility: hidden !important;
              }
              #printable-candidate-brochure,
              #printable-candidate-brochure * {
                visibility: visible !important;
              }
              #printable-candidate-brochure {
                position: absolute !important;
                left: 0 !important;
                top: 0 !important;
                width: 100% !important;
                max-width: 100% !important;
                box-shadow: none !important;
                border: none !important;
                padding: 16px !important;
              }
              .no-print {
                display: none !important;
              }
            }
          `}</style>
          <div
            id="printable-candidate-brochure"
            onClick={(e) => e.stopPropagation()}
            className="max-h-[90vh] w-full max-w-3xl space-y-5 overflow-y-auto rounded-2xl border border-surface-border bg-white p-6 shadow-2xl print:max-h-none print:overflow-visible print:border-none print:shadow-none"
          >
            <div className="flex items-center justify-between gap-2 border-b border-gray-100 pb-3">
              <div className="flex items-center gap-2">
                <div className="no-print flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-blue-100 text-blue-600">
                  <FileText className="h-4 w-4" aria-hidden="true" />
                </div>
                <div>
                  <h3 id="brochure-modal-title" className="text-sm font-bold text-charcoal-dark">
                    {t('modalBrochureTitle')}
                  </h3>
                  <span className="text-[11px] text-gray-muted">
                    {institution.institutionName} • {institution.city}, {institution.state}
                  </span>
                </div>
              </div>
              <button
                type="button"
                aria-label={tp('closeModalAria')}
                onClick={() => setIsBrochureModalOpen(false)}
                className="no-print inline-flex min-h-11 min-w-11 cursor-pointer items-center justify-center rounded-lg text-gray-muted hover:bg-gray-soft hover:text-charcoal-dark focus-visible:outline focus-visible:outline-2 focus-visible:outline-charcoal"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-blue-200 bg-blue-50 p-3 text-xs text-blue-900">
              <div className="flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 shrink-0 text-blue-600" aria-hidden="true" />
                <span>{t('brochureSeal')} — {tp('brochurePiiNote')}</span>
              </div>
              <span className="font-mono text-[11px] font-bold">
                {new Date().toISOString().split('T')[0]}
              </span>
            </div>

            <p className="text-xs text-gray-muted">{t('modalBrochureDesc')}</p>

            <div className="overflow-x-auto rounded-xl border border-surface-border text-xs">
              <table className="w-full text-left">
                <thead className="border-b border-gray-200 bg-gray-surface text-[10px] font-bold uppercase text-gray-muted">
                  <tr>
                    <th scope="col" className="px-3 py-2.5">#</th>
                    <th scope="col" className="px-3 py-2.5">{t('colCandidate')}</th>
                    <th scope="col" className="px-3 py-2.5">{t('colTrade')}</th>
                    <th scope="col" className="px-3 py-2.5">{t('colBatchGrade')}</th>
                    <th scope="col" className="px-3 py-2.5">{t('colSkills')}</th>
                    <th scope="col" className="px-3 py-2.5">{t('colContact')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {studentList
                    .filter((s) => selectedStudentIds.includes(s.id))
                    .map((st, idx) => (
                      <tr key={st.id} className="hover:bg-gray-surface/50">
                        <td className="px-3 py-2.5 font-mono text-gray-muted">{idx + 1}</td>
                        <td className="px-3 py-2.5">
                          <div className="font-bold text-charcoal-dark">{st.studentName}</div>
                          <div className="font-mono text-[10px] text-gray-muted">{st.rollNumber}</div>
                        </td>
                        <td className="px-3 py-2.5 font-medium text-charcoal">
                          {st.trade || st.stream}
                        </td>
                        <td className="px-3 py-2.5">
                          <span className="font-semibold text-gray-text">{st.passingYear}</span>
                          {st.grade && (
                            <span className="ml-1 rounded bg-emerald-50 px-1 py-0.5 text-[10px] font-bold text-emerald-700">
                              {st.grade}
                            </span>
                          )}
                        </td>
                        <td className="px-3 py-2.5">
                          <div className="flex max-w-xs flex-wrap gap-1">
                            {st.skills && st.skills.length > 0 ? (
                              st.skills.map((sk, sidx) => (
                                <span
                                  key={`${sk}-${sidx}`}
                                  className="rounded-full border border-purple-100 bg-purple-50 px-1.5 py-0.5 text-[10px] font-medium text-purple-700"
                                >
                                  {sk}
                                </span>
                              ))
                            ) : (
                              <span className="text-[10px] italic text-gray-muted">
                                {tp('verifiedSkillsFallback')}
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="px-3 py-2.5">
                          <div className="space-y-0.5">
                            <span className="block font-mono text-[10px] text-gray-text">
                              {maskContactNumber(st.phone, 'employer')}
                            </span>
                            <span className="block font-mono text-[9px] text-gray-muted">
                              {maskEmailAddress(st.email, 'employer')}
                            </span>
                          </div>
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>

            <div className="no-print flex flex-wrap items-center justify-between gap-3 border-t border-gray-100 pt-3">
              <span className="font-mono text-[11px] text-gray-muted">
                {t('candidatesSelected', { count: selectedStudentIds.length })} • {t('piiMaskedBadge')}
              </span>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setIsBrochureModalOpen(false)}
                  className="min-h-11"
                >
                  {t('btnCancel')}
                </Button>
                <Button
                  type="button"
                  size="sm"
                  className="inline-flex min-h-11 items-center gap-1.5 bg-blue-600 font-bold text-white hover:bg-blue-700"
                  onClick={() => window.print()}
                >
                  <Printer className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  {t('btnPrintBrochure')}
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
