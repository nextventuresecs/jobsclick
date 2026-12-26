import React from 'react';
import fs from 'node:fs';
import path from 'node:path';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type {
  InstitutionProfileData,
  StudentRecordData,
} from '../src/data/sampleWorkspaces';

vi.mock('next-intl', () => ({
  useTranslations: (ns?: string) => {
    const fn = (key: string, values?: Record<string, unknown>) => {
      const base = ns ? `${ns}.${key}` : key;
      if (!values) return base;
      return `${base}:${JSON.stringify(values)}`;
    };
    return fn;
  },
  useLocale: () => 'en',
}));

vi.mock('../src/context/AppContext', () => ({
  useApp: () => ({
    user: { id: 'inst-user-1', role: 'institution', status: 'active' },
    accessToken: null,
    isAuthenticated: true,
    isLoadingSession: false,
    addToast: vi.fn(),
  }),
}));

vi.mock('next/link', () => ({
  default: ({
    href,
    children,
    ...props
  }: React.AnchorHTMLAttributes<HTMLAnchorElement> & { href: string }) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}));

import { InstitutionHeader } from '../src/components/workspaces/institution/InstitutionHeader';
import { InstitutionOverviewTab } from '../src/components/workspaces/institution/InstitutionOverviewTab';
import { InviteWaveScheduler } from '../src/components/workspaces/institution/InviteWaveScheduler';
import { StudentDirectoryTable } from '../src/components/workspaces/institution/StudentDirectoryTable';
import { QuickAddStudentForm } from '../src/components/workspaces/institution/QuickAddStudentForm';
import { InstitutionProfileCard } from '../src/components/workspaces/institution/InstitutionProfileCard';
import { InstitutionProfileForm } from '../src/components/workspaces/institution/InstitutionProfileForm';
import { BulkUploadModal } from '../src/components/workspaces/institution/BulkUploadModal';
import { InstitutionCmsEditor } from '../src/components/workspaces/institution/InstitutionCmsEditor';
import { PlacementDashboard } from '../src/components/workspaces/institution/PlacementDashboard';
import { PublicInstitutionTabs } from '../src/components/workspaces/institution/PublicInstitutionTabs';
import { SponsorshipCard } from '../src/components/workspaces/institution/SponsorshipCard';

const sampleInstitution: InstitutionProfileData = {
  id: '2726f1df-29bb-42ee-8e68-bb9bc73ea890',
  slug: '3k8p4w2m7x1v',
  institutionName: 'Model Technical Institute',
  institutionType: 'iti',
  affiliation: 'NCVT / DGT',
  affiliationCode: 'ITI-MP-9001',
  establishmentYear: 1995,
  principalName: 'Dr. Asha Verma',
  contactPerson: 'Er. Vikram Patel',
  contactDesignation: 'Training & Placement Officer',
  contactEmail: 'tpo@modeliti.edu.in',
  contactPhone: '+91 98765 43210',
  website: 'https://modeliti.edu.in',
  address: 'Industrial Area Sector 2',
  city: 'Bhopal',
  district: 'Bhopal',
  state: 'Madhya Pradesh',
  pincode: '462023',
  tradesOffered: ['Electrician', 'Fitter'],
  annualCapacity: 240,
  placementBrochureUrl: 'https://modeliti.edu.in/brochure.pdf',
  about: 'Vocational training institute focused on placement outcomes.',
  isVerified: true,
  isOnboardingComplete: true,
};

const sampleStudent: StudentRecordData = {
  id: 'stu-1',
  institutionId: sampleInstitution.id,
  studentName: 'Kiran Deshmukh',
  rollNumber: '0801EL221001',
  phone: '+91 98765 11111',
  email: 'kiran.d@modeliti.edu.in',
  stream: 'Electrical',
  trade: 'Electrician',
  passingYear: '2026',
  grade: 'Distinction',
  skills: ['Wiring', 'PLC'],
  profileCompleted: true,
  placementStatus: 'Available',
  state: 'active',
};

function makeProfileFormData() {
  const noop = () => {};
  return {
    formInstName: sampleInstitution.institutionName,
    setFormInstName: noop,
    formInstType: sampleInstitution.institutionType,
    setFormInstType: noop,
    formAffiliation: sampleInstitution.affiliation,
    setFormAffiliation: noop,
    formAffiliationCode: sampleInstitution.affiliationCode,
    setFormAffiliationCode: noop,
    formEstablishmentYear: sampleInstitution.establishmentYear,
    setFormEstablishmentYear: noop,
    formPrincipalName: sampleInstitution.principalName,
    setFormPrincipalName: noop,
    formContactPerson: sampleInstitution.contactPerson,
    setFormContactPerson: noop,
    formContactDesignation: sampleInstitution.contactDesignation,
    setFormContactDesignation: noop,
    formContactEmail: sampleInstitution.contactEmail,
    setFormContactEmail: noop,
    formContactPhone: sampleInstitution.contactPhone,
    setFormContactPhone: noop,
    formWebsite: sampleInstitution.website,
    setFormWebsite: noop,
    formAddress: sampleInstitution.address,
    setFormAddress: noop,
    formCity: sampleInstitution.city,
    setFormCity: noop,
    formDistrict: sampleInstitution.district,
    setFormDistrict: noop,
    formState: sampleInstitution.state,
    setFormState: noop,
    formStateCode: null,
    setFormStateCode: noop,
    formDistrictId: null,
    setFormDistrictId: noop,
    formPincode: sampleInstitution.pincode,
    setFormPincode: noop,
    formTradesInput: 'Electrician, Fitter',
    setFormTradesInput: noop,
    formAnnualCapacity: sampleInstitution.annualCapacity,
    setFormAnnualCapacity: noop,
    formBrochureUrl: sampleInstitution.placementBrochureUrl || '',
    setFormBrochureUrl: noop,
    formAbout: sampleInstitution.about,
    setFormAbout: noop,
  };
}

function findUnboundControls(html: string): string[] {
  const labelForIds = new Set(
    Array.from(html.matchAll(/<label[^>]*\bfor="([^"]+)"/g)).map((m) => m[1]),
  );
  const unbound: string[] = [];
  const controlMatches = html.matchAll(/<(input|select|textarea)\b([^>]*)>/g);
  for (const match of controlMatches) {
    const tag = match[1];
    const attrs = match[2] || '';
    if (tag === 'input' && /\btype="checkbox"|\btype="radio"/.test(attrs)) continue;
    const hasAriaLabel = /\baria-label="[^"]+"|\baria-labelledby="[^"]+"/.test(attrs);
    const idMatch = attrs.match(/\bid="([^"]+)"/);
    const hasBoundLabel = Boolean(idMatch && labelForIds.has(idMatch[1]));
    if (!hasAriaLabel && !hasBoundLabel) {
      unbound.push(`<${tag} ${attrs.slice(0, 80)}>`);
    }
  }
  return unbound;
}

const repoRoot = path.resolve(__dirname, '../../..');
const institutionDir = path.resolve(
  __dirname,
  '../src/components/workspaces/institution',
);

describe('Institution workspace polish, functional fixes & accessibility', () => {
  it('hardens InstitutionHeader external link with rel="noopener noreferrer" and single h1', () => {
    const html = renderToStaticMarkup(
      <InstitutionHeader
        institution={sampleInstitution}
        isOnboardingComplete={true}
        onOpenProfileEdit={() => {}}
        onOpenBulkImport={() => {}}
        onOpenQrCode={() => {}}
      />,
    );

    expect(html).toContain('href="/institution/3k8p4w2m7x1v"');
    expect(html).toContain('rel="noopener noreferrer"');
    expect(html.match(/<h1\b/g)?.length ?? 0).toBe(1);
    expect(html).not.toContain('2726f1df-29bb-42ee-8e68-bb9bc73ea890');
  });

  it('removes fabricated invite wave rows from InviteWaveScheduler and provides honest bulk-import CTA', () => {
    const html = renderToStaticMarkup(<InviteWaveScheduler />);

    expect(html).not.toContain('Wave #1');
    expect(html).not.toContain('₹21.60');
    expect(html).not.toContain('94% Joined');
    expect(html).not.toContain('113 Claimed');
    expect(html).toContain('institutionPolish.');
  });

  it('uses responsive 2x2 KPI grid, honest empty state, and i18n keys in InstitutionOverviewTab', () => {
    const html = renderToStaticMarkup(
      <InstitutionOverviewTab
        institution={sampleInstitution}
        students={[]}
        onViewProfile={() => {}}
        onViewStudents={() => {}}
      />,
    );

    expect(html).toContain('grid-cols-2');
    expect(html).toContain('lg:grid-cols-4');
    expect(html).not.toContain('Campus Identity &amp; TPO');
    expect(html).not.toContain('Recent Student Enrolments');
    expect(html).toContain('institutionPolish.emptyStudentsTitle');
  });

  it('gives StudentDirectoryTable accessible search, share button label, and 44px touch target', () => {
    const html = renderToStaticMarkup(
      <StudentDirectoryTable
        students={[sampleStudent]}
        totalStudentsCount={1}
        studentSearch=""
        setStudentSearch={() => {}}
        streamFilter="all"
        setStreamFilter={() => {}}
        statusFilter="all"
        setStatusFilter={() => {}}
        isAddingStudent={false}
        onToggleAddStudent={() => {}}
        onOpenBulkImport={() => {}}
        onShareCandidate={() => {}}
      />,
    );

    expect(findUnboundControls(html)).toEqual([]);
    expect(html).toMatch(/aria-label="institutionPolish\.shareCandidateAria/);
    expect(html).toContain('min-h-11 min-w-11');
  });

  it('binds every QuickAddStudentForm control to an explicit label', () => {
    const noop = () => {};
    const html = renderToStaticMarkup(
      <QuickAddStudentForm
        formData={{
          quickStudentName: '',
          setQuickStudentName: noop,
          quickRollNumber: '',
          setQuickRollNumber: noop,
          quickPhone: '',
          setQuickPhone: noop,
          quickStream: '',
          setQuickStream: noop,
          quickPassingYear: '2026',
          setQuickPassingYear: noop,
        }}
        onSubmit={async () => {}}
        onCancel={() => {}}
      />,
    );

    expect(findUnboundControls(html)).toEqual([]);
    expect(html).toContain('min-h-11');
  });

  it('binds every InstitutionProfileForm control to a label and hardens InstitutionProfileCard links', () => {
    const formHtml = renderToStaticMarkup(
      <InstitutionProfileForm
        formData={makeProfileFormData()}
        onSubmit={async () => {}}
        onCancel={() => {}}
      />,
    );
    expect(findUnboundControls(formHtml)).toEqual([]);

    const cardHtml = renderToStaticMarkup(
      <InstitutionProfileCard institution={sampleInstitution} onEdit={() => {}} />,
    );
    expect(cardHtml).toContain('rel="noopener noreferrer"');
    expect(cardHtml).not.toContain('rel="noreferrer"');
    expect(cardHtml).not.toContain('1. Institutional Identity &amp; Affiliation');
  });

  it('keeps BulkUploadModal file input keyboard accessible, stepper aria-current, and failed-state recovery', () => {
    const noop = () => {};
    const step1Html = renderToStaticMarkup(
      <BulkUploadModal
        uploadState={{
          importStep: 1,
          setImportStep: noop,
          rawCsvText: '',
          setRawCsvText: noop,
          parsedRows: [],
          setParsedRows: noop,
          selectedFile: null,
          setSelectedFile: noop,
          isUploading: false,
          isSchedulingWave: false,
          invitePreview: null,
          uploadStatusText: '',
          activeBatchId: null,
          batchStatus: 'idle',
          batchMetrics: { totalRows: 0, validRows: 0, errorRows: 0 },
        }}
        onDownloadTemplate={noop}
        onDirectFileUpload={noop}
        onParseCsv={noop}
        onExecuteImport={noop}
        onScheduleWave={noop}
        onViewStudents={noop}
      />,
    );

    expect(step1Html).toContain('aria-current="step"');
    expect(step1Html).not.toMatch(/id="csv-file-picker"[^>]*class="hidden"/);
    expect(step1Html).toContain('sr-only');
    expect(findUnboundControls(step1Html)).toEqual([]);

    const step3FailedHtml = renderToStaticMarkup(
      <BulkUploadModal
        uploadState={{
          importStep: 3,
          setImportStep: noop,
          rawCsvText: '',
          setRawCsvText: noop,
          parsedRows: [],
          setParsedRows: noop,
          selectedFile: null,
          setSelectedFile: noop,
          isUploading: false,
          isSchedulingWave: false,
          invitePreview: null,
          uploadStatusText: '',
          activeBatchId: 'batch-1',
          batchStatus: 'failed',
          batchMetrics: { totalRows: 5, validRows: 0, errorRows: 5 },
        }}
        onDownloadTemplate={noop}
        onDirectFileUpload={noop}
        onParseCsv={noop}
        onExecuteImport={noop}
        onScheduleWave={noop}
        onViewStudents={noop}
      />,
    );

    expect(step3FailedHtml).toContain('institutionPolish.backToUpload');
  });

  it('removes fake default CMS records from InstitutionCmsEditor and uses tablist semantics', () => {
    const html = renderToStaticMarkup(
      <InstitutionCmsEditor />,
    );

    expect(html).not.toContain('Electrician (NCVT / DGT Approved)');
    expect(html).not.toContain('electrical@campus.edu.in');
    expect(html).not.toContain('Er. Rajesh Kumar');
    expect(html).toContain('role="tablist"');
    expect(html).toContain('role="tab"');
    expect(html).toContain('aria-selected="true"');

    const cmsSrc = fs.readFileSync(
      path.join(institutionDir, 'InstitutionCmsEditor.tsx'),
      'utf-8',
    );
    const inquiries = renderToStaticMarkup(<InstitutionCmsEditor initialSection="inquiries" />);
    expect(inquiries).not.toContain('role="tablist"');
    expect(inquiries).not.toContain('btnSaveCms');
    expect(html).not.toContain('tabInquiries');
    expect(cmsSrc).not.toContain("`https://wa.me/91${cleanPhone}");
  });

  it('avoids duplicate h1 in PlacementDashboard, masks PII in brochure, and adds aria-pressed & modal roles', () => {
    const html = renderToStaticMarkup(
      <PlacementDashboard
        institution={sampleInstitution}
        students={[sampleStudent]}
        tieUps={[]}
        applications={[]}
      />,
    );

    expect(html).not.toContain('<h1');
    expect(html).toContain('aria-pressed=');
    expect(findUnboundControls(html)).toEqual([]);

    const placementSrc = fs.readFileSync(
      path.join(institutionDir, 'PlacementDashboard.tsx'),
      'utf-8',
    );
    expect(placementSrc).toContain("maskContactNumber(st.phone, 'employer')");
    expect(placementSrc).toContain("maskEmailAddress(st.email, 'employer')");
    expect(placementSrc).toContain('role="dialog"');
    expect(placementSrc).toContain('aria-modal="true"');
    expect(placementSrc).toContain("tp('emptyTieUpsTitle')");
  });

  it('binds PublicInstitutionTabs inquiry labels and removes hardcoded course/city defaults', () => {
    const html = renderToStaticMarkup(
      <PublicInstitutionTabs
        institution={sampleInstitution}
        cmsData={{
          courses: [],
          subjects: [],
          feeStructure: [],
          departments: [],
          faculty: [],
          welcomeText: '',
        }}
      />,
    );

    expect(html).toContain('role="tablist"');
    expect(html).toContain('institutionPolish.emptyCourses');

    const publicSrc = fs.readFileSync(
      path.join(institutionDir, 'PublicInstitutionTabs.tsx'),
      'utf-8',
    );
    expect(publicSrc).not.toContain("|| 'Electrician (NCVT / DGT Approved)'");
    expect(publicSrc).not.toContain("|| 'Indore'");
    expect(publicSrc).not.toContain("|| 'Madhya Pradesh'");
    expect(publicSrc).toContain('htmlFor="public-inquiry-name"');
    expect(publicSrc).toContain('htmlFor="public-inquiry-phone"');
  });

  it('binds SponsorshipCard billing inputs to labels and marks preset buttons with aria-pressed', () => {
    const html = renderToStaticMarkup(
      <SponsorshipCard
        institutionId={sampleInstitution.id}
        institutionName={sampleInstitution.institutionName}
        enrolledStudentsCount={250}
      />,
    );

    expect(findUnboundControls(html)).toEqual([]);
    expect(html).toContain('aria-pressed=');
    expect(html).toContain('min-h-11');
  });

  it('fixes useInstitutionWorkspace sync/deps, useBulkUploadState polling cleanup, and InstitutionWorkspace key/clipboard', () => {
    const workspaceSrc = fs.readFileSync(
      path.resolve(__dirname, '../src/components/workspaces/InstitutionWorkspace.tsx'),
      'utf-8',
    );
    expect(workspaceSrc).toContain('key="cms"');
    expect(workspaceSrc).toContain('key="inquiries"');
    expect(workspaceSrc).toContain('navigator.clipboard');

    const hookSrc = fs.readFileSync(
      path.join(institutionDir, 'useInstitutionWorkspace.ts'),
      'utf-8',
    );
    expect(hookSrc).toContain('slug: data.slug || prev.slug');
    expect(hookSrc).toContain('form.setFormInstName');
    expect(hookSrc).not.toContain('INITIAL_INSTITUTION_PROFILE');
    expect(hookSrc).toContain('form.setFormContactEmail');
    expect(hookSrc).not.toContain('[user?.id, institution.id]');

    const bulkSrc = fs.readFileSync(
      path.join(institutionDir, 'useBulkUploadState.ts'),
      'utf-8',
    );
    expect(bulkSrc).toContain('clearInterval(');
    expect(bulkSrc).toContain('useRef');
    expect(bulkSrc).toContain('useEffect');
  });

  it('provides en/hi parity for institutionPolish in messages/en.json and messages/hi.json', () => {
    const enPath = path.join(repoRoot, 'apps/web/messages/en.json');
    const hiPath = path.join(repoRoot, 'apps/web/messages/hi.json');
    expect(fs.existsSync(enPath)).toBe(true);
    expect(fs.existsSync(hiPath)).toBe(true);

    const enMessages = JSON.parse(fs.readFileSync(enPath, 'utf-8')) as {
      institutionPolish?: Record<string, string>;
    };
    const hiMessages = JSON.parse(fs.readFileSync(hiPath, 'utf-8')) as {
      institutionPolish?: Record<string, string>;
    };
    const enNs = enMessages.institutionPolish;
    const hiNs = hiMessages.institutionPolish;
    expect(enNs).toBeDefined();
    expect(hiNs).toBeDefined();

    const enKeys = Object.keys(enNs!).sort();
    const hiKeys = Object.keys(hiNs!).sort();
    expect(enKeys).toEqual(hiKeys);
    expect(enKeys.length).toBeGreaterThan(20);

    for (const key of enKeys) {
      expect(enNs![key]?.trim().length).toBeGreaterThan(0);
      expect(hiNs![key]?.trim().length).toBeGreaterThan(0);
      expect(hiNs![key], `hi.${key} must be translated`).not.toBe(enNs![key]);
    }
  });
});
