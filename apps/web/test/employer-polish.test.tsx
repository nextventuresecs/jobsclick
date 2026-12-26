import React from 'react';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { renderToStaticMarkup } from 'react-dom/server';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import en from '../messages/en.json';
import { applicationStatusValues } from '@indian-job-portal/validation';
import { SAMPLE_COMPANIES, type CompanyItem } from '../src/data/sampleCompanies';
import { SAMPLE_JOBS, type JobItem } from '../src/data/sampleJobs';
import type { ApplicationData } from '../src/data/sampleWorkspaces';
import { EmployerHeader } from '../src/components/workspaces/employer/EmployerHeader';
import { EmployerOverviewTab } from '../src/components/workspaces/employer/EmployerOverviewTab';
import { EmployerJobList } from '../src/components/workspaces/employer/EmployerJobList';
import { ApplicantTable } from '../src/components/workspaces/employer/ApplicantTable';
import { ApplicantDetailModal } from '../src/components/workspaces/employer/ApplicantDetailModal';
import { CompanyProfileCard } from '../src/components/workspaces/employer/CompanyProfileCard';
import { CompanyProfileForm, type CompanyEditFormData } from '../src/components/workspaces/employer/CompanyProfileForm';
import { JobPostForm, type JobPostFormData } from '../src/components/workspaces/employer/JobPostForm';
import { PromoteJobModal } from '../src/components/workspaces/employer/PromoteJobModal';
import { WalkInQrCard } from '../src/components/workspaces/employer/WalkInQrCard';
import { loadEmployerWorkspaceData } from '../src/components/workspaces/employer/loadEmployerWorkspaceData';

vi.mock('../src/context/AppContext', () => ({
  useApp: () => ({
    user: { id: 'emp-user-1' },
    accessToken: null,
    addToast: vi.fn(),
  }),
  useAppContext: () => ({
    user: { id: 'emp-user-1' },
    accessToken: null,
    addToast: vi.fn(),
  }),
}));

vi.mock('../src/components/wallet/useWalletBalance', () => ({
  useWalletBalance: () => ({ balance: 120, isLoading: false, error: null, refetch: vi.fn(), mutate: vi.fn() }),
  invalidateWalletBalance: vi.fn(),
}));

vi.mock('../src/components/wallet/RechargeModal', () => ({
  RechargeModal: () => null,
}));

vi.mock('../src/components/common/StateDistrictPicker', () => ({
  StateDistrictPicker: () => <div data-testid="state-district-picker" />,
}));

vi.mock('../src/components/common/ProfileQrShareCard', () => ({
  ProfileQrShareCard: (props: { path: string; badgeText?: string; description?: string; subtitle?: string }) => (
    <div data-testid="qr-card" data-path={props.path}>
      <span>{props.badgeText}</span>
      <span>{props.subtitle}</span>
      <p>{props.description}</p>
    </div>
  ),
}));

const employerPolishTestCopy: Record<string, string> = {
  badgeUnverified: 'POLISH_UNVERIFIED_BADGE',
  badgeVerifiedActive: 'POLISH_VERIFIED_ACTIVE',
  badgePendingVerification: 'POLISH_PENDING_VERIFICATION',
  badgeNotRegistered: 'POLISH_NOT_REGISTERED',
  udyamPendingDesc: 'POLISH_UDYAM_PENDING_DESC',
  udyamMissingDesc: 'POLISH_UDYAM_MISSING_DESC',
  pendingReviewDesc: 'POLISH_PENDING_REVIEW_DESC',
  activePostingsDesc: 'POLISH_ACTIVE_POSTINGS_DESC',
  emptyJobsTitle: 'POLISH_EMPTY_JOBS_TITLE',
  emptyJobsDesc: 'POLISH_EMPTY_JOBS_DESC',
  viewPublicPosting: 'POLISH_VIEW_PUBLIC_POSTING',
  viewPublicPostingFor: 'POLISH_VIEW_PUBLIC_FOR',
  salaryNotSpecified: 'POLISH_SALARY_NOT_SPECIFIED',
  filterByStatusLabel: 'POLISH_FILTER_BY_STATUS',
  filterByJobLabel: 'POLISH_FILTER_BY_JOB',
  allJobs: 'POLISH_ALL_JOBS',
  clearFilters: 'POLISH_CLEAR_FILTERS',
  emptyApplicantsFilteredTitle: 'POLISH_EMPTY_APPLICANTS_FILTERED',
  emptyApplicantsFilteredDesc: 'POLISH_EMPTY_APPLICANTS_FILTERED_DESC',
  emptyApplicantsTitle: 'POLISH_EMPTY_APPLICANTS_TITLE',
  emptyApplicantsDesc: 'POLISH_EMPTY_APPLICANTS_DESC',
  filteringByJob: 'POLISH_FILTERING_BY_JOB',
  statusApplied: 'POLISH_STATUS_APPLIED',
  statusUnderReview: 'POLISH_STATUS_UNDER_REVIEW',
  statusShortlisted: 'POLISH_STATUS_SHORTLISTED',
  statusInterviewScheduled: 'POLISH_STATUS_INTERVIEW_SCHEDULED',
  statusSelected: 'POLISH_STATUS_SELECTED',
  statusHired: 'POLISH_STATUS_HIRED',
  statusRejected: 'POLISH_STATUS_REJECTED',
  notProvided: 'POLISH_NOT_PROVIDED',
  noSkillsListed: 'POLISH_NO_SKILLS_LISTED',
  sectionOrgIdentity: 'POLISH_SECTION_ORG_IDENTITY',
  sectionPremiseContact: 'POLISH_SECTION_PREMISE_CONTACT',
  sectionBusinessProfile: 'POLISH_SECTION_BUSINESS_PROFILE',
  sectionGovRegistrations: 'POLISH_SECTION_GOV_REGISTRATIONS',
  sectionSocialPresence: 'POLISH_SECTION_SOCIAL_PRESENCE',
  labelFounderDirector: 'POLISH_LABEL_FOUNDER',
  labelDesignation: 'POLISH_LABEL_DESIGNATION',
  labelYearRegistration: 'POLISH_LABEL_YEAR_REG',
  labelCommencementYear: 'POLISH_LABEL_COMMENCE_YEAR',
  labelWebsite: 'POLISH_LABEL_WEBSITE',
  labelKnowMyBusiness: 'POLISH_LABEL_KNOW_BUSINESS',
  labelProducts: 'POLISH_LABEL_PRODUCTS',
  labelServices: 'POLISH_LABEL_SERVICES',
  labelInstagram: 'POLISH_LABEL_INSTAGRAM',
  labelFacebook: 'POLISH_LABEL_FACEBOOK',
  labelYoutube: 'POLISH_LABEL_YOUTUBE',
  labelOtherSocial: 'POLISH_LABEL_OTHER_SOCIAL',
  qrUnavailableTitle: 'POLISH_QR_UNAVAILABLE_TITLE',
  qrUnavailableDesc: 'POLISH_QR_UNAVAILABLE_DESC',
  qrCompleteProfileCta: 'POLISH_QR_COMPLETE_CTA',
  qrBadgeText: 'POLISH_QR_BADGE',
  qrDescription: 'POLISH_QR_DESC',
  postJobGateTitle: 'POLISH_POST_JOB_GATE_TITLE',
  postJobGateDesc: 'POLISH_POST_JOB_GATE_DESC',
  validationErrorsHeading: 'POLISH_VALIDATION_ERRORS',
  publishingJob: 'POLISH_PUBLISHING_JOB',
  filterStatusAll: 'POLISH_JOB_FILTER_ALL',
  filterStatusActive: 'POLISH_JOB_FILTER_ACTIVE',
  filterStatusExpired: 'POLISH_JOB_FILTER_EXPIRED',
  filterStatusClosed: 'POLISH_JOB_FILTER_CLOSED',
  markUnderReview: 'POLISH_MARK_UNDER_REVIEW',
  markSelected: 'POLISH_MARK_SELECTED',
  markHired: 'POLISH_MARK_HIRED',
  quickActions: 'POLISH_QUICK_ACTIONS',
  statShortlistedLabel: 'POLISH_STAT_SHORTLISTED',
  statShortlistedSub: 'POLISH_STAT_SHORTLISTED_SUB',
  ledgerDoubleEntryTitle: 'POLISH_LEDGER_TITLE',
  ledgerDoubleEntryDesc: 'POLISH_LEDGER_DESC',
  rechargeWalletCredits: 'POLISH_RECHARGE_WALLET',
  processing: 'POLISH_PROCESSING',
  creditsUnit: 'POLISH_CREDITS_UNIT',
  vacancyIdLabel: 'POLISH_VACANCY_ID',
  loadingWorkspace: 'POLISH_LOADING_WORKSPACE',
  loadErrorTitle: 'POLISH_LOAD_ERROR_TITLE',
  loadErrorDesc: 'POLISH_LOAD_ERROR_DESC',
  retryLoad: 'POLISH_RETRY_LOAD',
  sectionJobRole: 'POLISH_SECTION_JOB_ROLE',
  sectionJobRequirements: 'POLISH_SECTION_JOB_REQUIREMENTS',
  sectionJobLocation: 'POLISH_SECTION_JOB_LOCATION',
  sectionJobCompensation: 'POLISH_SECTION_JOB_COMPENSATION',
  sectionJobDescription: 'POLISH_SECTION_JOB_DESCRIPTION',
  ownershipProprietorship: 'POLISH_OWN_PROP',
  ownershipPrivateLimited: 'POLISH_OWN_PVT',
  ownershipLlp: 'POLISH_OWN_LLP',
  ownershipPublicLimited: 'POLISH_OWN_PUB',
  ownershipRegistered: 'POLISH_OWN_REG',
  ownershipUnregistered: 'POLISH_OWN_UNREG',
  msmeRegisteredLabel: 'POLISH_MSME_REG_LABEL',
  dpiitRegisteredLabel: 'POLISH_DPIIT_REG_LABEL',
  editFormSectionOrg: 'POLISH_EDIT_ORG',
  editFormSectionLeadership: 'POLISH_EDIT_LEADERSHIP',
  editFormSectionOfferings: 'POLISH_EDIT_OFFERINGS',
  editFormSectionLocation: 'POLISH_EDIT_LOCATION',
  editFormSectionGov: 'POLISH_EDIT_GOV',
  editFormSectionSocial: 'POLISH_EDIT_SOCIAL',
  labelFounderDirectorName: 'POLISH_FOUNDER_NAME',
  labelDirectorPhotoUrl: 'POLISH_DIRECTOR_PHOTO_URL',
  labelOptional: 'POLISH_OPTIONAL',
  labelKnowMyBusinessDesc: 'POLISH_KNOW_BUSINESS_DESC',
  labelProductsBrief: 'POLISH_PRODUCTS_BRIEF',
  labelServicesBrief: 'POLISH_SERVICES_BRIEF',
  labelInstagramUrl: 'POLISH_INSTAGRAM_URL',
  labelFacebookUrl: 'POLISH_FACEBOOK_URL',
  labelYoutubeUrl: 'POLISH_YOUTUBE_URL',
  labelOtherSocialUrl: 'POLISH_OTHER_SOCIAL_URL',
  sizeMicro: 'POLISH_SIZE_MICRO',
  sizeSmall: 'POLISH_SIZE_SMALL',
  sizeMedium: 'POLISH_SIZE_MEDIUM',
  placeholderSector: 'POLISH_PH_SECTOR',
  placeholderWebsite: 'POLISH_PH_WEBSITE',
  placeholderEmail: 'POLISH_PH_EMAIL',
  placeholderProducts: 'POLISH_PH_PRODUCTS',
  placeholderServices: 'POLISH_PH_SERVICES',
  placeholderJobTitle: 'POLISH_PH_JOB_TITLE',
  placeholderPlantLocation: 'POLISH_PH_PLANT',
  placeholderCity: 'POLISH_PH_CITY',
  placeholderSkills: 'POLISH_PH_SKILLS',
  placeholderJobDesc: 'POLISH_PH_JOB_DESC',
  skillsHint: 'POLISH_SKILLS_HINT',
  salaryOrderError: 'POLISH_SALARY_ORDER_ERROR',
  publicProfilePending: 'POLISH_PUBLIC_PROFILE_PENDING',
  totalApplicantsLabel: 'POLISH_TOTAL_APPLICANTS',
  activeLabel: 'POLISH_ACTIVE_LABEL',
  closedLabel: 'POLISH_CLOSED_LABEL',
  actionReviewApplicants: 'POLISH_ACTION_REVIEW_APPLICANTS',
  actionPostJob: 'POLISH_ACTION_POST_JOB',
  actionCompleteProfile: 'POLISH_ACTION_COMPLETE_PROFILE',
  educationLabel: 'POLISH_EDUCATION_LABEL',
  appliedDateLabel: 'POLISH_APPLIED_DATE_LABEL',
  socialLinkLabel: 'POLISH_SOCIAL_LINK_LABEL',
  catManufacturing: 'POLISH_CAT_MFG',
  catTechnology: 'POLISH_CAT_TECH',
  catSalesOperations: 'POLISH_CAT_SALES',
  catLogisticsSupply: 'POLISH_CAT_LOG',
  catCreativeServices: 'POLISH_CAT_CREATIVE',
  catHealthcareServices: 'POLISH_CAT_HEALTH',
  shiftRotational: 'POLISH_SHIFT_ROT',
  shiftDay: 'POLISH_SHIFT_DAY',
  shiftNight: 'POLISH_SHIFT_NIGHT',
  shiftGeneral: 'POLISH_SHIFT_GEN',
  qualIti: 'POLISH_QUAL_ITI',
  qualDiploma: 'POLISH_QUAL_DIP',
  qualGraduate: 'POLISH_QUAL_GRAD',
  qual1012: 'POLISH_QUAL_1012',
  qualAny: 'POLISH_QUAL_ANY',
  closeDialog: 'POLISH_CLOSE_DIALOG',
  cancelAction: 'POLISH_CANCEL_ACTION',
  backToJobs: 'POLISH_BACK_TO_JOBS',
  resetForm: 'POLISH_RESET_FORM',
  openPublicProfile: 'POLISH_OPEN_PUBLIC_PROFILE',
  profileStrengthIncomplete: 'POLISH_PROFILE_INCOMPLETE',
  profileEditHint: 'POLISH_PROFILE_EDIT_HINT',
  subtitleSeparator: '•',
  udyamFormatHint: 'POLISH_UDYAM_HINT',
};

const testMessages = {
  ...en,
  employerPolish: employerPolishTestCopy,
};

function renderWithIntl(node: React.ReactElement) {
  return renderToStaticMarkup(
    <NextIntlClientProvider locale="en" messages={testMessages} timeZone="UTC">
      {node}
    </NextIntlClientProvider>,
  );
}

const baseCompany: CompanyItem = {
  ...SAMPLE_COMPANIES[0]!,
  id: '2726f1df-29bb-42ee-8e68-bb9bc73ea890',
  slug: '0123456789ab',
  name: 'Bharat Precision Works',
  sector: 'Manufacturing',
  address: 'Plot 14, MIDC',
  city: 'Pune',
  district: 'Pune',
  state: 'Maharashtra',
  phone: '',
  email: '',
  website: '',
  isMsme: true,
  udyamNumber: 'UDYAM-MH-26-0019482',
  udyamVerified: false,
  verified: false,
  isDpiitStartup: false,
  dpiitNumber: '',
};

const baseJob: JobItem = {
  ...SAMPLE_JOBS[0]!,
  id: 'b6f68532-6a69-42b7-8495-9ff7266a2fbe',
  slug: '0123456789ef',
  title: 'CNC Operator',
  status: 'active',
  salaryMin: 18000,
  salaryMax: 25000,
  applicantCount: 2,
};

const baseApplicant: ApplicationData = {
  id: 'app-1',
  jobId: baseJob.id,
  jobTitle: baseJob.title,
  companyName: baseCompany.name,
  companyId: baseCompany.id,
  candidateId: 'cand-1',
  candidateName: 'Asha Verma',
  candidateEducation: '',
  candidateExperience: '',
  candidateSkills: [],
  appliedDate: '2026-12-01',
  status: 'applied',
};

function makeCompanyEditFormData(overrides: Partial<CompanyEditFormData> = {}): CompanyEditFormData {
  const noop = () => {};
  return {
    formOrgName: baseCompany.name,
    setFormOrgName: noop,
    formOwnership: 'Private Limited',
    setFormOwnership: noop,
    formPhone: '',
    setFormPhone: noop,
    formEmail: '',
    setFormEmail: noop,
    formWebsite: '',
    setFormWebsite: noop,
    formSector: 'Manufacturing',
    setFormSector: noop,
    formYearReg: '2019',
    setFormYearReg: noop,
    formCommenceYear: '2020',
    setFormCommenceYear: noop,
    formFounder: 'Rohan Kulkarni',
    setFormFounder: noop,
    formDesignation: 'Director',
    setFormDesignation: noop,
    formDirectorPhoto: '',
    setFormDirectorPhoto: noop,
    formKnowMyBusiness: '',
    setFormKnowMyBusiness: noop,
    formProductsBrief: '',
    setFormProductsBrief: noop,
    formServicesBrief: '',
    setFormServicesBrief: noop,
    formAddress: 'Plot 14, MIDC',
    setFormAddress: noop,
    formCity: 'Pune',
    setFormCity: noop,
    formDistrict: 'Pune',
    setFormDistrict: noop,
    formState: 'Maharashtra',
    setFormState: noop,
    formStateCode: 27,
    setFormStateCode: noop,
    formDistrictId: null,
    setFormDistrictId: noop,
    formPincode: '411018',
    setFormPincode: noop,
    formCompanySize: 'Small',
    setFormCompanySize: noop,
    formIsMsme: true,
    setFormIsMsme: noop,
    formUdyamNumber: 'UDYAM-MH-26-0019482',
    setFormUdyamNumber: noop,
    formIsDpiit: false,
    setFormIsDpiit: noop,
    formDpiitNumber: '',
    setFormDpiitNumber: noop,
    formInstagram: '',
    setFormInstagram: noop,
    formFacebook: '',
    setFormFacebook: noop,
    formYoutube: '',
    setFormYoutube: noop,
    formOtherSocial: '',
    setFormOtherSocial: noop,
    ...overrides,
  };
}

function makeJobPostFormData(overrides: Partial<JobPostFormData> = {}): JobPostFormData {
  const noop = () => {};
  return {
    title: '',
    setTitle: noop,
    category: 'manufacturing',
    setCategory: noop,
    employmentType: 'Full-time',
    setEmploymentType: noop,
    experienceLevel: 'Fresher',
    setExperienceLevel: noop,
    workShift: 'Day Shift',
    setWorkShift: noop,
    qualification: 'ITI / Trade Certificate',
    setQualification: noop,
    plantLocation: '',
    setPlantLocation: noop,
    jobCity: 'Pune',
    setJobCity: noop,
    jobDistrict: 'Pune',
    setJobDistrict: noop,
    jobState: 'Maharashtra',
    setJobState: noop,
    jobStateCode: 27,
    setJobStateCode: noop,
    jobDistrictId: null,
    setJobDistrictId: noop,
    salaryMin: 0,
    setSalaryMin: noop,
    salaryMax: 0,
    setSalaryMax: noop,
    openings: 1,
    setOpenings: noop,
    skillsInput: '',
    setSkillsInput: noop,
    description: '',
    setDescription: noop,
    ...overrides,
  };
}

function extractLabelTargetsAndIds(html: string) {
  const labelForValues = Array.from(html.matchAll(/<label[^>]*\sfor="([^"]+)"/g)).map((m) => m[1]!);
  const ids = new Set(Array.from(html.matchAll(/\sid="([^"]+)"/g)).map((m) => m[1]!));
  return { labelForValues, ids };
}

describe('Employer workspace polish & functional fixes', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('EmployerHeader omits broken UUID/empty company link when slug missing, adds rel=noopener noreferrer, and uses employerPolish for unverified badge', () => {
    const htmlWithSlug = renderWithIntl(
      <EmployerHeader
        company={baseCompany}
        isOnboardingComplete
        onOpenProfileEdit={vi.fn()}
        onOpenPostJob={vi.fn()}
        onOpenQrPoster={vi.fn()}
      />,
    );

    expect(htmlWithSlug).toContain(`href="/company/${baseCompany.slug}"`);
    expect(htmlWithSlug).toContain('rel="noopener noreferrer"');
    expect(htmlWithSlug).toContain('POLISH_UNVERIFIED_BADGE');
    expect(htmlWithSlug).not.toContain('>Unverified<');

    const htmlNoSlug = renderWithIntl(
      <EmployerHeader
        company={{ ...baseCompany, slug: undefined, city: '', state: '', udyamNumber: '' }}
        isOnboardingComplete={false}
        onOpenProfileEdit={vi.fn()}
        onOpenPostJob={vi.fn()}
        onOpenQrPoster={vi.fn()}
      />,
    );

    expect(htmlNoSlug).not.toContain('/company/');
    expect(htmlNoSlug).not.toContain(baseCompany.id);
    expect(htmlNoSlug).not.toContain(', </span>');
  });

  it('EmployerOverviewTab reflects real job status, active count, unverified Udyam status, and empty state', () => {
    const closedJob: JobItem = { ...baseJob, id: 'job-closed', title: 'Old Welder Role', status: 'closed' };
    const html = renderWithIntl(
      <EmployerOverviewTab
        company={baseCompany}
        companyJobs={[baseJob, closedJob]}
        applicants={[
          baseApplicant,
          { ...baseApplicant, id: 'app-2', status: 'rejected' },
          { ...baseApplicant, id: 'app-3', status: 'shortlisted' },
        ]}
        onManageJobs={vi.fn()}
        onPostJob={vi.fn()}
        onOpenApplicants={vi.fn()}
        onOpenProfile={vi.fn()}
      />,
    );

    expect(html).toContain('POLISH_PENDING_VERIFICATION');
    expect(html).not.toContain(en.EmployerWorkspace.verifiedActive);
    expect(html).not.toContain('Hard Invariant');
    expect(html).toContain('Closed');

    const emptyHtml = renderWithIntl(
      <EmployerOverviewTab
        company={{ ...baseCompany, isMsme: false, udyamNumber: '', udyamVerified: false }}
        companyJobs={[]}
        applicants={[]}
        onManageJobs={vi.fn()}
        onPostJob={vi.fn()}
        onOpenApplicants={vi.fn()}
        onOpenProfile={vi.fn()}
      />,
    );

    expect(emptyHtml).toContain('POLISH_EMPTY_JOBS_TITLE');
    expect(emptyHtml).toContain('POLISH_NOT_REGISTERED');
  });

  it('CompanyProfileCard never shows fake fallback phone, fake verification check, or unsafe social links', () => {
    const html = renderWithIntl(
      <CompanyProfileCard
        company={{
          ...baseCompany,
          phone: '',
          socialMedia: {
            instagram: 'https://instagram.com/bharatprecision',
            facebook: 'javascript:alert(1)',
            youtube: '',
            other: 'https://linkedin.com/company/bharatprecision',
          },
        }}
        onEdit={vi.fn()}
      />,
    );

    expect(html).not.toContain('9876543210');
    expect(html).not.toContain('1. Organization &amp; Leadership Identity');
    expect(html).toContain('POLISH_SECTION_ORG_IDENTITY');
    expect(html).toContain('POLISH_PENDING_VERIFICATION');
    expect(html).toContain('href="https://instagram.com/bharatprecision"');
    expect(html).toContain('href="https://linkedin.com/company/bharatprecision"');
    expect(html).not.toContain('href="javascript:');
    expect(html).toContain('rel="noopener noreferrer"');
  });

  it('CompanyProfileForm uses only schema-valid ownership options, binds labels via htmlFor/id, and uses type=url for web links', () => {
    const html = renderWithIntl(
      <CompanyProfileForm
        formData={makeCompanyEditFormData()}
        onSubmit={async () => {}}
        onCancel={vi.fn()}
      />,
    );

    expect(html).not.toContain('value="Partnership"');
    expect(html).toContain('value="Public Limited"');
    expect(html).toContain('value="Registered"');
    expect(html).toContain('value="Unregistered"');
    expect(html).not.toContain('min-h-11 min-h-11');
    expect(html).toMatch(/id="employer-company-website"[^>]*type="url"|type="url"[^>]*id="employer-company-website"/);

    const { labelForValues, ids } = extractLabelTargetsAndIds(html);
    expect(labelForValues.length).toBeGreaterThanOrEqual(18);
    for (const target of labelForValues) {
      expect(ids.has(target)).toBe(true);
    }
  });

  it('ApplicantTable uses schema-valid status filter values, shows job filter chip, and renders clear-filters empty state', () => {
    const html = renderWithIntl(
      <ApplicantTable
        applicants={[]}
        totalApplicantCount={3}
        applicantSearch="nonexistent"
        setApplicantSearch={vi.fn()}
        statusFilter="all"
        setStatusFilter={vi.fn()}
        jobFilter={baseJob.id}
        jobFilterTitle={baseJob.title}
        availableJobs={[baseJob]}
        setJobFilter={vi.fn()}
        onClearFilters={vi.fn()}
        onViewApplicant={vi.fn()}
        onUpdateStatus={vi.fn()}
      />,
    );

    expect(html).not.toContain('value="offered"');
    expect(html).not.toContain('Filter applicants by status');
    for (const status of applicationStatusValues) {
      expect(html).toContain(`value="${status}"`);
    }
    expect(html).toContain('POLISH_CLEAR_FILTERS');
    expect(html).toContain('POLISH_FILTERING_BY_JOB');
    expect(html).toContain('POLISH_EMPTY_APPLICANTS_FILTERED');
  });

  it('ApplicantDetailModal avoids fabricated education/skills copy, hides invite on rejected applicants, and masks PII', () => {
    const html = renderWithIntl(
      <ApplicantDetailModal
        applicant={{ ...baseApplicant, status: 'rejected' }}
        onClose={vi.fn()}
        onUpdateStatus={vi.fn()}
        onSendInterviewInvite={vi.fn()}
      />,
    );

    expect(html).not.toContain('Trade Certificate');
    expect(html).not.toContain('Standard vocational curriculum verified');
    expect(html).toContain('POLISH_NOT_PROVIDED');
    expect(html).toContain('POLISH_NO_SKILLS_LISTED');
    expect(html).toContain('+91 ••••• •••••');
    expect(html).not.toContain(en.EmployerWorkspace.sendInterviewInvite);
    expect(html).toContain('overflow-y-auto');
  });

  it('EmployerJobList shows empty state, localizes public-posting action, and avoids showing ₹0 - ₹0/mo', () => {
    const emptyHtml = renderWithIntl(
      <EmployerJobList
        jobs={[]}
        onPostNewJob={vi.fn()}
        onReviewApplicants={vi.fn()}
        onJobChange={vi.fn()}
      />,
    );
    expect(emptyHtml).toContain('POLISH_EMPTY_JOBS_TITLE');

    const listHtml = renderWithIntl(
      <EmployerJobList
        jobs={[{ ...baseJob, salaryMin: 0, salaryMax: 0 }]}
        onPostNewJob={vi.fn()}
        onReviewApplicants={vi.fn()}
        onJobChange={vi.fn()}
      />,
    );
    expect(listHtml).toContain('POLISH_SALARY_NOT_SPECIFIED');
    expect(listHtml).not.toContain('₹0 - ₹0');
    expect(listHtml).not.toContain('title="View public posting"');
    expect(listHtml).toContain('POLISH_VIEW_PUBLIC_POSTING');
  });

  it('JobPostForm shows onboarding warning banner, binds labels via htmlFor/id, and disables submit while submitting', () => {
    const html = renderWithIntl(
      <JobPostForm
        formData={makeJobPostFormData()}
        formErrors={['Title is too short']}
        successNotice=""
        isOnboardingComplete={false}
        isSubmitting
        onOpenProfileEdit={vi.fn()}
        onSubmit={vi.fn()}
      />,
    );

    expect(html).toContain('POLISH_POST_JOB_GATE_TITLE');
    expect(html).toContain('role="alert"');
    expect(html).toContain('POLISH_PUBLISHING_JOB');
    expect(html).toMatch(/type="submit"[^>]*disabled|disabled[^>]*type="submit"/);

    const { labelForValues, ids } = extractLabelTargetsAndIds(html);
    expect(labelForValues.length).toBeGreaterThanOrEqual(12);
    for (const target of labelForValues) {
      expect(ids.has(target)).toBe(true);
    }
  });

  it('PromoteJobModal uses employerPolish keys and avoids hardcoded copy', () => {
    const html = renderWithIntl(
      <PromoteJobModal
        jobId={baseJob.id}
        jobTitle={baseJob.title}
        isPromoted={false}
      />,
    );
    expect(html).toContain(en.EmployerWorkspace.btnPromoteJob);
  });

  it('WalkInQrCard guards against missing slug and localizes badge/description', () => {
    const missingSlugHtml = renderWithIntl(
      <WalkInQrCard company={{ ...baseCompany, slug: undefined }} onOpenProfileEdit={vi.fn()} />,
    );
    expect(missingSlugHtml).not.toContain('data-testid="qr-card"');
    expect(missingSlugHtml).not.toContain(baseCompany.id);
    expect(missingSlugHtml).toContain('POLISH_QR_UNAVAILABLE_TITLE');

    const withSlugHtml = renderWithIntl(<WalkInQrCard company={baseCompany} />);
    expect(withSlugHtml).toContain(`data-path="/company/${baseCompany.slug}"`);
    expect(withSlugHtml).toContain('POLISH_QR_BADGE');
    expect(withSlugHtml).toContain('POLISH_QR_DESC');
  });

  it('loadEmployerWorkspaceData hydrates full profile fields, counts real applicants, and avoids fake education/requirements', async () => {
    let loadedCompany: CompanyItem = { ...baseCompany, phone: '', email: '', udyamVerified: false, verified: false };
    let loadedJobs: JobItem[] = [];
    let loadedApplicants: readonly ApplicationData[] = [];
    let finish!: () => void;
    const done = new Promise<void>((resolve) => { finish = resolve; });

    vi.stubGlobal('fetch', vi.fn().mockImplementation(async (url: string) => {
      if (url === '/api/bff/profiles/business/me') {
        return Response.json({
          companyName: 'Verified Works',
          slug: '0123456789zz',
          sector: 'Manufacturing',
          city: 'Indore',
          district: 'Indore',
          state: 'Madhya Pradesh',
          phone: '9988776655',
          email: 'hr@verifiedworks.in',
          website: 'https://verifiedworks.in',
          founderOrDirector: 'Meera Joshi',
          designation: 'Founder',
          isMsme: true,
          udyamNumber: 'UDYAM-MP-01-0001111',
          udyamVerified: true,
        });
      }
      if (url === '/api/bff/jobs/employer/me') {
        return Response.json([
          { id: 'job-1', slug: 'jobslug00001', title: 'Fitter', category: 'manufacturing', isActive: true },
        ]);
      }
      if (url === '/api/bff/jobs/job-1/applications') {
        return Response.json([
          { id: 'app-a', jobId: 'job-1', applicantId: 's-1', status: 'applied', applicantProfile: { seekerId: 'sk-1', fullName: 'Kiran' } },
          { id: 'app-b', jobId: 'job-1', applicantId: 's-2', status: 'shortlisted', applicantProfile: { seekerId: 'sk-2', fullName: 'Dev' } },
        ]);
      }
      return Response.json([]);
    }));

    loadEmployerWorkspaceData({
      apiUrl: 'http://localhost:3001',
      authHeader: '',
      userId: 'emp-1',
      company: loadedCompany,
      setCompany: (next) => { loadedCompany = typeof next === 'function' ? next(loadedCompany) : next; },
      syncFromBusinessProfile: vi.fn(),
      setCompanyJobs: (next) => {
        loadedJobs = typeof next === 'function' ? next(loadedJobs) : next;
      },
      setApplicants: (next) => {
        loadedApplicants = typeof next === 'function' ? next(loadedApplicants) : next;
        finish();
      },
    });

    await done;

    expect(loadedCompany.phone).toBe('9988776655');
    expect(loadedCompany.email).toBe('hr@verifiedworks.in');
    expect(loadedCompany.website).toBe('https://verifiedworks.in');
    expect(loadedCompany.founderOrDirector).toBe('Meera Joshi');
    expect(loadedCompany.udyamVerified).toBe(true);
    expect(loadedJobs[0]?.applicantCount).toBe(2);
    expect(loadedJobs[0]?.requirements).toEqual([]);
    expect(loadedApplicants[0]?.candidateEducation).toBe('');
    expect(loadedApplicants[0]?.candidateExperience).toBe('');
  });

  it('messages/en.json and messages/hi.json provide matching non-empty keys for employerPolish', () => {
    const enMessages = JSON.parse(
      readFileSync(path.resolve(__dirname, '../messages/en.json'), 'utf8'),
    ) as { employerPolish?: Record<string, string> };
    const hiMessages = JSON.parse(
      readFileSync(path.resolve(__dirname, '../messages/hi.json'), 'utf8'),
    ) as { employerPolish?: Record<string, string> };
    const enKeys = Object.keys(enMessages.employerPolish ?? {}).sort();
    const hiKeys = Object.keys(hiMessages.employerPolish ?? {}).sort();
    expect(enKeys.length).toBeGreaterThan(20);
    expect(enKeys).toEqual(hiKeys);
    for (const k of enKeys) {
      expect(enMessages.employerPolish![k]!.trim().length).toBeGreaterThan(0);
      expect(hiMessages.employerPolish![k]!.trim().length).toBeGreaterThan(0);
    }
  });
});
