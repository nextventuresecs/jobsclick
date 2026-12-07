'use client';

import React from 'react';
import { WorkspaceSections } from './WorkspaceSections';
import { useTranslations } from 'next-intl';
import { Briefcase, Clock, User, FileText } from 'lucide-react';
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
      <WorkspaceSections
        activeSection={activeTab}
        onChange={setActiveTab}
        sections={[
          { id: 'overview', label: t('tabOverview'), icon: Briefcase },
          { id: 'applications', label: `${t('tabApplications')} (${myApplications.length})`, icon: Clock },
          { id: 'profile', label: t('tabProfile'), icon: User },
          { id: 'cv-preview', label: t('tabCvPreview'), icon: FileText },
        ]}
      />

      {/* TAB 1: OVERVIEW */}
      {activeTab === 'overview' && (
        <SeekerOverviewTab
          myApplications={myApplications}
          recommendedJobs={recommendedJobs}
          onNavigateToApplications={() => setActiveTab('applications')}
          isSponsored={profile.isSponsored}
          sponsoredByInstitution={profile.sponsoredByInstitution ?? profile.enrolledViaInstitution ?? null}
          sponsorshipExpiresAt={profile.sponsorshipExpiresAt ?? null}
        />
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
