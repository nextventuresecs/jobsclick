'use client';

import { useWorkspaceTabs } from '../useWorkspaceTabs';
import { useState, useEffect, useRef } from 'react';
import { useTranslations } from 'next-intl';
import * as Sentry from '@sentry/nextjs';
import type {
  StudentRecordData,
  InstitutionProfileData,
  CorporateTieUpData,
  PlacementApplicationRecord,
} from '../../../data/sampleWorkspaces';
import { institutionProfileSchema } from '@indian-job-portal/validation';
import { useInstitutionProfileState } from './useInstitutionProfileState';
import { useBulkUploadState } from './useBulkUploadState';
import { parseCsvContent, downloadCsvTemplate } from './csvParser';
import { filterStudentsList } from './studentUtils';

interface ApiStudentRow {
  readonly id: string;
  readonly institution_id?: string;
  readonly institution?: string;
  readonly full_name?: string;
  readonly phone?: string;
  readonly email?: string;
  readonly qualification?: string;
  readonly graduation_year?: string;
  readonly skills?: readonly string[];
  readonly source?: string;
  readonly sponsorship_id?: string | null;
  readonly isSponsored?: boolean;
  readonly roll_number?: string | null;
  readonly created_at?: string;
}

interface UseInstitutionWorkspaceProps {
  readonly user?: { id?: string } | null;
  readonly accessToken?: string | null;
  readonly addToast: (toast: {
    type: 'success' | 'error' | 'info' | 'warning';
    title: string;
    message: string;
  }) => void;
}

export type InstitutionWorkspaceTab =
  | 'overview'
  | 'profile'
  | 'students'
  | 'placements'
  | 'bulk-import'
  | 'invitations'
  | 'qr-code'
  | 'cms'
  | 'inquiries' | 'messages' | 'notifications';

const tabs = ['overview','profile','students','placements','bulk-import','invitations','qr-code','cms','inquiries','messages','notifications'] as const;

export function useInstitutionWorkspace({ user, accessToken: _accessToken, addToast }: UseInstitutionWorkspaceProps) {
  const tp = useTranslations('institutionPolish');
  const [activeTab, setActiveTab, activeSection] = useWorkspaceTabs(tabs);
  const [institution, setInstitution] =
    useState<InstitutionProfileData>({
      id: '', institutionName: '', institutionType: 'iti', affiliation: '', affiliationCode: '',
      establishmentYear: 0, principalName: '', contactPerson: '', contactDesignation: '',
      contactEmail: '', contactPhone: '', website: '', address: '', city: '', district: '',
      state: '', pincode: '', tradesOffered: [], annualCapacity: 0, about: '',
      isVerified: false, isOnboardingComplete: false,
    });
  const [profileStatus, setProfileStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [attempt, setAttempt] = useState(0);
  const [isOnboardingComplete, setIsOnboardingComplete] = useState(
    institution.isOnboardingComplete,
  );
  const [isEditingProfile, setIsEditingProfile] = useState(false);

  const profileForm = useInstitutionProfileState(institution);
  const profileFormRef = useRef(profileForm);
  profileFormRef.current = profileForm;

  const [students, setStudents] = useState<readonly StudentRecordData[]>([]);
  const [placementsEnabled,setPlacementsEnabled]=useState(false);
  const [tieUps, setTieUps] = useState<readonly CorporateTieUpData[]>([]);
  const [applications, setApplications] = useState<readonly PlacementApplicationRecord[]>([]);
  const [studentSearch, setStudentSearch] = useState('');
  const [streamFilter, setStreamFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');

  const [isAddingStudent, setIsAddingStudent] = useState(false);
  const [quickStudentName, setQuickStudentName] = useState('');
  const [quickRollNumber, setQuickRollNumber] = useState('');
  const [quickPhone, setQuickPhone] = useState('');
  const [quickStream, setQuickStream] = useState('Mechanical Engineering (Diploma)');
  const [quickPassingYear, setQuickPassingYear] = useState('2026');

  // Mount effect to fetch remote institution profile, students, corporate tie-ups & placement pipeline
  useEffect(() => {
    if (!user?.id) return;
    let isMounted = true;
    const controller = new AbortController();

    const loadInstitution = async () => {
      setProfileStatus('loading');
      try {
        const res = await fetch('/api/bff/profiles/institution/me', {
          credentials: 'include',
          cache: 'no-store',
          signal: controller.signal,
        });
        if (!isMounted) return;
        if (res.status === 404) {
          setProfileStatus('ready');
          return;
        }
        if (!res.ok) throw new Error('PROFILE_LOAD_FAILED');
        const data = await res.json();
        if (!isMounted || !data) return;

        setInstitution((prev) => ({
          ...prev,
          id: data.id || prev.id,
          slug: data.slug || prev.slug,
          institutionName: data.institutionName || prev.institutionName,
          institutionType: data.institutionType || prev.institutionType,
          affiliation: data.affiliation || prev.affiliation,
          affiliationCode: data.affiliationCode ?? prev.affiliationCode,
          establishmentYear:
            data.establishmentYear !== undefined
              ? Number(data.establishmentYear)
              : prev.establishmentYear,
          principalName: data.principalName ?? prev.principalName,
          address: data.address || prev.address,
          city: data.city || prev.city,
          district: data.district || prev.district,
          state: data.state || prev.state,
          stateCode: data.stateCode !== undefined ? data.stateCode : prev.stateCode,
          districtId: data.districtId !== undefined ? data.districtId : prev.districtId,
          pincode: data.pincode || prev.pincode,
          contactPerson: data.contactPerson || prev.contactPerson,
          contactDesignation: data.contactDesignation || prev.contactDesignation,
          contactPhone: data.contactPhone || prev.contactPhone,
          contactEmail: data.contactEmail ?? prev.contactEmail,
          website: data.website ?? prev.website,
          placementBrochureUrl: data.placementBrochureUrl ?? prev.placementBrochureUrl,
          tradesOffered: Array.isArray(data.tradesOffered)
            ? data.tradesOffered
            : prev.tradesOffered,
          annualCapacity:
            data.annualCapacity !== undefined
              ? Number(data.annualCapacity)
              : prev.annualCapacity,
          about: data.about ?? prev.about,
          isOnboardingComplete: true,
        }));

        const form = profileFormRef.current;
        if (data.institutionName !== undefined) form.setFormInstName(data.institutionName || '');
        if (data.institutionType !== undefined) form.setFormInstType(data.institutionType);
        if (data.affiliation !== undefined) form.setFormAffiliation(data.affiliation || '');
        if (data.affiliationCode !== undefined) form.setFormAffiliationCode(data.affiliationCode || '');
        if (data.establishmentYear !== undefined) {
          form.setFormEstablishmentYear(Number(data.establishmentYear));
        }
        if (data.principalName !== undefined) form.setFormPrincipalName(data.principalName || '');
        if (data.contactPerson !== undefined) form.setFormContactPerson(data.contactPerson || '');
        if (data.contactDesignation !== undefined) {
          form.setFormContactDesignation(data.contactDesignation || '');
        }
        if (data.contactEmail !== undefined) form.setFormContactEmail(data.contactEmail || '');
        if (data.contactPhone !== undefined) form.setFormContactPhone(data.contactPhone || '');
        if (data.website !== undefined) form.setFormWebsite(data.website || '');
        if (data.address !== undefined) form.setFormAddress(data.address || '');
        if (data.city !== undefined) form.setFormCity(data.city || '');
        if (data.district) form.setFormDistrict(data.district);
        if (data.state) form.setFormState(data.state);
        if (data.stateCode !== undefined) form.setFormStateCode(data.stateCode);
        if (data.districtId !== undefined) form.setFormDistrictId(data.districtId);
        if (data.pincode) form.setFormPincode(data.pincode);
        if (Array.isArray(data.tradesOffered)) {
          form.setFormTradesInput(data.tradesOffered.join(', '));
        }
        if (data.annualCapacity !== undefined) {
          form.setFormAnnualCapacity(Number(data.annualCapacity));
        }
        if (data.placementBrochureUrl !== undefined) {
          form.setFormBrochureUrl(data.placementBrochureUrl || '');
        }
        if (data.about !== undefined) form.setFormAbout(data.about || '');

        setIsOnboardingComplete(true);
        setProfileStatus('ready');
      } catch (err) {
        if ((err as { name?: string })?.name === 'AbortError') return;
        if (isMounted) setProfileStatus('error');
        Sentry.captureException(err);
      }
    };

    const loadStudents = async () => {
      try {
        const res = await fetch('/api/bff/profiles/institution/students', {
          credentials: 'include',
          cache: 'no-store',
          signal: controller.signal,
        });
        if (!res.ok) {
          Sentry.captureException(new Error(`INSTITUTION_STUDENTS_LOAD_FAILED (${res.status})`));
          return;
        }
        const data = await res.json();
        if (!isMounted || !Array.isArray(data)) return;
        const mappedStudents: StudentRecordData[] = data.map((s: ApiStudentRow) => ({
          id: s.id,
          institutionId: s.institution_id || '',
          studentName: s.full_name || tp('enrolledStudentFallback'),
          rollNumber: s.roll_number || '—',
          phone: s.phone || '',
          email: s.email || undefined,
          stream: s.qualification || 'Vocational Trade',
          passingYear: s.graduation_year || '2026',
          profileCompleted: Boolean(s.skills && s.skills.length > 0),
          placementStatus: 'Available',
          state: s.source === 'bulk_upload' ? 'invited' : 'active',
          invitedAt: s.created_at?.split('T')[0] ?? new Date().toISOString().split('T')[0],
        }));
        setStudents(mappedStudents);
      } catch (err) {
        if ((err as { name?: string })?.name === 'AbortError') return;
        Sentry.captureException(err);
      }
    };

    const loadTieUps = async () => {
      try {
        const res = await fetch('/api/bff/placement/tie-ups', {
          credentials: 'include',
          cache: 'no-store',
          signal: controller.signal,
        });
        if (!res.ok) return;
        const data = await res.json();
        if (!isMounted || !Array.isArray(data)) return;
        setTieUps(data);
      } catch (err) {
        if ((err as { name?: string })?.name === 'AbortError') return;
        Sentry.captureException(err);
      }
    };

    const loadPipeline = async () => {
      try {
        const res = await fetch('/api/bff/placement/pipeline', {
          credentials: 'include',
          cache: 'no-store',
          signal: controller.signal,
        });
        if (!res.ok) return;
        const data = await res.json();
        if (!isMounted || !Array.isArray(data)) return;
        setApplications(data);
        setPlacementsEnabled(true);
      } catch (err) {
        if ((err as { name?: string })?.name === 'AbortError') return;
        Sentry.captureException(err);
      }
    };

    void Promise.all([loadInstitution(), loadStudents(), loadTieUps(), loadPipeline()]);

    return () => {
      isMounted = false;
      controller.abort();
    };
  }, [user?.id, attempt]);

  const bulkUpload = useBulkUploadState(institution.institutionName, addToast);
  const filteredStudents = filterStudentsList(
    students,
    studentSearch,
    streamFilter,
    statusFilter,
  );

  const handleDownloadTemplate = () => downloadCsvTemplate();

  const handleParseCsv = () => {
    const parsed = parseCsvContent(bulkUpload.rawCsvText);
    bulkUpload.setParsedRows(parsed.rows);
    if (parsed.rows.length) bulkUpload.setImportStep(2);
  };

  const handleExecuteImport = () => {
    if (!bulkUpload.rawCsvText.trim() || bulkUpload.isUploading) return;
    const file = new File([bulkUpload.rawCsvText], 'student-roster.csv', { type: 'text/csv' });
    void bulkUpload.handleDirectFileUpload(file);
  };

  const handleScheduleWave = bulkUpload.handleScheduleWave;

  const handleQuickAddStudent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickStudentName.trim() || !quickRollNumber.trim() || !quickPhone.trim()) {
      addToast({
        type: 'error',
        title: tp('missingInfoTitle'),
        message: tp('missingInfoDesc'),
      });
      return;
    }
    const cleanPhone = quickPhone.replace(/\D/g, '');
    if (cleanPhone.length !== 10 || !/^[6-9]\d{9}$/.test(cleanPhone)) {
      addToast({
        type: 'error',
        title: tp('invalidMobileTitle'),
        message: tp('invalidMobileDesc'),
      });
      return;
    }

    try {
      const res = await fetch('/api/bff/profiles/institution/students', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          studentName: quickStudentName.trim(),
          rollNumber: quickRollNumber.trim(),
          phone: cleanPhone,
          stream: quickStream.trim() || undefined,
          passingYear: quickPassingYear.trim() || undefined,
        }),
      });
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.message || errData.code || 'Failed to register student.');
      }
      const created: ApiStudentRow = await res.json();
      const newStudent: StudentRecordData = {
        id: created.id,
        institutionId: created.institution_id || institution.id,
        studentName: created.full_name || quickStudentName.trim(),
        rollNumber: created.roll_number || quickRollNumber.trim(),
        phone: created.phone || `+91 ${cleanPhone}`,
        stream: created.qualification || quickStream,
        passingYear: created.graduation_year || quickPassingYear,
        profileCompleted: false,
        placementStatus: 'Available',
        state: 'invited',
        invitedAt: created.created_at?.split('T')[0] ?? new Date().toISOString().split('T')[0],
      };
      setStudents((prev) => [newStudent, ...prev.filter((student) => student.id !== created.id)]);
      setQuickStudentName('');
      setQuickRollNumber('');
      setQuickPhone('');
      setIsAddingStudent(false);
      addToast({
        type: 'success',
        title: tp('studentAddedTitle'),
        message: tp('studentAddedDesc', { name: newStudent.studentName }),
      });
    } catch (err) {
      Sentry.captureException(err);
      addToast({
        type: 'error',
        title: tp('studentAddFailedTitle'),
        message: err instanceof Error ? err.message : 'Failed to register student.',
      });
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    const tradesArray = profileForm.formTradesInput
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean);
    const validationResult = institutionProfileSchema.safeParse({
      institutionName: profileForm.formInstName,
      institutionType: profileForm.formInstType,
      affiliation: profileForm.formAffiliation,
      affiliationCode: profileForm.formAffiliationCode,
      establishmentYear: profileForm.formEstablishmentYear || undefined,
      principalName: profileForm.formPrincipalName,
      contactPerson: profileForm.formContactPerson,
      contactDesignation: profileForm.formContactDesignation,
      contactEmail: profileForm.formContactEmail || undefined,
      contactPhone: profileForm.formContactPhone,
      website: profileForm.formWebsite || undefined,
      address: profileForm.formAddress,
      city: profileForm.formCity,
      district: profileForm.formDistrict,
      state: profileForm.formState,
      stateCode: profileForm.formStateCode,
      districtId: profileForm.formDistrictId,
      pincode: profileForm.formPincode || undefined,
      tradesOffered: tradesArray,
      annualCapacity: profileForm.formAnnualCapacity,
      placementBrochureUrl: profileForm.formBrochureUrl.trim(),
      about: profileForm.formAbout,
    });

    if (!validationResult.success) {
      const err =
        validationResult.error.issues[0]?.message || 'Please check all required profile fields.';
      addToast({ type: 'error', title: tp('profileValidationError'), message: err });
      return;
    }

    if (!user?.id) {
      addToast({
        type: 'error',
        title: tp('cmsAuthRequiredTitle'),
        message: tp('authRequiredSaveProfile'),
      });
      return;
    }

    try {
      const res = await fetch('/api/bff/profiles/institution/me', {
        method: 'PUT',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(validationResult.data),
      });

      if (!res.ok) {
        const errorData = await res.json().catch(() => ({}));
        throw new Error(errorData?.message || 'Failed to update institution profile');
      }

      const updated = await res.json();
      setInstitution((prev) => ({
        ...prev,
        id: updated.id || prev.id,
        slug: updated.slug || prev.slug,
        institutionName: updated.institutionName || profileForm.formInstName,
        institutionType: updated.institutionType || profileForm.formInstType,
        affiliation: updated.affiliation || profileForm.formAffiliation,
        affiliationCode: updated.affiliationCode ?? profileForm.formAffiliationCode,
        establishmentYear: Number(updated.establishmentYear || profileForm.formEstablishmentYear),
        principalName: updated.principalName ?? profileForm.formPrincipalName,
        contactPerson: updated.contactPerson || profileForm.formContactPerson,
        contactDesignation: updated.contactDesignation || profileForm.formContactDesignation,
        contactEmail: updated.contactEmail ?? profileForm.formContactEmail,
        contactPhone: updated.contactPhone || profileForm.formContactPhone,
        website: updated.website ?? profileForm.formWebsite,
        address: updated.address || profileForm.formAddress,
        city: updated.city || profileForm.formCity,
        district: updated.district || profileForm.formDistrict,
        state: updated.state || profileForm.formState,
        stateCode: updated.stateCode !== undefined ? updated.stateCode : profileForm.formStateCode,
        districtId: updated.districtId !== undefined ? updated.districtId : profileForm.formDistrictId,
        pincode: updated.pincode || profileForm.formPincode,
        tradesOffered: tradesArray,
        annualCapacity: Number(updated.annualCapacity || profileForm.formAnnualCapacity),
        placementBrochureUrl: updated.placementBrochureUrl ?? profileForm.formBrochureUrl,
        about: updated.about ?? profileForm.formAbout,
        isOnboardingComplete: true,
      }));

      setIsOnboardingComplete(true);
      setIsEditingProfile(false);
      addToast({
        type: 'success',
        title: tp('profileUpdatedTitle'),
        message: tp('profileUpdatedDesc'),
      });
    } catch (err) {
      Sentry.captureException(err);
      addToast({
        type: 'error',
        title: tp('profileUpdateFailed'),
        message: err instanceof Error ? err.message : 'Failed to update institution profile.',
      });
    }
  };

  return {
    activeTab,
    profileStatus,
    retryProfile: () => setAttempt(n => n + 1),
    setActiveTab, activeSection,
    institution,
    isOnboardingComplete,
    isEditingProfile,
    setIsEditingProfile,
    students,
    setStudents,
    filteredStudents,
    placementsEnabled, tieUps,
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
    quickAddFormData: {
      quickStudentName,
      setQuickStudentName,
      quickRollNumber,
      setQuickRollNumber,
      quickPhone,
      setQuickPhone,
      quickStream,
      setQuickStream,
      quickPassingYear,
      setQuickPassingYear,
    },
    handleDownloadTemplate,
    handleParseCsv,
    handleExecuteImport,
    handleScheduleWave,
    handleQuickAddStudent,
    handleSaveProfile,
  };
}
