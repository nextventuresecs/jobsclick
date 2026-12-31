'use client';

import { useWorkspaceTabs } from './useWorkspaceTabs';
import type { SeekerNavTab } from './seeker/SeekerShell';
import { WorkspaceInbox, useInbox } from './WorkspaceInbox';
import { InstitutionMessages } from './InstitutionMessages';
import React, { useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';
import { ArrowLeft } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import {
  DEFAULT_FEATURE_FLAGS,
  type SeekerFeatureFlags,
} from '../../lib/feature-flags';
import {
  SeekerShell,
  SeekerHomeTab,
  SeekerMyJobsTab,
  SeekerProfileCard,
  SeekerDigitalCvPreview,
  SeekerProfileStudio,
  SeekerProfileV2,
  SeekerQuickStart,
  useSeekerWorkspace,
  type MyJobsSubTab,
} from './seeker';

const seekerTabs = ['home', 'my-jobs', 'messages', 'notifications', 'profile', 'cv-preview'] as const;

export function SeekerWorkspace() {
  const inboxT = useTranslations('workspaceInbox');
  const t = useTranslations('SeekerWorkspace');
  const { setDisplayIdentity } = useApp();
  const [editInitialStep, setEditInitialStep] = useState<0 | 1 | 2>(0);
  const [featureFlags, setFeatureFlags] = useState<SeekerFeatureFlags>(DEFAULT_FEATURE_FLAGS);

  useEffect(() => {
    let active = true;
    fetch('/api/feature-flags', { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: SeekerFeatureFlags | null) => {
        if (active && data && typeof data.seekerProfileV2 === 'boolean') {
          setFeatureFlags(data);
        }
      })
      .catch(() => {
        // Keep flags safely defaulted to false
      });
    return () => {
      active = false;
    };
  }, []);

  const {
    feedFilter,
    handleSelectFeedFilter,
    profile,
    profileStatus,
    canEditProfile,
    myApplications,
    recommendedJobs,
    savedJobIds, syncError, reloadBookmarks,
    savedJobStates,
    toggleSaveJob,
    retrySavedJob,
    isOnboardingComplete,
    isEditing,
    setIsEditing,
    formData,
    updateField,
    handleCancelEdit,
    handleSaveProfile,
    saveSeekerPatch,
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

  const [activeTab, navigate, activeSection] = useWorkspaceTabs(seekerTabs);

  useEffect(() => {
    if (profileStatus !== 'loaded') return;
    setDisplayIdentity({
      displayName: profile.name?.trim() || undefined,
      avatarUrl: profile.avatar?.trim() || undefined,
    });
  }, [profileStatus, profile.name, profile.avatar, setDisplayIdentity]);
  const inbox = useInbox(activeTab === 'messages' || activeTab === 'notifications');
  const myJobsSubTab: MyJobsSubTab =
    activeSection === 'interviews' || activeSection === 'saved' ? activeSection : 'applied';

  const setActiveTab = (tab: SeekerNavTab, section = myJobsSubTab) => {
    navigate(tab, tab === 'my-jobs' ? section : undefined);
  };

  const handleOpenActivity = (section: MyJobsSubTab) => {
    setActiveTab('my-jobs', section);
  };

  const handleOpenProfileForEdit = (sectionStep: 0 | 1 | 2 = 0) => {
    setEditInitialStep(sectionStep);
    setActiveTab('profile');
    if (canEditProfile) {
      setIsEditing(true);
    }
  };

  return (
    <SeekerShell
      activeTab={activeTab}
      onSelectTab={setActiveTab}
      userName={profile.name}
      avatarUrl={profile.avatar}
      hasUnreadNotifications={inbox.unread>0}
    >
      {syncError && <div role="alert" className="mb-3 rounded-xl bg-orange-50 p-3 text-sm">{inboxT('bookmarkError')} <button type="button" className="min-h-11 px-2 font-bold underline" onClick={reloadBookmarks}>{t('retry')}</button></div>}
      {/* HOME */}
      {activeTab === 'home' && (
        <>
          <SeekerHomeTab
            profile={profile}
            applications={myApplications}
            jobs={recommendedJobs}
            savedJobIds={savedJobIds}
            onToggleSaveJob={toggleSaveJob}
            feedFilter={feedFilter}
            onSelectFeedFilter={handleSelectFeedFilter}
            isOnboardingComplete={isOnboardingComplete}
            canEditProfile={canEditProfile}
            isLoadingApplications={isLoadingApplications}
            applicationsError={applicationsError}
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
          {profile.isSponsored && (
            <div className="mt-4">
              <InstitutionMessages />
            </div>
          )}
        </>
      )}

      {/* MY JOBS (Applied / Saved / Interviews) */}
      {activeTab === 'my-jobs' && (
        <SeekerMyJobsTab
          onMessage={id=>navigate('messages',id)}
          activeSubTab={myJobsSubTab}
          onSelectSubTab={handleOpenActivity}
          applications={myApplications}
          jobs={recommendedJobs}
          savedJobIds={savedJobIds}
          savedJobStates={savedJobStates}
          onToggleSaveJob={toggleSaveJob}
          onRetrySavedJob={retrySavedJob}
          isLoadingApplications={isLoadingApplications}
          applicationsError={applicationsError}
          onRetryApplications={retryApplications}
        />
      )}

      {/* MESSAGES */}
      {(activeTab === 'messages' || activeTab === 'notifications') && (
        <WorkspaceInbox state={inbox} notifications={activeTab === 'notifications'} selected={activeSection}
          select={id=>navigate('messages',id)} seeker />
      )}

      {/* PROFILE */}
      {activeTab === 'profile' && (
        <div className="space-y-5">
          {!isEditing && !profile.name ? (
            profileError ? (
              <div role="alert" className="rounded-2xl border border-amber-200 bg-amber-50 p-8 text-center">
                <h2 className="text-base font-bold text-amber-950">{t('profileLoadErrorTitle')}</h2>
                <p className="mt-1 text-sm text-amber-800">{t('profileLoadErrorDesc')}</p>
                <button
                  type="button"
                  onClick={() => void retryProfile()}
                  className="mt-4 inline-flex min-h-11 items-center rounded-xl border border-amber-300 bg-white px-5 text-sm font-semibold text-amber-900 hover:bg-amber-100 cursor-pointer"
                >
                  {t('retry')}
                </button>
              </div>
            ) : profileStatus === 'missing' ? (
              featureFlags.seekerProfileV2 ? (
                <SeekerQuickStart
                  defaultName={profile.name}
                  defaultCity={profile.city}
                  resumeAutofillEnabled={featureFlags.resumeAutofill}
                  onSubmit={async ({ fullName, city, firstSkill }) => {
                    updateField('formName', fullName);
                    updateField('formCity', city);
                    updateField('formSkillsInput', firstSkill);
                    const result = await handleSaveProfile(
                      { preventDefault: () => undefined },
                      {
                        formName: fullName,
                        formCity: city,
                        formSkillsInput: firstSkill,
                      },
                    );
                    if (!result.ok) {
                      throw new Error(result.message || t('saveFailed'));
                    }
                  }}
                />
              ) : (
                <SeekerProfileStudio
                  formData={formData}
                  baseProfile={profile}
                  hasSavedProfile={false}
                  updateField={updateField}
                  onSubmit={async (e) => {
                    await handleSaveProfile(e);
                  }}
                  onCancel={handleCancelEdit}
                  onDownloadPdf={handleDownloadPdf}
                  isDownloadingPdf={isDownloadingPdf}
                  onPrint={handlePrint}
                  initialStep={editInitialStep}
                />
              )
            ) : (
              <div
                role="status"
                aria-label={t('loading')}
                className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1.18fr)_minmax(380px,0.82fr)]"
              >
                <div className="h-96 animate-pulse rounded-2xl border border-gray-200 bg-white" />
                <div className="hidden h-96 animate-pulse rounded-2xl border border-gray-200 bg-white xl:block" />
              </div>
            )
          ) : featureFlags.seekerProfileV2 ? (
            <SeekerProfileV2
              userId={profile.id}
              profile={profile}
              formData={formData}
              updateField={updateField}
              onResetForm={handleCancelEdit}
              onSave={handleSaveProfile}
              onSavePatch={saveSeekerPatch}
              onOpenCvPreview={() => setActiveTab('cv-preview')}
            />
          ) : !isEditing ? (
            <SeekerProfileCard
              profile={profile}
              onEdit={handleOpenProfileForEdit}
              onSavePatch={saveSeekerPatch}
              onOpenCvPreview={() => setActiveTab('cv-preview')}
            />
          ) : (
            <SeekerProfileStudio
              formData={formData}
              baseProfile={profile}
              hasSavedProfile={Boolean(profile.name)}
              updateField={updateField}
              onSubmit={async (e) => {
                await handleSaveProfile(e);
              }}
              onCancel={handleCancelEdit}
              onDownloadPdf={handleDownloadPdf}
              isDownloadingPdf={isDownloadingPdf}
              onPrint={handlePrint}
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
            profileError ? (
              <div role="alert" className="rounded-2xl border border-amber-200 bg-amber-50 p-8 text-center">
                <h2 className="text-base font-bold text-amber-950">{t('profileLoadErrorTitle')}</h2>
                <p className="mt-1 text-sm text-amber-800">{t('profileLoadErrorDesc')}</p>
                <button
                  type="button"
                  onClick={() => void retryProfile()}
                  className="mt-4 inline-flex min-h-11 items-center rounded-xl border border-amber-300 bg-white px-5 text-sm font-semibold text-amber-900 hover:bg-amber-100 cursor-pointer"
                >
                  {t('retry')}
                </button>
              </div>
            ) : profileStatus === 'missing' ? (
              <SeekerProfileStudio
                formData={formData}
                baseProfile={profile}
                hasSavedProfile={false}
                updateField={updateField}
                onSubmit={async (e) => {
                await handleSaveProfile(e);
              }}
                onCancel={handleCancelEdit}
                onDownloadPdf={handleDownloadPdf}
                isDownloadingPdf={isDownloadingPdf}
                onPrint={handlePrint}
                initialStep={0}
                defaultPreviewMode="resume"
              />
            ) : (
              <div
                role="status"
                aria-label={t('loading')}
                className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1.18fr)_minmax(380px,0.82fr)]"
              >
                <div className="h-96 animate-pulse rounded-2xl border border-gray-200 bg-white" />
                <div className="hidden h-96 animate-pulse rounded-2xl border border-gray-200 bg-white xl:block" />
              </div>
            )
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
