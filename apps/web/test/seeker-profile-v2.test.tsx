import React from 'react';
import { describe, expect, it, vi } from 'vitest';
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

vi.mock('react', async () => {
  const actual = await vi.importActual<typeof import('react')>('react');
  return {
    ...actual,
    useState: (initial: unknown) => [
      typeof initial === 'function' ? (initial as () => unknown)() : initial,
      vi.fn(),
    ],
    useMemo: (factory: () => unknown) => factory(),
    useEffect: vi.fn(),
  };
});

vi.mock('next-intl', () => ({
  useTranslations: (ns: string) => (key: string) => `${ns}.${key}`,
}));

import { SeekerProfileV2 } from '../src/components/workspaces/seeker/SeekerProfileV2';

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

describe('Phase 1 Seeker Profile V2', () => {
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
    const tree = SeekerProfileV2({
      userId: 'user-1',
      profile: baseProfile,
      formData: baseFormData,
      updateField: vi.fn(),
      onResetForm: vi.fn(),
      onSave: vi.fn().mockResolvedValue(undefined),
    });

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
    const verifiedTree = SeekerProfileV2({
      userId: 'user-1',
      profile: { ...baseProfile, aadhaarVerified: true },
      formData: baseFormData,
      updateField: vi.fn(),
      onResetForm: vi.fn(),
      onSave: vi.fn().mockResolvedValue(undefined),
    });
    expect(flattenText(verifiedTree)).toContain('SeekerWorkspace.verified');
  });

  it('maintains 100% EN/HI key parity for SeekerWorkspace including all v2 keys', () => {
    const enKeys = Object.keys(enMessages.SeekerWorkspace).sort();
    const hiKeys = Object.keys(hiMessages.SeekerWorkspace).sort();
    expect(enKeys).toEqual(hiKeys);
  });
});
