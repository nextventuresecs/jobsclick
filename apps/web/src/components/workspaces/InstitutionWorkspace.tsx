'use client';

import { WorkspaceInbox, useInbox } from './WorkspaceInbox';
import React, { useEffect } from 'react';
import { WorkspaceShell } from './WorkspaceShell';
import { useTranslations } from 'next-intl';
import { useApp } from '../../context/AppContext';
import { InstitutionStaff } from './institution/InstitutionStaff';
import {
  InstitutionHeader,
  InstitutionProfileCard,
  InstitutionProfileForm,
  StudentDirectoryTable,
  QuickAddStudentForm,
  BulkUploadModal,
  InviteWaveScheduler,
  CampusQrCard,
  InstitutionOverviewTab,
  PlacementDashboard,
  InstitutionCmsEditor,
  useInstitutionWorkspace,
} from './institution';
import { Home, Users, Mail, MessageSquare } from 'lucide-react';

export function InstitutionWorkspace() {
  const nav = useTranslations('Navigation');
  const inboxT = useTranslations('workspaceInbox');
  const t = useTranslations('InstitutionWorkspace');
  const tp = useTranslations('institutionPolish');
  const { user, accessToken, addToast, setDisplayIdentity } = useApp();

  const {
    profileStatus,
    retryProfile,
    activeTab,
    placementsEnabled,
    setActiveTab,
    activeSection,
    institution,
    isOnboardingComplete,
    isEditingProfile,
    setIsEditingProfile,
    students,
    setStudents,
    filteredStudents,
    tieUps,
    setTieUps,
    applications,
    setApplications,
    studentSearch,
    setStudentSearch,
    streamFilter,
    setStreamFilter,
    statusFilter,
    setStatusFilter,
    isAddingStudent,
    setIsAddingStudent,
    profileForm,
    bulkUpload,
    quickAddFormData,
    handleDownloadTemplate,
    handleParseCsv,
    handleExecuteImport,
    handleScheduleWave,
    handleQuickAddStudent,
    handleSaveProfile,
  } = useInstitutionWorkspace({ user, accessToken, addToast });

  const openBulkImport = () => {
    setActiveTab('bulk-import');
    bulkUpload.setImportStep(1);
  };

  const inbox = useInbox(activeTab === 'messages' || activeTab === 'notifications');
  const handleShareCampusProfile = async () => {
    if (!institution.slug) {
      setActiveTab('profile');
      return;
    }
    const publicPath = `/institution/${institution.slug}`;
    const fullUrl =
      typeof window !== 'undefined' ? `${window.location.origin}${publicPath}` : publicPath;

    if (typeof navigator === 'undefined' || !navigator.clipboard?.writeText) {
      addToast({
        type: 'error',
        title: tp('shareFailedTitle'),
        message: tp('shareFailedDesc'),
      });
      return;
    }

    try {
      await navigator.clipboard.writeText(fullUrl);
      addToast({
        type: 'success',
        title: tp('shareCopiedTitle'),
        message: tp('shareCopiedDesc', { url: fullUrl }),
      });
    } catch {
      addToast({
        type: 'error',
        title: tp('shareFailedTitle'),
        message: tp('shareFailedDesc'),
      });
    }
  };

  useEffect(() => {
    if (!institution.institutionName) return;
    setDisplayIdentity({
      displayName: institution.institutionName.trim() || undefined,
    });
  }, [institution.institutionName, setDisplayIdentity]);

  return (
    <WorkspaceShell
      activeTab={activeTab === 'invitations' ? 'bulk-import' : activeTab}
      onSelectTab={setActiveTab}
      profile="profile"
      notifications="notifications"
      hasUnreadNotifications={inbox.unread > 0}
      userName={institution.institutionName}
      primary={[
        { id: 'overview', label: t('tabOverview'), icon: Home },
        { id: 'students', label: nav('navStudents'), icon: Users },
        { id: 'inquiries', label: nav('navInquiries'), icon: Mail },
        { id: 'messages', label: inboxT('messages'), icon: MessageSquare },
      ]}
      more={[
        { id: 'cms', label: t('tabCms') },
        { id: 'bulk-import', label: t('tabBulkImport') },
        ...(institution.slug ? [{ id: 'qr-code' as const, label: t('tabQrCode') }] : []),
        ...(placementsEnabled ? [{ id: 'placements' as const, label: t('tabPlacements') }] : []),
        { id: 'profile', label: t('tabProfile') },
      ]}
    >
      {profileStatus === 'loading' ? (
        <p role="status" className="py-8 text-center">
          {tp('loading')}
        </p>
      ) : profileStatus === 'error' ? (
        <div role="alert" className="rounded-2xl bg-white p-6 text-center">
          <button
            type="button"
            onClick={retryProfile}
            className="min-h-11 font-semibold text-[#C2410C] underline"
          >
            {tp('loadError')}
          </button>
        </div>
      ) : (
        <div className="space-y-5 sm:space-y-6">
          {/* Header */}
          <InstitutionHeader
            institution={institution}
            isOnboardingComplete={isOnboardingComplete}
            onOpenProfileEdit={() => {
              setActiveTab('profile');
              setIsEditingProfile(true);
            }}
            onOpenBulkImport={openBulkImport}
            onOpenQrCode={() => setActiveTab('qr-code')}
          />

          {/* TAB 1: OVERVIEW */}
          {(activeTab === 'messages' || activeTab === 'notifications') && (
            <WorkspaceInbox
              state={inbox}
              notifications={activeTab === 'notifications'}
              selected={activeSection}
              select={(id) => setActiveTab('messages', id)}
              inquiries={() => setActiveTab('inquiries')}
            />
          )}
          {activeTab === 'overview' && (
            <InstitutionOverviewTab
              institution={institution}
              students={students}
              onViewProfile={() => {
                setActiveTab('profile');
                setIsEditingProfile(false);
              }}
              onViewStudents={() => setActiveTab('students')}
              onOpenBulkImport={openBulkImport}
            />
          )}

          {/* TAB 2: CMS TAB EDITOR (INT-02 & AC #1) */}
          {activeTab === 'cms' && (
            <InstitutionCmsEditor
              key="cms"

              initialSection="courses"
            />
          )}

          {/* TAB 3: INQUIRIES & LEADS (INT-03 & AC #2) */}
          {activeTab === 'inquiries' && (
            <InstitutionCmsEditor
              key="inquiries"

              initialSection="inquiries"
            />
          )}

          {/* TAB 4: PROFILE */}
          {activeTab === 'profile' && (
            <div className="space-y-6">
              {!isEditingProfile ? (
                <InstitutionProfileCard
                  institution={institution}
                  onEdit={() => setIsEditingProfile(true)}
                />
              ) : (
                <InstitutionProfileForm
                  formData={profileForm}
                  onSubmit={handleSaveProfile}
                  onCancel={() => setIsEditingProfile(false)}
                />
              )}
              <InstitutionStaff />
            </div>
          )}

          {/* TAB 5: STUDENTS ROSTER */}
          {activeTab === 'students' && (
            <div className="space-y-5 rounded-2xl border border-surface-border bg-white p-4 shadow-card sm:p-6">
              {isAddingStudent && (
                <QuickAddStudentForm
                  formData={quickAddFormData}
                  onSubmit={handleQuickAddStudent}
                  onCancel={() => setIsAddingStudent(false)}
                />
              )}
              <StudentDirectoryTable
                students={filteredStudents}
                totalStudentsCount={students.length}
                studentSearch={studentSearch}
                setStudentSearch={setStudentSearch}
                streamFilter={streamFilter}
                setStreamFilter={setStreamFilter}
                statusFilter={statusFilter}
                setStatusFilter={setStatusFilter}
                isAddingStudent={isAddingStudent}
                onToggleAddStudent={() => setIsAddingStudent(!isAddingStudent)}
                onOpenBulkImport={openBulkImport}
                onMessage={(id) => setActiveTab('messages', id)}
                onShareCandidate={() => {
                  void handleShareCampusProfile();
                }}
              />
            </div>
          )}

          {/* TAB 6: PLACEMENT & CORPORATE RELATIONS */}
          {activeTab === 'placements' && !placementsEnabled && (
            <button
              type="button"
              className="min-h-11 font-semibold"
              onClick={() => setActiveTab('overview')}
            >
              {t('tabOverview')}
            </button>
          )}
          {activeTab === 'placements' && placementsEnabled && (
            <PlacementDashboard
              institution={institution}
              students={students}
              onUpdateStudents={setStudents}
              tieUps={tieUps}
              onUpdateTieUps={setTieUps}
              applications={applications}
              onUpdateApplications={setApplications}
            />
          )}

          {/* TAB 7: BULK CSV IMPORT */}
          {(activeTab === 'bulk-import' || activeTab === 'invitations') && (
            <BulkUploadModal
              uploadState={bulkUpload}
              onDownloadTemplate={handleDownloadTemplate}
              onDirectFileUpload={(f?: File) => {
                void bulkUpload.handleDirectFileUpload(f);
              }}
              onParseCsv={handleParseCsv}
              onExecuteImport={handleExecuteImport}
              onScheduleWave={handleScheduleWave}
              onViewStudents={() => {
                bulkUpload.setImportStep(1);
                setActiveTab('students');
              }}
            />
          )}

          {(activeTab === 'bulk-import' || activeTab === 'invitations') &&
            bulkUpload.importStep === 1 && <InviteWaveScheduler />}

          {/* TAB 9: CAMPUS QR */}
          {activeTab === 'qr-code' &&
            (institution.slug ? (
              <CampusQrCard institution={institution} />
            ) : (
              <button
                type="button"
                className="min-h-11 underline"
                onClick={() => setActiveTab('profile')}
              >
                {t('tabProfile')}
              </button>
            ))}
        </div>
      )}
    </WorkspaceShell>
  );
}
