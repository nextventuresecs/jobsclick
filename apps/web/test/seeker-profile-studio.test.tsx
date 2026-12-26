import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import enMessages from '../messages/en.json';
import hiMessages from '../messages/hi.json';
import type { SeekerFormData } from '../src/components/workspaces/seeker/seekerFormTypes';
import type { SeekerProfileData } from '../src/data/sampleWorkspaces';

vi.mock('react', async () => {
  const actual = await vi.importActual<typeof import('react')>('react');
  return {
    ...actual,
    useState: (initial: unknown) => [
      typeof initial === 'function' ? (initial as () => unknown)() : initial,
      vi.fn(),
    ],
    useMemo: (factory: () => unknown) => factory(),
  };
});

vi.mock('next-intl', () => ({
  useTranslations: (ns: string) => (key: string) => `${ns}.${key}`,
}));

vi.mock('@indian-job-portal/ui', () => ({
  Button: ({ children, ...props }: Record<string, unknown> & { children?: React.ReactNode }) =>
    React.createElement('button', props, children),
  JobsClickLogo: () => React.createElement('span', null, 'JobsClick'),
}));

import {
  computeLiveProfileStrength,
  SeekerProfileLivePreview,
} from '../src/components/workspaces/seeker/SeekerProfileLivePreview';

const emptyFormData: SeekerFormData = {
  formCategories: [],
  formName: '',
  formPhotoUrl: '',
  formCoverUrl: '',
  formGender: '',
  formDob: '',
  formSeekerType: 'individual',
  formAddress: '',
  formCity: '',
  formDistrict: '',
  formState: '',
  formStateCode: null,
  formDistrictId: null,
  formPincode: '',
  formQualification: '',
  formInstitution: '',
  formGraduationYear: '',
  formExperienceYears: 0,
  formCurrentRole: '',
  formExperiences: [],
  formEducations: [],
  formCertifications: [],
  formSkillsInput: '',
  formLanguagesInput: '',
  formLocationsInput: '',
  formWillingToRelocate: false,
  formBio: '',
  formAadhaarLastFour: '',
  formApaarId: '',
  formDpdpConsent: false,
};

const emptyProfile: SeekerProfileData = {
  id: '',
  name: '',
  phone: '',
  email: '',
  seekerType: 'individual',
  gender: '',
  dob: '',
  city: '',
  district: '',
  state: '',
  pincode: '',
  qualification: '',
  institution: '',
  graduationYear: '',
  experienceYears: 0,
  skills: [],
  languages: [],
  preferredCategories: [],
  preferredLocations: [],
  willingToRelocate: false,
  completionPercentage: 0,
  bio: '',
  dpdpConsentGiven: false,
  isOnboardingComplete: false,
};

function flattenText(node: React.ReactNode): string {
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(flattenText).join(' ');
  if (React.isValidElement(node)) {
    const props = node.props as Record<string, unknown>;
    return flattenText(props['children'] as React.ReactNode);
  }
  return '';
}

function findElements(
  node: React.ReactNode,
  predicate: (el: React.ReactElement<Record<string, unknown>>) => boolean,
  found: Array<React.ReactElement<Record<string, unknown>>> = [],
): Array<React.ReactElement<Record<string, unknown>>> {
  if (!node || typeof node !== 'object') return found;
  if (Array.isArray(node)) {
    for (const child of node) findElements(child, predicate, found);
    return found;
  }
  if (React.isValidElement(node)) {
    const el = node as React.ReactElement<Record<string, unknown>>;
    if (predicate(el)) found.push(el);
    findElements(el.props['children'] as React.ReactNode, predicate, found);
  }
  return found;
}

describe('SeekerProfileLivePreview & Profile Studio', () => {
  it('computes live profile strength accurately as fields are filled', () => {
    expect(computeLiveProfileStrength(emptyFormData)).toBe(0);

    const partial: SeekerFormData = {
      ...emptyFormData,
      formName: 'Rahul Sharma',
      formCity: 'Indore',
      formState: 'Madhya Pradesh',
      formQualification: 'ITI Electrician',
      formSkillsInput: 'Wiring, PLC',
    };
    expect(computeLiveProfileStrength(partial)).toBe(70);

    const complete: SeekerFormData = {
      ...partial,
      formInstitution: 'Govt ITI Indore',
      formLanguagesInput: 'Hindi, English',
      formBio: 'Certified electrician with hands-on industrial wiring experience.',
      formCategories: ['manufacturing'],
    };
    expect(computeLiveProfileStrength(complete)).toBe(100);
  });

  it('renders live resume preview with Download PDF disabled until profile is saved', () => {
    const onDownloadPdf = vi.fn();
    const onPrint = vi.fn();
    const tree = SeekerProfileLivePreview({
      formData: {
        ...emptyFormData,
        formName: 'Asha Devi',
        formCity: 'Ujjain',
        formState: 'Madhya Pradesh',
        formSkillsInput: 'Tally, GST',
        formQualification: 'B.Com',
      },
      baseProfile: emptyProfile,
      hasSavedProfile: false,
      onDownloadPdf,
      onPrint,
      defaultMode: 'resume',
    });

    const text = flattenText(tree);
    expect(text).toContain('Asha Devi');
    expect(text).toContain('Tally');
    expect(text).toContain('GST');
    expect(text).toContain('B.Com');
    expect(text).toContain('SeekerWorkspace.previewSaveToDownload');
    expect(text).toContain('SeekerWorkspace.hardInvariant1Notice');

    const downloadButtons = findElements(
      tree,
      (el) =>
        el.props['type'] === 'button' &&
        flattenText(el).includes('SeekerWorkspace.downloadPdf'),
    );
    expect(downloadButtons.length).toBeGreaterThan(0);
    expect(downloadButtons[0]!.props['disabled']).toBe(true);
  });

  it('maintains en.json and hi.json parity for all new studio preview keys', () => {
    const enKeys = Object.keys(enMessages.SeekerWorkspace).sort();
    const hiKeys = Object.keys(hiMessages.SeekerWorkspace).sort();
    expect(enKeys).toEqual(hiKeys);

    for (const key of [
      'livePreviewTitle',
      'livePreviewSubtitle',
      'livePreviewBadge',
      'previewTabProfile',
      'previewTabResume',
      'mobileTabEdit',
      'mobileTabPreview',
      'previewNamePlaceholder',
      'previewSaveToDownload',
      'previewNoSkillsYet',
      'previewNoBioYet',
      'previewNoEducationYet',
      'previewNoLocationsYet',
      'previewSectorsLabel',
    ]) {
      expect(enKeys).toContain(key);
    }
  });

  it('renders uploaded cover image, profile photo, multiple experiences, educations, and certifications in live preview', () => {
    const richForm: SeekerFormData = {
      ...emptyFormData,
      formName: 'Rahul Sharma',
      formPhotoUrl: 'https://cdn.example.com/photo.jpg',
      formCoverUrl: 'https://cdn.example.com/cover.jpg',
      formExperiences: [
        {
          id: 'exp-1',
          role: 'Maintenance Electrician',
          company: 'Tata Motors',
          location: 'Pune',
          startDate: '2022-01',
          isCurrent: true,
          logoUrl: 'https://cdn.example.com/tata.png',
          description: 'Panel wiring and preventive maintenance.',
        },
        {
          id: 'exp-2',
          role: 'Junior Wireman',
          company: 'Shree Engineering',
          location: 'Indore',
          startDate: '2020-06',
          endDate: '2021-12',
          isCurrent: false,
          description: 'Industrial LT cabling.',
        },
      ],
      formEducations: [
        {
          id: 'edu-1',
          qualification: 'Diploma in Electrical',
          institution: 'Govt. Polytechnic Indore',
          passingYear: '2021',
          description: 'Power systems lab lead.',
        },
      ],
      formCertifications: [
        {
          id: 'cert-1',
          title: 'Industrial Safety & Wiring',
          issuer: 'NSDC / Skill India',
          issueYear: '2023',
          description: 'Workplace electrical safety training.',
        },
      ],
    };

    const tree = SeekerProfileLivePreview({
      formData: richForm,
      baseProfile: emptyProfile,
      hasSavedProfile: true,
    });

    const text = flattenText(tree);
    expect(text).toContain('Maintenance Electrician');
    expect(text).toContain('Junior Wireman');
    expect(text).toContain('Diploma in Electrical');
    expect(text).toContain('Industrial Safety & Wiring');
    expect(text).toContain('Panel wiring and preventive maintenance.');

    const imgs = findElements(tree, (el) => el.type === 'img');
    const srcs = imgs.map((img) => img.props['src']);
    expect(srcs).toContain('https://cdn.example.com/cover.jpg');
    expect(srcs).toContain('https://cdn.example.com/photo.jpg');
    expect(srcs).toContain('https://cdn.example.com/tata.png');
  });
});
