'use client';

import React, { useState, useEffect, useCallback } from 'react';
import * as Sentry from '@sentry/nextjs';
import { useTranslations } from 'next-intl';
import { useApp } from '../../../context/AppContext';
import {
  GraduationCap,
  BookOpen,
  IndianRupee,
  Building2,
  UserCheck,
  Sparkles,
  Plus,
  Trash2,
  Save,
  Phone,
  MessageSquare,
  AlertCircle,
  RefreshCw,
} from 'lucide-react';
import type {
  CourseItem,
  SubjectItem,
  FeeItem,
  DepartmentItem,
  FacultyItem,
  InstitutionCmsInput,
  InquiryStatus,
  InstitutionInquiryLead,
} from '@indian-job-portal/validation';
import {
  fetchInstitutionCms,
  updateInstitutionCms,
  fetchInstitutionInquiries,
  updateInquiryStatus,
} from './institutionApi';

interface InstitutionCmsEditorProps {
  readonly initialSection?: 'courses' | 'inquiries';
}

function normalizeIndianWhatsAppNumber(rawPhone?: string | null): string | null {
  const digits = (rawPhone || '').replace(/\D/g, '');
  if (digits.length === 10 && /^[6-9]\d{9}$/.test(digits)) {
    return `91${digits}`;
  }
  if (digits.length === 12 && digits.startsWith('91') && /^91[6-9]\d{9}$/.test(digits)) {
    return digits;
  }
  return null;
}

function computeTotalAnnualFee(row: FeeItem): number {
  return (
    Math.max(0, row.tuitionFee || 0) +
    Math.max(0, row.developmentFee || 0) +
    Math.max(0, row.examFee || 0) +
    Math.max(0, row.hostelFee || 0) +
    Math.max(0, row.oneTimeAdmissionFee || 0)
  );
}

const cellInputClass =
  'min-h-11 w-full rounded-lg border border-gray-300 bg-white px-2.5 py-1.5 text-xs text-charcoal-dark focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-orange';

export function InstitutionCmsEditor({
  initialSection = 'courses',
}: InstitutionCmsEditorProps) {
  const t = useTranslations('InstitutionWorkspace');
  const tp = useTranslations('institutionPolish');
  const { addToast, isAuthenticated } = useApp();
  const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001';

  const [activeSubTab, setActiveSubTab] = useState<
    'courses' | 'subjects' | 'fees' | 'departments' | 'faculty' | 'paste-ai' | 'inquiries'
  >(initialSection);


  const [courses, setCourses] = useState<CourseItem[]>([]);
  const [subjects, setSubjects] = useState<SubjectItem[]>([]);
  const [feeStructure, setFeeStructure] = useState<FeeItem[]>([]);
  const [departments, setDepartments] = useState<DepartmentItem[]>([]);
  const [faculty, setFaculty] = useState<FacultyItem[]>([]);
  const [welcomeText, setWelcomeText] = useState<string>('');
  const [aiText, setAiText] = useState<string>('');
  const [inquiries, setInquiries] = useState<InstitutionInquiryLead[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [loadError, setLoadError] = useState<boolean>(false);
  const [isSaving, setIsSaving] = useState<boolean>(false);

  const loadData = useCallback(async () => {
    setIsLoading(true);
    setLoadError(false);
    try {
      const [cmsRes, inqRes] = await Promise.all([
        initialSection === 'courses' ? fetchInstitutionCms() : null,
        initialSection === 'inquiries' && isAuthenticated ? fetchInstitutionInquiries(apiUrl, '') : Promise.resolve([]),
      ]);

      if (cmsRes) {
        setCourses(Array.isArray(cmsRes.courses) ? cmsRes.courses : []);
        setSubjects(Array.isArray(cmsRes.subjects) ? cmsRes.subjects : []);
        setFeeStructure(Array.isArray(cmsRes.feeStructure) ? cmsRes.feeStructure : []);
        setDepartments(Array.isArray(cmsRes.departments) ? cmsRes.departments : []);
        setFaculty(Array.isArray(cmsRes.faculty) ? cmsRes.faculty : []);
        setWelcomeText(cmsRes.welcomeText || '');
      }

      if (Array.isArray(inqRes)) {
        setInquiries(inqRes);
      }
    } catch (err) {
      Sentry.captureException(err);
      setLoadError(true);
    } finally {
      setIsLoading(false);
    }
  }, [apiUrl, initialSection, isAuthenticated]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  // Handle Save CMS
  const handleSaveCms = async () => {
    if (loadError || isLoading || isSaving) return;
    if (!isAuthenticated) {
      addToast({
        type: 'error',
        title: tp('cmsAuthRequiredTitle'),
        message: tp('cmsAuthRequiredDesc'),
      });
      return;
    }

    setIsSaving(true);
    try {
      const payload: InstitutionCmsInput = {
        courses,
        subjects,
        feeStructure,
        departments,
        faculty,
        welcomeText,
        updatedAt: new Date().toISOString(),
      };

      await updateInstitutionCms(apiUrl, '', payload);
      addToast({
        type: 'success',
        title: t('toastCmsSaved'),
        message: t('toastCmsSavedDesc'),
      });
    } catch (err) {
      Sentry.captureException(err);
      addToast({
        type: 'error',
        title: tp('cmsSaveError'),
        message: err instanceof Error ? err.message : 'Failed to update institution CMS content.',
      });
    } finally {
      setIsSaving(false);
    }
  };

  // AI / Prospectus Text Quick Importer (INT-02)
  const handleImportAiText = () => {
    if (!aiText.trim()) return;

    const lines = aiText
      .split('\n')
      .map((l) => l.trim())
      .filter((l) => l.length > 0);

    const newCourses: CourseItem[] = [];
    const newFees: FeeItem[] = [];

    lines.forEach((line, index) => {
      const parts = line.split(/[-–|:,]/).map((p) => p.trim());
      if (parts.length >= 2 && parts[0]) {
        const cName = parts[0];
        const cDuration = parts[1] || '1 Year';
        const parsedFee = parts[2] ? parseInt(parts[2].replace(/\D/g, ''), 10) : 0;
        const cFee = Number.isFinite(parsedFee) && parsedFee > 0 ? parsedFee : 0;

        newCourses.push({
          id: crypto.randomUUID(),
          name: cName,
          code: `CRS-${courses.length + index + 1}`,
          duration: cDuration,
          annualIntake: 0,
          eligibility: '',
          description: line,
        });

        newFees.push({
          id: crypto.randomUUID(),
          courseName: cName,
          tuitionFee: cFee,
          developmentFee: 0,
          examFee: 0,
          hostelFee: 0,
          oneTimeAdmissionFee: 0,
          totalAnnualFee: cFee,
          remarks: '',
        });
      }
    });

    if (newCourses.length > 0) {
      setCourses((prev) => [...prev, ...newCourses]);
      setFeeStructure((prev) => [...prev, ...newFees]);
      setAiText('');
      setActiveSubTab('courses');
      addToast({
        type: 'success',
        title: t('cmsTabPasteAi'),
        message: tp('cmsAiParseSuccess', { count: newCourses.length }),
      });
    } else {
      addToast({
        type: 'warning',
        title: t('cmsTabPasteAi'),
        message: tp('cmsAiParseEmpty'),
      });
    }
  };

  // Update Inquiry Status
  const handleStatusChange = async (inquiryId: string, newStatus: InquiryStatus) => {
    if (!isAuthenticated) {
      addToast({
        type: 'error',
        title: tp('cmsAuthRequiredTitle'),
        message: tp('cmsAuthRequiredDesc'),
      });
      return;
    }

    try {
      await updateInquiryStatus(apiUrl, '', inquiryId, newStatus);
      setInquiries((prev) =>
        prev.map((inq) => (inq.id === inquiryId ? { ...inq, status: newStatus } : inq)),
      );
      addToast({
        type: 'success',
        title: tp('cmsInquiryUpdated'),
        message: tp('cmsInquiryUpdatedDesc', { status: newStatus }),
      });
    } catch (err) {
      Sentry.captureException(err);
      addToast({
        type: 'error',
        title: tp('cmsInquiryUpdateFailed'),
        message: err instanceof Error ? err.message : 'Failed to update inquiry status.',
      });
    }
  };

  const subTabs = [
    { id: 'courses' as const, label: `${t('cmsTabCourses')} (${courses.length})`, icon: GraduationCap },
    { id: 'subjects' as const, label: `${t('cmsTabSubjects')} (${subjects.length})`, icon: BookOpen },
    { id: 'fees' as const, label: `${t('cmsTabFees')} (${feeStructure.length})`, icon: IndianRupee },
    { id: 'departments' as const, label: `${t('cmsTabDepartments')} (${departments.length})`, icon: Building2 },
    { id: 'faculty' as const, label: `${t('cmsTabFaculty')} (${faculty.length})`, icon: UserCheck },
    { id: 'paste-ai' as const, label: t('cmsTabPasteAi'), icon: Sparkles },
  ];

  return (
    <div className="space-y-5 rounded-2xl border border-surface-border bg-white p-4 shadow-card sm:space-y-6 sm:p-6">
      {initialSection === 'courses' && (
      <div className="flex flex-col justify-between gap-4 border-b border-gray-100 pb-4 sm:flex-row sm:items-center">
        <div>
          <h2 className="flex items-center gap-2 text-base font-bold text-charcoal-dark sm:text-lg">
            <GraduationCap className="h-5 w-5 shrink-0 text-brand-orange" aria-hidden="true" />
            <span>{t('cmsHeading')}</span>
          </h2>
          <p className="mt-0.5 text-xs text-gray-muted">{t('cmsSubheading')}</p>
        </div>

        <button
          type="button"
          onClick={handleSaveCms}
          disabled={isSaving || isLoading || loadError || activeSubTab==='inquiries'}
          className="flex min-h-11 cursor-pointer items-center justify-center gap-2 self-start rounded-xl bg-brand-orange px-4 py-2 text-xs font-bold text-white shadow-xs motion-safe:transition-colors hover:bg-brand-orange-hover focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-charcoal disabled:opacity-50 sm:self-auto"
        >
          <Save className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{isSaving ? tp('cmsSaving') : t('btnSaveCms')}</span>
        </button>
      </div>

      )}
      {loadError && (
        <div
          role="alert"
          className="flex flex-col justify-between gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-xs text-red-900 sm:flex-row sm:items-center"
        >
          <div className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0 text-red-600" aria-hidden="true" />
            <span>{tp('cmsLoadError')}</span>
          </div>
          <button
            type="button"
            onClick={() => void loadData()}
            className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-lg border border-red-300 bg-white px-3 py-1.5 font-semibold text-red-800 hover:bg-red-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-charcoal"
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{tp('cmsRetry')}</span>
          </button>
        </div>
      )}

      {initialSection === 'courses' && (
      <div
        role="tablist"
        aria-label={t('cmsHeading')}
        className="flex gap-1.5 overflow-x-auto border-b border-gray-200 pb-0.5 text-xs font-semibold"
      >
        {subTabs.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeSubTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => setActiveSubTab(tab.id)}
              className={`flex min-h-11 cursor-pointer items-center gap-2 whitespace-nowrap border-b-2 px-3.5 py-2 motion-safe:transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-charcoal ${
                isActive
                  ? 'border-brand-orange bg-orange-50/50 text-brand-orange'
                  : 'border-transparent text-gray-muted hover:border-gray-200 hover:text-charcoal-dark'
              }`}
            >
              <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      )}
      {isLoading && (
        <p role="status" className="py-4 text-xs font-medium text-gray-muted">
          {tp('cmsLoading')}
        </p>
      )}

      {/* SUB-TAB 1: COURSES */}
      {!isLoading && activeSubTab === 'courses' && (
        <div role="tabpanel" className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-charcoal-dark">{tp('cmsManageCourses')}</h3>
            <button
              type="button"
              onClick={() => {
                const newCourse: CourseItem = {
                  id: crypto.randomUUID(),
                  name: '',
                  code: '',
                  duration: '',
                  annualIntake: 0,
                  eligibility: '',
                  description: '',
                };
                setCourses((prev) => [...prev, newCourse]);
              }}
              className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-lg bg-orange-50 px-3 py-1.5 text-xs font-bold text-brand-orange motion-safe:transition-colors hover:bg-orange-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-charcoal"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{t('btnAddCourse')}</span>
            </button>
          </div>

          {courses.length === 0 ? (
            <div className="rounded-xl border border-dashed border-gray-light bg-gray-surface p-8 text-center text-xs text-gray-muted">
              {tp('cmsEmptyCourses')}
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4">
              {courses.map((course, idx) => {
                const cid = course.id || `course-${idx}`;
                return (
                  <div
                    key={cid}
                    className="space-y-3 rounded-xl border border-surface-border bg-gray-surface/70 p-4"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="grid flex-1 grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
                        <div className="lg:col-span-2">
                          <label htmlFor={`cms-course-name-${cid}`} className="mb-1 block text-[11px] font-bold uppercase text-gray-muted">
                            {tp('cmsCourseName')}
                          </label>
                          <input
                            id={`cms-course-name-${cid}`}
                            type="text"
                            value={course.name}
                            onChange={(e) => {
                              const updated = [...courses];
                              updated[idx] = { ...course, name: e.target.value };
                              setCourses(updated);
                            }}
                            className={`${cellInputClass} font-semibold`}
                          />
                        </div>
                        <div>
                          <label htmlFor={`cms-course-code-${cid}`} className="mb-1 block text-[11px] font-bold uppercase text-gray-muted">
                            {tp('cmsCourseCode')}
                          </label>
                          <input
                            id={`cms-course-code-${cid}`}
                            type="text"
                            value={course.code || ''}
                            onChange={(e) => {
                              const updated = [...courses];
                              updated[idx] = { ...course, code: e.target.value };
                              setCourses(updated);
                            }}
                            className={`${cellInputClass} font-mono`}
                          />
                        </div>
                        <div>
                          <label htmlFor={`cms-course-duration-${cid}`} className="mb-1 block text-[11px] font-bold uppercase text-gray-muted">
                            {tp('cmsCourseDuration')}
                          </label>
                          <input
                            id={`cms-course-duration-${cid}`}
                            type="text"
                            value={course.duration}
                            onChange={(e) => {
                              const updated = [...courses];
                              updated[idx] = { ...course, duration: e.target.value };
                              setCourses(updated);
                            }}
                            className={cellInputClass}
                          />
                        </div>
                        <div>
                          <label htmlFor={`cms-course-intake-${cid}`} className="mb-1 block text-[11px] font-bold uppercase text-gray-muted">
                            {tp('cmsCourseIntake')}
                          </label>
                          <input
                            id={`cms-course-intake-${cid}`}
                            type="number"
                            min={0}
                            value={course.annualIntake}
                            onChange={(e) => {
                              const updated = [...courses];
                              updated[idx] = {
                                ...course,
                                annualIntake: Math.max(0, parseInt(e.target.value, 10) || 0),
                              };
                              setCourses(updated);
                            }}
                            className={`${cellInputClass} font-mono tabular-nums`}
                          />
                        </div>
                      </div>

                      <button
                        type="button"
                        aria-label={tp('cmsRemoveCourse', { name: course.name || `${idx + 1}` })}
                        onClick={() => setCourses(courses.filter((_, i) => i !== idx))}
                        className="mt-5 inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-lg text-gray-muted hover:bg-red-50 hover:text-red-600 focus-visible:outline focus-visible:outline-2 focus-visible:outline-charcoal"
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </div>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                      <div>
                        <label htmlFor={`cms-course-elig-${cid}`} className="mb-1 block text-[11px] font-bold uppercase text-gray-muted">
                          {tp('cmsCourseEligibility')}
                        </label>
                        <input
                          id={`cms-course-elig-${cid}`}
                          type="text"
                          value={course.eligibility}
                          onChange={(e) => {
                            const updated = [...courses];
                            updated[idx] = { ...course, eligibility: e.target.value };
                            setCourses(updated);
                          }}
                          className={cellInputClass}
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <label htmlFor={`cms-course-desc-${cid}`} className="mb-1 block text-[11px] font-bold uppercase text-gray-muted">
                          {tp('cmsCourseDesc')}
                        </label>
                        <textarea
                          id={`cms-course-desc-${cid}`}
                          rows={2}
                          value={course.description || ''}
                          onChange={(e) => {
                            const updated = [...courses];
                            updated[idx] = { ...course, description: e.target.value };
                            setCourses(updated);
                          }}
                          className="w-full rounded-lg border border-gray-300 bg-white px-2.5 py-1.5 text-xs text-gray-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-orange"
                        />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* SUB-TAB 2: SUBJECTS */}
      {!isLoading && activeSubTab === 'subjects' && (
        <div role="tabpanel" className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-charcoal-dark">{tp('cmsManageSubjects')}</h3>
            <button
              type="button"
              onClick={() => {
                const newSub: SubjectItem = {
                  id: crypto.randomUUID(),
                  courseName: courses[0]?.name || '',
                  name: '',
                  code: '',
                  semester: '',
                  credits: 4,
                  description: '',
                };
                setSubjects((prev) => [...prev, newSub]);
              }}
              className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-lg bg-orange-50 px-3 py-1.5 text-xs font-bold text-brand-orange motion-safe:transition-colors hover:bg-orange-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-charcoal"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{t('btnAddSubject')}</span>
            </button>
          </div>

          {subjects.length === 0 ? (
            <div className="rounded-xl border border-dashed border-gray-light bg-gray-surface p-8 text-center text-xs text-gray-muted">
              {tp('cmsEmptySubjects')}
            </div>
          ) : (
            <div className="space-y-3">
              {subjects.map((sub, idx) => {
                const sid = sub.id || `subject-${idx}`;
                return (
                  <div
                    key={sid}
                    className="flex flex-col items-stretch justify-between gap-3 rounded-xl border border-surface-border bg-gray-surface/70 p-3 text-xs sm:flex-row sm:items-end"
                  >
                    <div className="grid flex-1 grid-cols-1 gap-2.5 sm:grid-cols-4">
                      <div>
                        <label htmlFor={`cms-sub-course-${sid}`} className="mb-1 block text-[10px] font-bold uppercase text-gray-muted">
                          {tp('cmsSubjectCourse')}
                        </label>
                        <input
                          id={`cms-sub-course-${sid}`}
                          type="text"
                          value={sub.courseName}
                          onChange={(e) => {
                            const updated = [...subjects];
                            updated[idx] = { ...sub, courseName: e.target.value };
                            setSubjects(updated);
                          }}
                          className={cellInputClass}
                        />
                      </div>
                      <div>
                        <label htmlFor={`cms-sub-name-${sid}`} className="mb-1 block text-[10px] font-bold uppercase text-gray-muted">
                          {tp('cmsSubjectName')}
                        </label>
                        <input
                          id={`cms-sub-name-${sid}`}
                          type="text"
                          value={sub.name}
                          onChange={(e) => {
                            const updated = [...subjects];
                            updated[idx] = { ...sub, name: e.target.value };
                            setSubjects(updated);
                          }}
                          className={`${cellInputClass} font-semibold`}
                        />
                      </div>
                      <div>
                        <label htmlFor={`cms-sub-sem-${sid}`} className="mb-1 block text-[10px] font-bold uppercase text-gray-muted">
                          {tp('cmsSubjectSemester')}
                        </label>
                        <input
                          id={`cms-sub-sem-${sid}`}
                          type="text"
                          value={sub.semester}
                          onChange={(e) => {
                            const updated = [...subjects];
                            updated[idx] = { ...sub, semester: e.target.value };
                            setSubjects(updated);
                          }}
                          className={cellInputClass}
                        />
                      </div>
                      <div>
                        <label htmlFor={`cms-sub-desc-${sid}`} className="mb-1 block text-[10px] font-bold uppercase text-gray-muted">
                          {tp('cmsSubjectDesc')}
                        </label>
                        <input
                          id={`cms-sub-desc-${sid}`}
                          type="text"
                          value={sub.description || ''}
                          onChange={(e) => {
                            const updated = [...subjects];
                            updated[idx] = { ...sub, description: e.target.value };
                            setSubjects(updated);
                          }}
                          className={cellInputClass}
                        />
                      </div>
                    </div>

                    <button
                      type="button"
                      aria-label={tp('cmsRemoveSubject', { name: sub.name || `${idx + 1}` })}
                      onClick={() => setSubjects(subjects.filter((_, i) => i !== idx))}
                      className="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center self-end rounded-lg text-gray-muted hover:bg-red-50 hover:text-red-600 focus-visible:outline focus-visible:outline-2 focus-visible:outline-charcoal"
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* SUB-TAB 3: FEE STRUCTURE TABLE */}
      {!isLoading && activeSubTab === 'fees' && (
        <div role="tabpanel" className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-charcoal-dark">{tp('cmsManageFees')}</h3>
              <p className="text-xs text-gray-muted">{tp('cmsManageFeesDesc')}</p>
            </div>
            <button
              type="button"
              onClick={() => {
                const newFee: FeeItem = {
                  id: crypto.randomUUID(),
                  courseName: courses[0]?.name || '',
                  tuitionFee: 0,
                  developmentFee: 0,
                  examFee: 0,
                  hostelFee: 0,
                  oneTimeAdmissionFee: 0,
                  totalAnnualFee: 0,
                  remarks: '',
                };
                setFeeStructure((prev) => [...prev, newFee]);
              }}
              className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-lg bg-orange-50 px-3 py-1.5 text-xs font-bold text-brand-orange motion-safe:transition-colors hover:bg-orange-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-charcoal"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{t('btnAddFeeRow')}</span>
            </button>
          </div>

          {feeStructure.length === 0 ? (
            <div className="rounded-xl border border-dashed border-gray-light bg-gray-surface p-8 text-center text-xs text-gray-muted">
              {tp('cmsEmptyFees')}
            </div>
          ) : (
            <div className="overflow-x-auto rounded-xl border border-surface-border">
              <table className="min-w-full divide-y divide-gray-200 text-xs">
                <thead className="bg-gray-surface">
                  <tr>
                    <th scope="col" className="px-3 py-2.5 text-left font-bold uppercase text-gray-muted">{tp('cmsFeeCourse')}</th>
                    <th scope="col" className="px-3 py-2.5 text-right font-bold uppercase text-gray-muted">{tp('cmsFeeTuition')}</th>
                    <th scope="col" className="px-3 py-2.5 text-right font-bold uppercase text-gray-muted">{tp('cmsFeeDev')}</th>
                    <th scope="col" className="px-3 py-2.5 text-right font-bold uppercase text-gray-muted">{tp('cmsFeeExam')}</th>
                    <th scope="col" className="px-3 py-2.5 text-right font-bold uppercase text-gray-muted">{tp('cmsFeeHostel')}</th>
                    <th scope="col" className="px-3 py-2.5 text-right font-bold uppercase text-gray-muted">{tp('cmsFeeAdmission')}</th>
                    <th scope="col" className="px-3 py-2.5 text-right font-bold uppercase text-gray-muted">{tp('cmsFeeTotal')}</th>
                    <th scope="col" className="px-3 py-2.5 text-left font-bold uppercase text-gray-muted">{tp('cmsFeeRemarks')}</th>
                    <th scope="col" className="px-3 py-2.5 text-center font-bold uppercase text-gray-muted">{tp('cmsAction')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100 bg-white">
                  {feeStructure.map((row, idx) => {
                    const rowLabel = row.courseName || `${idx + 1}`;
                    const updateFeeField = (field: 'tuitionFee' | 'developmentFee' | 'examFee' | 'hostelFee' | 'oneTimeAdmissionFee', raw: string) => {
                      const val = Math.max(0, parseInt(raw, 10) || 0);
                      const updated = [...feeStructure];
                      const nextRow = { ...row, [field]: val };
                      updated[idx] = { ...nextRow, totalAnnualFee: computeTotalAnnualFee(nextRow) };
                      setFeeStructure(updated);
                    };
                    return (
                      <tr key={row.id || idx}>
                        <td className="min-w-[140px] px-3 py-2">
                          <input
                            type="text"
                            aria-label={`${tp('cmsFeeCourse')} ${rowLabel}`}
                            value={row.courseName}
                            onChange={(e) => {
                              const updated = [...feeStructure];
                              updated[idx] = { ...row, courseName: e.target.value };
                              setFeeStructure(updated);
                            }}
                            className={`${cellInputClass} font-semibold`}
                          />
                        </td>
                        <td className="px-3 py-2">
                          <input
                            type="number"
                            min={0}
                            aria-label={`${tp('cmsFeeTuition')} ${rowLabel}`}
                            value={row.tuitionFee}
                            onChange={(e) => updateFeeField('tuitionFee', e.target.value)}
                            className={`${cellInputClass} w-24 text-right font-mono tabular-nums`}
                          />
                        </td>
                        <td className="px-3 py-2">
                          <input
                            type="number"
                            min={0}
                            aria-label={`${tp('cmsFeeDev')} ${rowLabel}`}
                            value={row.developmentFee || 0}
                            onChange={(e) => updateFeeField('developmentFee', e.target.value)}
                            className={`${cellInputClass} w-20 text-right font-mono tabular-nums`}
                          />
                        </td>
                        <td className="px-3 py-2">
                          <input
                            type="number"
                            min={0}
                            aria-label={`${tp('cmsFeeExam')} ${rowLabel}`}
                            value={row.examFee || 0}
                            onChange={(e) => updateFeeField('examFee', e.target.value)}
                            className={`${cellInputClass} w-20 text-right font-mono tabular-nums`}
                          />
                        </td>
                        <td className="px-3 py-2">
                          <input
                            type="number"
                            min={0}
                            aria-label={`${tp('cmsFeeHostel')} ${rowLabel}`}
                            value={row.hostelFee || 0}
                            onChange={(e) => updateFeeField('hostelFee', e.target.value)}
                            className={`${cellInputClass} w-20 text-right font-mono tabular-nums`}
                          />
                        </td>
                        <td className="px-3 py-2">
                          <input
                            type="number"
                            min={0}
                            aria-label={`${tp('cmsFeeAdmission')} ${rowLabel}`}
                            value={row.oneTimeAdmissionFee || 0}
                            onChange={(e) => updateFeeField('oneTimeAdmissionFee', e.target.value)}
                            className={`${cellInputClass} w-20 text-right font-mono tabular-nums`}
                          />
                        </td>
                        <td className="whitespace-nowrap px-3 py-2 text-right font-mono font-bold tabular-nums text-brand-orange">
                          ₹{row.totalAnnualFee.toLocaleString('en-IN')}
                        </td>
                        <td className="min-w-[140px] px-3 py-2">
                          <input
                            type="text"
                            aria-label={`${tp('cmsFeeRemarks')} ${rowLabel}`}
                            value={row.remarks || ''}
                            onChange={(e) => {
                              const updated = [...feeStructure];
                              updated[idx] = { ...row, remarks: e.target.value };
                              setFeeStructure(updated);
                            }}
                            className={cellInputClass}
                          />
                        </td>
                        <td className="px-3 py-2 text-center">
                          <button
                            type="button"
                            aria-label={tp('cmsRemoveFee', { name: rowLabel })}
                            onClick={() => setFeeStructure(feeStructure.filter((_, i) => i !== idx))}
                            className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg text-gray-muted hover:bg-red-50 hover:text-red-600 focus-visible:outline focus-visible:outline-2 focus-visible:outline-charcoal"
                          >
                            <Trash2 className="h-4 w-4" aria-hidden="true" />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* SUB-TAB 4: DEPARTMENTS */}
      {!isLoading && activeSubTab === 'departments' && (
        <div role="tabpanel" className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-charcoal-dark">{tp('cmsManageDepartments')}</h3>
            <button
              type="button"
              onClick={() => {
                const newDept: DepartmentItem = {
                  id: crypto.randomUUID(),
                  name: '',
                  hodName: '',
                  contactEmail: '',
                  contactPhone: '',
                  labsCount: 1,
                  description: '',
                };
                setDepartments((prev) => [...prev, newDept]);
              }}
              className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-lg bg-orange-50 px-3 py-1.5 text-xs font-bold text-brand-orange motion-safe:transition-colors hover:bg-orange-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-charcoal"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{t('btnAddDept')}</span>
            </button>
          </div>

          {departments.length === 0 ? (
            <div className="rounded-xl border border-dashed border-gray-light bg-gray-surface p-8 text-center text-xs text-gray-muted">
              {tp('cmsEmptyDepartments')}
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              {departments.map((dept, idx) => {
                const did = dept.id || `dept-${idx}`;
                return (
                  <div
                    key={did}
                    className="space-y-3 rounded-xl border border-surface-border bg-gray-surface/70 p-4 text-xs"
                  >
                    <div className="flex items-end justify-between gap-2">
                      <div className="flex-1">
                        <label htmlFor={`cms-dept-name-${did}`} className="mb-1 block text-[10px] font-bold uppercase text-gray-muted">
                          {tp('cmsDeptName')}
                        </label>
                        <input
                          id={`cms-dept-name-${did}`}
                          type="text"
                          value={dept.name}
                          onChange={(e) => {
                            const updated = [...departments];
                            updated[idx] = { ...dept, name: e.target.value };
                            setDepartments(updated);
                          }}
                          className={`${cellInputClass} font-bold`}
                        />
                      </div>
                      <button
                        type="button"
                        aria-label={tp('cmsRemoveDept', { name: dept.name || `${idx + 1}` })}
                        onClick={() => setDepartments(departments.filter((_, i) => i !== idx))}
                        className="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-lg text-gray-muted hover:bg-red-50 hover:text-red-600 focus-visible:outline focus-visible:outline-2 focus-visible:outline-charcoal"
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </div>

                    <div className="grid grid-cols-2 gap-2.5">
                      <div>
                        <label htmlFor={`cms-dept-hod-${did}`} className="mb-1 block text-[10px] font-bold uppercase text-gray-muted">
                          {tp('cmsDeptHod')}
                        </label>
                        <input
                          id={`cms-dept-hod-${did}`}
                          type="text"
                          value={dept.hodName}
                          onChange={(e) => {
                            const updated = [...departments];
                            updated[idx] = { ...dept, hodName: e.target.value };
                            setDepartments(updated);
                          }}
                          className={cellInputClass}
                        />
                      </div>
                      <div>
                        <label htmlFor={`cms-dept-labs-${did}`} className="mb-1 block text-[10px] font-bold uppercase text-gray-muted">
                          {tp('cmsDeptLabs')}
                        </label>
                        <input
                          id={`cms-dept-labs-${did}`}
                          type="number"
                          min={0}
                          value={dept.labsCount}
                          onChange={(e) => {
                            const updated = [...departments];
                            updated[idx] = {
                              ...dept,
                              labsCount: Math.max(0, parseInt(e.target.value, 10) || 0),
                            };
                            setDepartments(updated);
                          }}
                          className={`${cellInputClass} font-mono tabular-nums`}
                        />
                      </div>
                    </div>

                    <div>
                      <label htmlFor={`cms-dept-desc-${did}`} className="mb-1 block text-[10px] font-bold uppercase text-gray-muted">
                        {tp('cmsDeptDesc')}
                      </label>
                      <textarea
                        id={`cms-dept-desc-${did}`}
                        rows={2}
                        value={dept.description || ''}
                        onChange={(e) => {
                          const updated = [...departments];
                          updated[idx] = { ...dept, description: e.target.value };
                          setDepartments(updated);
                        }}
                        className="w-full rounded-lg border border-gray-300 bg-white px-2.5 py-1.5 text-xs text-gray-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-orange"
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* SUB-TAB 5: FACULTY */}
      {!isLoading && activeSubTab === 'faculty' && (
        <div role="tabpanel" className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-charcoal-dark">{tp('cmsManageFaculty')}</h3>
            <button
              type="button"
              onClick={() => {
                const newFac: FacultyItem = {
                  id: crypto.randomUUID(),
                  name: '',
                  designation: '',
                  department: departments[0]?.name || '',
                  qualification: '',
                  experienceYears: 0,
                  bio: '',
                };
                setFaculty((prev) => [...prev, newFac]);
              }}
              className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-lg bg-orange-50 px-3 py-1.5 text-xs font-bold text-brand-orange motion-safe:transition-colors hover:bg-orange-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-charcoal"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{t('btnAddFaculty')}</span>
            </button>
          </div>

          {faculty.length === 0 ? (
            <div className="rounded-xl border border-dashed border-gray-light bg-gray-surface p-8 text-center text-xs text-gray-muted">
              {tp('cmsEmptyFaculty')}
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              {faculty.map((fac, idx) => {
                const fid = fac.id || `fac-${idx}`;
                return (
                  <div
                    key={fid}
                    className="space-y-3 rounded-xl border border-surface-border bg-gray-surface/70 p-4 text-xs"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex-1 space-y-2">
                        <div>
                          <label htmlFor={`cms-fac-name-${fid}`} className="mb-1 block text-[10px] font-bold uppercase text-gray-muted">
                            {tp('cmsFacName')}
                          </label>
                          <input
                            id={`cms-fac-name-${fid}`}
                            type="text"
                            value={fac.name}
                            onChange={(e) => {
                              const updated = [...faculty];
                              updated[idx] = { ...fac, name: e.target.value };
                              setFaculty(updated);
                            }}
                            className={`${cellInputClass} font-bold`}
                          />
                        </div>
                        <div>
                          <label htmlFor={`cms-fac-desig-${fid}`} className="mb-1 block text-[10px] font-bold uppercase text-gray-muted">
                            {tp('cmsFacDesignation')}
                          </label>
                          <input
                            id={`cms-fac-desig-${fid}`}
                            type="text"
                            value={fac.designation}
                            onChange={(e) => {
                              const updated = [...faculty];
                              updated[idx] = { ...fac, designation: e.target.value };
                              setFaculty(updated);
                            }}
                            className={cellInputClass}
                          />
                        </div>
                      </div>

                      <button
                        type="button"
                        aria-label={tp('cmsRemoveFaculty', { name: fac.name || `${idx + 1}` })}
                        onClick={() => setFaculty(faculty.filter((_, i) => i !== idx))}
                        className="mt-5 inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-lg text-gray-muted hover:bg-red-50 hover:text-red-600 focus-visible:outline focus-visible:outline-2 focus-visible:outline-charcoal"
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </div>

                    <div className="grid grid-cols-2 gap-2.5 text-[11px]">
                      <div>
                        <label htmlFor={`cms-fac-dept-${fid}`} className="mb-1 block text-[10px] font-bold uppercase text-gray-muted">
                          {tp('cmsFacDept')}
                        </label>
                        <input
                          id={`cms-fac-dept-${fid}`}
                          type="text"
                          value={fac.department}
                          onChange={(e) => {
                            const updated = [...faculty];
                            updated[idx] = { ...fac, department: e.target.value };
                            setFaculty(updated);
                          }}
                          className={cellInputClass}
                        />
                      </div>
                      <div>
                        <label htmlFor={`cms-fac-qual-${fid}`} className="mb-1 block text-[10px] font-bold uppercase text-gray-muted">
                          {tp('cmsFacQualification')}
                        </label>
                        <input
                          id={`cms-fac-qual-${fid}`}
                          type="text"
                          value={fac.qualification}
                          onChange={(e) => {
                            const updated = [...faculty];
                            updated[idx] = { ...fac, qualification: e.target.value };
                            setFaculty(updated);
                          }}
                          className={cellInputClass}
                        />
                      </div>
                    </div>

                    <div>
                      <label htmlFor={`cms-fac-bio-${fid}`} className="mb-1 block text-[10px] font-bold uppercase text-gray-muted">
                        {tp('cmsFacBio')}
                      </label>
                      <textarea
                        id={`cms-fac-bio-${fid}`}
                        rows={2}
                        value={fac.bio || ''}
                        onChange={(e) => {
                          const updated = [...faculty];
                          updated[idx] = { ...fac, bio: e.target.value };
                          setFaculty(updated);
                        }}
                        className="w-full rounded-lg border border-gray-300 bg-white px-2.5 py-1.5 text-xs text-gray-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-orange"
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* SUB-TAB 6: AI / PROSPECTUS TEXT PASTE */}
      {!isLoading && activeSubTab === 'paste-ai' && (
        <div role="tabpanel" className="space-y-4">
          <div className="space-y-1.5 rounded-xl border border-orange-200 bg-orange-50/60 p-4 text-xs text-orange-950">
            <h3 className="flex items-center gap-1.5 font-bold text-brand-orange">
              <Sparkles className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{tp('cmsAiTitle')}</span>
            </h3>
            <p>{tp('cmsAiDesc')}</p>
          </div>

          <div>
            <label htmlFor="cms-ai-paste-textarea" className="mb-1 block text-xs font-bold text-gray-text">
              {tp('cmsAiLabel')}
            </label>
            <textarea
              id="cms-ai-paste-textarea"
              rows={8}
              value={aiText}
              onChange={(e) => setAiText(e.target.value)}
              placeholder={tp('cmsAiPlaceholder')}
              className="w-full rounded-xl border border-gray-300 bg-gray-surface p-3 font-mono text-xs text-charcoal-dark focus:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-orange"
            />
          </div>

          <button
            type="button"
            disabled={!aiText.trim()}
            onClick={handleImportAiText}
            className="flex min-h-11 cursor-pointer items-center gap-2 rounded-xl bg-slate-900 px-4 py-2 text-xs font-bold text-white shadow-xs motion-safe:transition-colors hover:bg-slate-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-charcoal disabled:opacity-50"
          >
            <Sparkles className="h-4 w-4 shrink-0 text-orange-400" aria-hidden="true" />
            <span>{tp('cmsAiParseBtn')}</span>
          </button>
        </div>
      )}

      {/* SUB-TAB 7: STUDENT LEADS & INQUIRIES (INT-03) */}
      {!isLoading && activeSubTab === 'inquiries' && (
        <div role="tabpanel" className="space-y-4">
          <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
            <div>
              <h3 className="text-sm font-bold text-charcoal-dark">{t('inquiriesHeading')}</h3>
              <p className="text-xs text-gray-muted">{t('inquiriesSubheading')}</p>
            </div>
            <span className="inline-flex items-center gap-1 self-start rounded-full border border-blue-200 bg-blue-50 px-2.5 py-1 text-xs font-bold text-blue-800 sm:self-auto">
              <MessageSquare className="h-3.5 w-3.5 text-blue-600" aria-hidden="true" />
              <span>{tp('cmsInquiriesCount', { count: inquiries.length })}</span>
            </span>
          </div>

          {inquiries.length === 0 ? (
            <div className="rounded-xl border border-dashed border-gray-light bg-gray-surface p-8 text-center text-xs text-gray-muted">
              {t('noInquiriesYet')}
            </div>
          ) : (
            <div className="overflow-x-auto rounded-xl border border-surface-border">
              <table className="min-w-full divide-y divide-gray-200 text-xs">
                <thead className="bg-gray-surface font-bold uppercase text-gray-muted">
                  <tr>
                    <th scope="col" className="px-3 py-2.5 text-left">{t('colLeadStudent')}</th>
                    <th scope="col" className="px-3 py-2.5 text-left">{t('colLeadContact')}</th>
                    <th scope="col" className="px-3 py-2.5 text-left">{t('colLeadCourse')}</th>
                    <th scope="col" className="px-3 py-2.5 text-left">{t('colLeadQualification')}</th>
                    <th scope="col" className="px-3 py-2.5 text-left">{t('colLeadCity')}</th>
                    <th scope="col" className="px-3 py-2.5 text-left">{t('colLeadDate')}</th>
                    <th scope="col" className="px-3 py-2.5 text-left">{t('colLeadStatus')}</th>
                    <th scope="col" className="px-3 py-2.5 text-center">{t('colLeadAction')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100 bg-white">
                  {inquiries.map((inq) => {
                    const waPhone = normalizeIndianWhatsAppNumber(inq.student_phone);
                    const waText = encodeURIComponent(
                      `Hello ${inq.student_name}, thank you for your admission inquiry regarding ${inq.course_of_interest} at our campus.`,
                    );
                    return (
                      <tr key={inq.id} className="hover:bg-gray-surface/70">
                        <td className="px-3 py-2.5 font-bold text-charcoal-dark">{inq.student_name}</td>
                        <td className="px-3 py-2.5 text-gray-text">
                          <div className="flex flex-col">
                            <span className="font-mono">{inq.student_phone || '—'}</span>
                            {inq.student_email && (
                              <span className="text-[11px] text-gray-muted">{inq.student_email}</span>
                            )}
                          </div>
                        </td>
                        <td className="px-3 py-2.5 font-semibold text-brand-orange">
                          {inq.course_of_interest}
                        </td>
                        <td className="px-3 py-2.5 text-gray-text">{inq.qualification || '—'}</td>
                        <td className="px-3 py-2.5 text-gray-text">{inq.city || '—'}</td>
                        <td className="px-3 py-2.5 text-[11px] text-gray-muted">
                          {new Date(inq.created_at).toLocaleDateString('en-IN', {
                            day: 'numeric',
                            month: 'short',
                          })}
                        </td>
                        <td className="px-3 py-2.5">
                          <select
                            aria-label={tp('cmsInquiryStatusLabel', { name: inq.student_name })}
                            value={inq.status}
                            onChange={(e) =>
                              void handleStatusChange(inq.id, e.target.value as InquiryStatus)
                            }
                            className={`min-h-11 rounded border px-2 py-1 text-[11px] font-bold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-orange ${
                              inq.status === 'new'
                                ? 'border-blue-200 bg-blue-50 text-blue-700'
                                : inq.status === 'contacted'
                                  ? 'border-amber-200 bg-amber-50 text-amber-700'
                                  : inq.status === 'admitted'
                                    ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                                    : 'border-gray-200 bg-gray-surface text-gray-text'
                            }`}
                          >
                            <option value="new">{t('statusNew')}</option>
                            <option value="contacted">{t('statusContacted')}</option>
                            <option value="admitted">{t('statusAdmitted')}</option>
                            <option value="closed">{t('statusClosed')}</option>
                          </select>
                        </td>
                        <td className="px-3 py-2.5 text-center">
                          {waPhone ? (
                            <a
                              href={`https://wa.me/${waPhone}?text=${waText}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex min-h-11 cursor-pointer items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-[11px] font-bold text-white motion-safe:transition-colors hover:bg-emerald-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-charcoal"
                            >
                              <Phone className="h-3 w-3 shrink-0" aria-hidden="true" />
                              <span>{tp('cmsWhatsAppAction')}</span>
                            </a>
                          ) : (
                            <span className="text-[11px] text-gray-muted">{tp('cmsPhoneUnavailable')}</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
