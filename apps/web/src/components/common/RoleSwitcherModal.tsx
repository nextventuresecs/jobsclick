'use client';

import React from 'react';
import { useApp } from '../../context/AppContext';
import { type ClientRole } from '@indian-job-portal/validation';
import { isStrictEnv } from '@/lib/client-env';
import {
  X,
  UserCheck,
  Building2,
  GraduationCap,
  Building,
  ShieldCheck,
  LogOut,
  Users,
} from 'lucide-react';

interface RoleOption {
  readonly role: ClientRole;
  readonly title: string;
  readonly subtitle: string;
  readonly description: string;
  readonly icon: React.ReactNode;
  readonly color: string;
}

export function RoleSwitcherModal() {
  const {
    isRoleSwitcherOpen,
    closeRoleSwitcher,
    currentUserRole,
    loginAs,
    logout,
  } = useApp();

  if (!isRoleSwitcherOpen || isStrictEnv()) return null;

  const rolesList: readonly RoleOption[] = [
    {
      role: 'jobseeker',
      title: 'Job Seeker',
      subtitle: 'Rahul Sharma · Certified Machinist & Technician',
      description:
        'Search verified opportunities, track applications, manage candidate profile, and download authenticated profile PDF with privacy protection.',
      icon: <UserCheck className="w-5 h-5 text-orange-600" />,
      color: 'border-orange-200 bg-orange-50/50 hover:bg-orange-50',
    },
    {
      role: 'employer',
      title: 'MSME Employer',
      subtitle: 'Aarya Precision Engineering · Industrial Manufacturing',
      description:
        'Post jobs across categories, review candidate pipeline (with masked contact privacy), and generate business QR code.',
      icon: <Building2 className="w-5 h-5 text-blue-600" />,
      color: 'border-blue-200 bg-blue-50/50 hover:bg-blue-50',
    },
    {
      role: 'institution',
      title: 'Institution & Placement Cell',
      subtitle: 'Vocational & Technical College Placement Cell',
      description:
        'Bulk CSV student onboarding, roster verification, invitation tracking, and prefilled candidate dispatch.',
      icon: <GraduationCap className="w-5 h-5 text-teal-600" />,
      color: 'border-teal-200 bg-teal-50/50 hover:bg-teal-50',
    },
    {
      role: 'msme_dept',
      title: 'MSME Department Admin',
      subtitle: 'District Industries Centre (DIC) Facilitation Cell',
      description:
        'Verify enterprise Udyam certifications, monitor industrial employment metrics, and review business compliance.',
      icon: <Building className="w-6 h-6 text-purple-600" />,
      color: 'border-purple-200 bg-purple-50/50 hover:bg-purple-50',
    },
    {
      role: 'platform_admin',
      title: 'Platform Administrator',
      subtitle: 'JobsClick Central Ops & Audit Directorate',
      description:
        'Inspect immutable audit logs, moderate job postings, oversee security controls, and review system health.',
      icon: <ShieldCheck className="w-5 h-5 text-emerald-600" />,
      color: 'border-emerald-200 bg-emerald-50/50 hover:bg-emerald-50',
    },
  ];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="jc-role-switcher-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-charcoal-dark/50 p-4 backdrop-blur-sm motion-safe:transition-opacity duration-200"
    >
      <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-gray-200 bg-white shadow-2xl">
        {/* Modal Header */}
        <div className="sticky top-0 z-10 flex items-center justify-between gap-4 border-b border-gray-100 bg-white/95 px-6 py-5 backdrop-blur-xs">
          <div className="flex items-center gap-3.5">
            <div
              aria-hidden="true"
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-brand-orange/20 bg-brand-orange-light text-brand-orange"
            >
              <Users className="h-5 w-5" />
            </div>
            <div>
              <h3
                id="jc-role-switcher-title"
                className="text-lg font-bold tracking-tight text-charcoal-dark"
              >
                Interactive Role Simulator
              </h3>
              <p className="mt-0.5 text-xs text-gray-muted">
                Switch roles instantly to inspect each distinct workspace and permission layer.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={closeRoleSwitcher}
            className="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-xl text-gray-muted transition-colors duration-150 hover:bg-gray-soft hover:text-charcoal-dark focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-orange focus-visible:ring-offset-2"
            aria-label="Close"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        {/* Current Role Banner */}
        {currentUserRole && (
          <div className="mx-6 mt-4 flex items-center justify-between rounded-xl border border-gray-light bg-gray-surface px-4 py-2.5 text-xs">
            <span className="text-gray-text">
              Active Session:{' '}
              <strong className="font-semibold uppercase text-charcoal-dark">
                {currentUserRole}
              </strong>
            </span>
            <button
              type="button"
              onClick={() => logout()}
              className="inline-flex min-h-11 items-center gap-1.5 rounded-lg px-2 font-semibold text-red-700 transition-colors hover:bg-red-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-600"
            >
              <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Reset</span>
            </button>
          </div>
        )}

        {/* Role Options */}
        <div className="space-y-3 p-6">
          {rolesList.map((r) => {
            const isSelected = currentUserRole === r.role;
            return (
              <button
                key={r.role}
                type="button"
                onClick={() => {
                  loginAs(r.role);
                  closeRoleSwitcher();
                }}
                className={`flex w-full cursor-pointer items-start gap-3.5 rounded-xl border p-4 text-left transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-orange focus-visible:ring-offset-2 ${r.color} ${
                  isSelected ? 'ring-2 ring-brand-orange shadow-xs' : ''
                }`}
              >
                <div
                  aria-hidden="true"
                  className="mt-0.5 shrink-0 rounded-xl border border-gray-light/70 bg-white p-2.5 shadow-xs"
                >
                  {r.icon}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-bold text-charcoal-dark">{r.title}</span>
                    {isSelected && (
                      <span className="rounded-full bg-brand-orange-light px-2.5 py-0.5 text-[10px] font-bold tracking-wide text-brand-orange">
                        ACTIVE
                      </span>
                    )}
                  </div>
                  <p className="mt-0.5 text-xs font-medium text-gray-text">{r.subtitle}</p>
                  <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-gray-muted">
                    {r.description}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
