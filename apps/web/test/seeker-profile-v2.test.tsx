import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import enMessages from '../messages/en.json';
import hiMessages from '../messages/hi.json';
import { DEFAULT_FEATURE_FLAGS } from '../src/lib/feature-flags';
import {
  computeStrengthV2,
  findSkillProofCount,
  getCollarVariant,
  getNextBestStep,
} from '../src/components/workspaces/seeker/profileV2Helpers';
import type { SeekerProfileData } from '../src/data/sampleWorkspaces';
import type { SeekerFormData } from '../src/components/workspaces/seeker/seekerFormTypes';

const hookState = {
  states: [] as unknown[],
  stateIndex: 0,
};

vi.mock('react', async () => {
  const actual = await vi.importActual<typeof import('react')>('react');
  return {
    ...actual,
    useState: (initial: unknown) => {
      const idx = hookState.stateIndex++;
      if (!(idx in hookState.states)) {
        hookState.states[idx] =
          typeof initial === 'function' ? (initial as () => unknown)() : initial;
      }
      const setState = (next: unknown) => {
        hookState.states[idx] =
          typeof next === 'function'
            ? (next as (prev: unknown) => unknown)(hookState.states[idx])
            : next;
      };
      return [hookState.states[idx], setState];
    },
    useMemo: (factory: () => unknown) => factory(),
    useEffect: vi.fn(),
    useRef: (initial: unknown) => ({ current: initial }),
  };
});

vi.mock('next-intl', () => ({
  useTranslations: (ns: string) => (key: string) => `${ns}.${key}`,
}));

import { SeekerProfileV2 } from '../src/components/workspaces/seeker/SeekerProfileV2';
import { SectionEditorSheet } from '../src/components/workspaces/seeker/SectionEditorSheet';
import {
  CertificationEntryForm,
  EducationEntryForm,
  ExperienceEntryForm,
} from '../src/components/workspaces/seeker/SingleEntryModalForms';
import { SeekerKycAndEduFields } from '../src/components/workspaces/seeker/SeekerKycAndEduFields';
import { AddProfileSectionDropdown } from '../src/components/workspaces/seeker/AddProfileSectionDropdown';
import { formatSocialDisplayUrl } from '../src/components/workspaces/seeker/SocialLinksEditor';

const baseProfile: SeekerProfileData = {
  id: 'seeker-1',
  name: 'Rahul Sharma',
  phone: '9876543210',
  email: 'rahul.private@example.com',
  avatar: 'https://cdn.example.com/rahul.jpg',
  seekerType: 'individual',
  gender: 'Male',
  dob: '1999-05-14',
  address: '42 Secret Lane',
  city: 'Indore',
  district: 'Indore',
  state: 'Madhya Pradesh',
  pincode: '452001',
  qualification: 'ITI Electrician',
  institution: 'Govt. ITI Indore',
  graduationYear: '2021',
  experienceYears: 2,
  currentRole: 'Maintenance Electrician',
  experiences: [
    {
      id: 'exp-1',
      role: 'Maintenance Electrician',
      company: 'Tata Motors',
      isCurrent: true,
      description: 'Handled 3-phase wiring and motor maintenance.',
    },
  ],
  educations: [],
  certifications: [
    {
      id: 'cert-1',
      title: 'Industrial Wiring Safety',
      issuer: 'NSDC',
      issueYear: '2023',
      description: 'Safety compliance for electrical wiring.',
    },
  ],
  skills: ['Wiring', 'Tally'],
  languages: ['Hindi'],
  preferredCategories: ['manufacturing'],
  preferredLocations: ['Indore'],
  willingToRelocate: false,
  completionPercentage: 85,
  bio: 'Experienced industrial electrician.',
  apaarId: 'APAAR-SECRET-1234',
  aadhaarLastFour: '7890',
  aadhaarVerified: false,
  isVerified: false,
  dpdpConsentGiven: true,
  isOnboardingComplete: true,
};

const baseFormData: SeekerFormData = {
  formCategories: ['manufacturing'],
  formName: 'Rahul Sharma',
  formPhotoUrl: 'https://cdn.example.com/rahul.jpg',
  formCoverUrl: '',
  formGender: 'Male',
  formDob: '1999-05-14',
  formSeekerType: 'individual',
  formAddress: '42 Secret Lane',
  formCity: 'Indore',
  formDistrict: 'Indore',
  formState: 'Madhya Pradesh',
  formStateCode: null,
  formDistrictId: null,
  formPincode: '452001',
  formQualification: 'ITI Electrician',
  formInstitution: 'Govt. ITI Indore',
  formGraduationYear: '2021',
  formExperienceYears: 2,
  formCurrentRole: 'Maintenance Electrician',
  formExperiences: [],
  formEducations: [],
  formCertifications: [],
  formSkillsInput: 'Wiring, Tally',
  formLanguagesInput: 'Hindi',
  formLocationsInput: 'Indore',
  formWillingToRelocate: false,
  formBio: 'Experienced industrial electrician.',
  formAadhaarLastFour: '7890',
  formApaarId: 'APAAR-SECRET-1234',
  formDpdpConsent: true,
};

function flattenText(node: React.ReactNode): string {
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(flattenText).join(' ');
  if (React.isValidElement(node)) {
    return flattenText((node.props as Record<string, unknown>)['children'] as React.ReactNode);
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

function renderV2(profile: SeekerProfileData = baseProfile) {
  hookState.stateIndex = 0;
  return SeekerProfileV2({
    userId: 'user-1',
    profile,
    formData: baseFormData,
    updateField: vi.fn(),
    onResetForm: vi.fn(),
    onSave: vi.fn().mockResolvedValue({ ok: true }),
    onSavePatch: vi.fn().mockResolvedValue({ ok: true }),
  });
}

describe('Phase 1 Seeker Profile V2', () => {
  beforeEach(() => {
    hookState.states = [];
    hookState.stateIndex = 0;
  });

  it('defaults all server-side feature flags to false', () => {
    expect(DEFAULT_FEATURE_FLAGS).toEqual({
      seekerProfileV2: false,
      publicPortfolio: false,
      profileShare: false,
      resumeAutofill: false,
      socialPosts: false,
    });
  });

  it('adapts collar variant by category and freelance availability', () => {
    expect(getCollarVariant(['manufacturing'], 'open')).toBe('blue');
    expect(getCollarVariant(['technology'], 'open')).toBe('white');
    expect(getCollarVariant(['healthcare_services'], 'open')).toBe('grey');
    expect(getCollarVariant(['open'], 'open')).toBe('freelance');
    expect(getCollarVariant(['manufacturing'], 'freelance')).toBe('freelance');
  });

  it('selects a single prioritized next best step', () => {
    const bare: SeekerProfileData = {
      ...baseProfile,
      avatar: undefined,
      skills: [],
      experiences: [],
      currentRole: '',
      certifications: [],
      bio: '',
    };
    expect(getNextBestStep(bare).key).toBe('add-photo');
    expect(getNextBestStep({ ...bare, avatar: 'https://x/a.jpg' }).key).toBe('add-skill');
    expect(getNextBestStep({ ...bare, avatar: 'https://x/a.jpg', skills: ['Wiring'] }).key).toBe(
      'add-experience',
    );
    expect(getNextBestStep(baseProfile).key).toBe('complete');
  });

  it('links skills to matching proof items and computes strength', () => {
    expect(findSkillProofCount('Wiring', baseProfile)).toBe(2);
    expect(findSkillProofCount('Tally', baseProfile)).toBe(0);
    expect(computeStrengthV2(baseProfile)).toBe(100);
  });

  it('never leaks phone, email, DOB, gender, Aadhaar, APAAR, PIN, or street address', () => {
    const tree = renderV2(baseProfile);

    const text = flattenText(tree);
    // Proof appears above education
    expect(text.indexOf('v2ProofHeading')).toBeLessThan(text.indexOf('secEducation'));

    // Hard invariants: zero private/sensitive values rendered
    expect(text).not.toContain('9876543210');
    expect(text).not.toContain('rahul.private@example.com');
    expect(text).not.toContain('1999-05-14');
    expect(text).not.toContain('42 Secret Lane');
    expect(text).not.toContain('452001');
    expect(text).not.toContain('APAAR-SECRET-1234');
    expect(text).not.toContain('7890');

    // Never implies verification when unverified
    expect(text).not.toContain('SeekerWorkspace.verified');
  });

  it('shows verified badge only when system-verified', () => {
    const verifiedTree = renderV2({ ...baseProfile, aadhaarVerified: true });
    expect(flattenText(verifiedTree)).toContain('SeekerWorkspace.verified');
  });

  it('maintains 100% EN/HI key parity for SeekerWorkspace including all v2 keys', () => {
    const enKeys = Object.keys(enMessages.SeekerWorkspace).sort();
    const hiKeys = Object.keys(hiMessages.SeekerWorkspace).sort();
    expect(enKeys).toEqual(hiKeys);
  });

  it('exposes reachable Privacy & Identity edit button in employer view and hides it in public view', () => {
    const employerTree = renderV2(baseProfile);
    const privacyBtn = findElements(
      employerTree,
      (el) => el.type === 'button' && el.props['aria-label'] === 'SeekerWorkspace.privacyEditBtn',
    )[0];
    expect(privacyBtn).toBeDefined();

    // Open privacy modal and verify SeekerKycAndEduFields(section="privacy") is rendered
    (privacyBtn!.props['onClick'] as () => void)();
    const modalTree = renderV2(baseProfile);
    const sheet = findElements(modalTree, (el) => el.type === SectionEditorSheet)[0];
    expect(sheet).toBeDefined();
    expect(sheet!.props['open']).toBe(true);
    expect(sheet!.props['title']).toBe('SeekerWorkspace.privacyModalTitle');
    expect(sheet!.props['onDelete']).toBeUndefined();
    const kycFields = findElements(modalTree, (el) => el.type === SeekerKycAndEduFields)[0];
    expect(kycFields).toBeDefined();
    expect(kycFields!.props['section']).toBe('privacy');

    // Switch to public preview tab and verify Privacy section & button are hidden
    hookState.states = [];
    hookState.stateIndex = 0;
    const initialTree = renderV2(baseProfile);
    const publicTab = findElements(
      initialTree,
      (el) =>
        el.type === 'button' &&
        el.props['role'] === 'tab' &&
        flattenText(el).includes('SeekerWorkspace.v2PreviewPublic'),
    )[0];
    expect(publicTab).toBeDefined();
    (publicTab!.props['onClick'] as () => void)();
    const publicTree = renderV2(baseProfile);
    expect(
      findElements(
        publicTree,
        (el) => el.type === 'button' && el.props['aria-label'] === 'SeekerWorkspace.privacyEditBtn',
      ),
    ).toHaveLength(0);
  });

  it('uses single-item modal state for Experience, Education, and Certifications (blank on Add, single entry + onDelete on Edit)', () => {
    const richProfile: SeekerProfileData = {
      ...baseProfile,
      educations: [
        {
          id: 'edu-1',
          qualification: 'Diploma in Electrical',
          institution: 'Govt. Polytechnic Indore',
          passingYear: '2021',
        },
      ],
    };

    // Add Experience -> rendered via header AddProfileSectionDropdown
    let tree = renderV2(richProfile);
    const addDropdown = findElements(tree, (el) => el.type === AddProfileSectionDropdown)[0];
    expect(addDropdown).toBeDefined();
    (addDropdown!.props['onSelectSection'] as (section: string) => void)('experience');

    tree = renderV2(richProfile);
    let sheet = findElements(tree, (el) => el.type === SectionEditorSheet)[0];
    expect(sheet!.props['open']).toBe(true);
    expect(sheet!.props['title']).toBe('SeekerWorkspace.addExperienceTitle');
    expect(sheet!.props['onDelete']).toBeUndefined();
    let expForm = findElements(tree, (el) => el.type === ExperienceEntryForm)[0];
    expect(expForm).toBeDefined();
    expect((expForm!.props['value'] as { role: string }).role).toBe('');

    // Edit Experience row -> single entry populated + onDelete provided
    const editExpBtn = findElements(
      tree,
      (el) =>
        el.type === 'button' &&
        String(el.props['aria-label']).startsWith('SeekerWorkspace.editExperienceTitle '),
    )[0];
    expect(editExpBtn).toBeDefined();
    (editExpBtn!.props['onClick'] as () => void)();

    tree = renderV2(richProfile);
    sheet = findElements(tree, (el) => el.type === SectionEditorSheet)[0];
    expect(sheet!.props['title']).toBe('SeekerWorkspace.editExperienceTitle');
    expect(typeof sheet!.props['onDelete']).toBe('function');
    expForm = findElements(tree, (el) => el.type === ExperienceEntryForm)[0];
    expect((expForm!.props['value'] as { role: string }).role).toBe('Maintenance Electrician');

    // Edit Education row -> single entry populated + onDelete provided
    const editEduBtn = findElements(
      tree,
      (el) =>
        el.type === 'button' &&
        el.props['aria-label'] === 'SeekerWorkspace.editEducationTitle Diploma in Electrical',
    )[0];
    expect(editEduBtn).toBeDefined();
    (editEduBtn!.props['onClick'] as () => void)();

    tree = renderV2(richProfile);
    sheet = findElements(tree, (el) => el.type === SectionEditorSheet)[0];
    expect(sheet!.props['title']).toBe('SeekerWorkspace.editEducationTitle');
    expect(typeof sheet!.props['onDelete']).toBe('function');
    const eduForm = findElements(tree, (el) => el.type === EducationEntryForm)[0];
    expect((eduForm!.props['value'] as { qualification: string }).qualification).toBe(
      'Diploma in Electrical',
    );

    // Edit Certification row -> single entry populated + onDelete provided
    const editCertBtn = findElements(
      tree,
      (el) =>
        el.type === 'button' &&
        String(el.props['aria-label']).startsWith('SeekerWorkspace.editCertificationTitle '),
    )[0];
    expect(editCertBtn).toBeDefined();
    (editCertBtn!.props['onClick'] as () => void)();

    tree = renderV2(richProfile);
    sheet = findElements(tree, (el) => el.type === SectionEditorSheet)[0];
    expect(sheet!.props['title']).toBe('SeekerWorkspace.editCertificationTitle');
    expect(typeof sheet!.props['onDelete']).toBe('function');
    const certForm = findElements(tree, (el) => el.type === CertificationEntryForm)[0];
    expect((certForm!.props['value'] as { title: string }).title).toBe('Industrial Wiring Safety');
  });

  it('renders About and Education as separate sections and makes primary education editable', () => {
    const tree = renderV2(baseProfile);
    const aboutSections = findElements(
      tree,
      (el) => el.type === 'section' && el.props['id'] === 'section-about',
    );
    const eduSections = findElements(
      tree,
      (el) => el.type === 'section' && el.props['id'] === 'section-education',
    );
    expect(aboutSections).toHaveLength(1);
    expect(eduSections).toHaveLength(1);
    // About must NOT wrap Education inside it
    expect(
      findElements(
        aboutSections[0]!,
        (el) => el.props['id'] === 'section-education',
      ),
    ).toHaveLength(0);

    // Primary legacy education row has an Edit button opening EducationEntryForm with onDelete
    const primaryEduEditBtn = findElements(
      eduSections[0]!,
      (el) =>
        el.type === 'button' &&
        el.props['aria-label'] === 'SeekerWorkspace.editEducationTitle ITI Electrician',
    )[0];
    expect(primaryEduEditBtn).toBeDefined();
    (primaryEduEditBtn!.props['onClick'] as () => void)();

    const openedTree = renderV2(baseProfile);
    const sheet = findElements(openedTree, (el) => el.type === SectionEditorSheet)[0];
    expect(sheet!.props['open']).toBe(true);
    expect(sheet!.props['title']).toBe('SeekerWorkspace.editEducationTitle');
    expect(typeof sheet!.props['onDelete']).toBe('function');
    const eduForm = findElements(openedTree, (el) => el.type === EducationEntryForm)[0];
    expect((eduForm!.props['value'] as { qualification: string }).qualification).toBe(
      'ITI Electrician',
    );
  });

  it('formats social display URLs cleanly without protocol or www', () => {
    expect(formatSocialDisplayUrl('https://www.linkedin.com/in/prathmesh-jagtap/')).toBe(
      'linkedin.com/in/prathmesh-jagtap',
    );
    expect(formatSocialDisplayUrl('https://github.com/prathmesh')).toBe('github.com/prathmesh');
  });

  it('renames Proof of work to Experience, separates preference cards, and places Privacy last', () => {
    expect(enMessages.SeekerWorkspace.v2ProofHeading).toBe('Experience');
    expect(enMessages.SeekerWorkspace.navQuickProof).toBe('Experience');
    expect(hiMessages.SeekerWorkspace.v2ProofHeading).toBe('अनुभव');
    expect(hiMessages.SeekerWorkspace.navQuickProof).toBe('अनुभव');

    const tree = renderV2(baseProfile);
    const orderedIds = findElements(
      tree,
      (el) => el.type === 'section' && typeof el.props['id'] === 'string',
    ).map((el) => el.props['id'] as string);

    expect(orderedIds.indexOf('section-experience')).toBeLessThan(
      orderedIds.indexOf('section-education'),
    );
    expect(orderedIds).toContain('section-interests');
    expect(orderedIds).toContain('section-locations');
    expect(orderedIds).toContain('section-preferences');
    expect(orderedIds[orderedIds.length - 1]).toBe('section-privacy');

    // Public preview hides interests, locations, preferences, and privacy
    hookState.states = [];
    hookState.stateIndex = 0;
    const initTree = renderV2(baseProfile);
    const publicTab = findElements(
      initTree,
      (el) =>
        el.type === 'button' &&
        el.props['role'] === 'tab' &&
        flattenText(el).includes('SeekerWorkspace.v2PreviewPublic'),
    )[0];
    (publicTab!.props['onClick'] as () => void)();
    const publicIds = findElements(
      renderV2(baseProfile),
      (el) => el.type === 'section' && typeof el.props['id'] === 'string',
    ).map((el) => el.props['id'] as string);
    expect(publicIds).not.toContain('section-interests');
    expect(publicIds).not.toContain('section-locations');
    expect(publicIds).not.toContain('section-preferences');
    expect(publicIds).not.toContain('section-privacy');
  });
});
