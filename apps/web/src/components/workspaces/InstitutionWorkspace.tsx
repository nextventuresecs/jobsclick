'use client';

import React from 'react';
import { useTranslations } from 'next-intl';
import { useApp } from '../../context/AppContext';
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
import {
  GraduationCap,
  Award,
  Users,
  FileSpreadsheet,
  Send,
  QrCode,
  Briefcase,
  LayoutDashboard,
  MessageSquare,
} from 'lucide-react';

export function InstitutionWorkspace() {
  const t = useTranslations('InstitutionWorkspace');
  const { user, accessToken, addToast } = useApp();

  const {
    activeTab,
    setActiveTab,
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

  return (
    <div className="space-y-8">
      {/* Header */}
      <InstitutionHeader
        institution={institution}
        isOnboardingComplete={isOnboardingComplete}
        onOpenProfileEdit={() => {
          setActiveTab('profile');
          setIsEditingProfile(true);
        }}
        onOpenBulkImport={() => {
          setActiveTab('bulk-import');
          bulkUpload.setImportStep(1);
        }}
        onOpenQrCode={() => setActiveTab('qr-code')}
      />

      {/* Navigation Tabs */}
      <nav aria-label="Institution workspace sections" className="flex items-center gap-1 overflow-x-auto border-b border-surface-border">
        {([
          { id: 'overview', label: t('tabOverview'), icon: GraduationCap },
          { id: 'cms', label: t('tabCms'), icon: LayoutDashboard },
          { id: 'inquiries', label: t('tabInquiries'), icon: MessageSquare },
          { id: 'profile', label: t('tabProfile'), icon: Award },
          { id: 'students', label: `${t('tabStudents')} (${students.length})`, icon: Users },
          { id: 'placements', label: t('tabPlacements'), icon: Briefcase },
          { id: 'bulk-import', label: t('tabBulkImport'), icon: FileSpreadsheet },
          { id: 'invitations', label: t('tabInvitations'), icon: Send },
          { id: 'qr-code', label: t('tabQrCode'), icon: QrCode },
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
        <InstitutionOverviewTab
          institution={institution}
          students={students}
          onViewProfile={() => {
            setActiveTab('profile');
            setIsEditingProfile(false);
          }}
          onViewStudents={() => setActiveTab('students')}
        />
      )}

      {/* TAB 2: CMS TAB EDITOR (INT-02 & AC #1) */}
      {activeTab === 'cms' && <InstitutionCmsEditor institutionId={institution.slug || institution.id} />}

      {/* TAB 3: INQUIRIES & LEADS (INT-03 & AC #2) */}
      {activeTab === 'inquiries' && <InstitutionCmsEditor institutionId={institution.slug || institution.id} />}

      {/* TAB 4: PROFILE */}
      {activeTab === 'profile' && (
        <>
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
        </>
      )}

      {/* TAB 5: STUDENTS ROSTER */}
      {activeTab === 'students' && (
        <div className="bg-white rounded-2xl border border-gray-200 p-6 shadow-xs space-y-6">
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
            onOpenBulkImport={() => {
              setActiveTab('bulk-import');
              bulkUpload.setImportStep(1);
            }}
            onShareCandidate={(st) => {
              addToast({
                type: 'info',
                title: 'Candidate Profile Link Ready',
                message: `Copied platform link for ${st.studentName} (Candidate Ref: ${st.id}). Direct contact details protected per Invariant #1.`,
              });
            }}
          />
        </div>
      )}

      {/* TAB 6: PLACEMENT & CORPORATE RELATIONS */}
      {activeTab === 'placements' && (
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
      {activeTab === 'bulk-import' && (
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

      {/* TAB 8: INVITATIONS */}
      {activeTab === 'invitations' && <InviteWaveScheduler />}

      {/* TAB 9: CAMPUS QR */}
      {activeTab === 'qr-code' && <CampusQrCard institution={institution} />}
    </div>
  );
}
