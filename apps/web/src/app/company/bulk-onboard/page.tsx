'use client';

import React from 'react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { Lock, LogIn } from 'lucide-react';
import { Button } from '@indian-job-portal/ui';
import { Navbar } from '../../../components/layout/Navbar';
import { Footer } from '../../../components/layout/Footer';
import { useApp } from '../../../context/AppContext';
import {
  BulkEmployerOnboardPanel,
  canAccessMsmeBulkOnboard,
} from '../../../components/workspaces/admin/BulkEmployerOnboardPanel';

function BulkOnboardSkeleton() {
  return (
    <div className="space-y-6" role="status" aria-label="Loading">
      <div className="h-32 animate-pulse rounded-2xl bg-white border border-gray-200" />
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="h-24 animate-pulse rounded-xl bg-white border border-gray-200" />
        <div className="h-24 animate-pulse rounded-xl bg-white border border-gray-200" />
        <div className="h-24 animate-pulse rounded-xl bg-white border border-gray-200" />
      </div>
      <div className="h-80 animate-pulse rounded-2xl bg-white border border-gray-200" />
    </div>
  );
}

export default function EmployerBulkOnboardPage() {
  const t = useTranslations('BulkOnboard');
  const { user, isAuthenticated, isLoadingSession, openAuthModal } = useApp();

  const isAuthorized = isAuthenticated && canAccessMsmeBulkOnboard(user?.role);

  return (
    <div className="min-h-screen bg-[#F3F4F6] text-[#1F2937] flex flex-col font-sans">
      <Navbar />

      <main className="flex-1 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8 w-full">
        {/* Breadcrumb */}
        <div className="flex items-center gap-2 text-xs text-gray-500">
          <Link href="/" className="hover:text-brand-orange">
            Home
          </Link>
          <span>/</span>
          <Link href="/company" className="hover:text-brand-orange">
            Companies
          </Link>
          <span>/</span>
          <span className="text-gray-900 font-semibold">{t('breadcrumb')}</span>
        </div>

        {isLoadingSession ? (
          <BulkOnboardSkeleton />
        ) : !isAuthenticated ? (
          <section
            aria-labelledby="bulk-onboard-signin-title"
            className="bg-white rounded-2xl p-8 sm:p-10 border border-gray-200 shadow-xs max-w-xl mx-auto text-center space-y-4"
          >
            <div className="w-12 h-12 rounded-2xl bg-orange-50 text-brand-orange flex items-center justify-center mx-auto">
              <LogIn className="w-6 h-6" />
            </div>
            <h1
              id="bulk-onboard-signin-title"
              className="text-xl font-extrabold text-gray-900"
            >
              {t('signInRequiredTitle')}
            </h1>
            <p className="text-sm text-gray-600 leading-relaxed">{t('signInRequiredDesc')}</p>
            <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
              <Button
                type="button"
                variant="primary"
                size="md"
                onClick={() => openAuthModal('msme_dept')}
              >
                {t('signInButton')}
              </Button>
              <Link
                href="/"
                className="inline-flex items-center justify-center px-4 py-2 rounded-xl border border-gray-300 bg-white text-xs font-semibold text-gray-700 hover:bg-gray-50 transition-colors"
              >
                {t('backToHome')}
              </Link>
            </div>
          </section>
        ) : !isAuthorized ? (
          <section
            aria-labelledby="bulk-onboard-denied-title"
            className="bg-white rounded-2xl p-8 sm:p-10 border border-red-200 shadow-xs max-w-xl mx-auto text-center space-y-4"
          >
            <div className="w-12 h-12 rounded-2xl bg-red-50 text-red-600 flex items-center justify-center mx-auto">
              <Lock className="w-6 h-6" />
            </div>
            <h1
              id="bulk-onboard-denied-title"
              className="text-xl font-extrabold text-gray-900"
            >
              {t('accessDeniedTitle')}
            </h1>
            <p className="text-sm text-gray-600 leading-relaxed">{t('accessDeniedDesc')}</p>
            <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
              <Link
                href="/workspace"
                className="inline-flex items-center justify-center px-4 py-2 rounded-xl bg-brand-orange text-white text-xs font-semibold hover:opacity-90 transition-opacity"
              >
                {t('backToWorkspace')}
              </Link>
              <Link
                href="/"
                className="inline-flex items-center justify-center px-4 py-2 rounded-xl border border-gray-300 bg-white text-xs font-semibold text-gray-700 hover:bg-gray-50 transition-colors"
              >
                {t('backToHome')}
              </Link>
            </div>
          </section>
        ) : (
          <BulkEmployerOnboardPanel headingLevel="h1" />
        )}
      </main>

      <Footer />
    </div>
  );
}
