'use client';

import React, { useState } from 'react';
import { useTranslations } from 'next-intl';
import { ArrowLeft } from 'lucide-react';
import {
  SeekerShell,
  SeekerHomeTab,
  SeekerMyJobsTab,
  SeekerMessagesTab,
  SeekerNotificationsTab,
  SeekerProfileCard,
  SeekerDigitalCvPreview,
  SeekerProfileForm,
  useSeekerWorkspace,
  type MyJobsSubTab,
} from './seeker';

export function SeekerWorkspace() {
  const t = useTranslations('SeekerWorkspace');
  const [myJobsSubTab, setMyJobsSubTab] = useState<MyJobsSubTab>('applied');
  const [editInitialStep, setEditInitialStep] = useState<0 | 1 | 2>(0);

  const {
    activeTab,
    setActiveTab,
    feedFilter,
    handleSelectFeedFilter,
    profile,
    myApplications,
    recommendedJobs,
    savedJobIds,
    toggleSaveJob,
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
    profileError,
    retryProfile,
    isLoadingApplications,
    applicationsError,
    retryApplications,
    isLoadingJobs,
    jobsError,
    retryJobs,
  } = useSeekerWorkspace();

  const handleOpenActivity = (section: MyJobsSubTab) => {
    setMyJobsSubTab(section);
    setActiveTab('my-jobs');
  };

  const handleOpenProfileForEdit = (sectionStep: 0 | 1 | 2 = 0) => {
    setEditInitialStep(sectionStep);
    setActiveTab('profile');
    setIsEditing(true);
  };

  return (
    <SeekerShell
      activeTab={activeTab}
      onSelectTab={setActiveTab}
      userName={profile.name}
      avatarUrl={profile.avatar}
    >
      {/* HOME */}
      {activeTab === 'home' && (
        <SeekerHomeTab
          profile={profile}
          applications={myApplications}
          jobs={recommendedJobs}
          savedJobIds={savedJobIds}
          onToggleSaveJob={toggleSaveJob}
          feedFilter={feedFilter}
          onSelectFeedFilter={handleSelectFeedFilter}
          isOnboardingComplete={isOnboardingComplete}
          isLoadingJobs={isLoadingJobs}
          jobsError={jobsError}
          onRetryJobs={retryJobs}
          profileError={profileError}
          onRetryProfile={retryProfile}
          onOpenProfile={handleOpenProfileForEdit}
          onOpenActivity={handleOpenActivity}
          isSponsored={profile.isSponsored}
          sponsoredByInstitution={profile.sponsoredByInstitution ?? profile.enrolledViaInstitution ?? null}
          sponsorshipExpiresAt={profile.sponsorshipExpiresAt ?? null}
        />
      )}

      {/* MY JOBS (Applied / Saved / Interviews) */}
      {activeTab === 'my-jobs' && (
        <SeekerMyJobsTab
          activeSubTab={myJobsSubTab}
          onSelectSubTab={setMyJobsSubTab}
          applications={myApplications}
          jobs={recommendedJobs}
          savedJobIds={savedJobIds}
          onToggleSaveJob={toggleSaveJob}
          isLoadingApplications={isLoadingApplications}
          applicationsError={applicationsError}
          onRetryApplications={retryApplications}
        />
      )}

      {/* MESSAGES */}
      {activeTab === 'messages' && <SeekerMessagesTab />}

      {/* NOTIFICATIONS */}
      {activeTab === 'notifications' && <SeekerNotificationsTab />}

      {/* PROFILE */}
      {activeTab === 'profile' && (
        <div className="space-y-5">
          {!isEditing && !profile.name ? (
            <div className="rounded-2xl border border-dashed border-gray-300 bg-white p-8 text-center">
              <button
                type="button"
                className="inline-flex min-h-11 items-center rounded-xl bg-[#C2410C] px-5 text-sm font-semibold text-white hover:bg-[#9A3412] cursor-pointer"
                onClick={() => handleOpenProfileForEdit(0)}
              >
                {t('emptyProfile')}
              </button>
            </div>
          ) : !isEditing ? (
            <SeekerProfileCard
              profile={profile}
              onEdit={handleOpenProfileForEdit}
              onOpenCvPreview={() => setActiveTab('cv-preview')}
            />
          ) : (
            <SeekerProfileForm
              formData={formData}
              updateField={updateField}
              onSubmit={handleSaveProfile}
              onCancel={handleCancelEdit}
              onDownloadPdf={handleDownloadPdf}
              isDownloadingPdf={isDownloadingPdf}
              initialStep={editInitialStep}
            />
          )}
        </div>
      )}

      {/* CV PREVIEW */}
      {activeTab === 'cv-preview' && (
        <div className="space-y-4">
          <button
            type="button"
            onClick={() => setActiveTab('profile')}
            className="inline-flex min-h-10 items-center gap-1.5 text-sm font-semibold text-gray-700 hover:text-[#111827] cursor-pointer"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            <span>{t('navProfile')}</span>
          </button>
          {!profile.name ? (
            <div className="rounded-2xl border border-dashed border-gray-300 bg-white p-8 text-center">
              <button
                type="button"
                className="inline-flex min-h-11 items-center rounded-xl bg-[#C2410C] px-5 text-sm font-semibold text-white hover:bg-[#9A3412] cursor-pointer"
                onClick={() => handleOpenProfileForEdit(0)}
              >
                {t('createCv')}
              </button>
            </div>
          ) : (
            <SeekerDigitalCvPreview
              profile={profile}
              onPrint={handlePrint}
              onDownloadPdf={handleDownloadPdf}
              isDownloadingPdf={isDownloadingPdf}
            />
          )}
        </div>
      )}
    </SeekerShell>
  );
}
