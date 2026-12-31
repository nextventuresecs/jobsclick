'use client';

import { WorkspaceInbox, useInbox } from './WorkspaceInbox';
import React, { useEffect } from 'react';
import { WorkspaceShell } from './WorkspaceShell';
import { useTranslations } from 'next-intl';
import { Button } from '@indian-job-portal/ui';
import { useApp } from '../../context/AppContext';
import {
  EmployerHeader,
  CompanyProfileCard,
  CompanyProfileForm,
  EmployerOverviewTab,
  EmployerJobList,
  JobPostForm,
  ApplicantTable,
  ApplicantDetailModal,
  WalkInQrCard,
} from './employer';
import { useEmployerWorkspace } from './employer/useEmployerWorkspace';
import { MessageSquare, Briefcase, Home, Users, AlertCircle, RefreshCw } from 'lucide-react';

export function EmployerWorkspace() {
  const nav = useTranslations('Navigation');
  const inboxT = useTranslations('workspaceInbox');
  const t = useTranslations('EmployerWorkspace');
  const tPolish = useTranslations('employerPolish');
  const { user, accessToken, addToast, setDisplayIdentity } = useApp();

  const {
    activeTab,
    setActiveTab,
    activeSection,
    company,
    isOnboardingComplete,
    isEditingProfile,
    setIsEditingProfile,
    isLoadingWorkspace,
    loadError,
    reloadWorkspace,
    companyJobs,
    applicants,
    filteredApplicants,
    viewingApplicant,
    setViewingApplicant,
    handlePostJob,
    isSubmittingJob,
    handleUpdateStatus,
    handleSaveProfile,
    handleSendInterviewInvite,
    isSendingInvite,
    handleReviewApplicants,
    applicantSearch,
    setApplicantSearch,
    statusFilter,
    setStatusFilter,
    jobFilter,
    setJobFilter,
    clearApplicantFilters,
    editFormData,
    postJobState,
    updateJobCard,
  } = useEmployerWorkspace({ user, accessToken, addToast });

  const inbox = useInbox(activeTab === 'messages' || activeTab === 'notifications');
  const openProfileEdit = () => {
    setActiveTab('profile');
    setIsEditingProfile(true);
  };

  const activeJobFilterTitle =
    jobFilter !== 'all' ? companyJobs.find((j) => j.id === jobFilter)?.title : undefined;

  const companyLogoUrl =
    company.logoUrl && company.logoUrl !== '/images/companies/company-placeholder.svg'
      ? company.logoUrl
      : undefined;

  useEffect(() => {
    if (!company.name && !companyLogoUrl) return;
    setDisplayIdentity({
      displayName: company.name?.trim() || undefined,
      avatarUrl: companyLogoUrl,
    });
  }, [company.name, companyLogoUrl, setDisplayIdentity]);

  return (
    <WorkspaceShell
      activeTab={activeTab}
      onSelectTab={setActiveTab}
      profile="profile"
      notifications="notifications"
      hasUnreadNotifications={inbox.unread > 0}
      userName={company.name}
      avatarUrl={companyLogoUrl}
      primary={[
        { id: 'overview', label: t('tabOverview'), icon: Home },
        { id: 'manage-jobs', label: nav('navVacancies'), icon: Briefcase },
        { id: 'applicants', label: nav('navApplicants'), icon: Users },
        { id: 'messages', label: inboxT('messages'), icon: MessageSquare },
      ]}
      more={[
        { id: 'post-job', label: t('tabPostJob') },
        { id: 'qr-code', label: t('tabWalkinPoster') },
        { id: 'profile', label: t('tabProfile') },
      ]}
    >
      <div className="space-y-6">
        <EmployerHeader
          company={company}
          isOnboardingComplete={isOnboardingComplete}
          onOpenProfileEdit={openProfileEdit}
          onOpenPostJob={() => setActiveTab('post-job')}
          onOpenQrPoster={() => setActiveTab('qr-code')}
        />

        {loadError && (
          <div
            role="alert"
            className="flex flex-col justify-between gap-3 rounded-2xl border border-red-200 bg-red-50 p-4 sm:flex-row sm:items-center"
          >
            <div className="flex items-start gap-2.5 text-xs text-error">
              <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
              <div>
                <p className="font-bold">{tPolish('loadErrorTitle')}</p>
                <p className="mt-0.5">{tPolish('loadErrorDesc')}</p>
              </div>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={reloadWorkspace}
              className="min-h-10 shrink-0 gap-1.5 border-red-200 bg-white text-error hover:bg-red-50"
            >
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{tPolish('retryLoad')}</span>
            </Button>
          </div>
        )}

        {isLoadingWorkspace && (
          <p role="status" className="text-xs font-medium text-gray-muted">
            {tPolish('loadingWorkspace')}
          </p>
        )}

        {(activeTab === 'messages' || activeTab === 'notifications') && (
          <WorkspaceInbox
            state={inbox}
            notifications={activeTab === 'notifications'}
            selected={activeSection}
            select={(id) => setActiveTab('messages', id)}
          />
        )}
        {activeTab === 'overview' && (
          <EmployerOverviewTab
            company={company}
            companyJobs={companyJobs}
            applicants={applicants}
            onManageJobs={() => setActiveTab('manage-jobs')}
            onPostJob={() => setActiveTab('post-job')}
            onOpenApplicants={handleReviewApplicants}
            onOpenProfile={openProfileEdit}
          />
        )}

        {activeTab === 'profile' && (
          <>
            {!isEditingProfile ? (
              <CompanyProfileCard company={company} onEdit={() => setIsEditingProfile(true)} />
            ) : (
              <CompanyProfileForm
                formData={editFormData}
                onSubmit={handleSaveProfile}
                onCancel={() => setIsEditingProfile(false)}
              />
            )}
          </>
        )}

        {activeTab === 'manage-jobs' && (
          <EmployerJobList
            jobs={companyJobs}
            onPostNewJob={() => setActiveTab('post-job')}
            onReviewApplicants={handleReviewApplicants}
            onJobChange={updateJobCard}
          />
        )}

        {activeTab === 'post-job' && (
          <JobPostForm
            formData={postJobState}
            formErrors={postJobState.formErrors}
            successNotice={postJobState.successNotice}
            isOnboardingComplete={isOnboardingComplete}
            isSubmitting={isSubmittingJob}
            onOpenProfileEdit={openProfileEdit}
            onSubmit={handlePostJob}
          />
        )}

        {activeTab === 'applicants' && (
          <>
            <ApplicantTable
              applicants={filteredApplicants}
              totalApplicantCount={applicants.length}
              applicantSearch={applicantSearch}
              setApplicantSearch={setApplicantSearch}
              statusFilter={statusFilter}
              setStatusFilter={setStatusFilter}
              jobFilter={jobFilter}
              jobFilterTitle={activeJobFilterTitle}
              availableJobs={companyJobs}
              setJobFilter={setJobFilter}
              onClearFilters={clearApplicantFilters}
              onMessage={(id) => setActiveTab('messages', id)}
              onViewApplicant={(app) => setViewingApplicant(app)}
              onUpdateStatus={handleUpdateStatus}
            />
            <ApplicantDetailModal
              applicant={viewingApplicant}
              onClose={() => setViewingApplicant(null)}
              onUpdateStatus={handleUpdateStatus}
              onSendInterviewInvite={handleSendInterviewInvite}
              isSendingInvite={isSendingInvite}
            />
          </>
        )}

        {activeTab === 'qr-code' && (
          <WalkInQrCard company={company} onOpenProfileEdit={openProfileEdit} />
        )}
      </div>
    </WorkspaceShell>
  );
}
