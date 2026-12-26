'use client';

import React from 'react';
import { useTranslations } from 'next-intl';
import { Briefcase, Clock, User, FileText } from 'lucide-react';
import { InstitutionMessages } from './InstitutionMessages';
import {
  SeekerHeader,
  SeekerProfileCard,
  SeekerOverviewTab,
  SeekerApplicationsList,
  SeekerDigitalCvPreview,
  SeekerProfileForm,
  useSeekerWorkspace,
} from './seeker';

export function SeekerWorkspace() {
  const t = useTranslations('SeekerWorkspace');
  const {
    activeTab,
    setActiveTab,
    profile,
    myApplications,
    recommendedJobs,
    isOnboardingComplete,
    isEditing,
    setIsEditing,
    formData,
    updateField,
    handleCancelEdit,
    handleSaveProfile,
    handlePrint,
    handleDownloadPdf,
    isDownloadingPdf,
  } = useSeekerWorkspace();

  return (
    <div className="space-y-8">
      <SeekerHeader
        profile={profile}
        isOnboardingComplete={isOnboardingComplete}
        onOpenCvPreview={() => setActiveTab('cv-preview')}
        onCompleteProfile={() => {
          setActiveTab('profile');
          setIsEditing(true);
        }}
      />

      {/* Navigation Tabs */}
      <nav aria-label="Workspace sections" className="flex items-center gap-1 overflow-x-auto border-b border-surface-border">
        {([
          { id: 'overview', label: t('tabOverview'), icon: Briefcase },
          { id: 'applications', label: `${t('tabApplications')} (${myApplications.length})`, icon: Clock },
          { id: 'profile', label: t('tabProfile'), icon: User },
          { id: 'cv-preview', label: t('tabCvPreview'), icon: FileText },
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

      {/* TAB 1: OVERVIEW */}
      {activeTab === 'overview' && (
        <>
        <SeekerOverviewTab
          myApplications={myApplications}
          recommendedJobs={recommendedJobs}
          onNavigateToApplications={() => setActiveTab('applications')}
          isSponsored={profile.isSponsored}
          sponsoredByInstitution={profile.sponsoredByInstitution ?? profile.enrolledViaInstitution ?? null}
          sponsorshipExpiresAt={profile.sponsorshipExpiresAt ?? null}
        />
        {profile.isSponsored && <InstitutionMessages />}
        </>
      )}

      {/* TAB 2: APPLICATIONS */}
      {activeTab === 'applications' && (
        <SeekerApplicationsList myApplications={myApplications} />
      )}

      {/* TAB 3: PROFILE & ONBOARDING KYC */}
      {activeTab === 'profile' && (
        <div className="space-y-6">
          {!isEditing ? (
            <SeekerProfileCard
              profile={profile}
              onEdit={() => setIsEditing(true)}
            />
          ) : (
            <SeekerProfileForm
              formData={formData}
              updateField={updateField}
              onSubmit={handleSaveProfile}
              onCancel={handleCancelEdit}
              onDownloadPdf={handleDownloadPdf}
              isDownloadingPdf={isDownloadingPdf}
            />
          )}
        </div>
      )}

      {/* TAB 4: CV PREVIEW & PRINT */}
      {activeTab === 'cv-preview' && (
        <SeekerDigitalCvPreview
          profile={profile}
          onPrint={handlePrint}
          onDownloadPdf={handleDownloadPdf}
          isDownloadingPdf={isDownloadingPdf}
        />
      )}
    </div>
  );
}
