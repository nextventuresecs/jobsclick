'use client';

import React, { useState, useEffect } from 'react';
import * as Sentry from '@sentry/nextjs';
import { useTranslations } from 'next-intl';
import {
  GraduationCap,
  BookOpen,
  IndianRupee,
  Building2,
  UserCheck,
  Send,
  CheckCircle2,
  Clock,
  Phone,
  ShieldCheck,
} from 'lucide-react';
import type { InstitutionCmsInput } from '@indian-job-portal/validation';
import type { InstitutionProfileData } from '../../../data/sampleWorkspaces';

interface PublicInstitutionTabsProps {
  readonly institution: InstitutionProfileData;
  readonly cmsData: InstitutionCmsInput;
}

const inputClass =
  'min-h-11 w-full rounded-xl border border-gray-300 bg-gray-surface px-3 py-2 text-xs text-charcoal-dark focus:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-orange';

export function PublicInstitutionTabs({
  institution,
  cmsData,
}: PublicInstitutionTabsProps) {
  const t = useTranslations('InstitutionPublic');
  const tp = useTranslations('institutionPolish');
  const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001';

  const [activeTab, setActiveTab] = useState<
    'courses' | 'subjects' | 'fees' | 'inquiry' | 'departments' | 'faculty'
  >('courses');

  // Inquiry Form state (INT-03)
  const [studentName, setStudentName] = useState('');
  const [studentPhone, setStudentPhone] = useState('');
  const [studentEmail, setStudentEmail] = useState('');
  const [courseOfInterest, setCourseOfInterest] = useState(
    cmsData.courses[0]?.name || '',
  );
  const [qualification, setQualification] = useState('10th Standard Pass');
  const [city, setCity] = useState('');
  const [message, setMessage] = useState('');
  const [dpdpConsent, setDpdpConsent] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [inquirySuccess, setInquirySuccess] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

  useEffect(() => {
    if (!courseOfInterest && cmsData.courses[0]?.name) {
      setCourseOfInterest(cmsData.courses[0].name);
    }
  }, [cmsData.courses, courseOfInterest]);

  const handleInquirySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage('');

    if (!dpdpConsent) {
      setErrorMessage(tp('dpdpConsentRequired'));
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await fetch(`${apiUrl}/profiles/institution/inquiries`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          institutionId: institution.id,
          studentName: studentName.trim(),
          studentPhone: studentPhone.trim(),
          studentEmail: studentEmail.trim() || undefined,
          courseOfInterest: courseOfInterest || tp('noCoursesForInquiry'),
          qualification,
          city: city.trim() || institution.city || '',
          state: institution.state || '',
          message: message.trim(),
          dpdpConsent: true,
        }),
      });

      if (!res.ok) {
        const errorData = await res.json().catch(() => ({}));
        throw new Error(errorData?.message || tp('inquirySubmitFailed'));
      }

      setInquirySuccess(true);
      setStudentName('');
      setStudentPhone('');
      setStudentEmail('');
      setMessage('');
      setDpdpConsent(false);
    } catch (err) {
      Sentry.captureException(err);
      setErrorMessage(
        err instanceof Error ? err.message : tp('inquirySubmitFailed'),
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSelectCourseForInquiry = (courseName: string) => {
    setCourseOfInterest(courseName);
    setActiveTab('inquiry');
  };

  const tabs = [
    { id: 'courses' as const, label: `${t('tabCourses')} (${cmsData.courses.length})`, icon: GraduationCap },
    { id: 'subjects' as const, label: t('tabSubjects'), icon: BookOpen },
    { id: 'fees' as const, label: t('tabFeeStructure'), icon: IndianRupee },
    { id: 'inquiry' as const, label: t('tabInquiryForm'), icon: Send, highlight: true },
    { id: 'departments' as const, label: `${t('tabDepartments')} (${cmsData.departments.length})`, icon: Building2 },
    { id: 'faculty' as const, label: `${t('tabFaculty')} (${cmsData.faculty.length})`, icon: UserCheck },
  ];

  return (
    <div className="space-y-6">
      {/* Standard Tab Navigation (INT-02) */}
      <div
        role="tablist"
        aria-label={t('tabCourses')}
        className="flex gap-1.5 overflow-x-auto rounded-xl border border-surface-border bg-white p-1.5 shadow-card sm:gap-2"
      >
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => setActiveTab(tab.id)}
              className={`flex min-h-11 cursor-pointer items-center gap-2 whitespace-nowrap rounded-lg px-3.5 py-2 text-xs font-bold motion-safe:transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-charcoal ${
                isActive
                  ? 'bg-brand-orange text-white shadow-xs'
                  : tab.highlight
                    ? 'bg-orange-50 text-orange-800 hover:bg-orange-100'
                    : 'text-gray-text hover:bg-gray-soft hover:text-charcoal-dark'
              }`}
            >
              <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* TAB 1: COURSES (INT-02) */}
      {activeTab === 'courses' && (
        <div role="tabpanel" className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-base font-extrabold text-charcoal-dark">
                Academic & Vocational Course Offerings
              </h3>
              <p className="text-xs text-gray-muted">
                Accredited vocational trades, eligibility criteria, and annual seat intake.
              </p>
            </div>
            <span className="text-xs font-semibold tabular-nums text-gray-muted">
              {cmsData.courses.length} Approved Programs
            </span>
          </div>

          {cmsData.courses.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-gray-light bg-gray-surface p-8 text-center text-xs text-gray-muted">
              {tp('emptyCourses')}
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {cmsData.courses.map((course) => (
                <div
                  key={course.id}
                  className="flex flex-col justify-between space-y-4 rounded-2xl border border-surface-border bg-white p-5 shadow-card motion-safe:transition-colors hover:border-orange-300"
                >
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1 rounded-full border border-blue-200 bg-blue-50 px-2.5 py-0.5 text-[11px] font-bold text-blue-800">
                        <Clock className="h-3 w-3 shrink-0" aria-hidden="true" />
                        <span>{course.duration}</span>
                      </span>
                      {course.code && (
                        <span className="font-mono text-[11px] font-semibold text-gray-muted">
                          {course.code}
                        </span>
                      )}
                    </div>

                    <h4 className="text-sm font-bold text-charcoal-dark">{course.name}</h4>
                    {course.description && (
                      <p className="text-xs leading-relaxed text-gray-text">{course.description}</p>
                    )}
                  </div>

                  <div className="space-y-3 border-t border-gray-100 pt-3">
                    <div className="grid grid-cols-2 gap-2 text-xs">
                      <div>
                        <span className="block font-medium text-gray-muted">{t('eligibility')}</span>
                        <span className="font-semibold text-charcoal-dark">{course.eligibility}</span>
                      </div>
                      <div>
                        <span className="block font-medium text-gray-muted">{t('intake')}</span>
                        <span className="font-bold tabular-nums text-charcoal-dark">{course.annualIntake} Seats</span>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleSelectCourseForInquiry(course.name)}
                      className="flex min-h-11 w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-orange-50 py-2 text-xs font-bold text-brand-orange motion-safe:transition-colors hover:bg-orange-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-charcoal"
                    >
                      <Send className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span>{t('inquireForCourse')}</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: SUBJECTS (INT-02) */}
      {activeTab === 'subjects' && (
        <div role="tabpanel" className="space-y-4">
          <div>
            <h3 className="text-base font-extrabold text-charcoal-dark">{t('tabSubjects')}</h3>
            <p className="text-xs text-gray-muted">
              Detailed technical curriculum, workshop modules, and credit breakdowns.
            </p>
          </div>

          {cmsData.subjects.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-gray-light bg-gray-surface p-8 text-center text-xs text-gray-muted">
              {tp('emptySubjects')}
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {cmsData.subjects.map((sub) => (
                <div
                  key={sub.id}
                  className="space-y-1.5 rounded-xl border border-surface-border bg-white p-4 shadow-card"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="rounded bg-orange-50 px-2 py-0.5 text-[11px] font-bold text-brand-orange">
                      {sub.courseName}
                    </span>
                    <span className="font-mono text-[11px] font-semibold text-gray-muted">
                      {sub.semester}
                    </span>
                  </div>
                  <h4 className="text-xs font-bold text-charcoal-dark">{sub.name}</h4>
                  {sub.description && <p className="text-xs text-gray-text">{sub.description}</p>}
                  {sub.credits && (
                    <span className="inline-block font-mono text-[10px] font-medium text-gray-muted">
                      Credit Weight: {sub.credits} Units
                    </span>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: FEE STRUCTURE (INT-02) */}
      {activeTab === 'fees' && (
        <div role="tabpanel" className="space-y-4">
          <div>
            <h3 className="text-base font-extrabold text-charcoal-dark">{t('tabFeeStructure')}</h3>
            <p className="text-xs text-gray-muted">
              Transparent annual fee schedule and hostel provisions.
            </p>
          </div>

          {cmsData.feeStructure.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-gray-light bg-gray-surface p-8 text-center text-xs text-gray-muted">
              {tp('emptyFees')}
            </div>
          ) : (
            <div className="overflow-hidden rounded-2xl border border-surface-border bg-white shadow-card">
              <div className="overflow-x-auto">
                <table className="min-w-full divide-y divide-gray-200 text-xs">
                  <thead className="bg-gray-surface">
                    <tr>
                      <th scope="col" className="px-4 py-3 text-left font-bold uppercase text-gray-muted">
                        {t('feeCourse')}
                      </th>
                      <th scope="col" className="px-4 py-3 text-right font-bold uppercase text-gray-muted">
                        {t('tuitionFee')}
                      </th>
                      <th scope="col" className="px-4 py-3 text-right font-bold uppercase text-gray-muted">
                        {t('devFee')}
                      </th>
                      <th scope="col" className="px-4 py-3 text-right font-bold uppercase text-gray-muted">
                        {t('hostelFee')}
                      </th>
                      <th scope="col" className="px-4 py-3 text-right font-bold uppercase text-charcoal-dark">
                        {t('totalAnnual')}
                      </th>
                      <th scope="col" className="px-4 py-3 text-left font-bold uppercase text-gray-muted">
                        {t('remarks')}
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100 bg-white">
                    {cmsData.feeStructure.map((fee) => (
                      <tr key={fee.id} className="hover:bg-gray-surface/70">
                        <td className="px-4 py-3 font-bold text-charcoal-dark">{fee.courseName}</td>
                        <td className="px-4 py-3 text-right font-mono tabular-nums text-gray-text">
                          ₹{fee.tuitionFee.toLocaleString('en-IN')}
                        </td>
                        <td className="px-4 py-3 text-right font-mono tabular-nums text-gray-text">
                          ₹{fee.developmentFee.toLocaleString('en-IN')}
                        </td>
                        <td className="px-4 py-3 text-right font-mono tabular-nums text-gray-muted">
                          {fee.hostelFee ? `₹${fee.hostelFee.toLocaleString('en-IN')}` : '—'}
                        </td>
                        <td className="px-4 py-3 text-right font-mono text-sm font-extrabold tabular-nums text-brand-orange">
                          ₹{fee.totalAnnualFee.toLocaleString('en-IN')}
                        </td>
                        <td className="max-w-xs px-4 py-3 text-gray-text">{fee.remarks || '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="flex flex-col items-start justify-between gap-2 border-t border-orange-100 bg-orange-50/60 p-4 text-xs sm:flex-row sm:items-center">
                <span className="flex items-center gap-1.5 font-medium text-orange-950">
                  <ShieldCheck className="h-4 w-4 shrink-0 text-brand-orange" aria-hidden="true" />
                  <span>State Post-Matric & SC/ST/OBC scholarship deductions applicable at admission.</span>
                </span>
                <button
                  type="button"
                  onClick={() => setActiveTab('inquiry')}
                  className="inline-flex min-h-11 shrink-0 cursor-pointer items-center font-bold text-brand-orange hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-charcoal"
                >
                  Inquire for Fee Concessions →
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 4: INQUIRY FORM (INT-03 & AC #2) */}
      {activeTab === 'inquiry' && (
        <div role="tabpanel" className="space-y-6 rounded-2xl border border-surface-border bg-white p-5 shadow-card sm:p-8">
          <div className="space-y-1">
            <h3 className="flex items-center gap-2 text-lg font-extrabold text-charcoal-dark">
              <Send className="h-5 w-5 shrink-0 text-brand-orange" aria-hidden="true" />
              <span>{t('inquiryTitle')}</span>
            </h3>
            <p className="text-xs text-gray-muted">{t('inquiryDesc')}</p>
          </div>

          {inquirySuccess ? (
            <div role="status" className="space-y-3 rounded-2xl border border-emerald-200 bg-emerald-50 p-6 text-center">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-emerald-100 text-emerald-600">
                <CheckCircle2 className="h-6 w-6" aria-hidden="true" />
              </div>
              <h4 className="text-base font-bold text-emerald-900">{t('inquirySuccess')}</h4>
              <p className="mx-auto max-w-md text-xs leading-relaxed text-emerald-700">
                {t('inquirySuccessDesc')}
              </p>
              <button
                type="button"
                onClick={() => setInquirySuccess(false)}
                className="min-h-11 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white motion-safe:transition-colors hover:bg-emerald-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-charcoal"
              >
                {tp('submitAnotherInquiry')}
              </button>
            </div>
          ) : (
            <form onSubmit={handleInquirySubmit} className="space-y-4">
              {errorMessage && (
                <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs font-medium text-red-700">
                  {errorMessage}
                </div>
              )}

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="public-inquiry-name" className="mb-1 block text-xs font-bold text-gray-text">
                    {t('studentName')} *
                  </label>
                  <input
                    id="public-inquiry-name"
                    type="text"
                    required
                    autoComplete="name"
                    placeholder="e.g. Ramesh Kumar Patel"
                    value={studentName}
                    onChange={(e) => setStudentName(e.target.value)}
                    className={`${inputClass} font-medium`}
                  />
                </div>

                <div>
                  <label htmlFor="public-inquiry-phone" className="mb-1 block text-xs font-bold text-gray-text">
                    {t('mobileNumber')} *
                  </label>
                  <input
                    id="public-inquiry-phone"
                    type="tel"
                    inputMode="tel"
                    autoComplete="tel"
                    required
                    placeholder="10-digit mobile number"
                    value={studentPhone}
                    onChange={(e) => setStudentPhone(e.target.value)}
                    className={`${inputClass} font-mono`}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div>
                  <label htmlFor="public-inquiry-email" className="mb-1 block text-xs font-bold text-gray-text">
                    {t('email')}
                  </label>
                  <input
                    id="public-inquiry-email"
                    type="email"
                    autoComplete="email"
                    placeholder="student@example.com"
                    value={studentEmail}
                    onChange={(e) => setStudentEmail(e.target.value)}
                    className={inputClass}
                  />
                </div>

                <div>
                  <label htmlFor="public-inquiry-course" className="mb-1 block text-xs font-bold text-gray-text">
                    {t('courseOfInterest')} *
                  </label>
                  <select
                    id="public-inquiry-course"
                    value={courseOfInterest}
                    onChange={(e) => setCourseOfInterest(e.target.value)}
                    className={`${inputClass} font-semibold`}
                  >
                    {cmsData.courses.length === 0 ? (
                      <option value="">{tp('noCoursesForInquiry')}</option>
                    ) : (
                      cmsData.courses.map((c) => (
                        <option key={c.id} value={c.name}>
                          {c.name}
                        </option>
                      ))
                    )}
                  </select>
                </div>

                <div>
                  <label htmlFor="public-inquiry-qualification" className="mb-1 block text-xs font-bold text-gray-text">
                    {t('highestQualification')} *
                  </label>
                  <select
                    id="public-inquiry-qualification"
                    value={qualification}
                    onChange={(e) => setQualification(e.target.value)}
                    className={inputClass}
                  >
                    <option value="10th Standard Pass">10th Standard Pass</option>
                    <option value="12th Standard (Science/Math)">12th Standard (Science/Math)</option>
                    <option value="12th Standard (Arts/Commerce)">12th Standard (Arts/Commerce)</option>
                    <option value="ITI Certificate Holder">ITI Certificate Holder</option>
                    <option value="Polytechnic Diploma">Polytechnic Diploma</option>
                    <option value="Graduate">Graduate</option>
                  </select>
                </div>
              </div>

              <div>
                <label htmlFor="public-inquiry-city" className="mb-1 block text-xs font-bold text-gray-text">
                  {t('city')}
                </label>
                <input
                  id="public-inquiry-city"
                  type="text"
                  placeholder={institution.city || ''}
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  className={inputClass}
                />
              </div>

              <div>
                <label htmlFor="public-inquiry-message" className="mb-1 block text-xs font-bold text-gray-text">
                  {t('questions')}
                </label>
                <textarea
                  id="public-inquiry-message"
                  rows={3}
                  placeholder="Ask about batch timings, hostel availability, fee concessions, or apprenticeship placement support..."
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  className="w-full rounded-xl border border-gray-300 bg-gray-surface p-3 text-xs text-charcoal-dark focus:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-orange"
                />
              </div>

              {/* DPDP Statutory Consent */}
              <div className="rounded-xl border border-surface-border bg-gray-surface p-3.5">
                <label className="flex cursor-pointer items-start gap-2.5 text-xs text-gray-text">
                  <input
                    type="checkbox"
                    checked={dpdpConsent}
                    onChange={(e) => setDpdpConsent(e.target.checked)}
                    className="mt-0.5 h-4 w-4 shrink-0 rounded text-brand-orange focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-orange"
                  />
                  <span className="leading-relaxed">{t('dpdpConsent')}</span>
                </label>
              </div>

              <button
                type="submit"
                disabled={isSubmitting}
                className="flex min-h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-brand-orange px-6 py-2.5 text-xs font-bold text-white shadow-xs motion-safe:transition-colors hover:bg-brand-orange-hover focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-charcoal disabled:opacity-50 sm:w-auto"
              >
                <Send className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{isSubmitting ? tp('submittingInquiry') : t('submitInquiry')}</span>
              </button>
            </form>
          )}
        </div>
      )}

      {/* TAB 5: DEPARTMENTS (INT-02) */}
      {activeTab === 'departments' && (
        <div role="tabpanel" className="space-y-4">
          <div>
            <h3 className="text-base font-extrabold text-charcoal-dark">{t('tabDepartments')}</h3>
            <p className="text-xs text-gray-muted">
              Department wings, specialized labs, and faculty leadership.
            </p>
          </div>

          {cmsData.departments.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-gray-light bg-gray-surface p-8 text-center text-xs text-gray-muted">
              {tp('emptyDepartments')}
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {cmsData.departments.map((dept) => (
                <div
                  key={dept.id}
                  className="space-y-3 rounded-2xl border border-surface-border bg-white p-5 shadow-card"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h4 className="text-sm font-bold text-charcoal-dark">{dept.name}</h4>
                    <span className="rounded-full border border-orange-200 bg-orange-50 px-2.5 py-0.5 text-[11px] font-bold text-brand-orange">
                      {dept.labsCount} Specialized Labs
                    </span>
                  </div>

                  {dept.description && (
                    <p className="text-xs leading-relaxed text-gray-text">{dept.description}</p>
                  )}

                  <div className="space-y-1 border-t border-gray-100 pt-2 text-xs">
                    <div className="flex items-center gap-1.5 font-medium text-charcoal-dark">
                      <UserCheck className="h-3.5 w-3.5 shrink-0 text-gray-muted" aria-hidden="true" />
                      <span>HOD: {dept.hodName}</span>
                    </div>
                    {dept.contactPhone && (
                      <div className="flex items-center gap-1.5 font-mono text-[11px] text-gray-muted">
                        <Phone className="h-3 w-3 shrink-0 text-gray-muted" aria-hidden="true" />
                        <span>{dept.contactPhone}</span>
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 6: FACULTY (INT-02) */}
      {activeTab === 'faculty' && (
        <div role="tabpanel" className="space-y-4">
          <div>
            <h3 className="text-base font-extrabold text-charcoal-dark">{t('tabFaculty')}</h3>
            <p className="text-xs text-gray-muted">
              Technical instructors, department deans, and certified trade masters.
            </p>
          </div>

          {cmsData.faculty.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-gray-light bg-gray-surface p-8 text-center text-xs text-gray-muted">
              {tp('emptyFaculty')}
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {cmsData.faculty.map((fac) => (
                <div
                  key={fac.id}
                  className="flex flex-col justify-between space-y-3 rounded-2xl border border-surface-border bg-white p-5 shadow-card"
                >
                  <div className="space-y-2">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <h4 className="text-sm font-bold text-charcoal-dark">{fac.name}</h4>
                        <p className="text-xs font-semibold text-brand-orange">{fac.designation}</p>
                      </div>
                      <span className="shrink-0 rounded bg-gray-soft px-2 py-0.5 font-mono text-[11px] font-semibold tabular-nums text-gray-text">
                        {fac.experienceYears}+ Yrs Exp
                      </span>
                    </div>

                    {fac.bio && <p className="text-xs leading-relaxed text-gray-text">{fac.bio}</p>}
                  </div>

                  <div className="flex flex-wrap justify-between gap-2 border-t border-gray-100 pt-2 text-[11px] text-gray-muted">
                    <span>{fac.department}</span>
                    <span className="font-medium text-gray-text">{fac.qualification}</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
