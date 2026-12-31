import { beforeEach, describe, expect, it, vi } from 'vitest';
import { jobSeekerProfileSchema } from '@indian-job-portal/validation';
import { validateSocialLinks } from '../src/components/workspaces/seeker/profileExtras';
import type { SeekerFormData } from '../src/components/workspaces/seeker/seekerFormTypes';
import type { SeekerProfileData } from '../src/data/sampleWorkspaces';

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

import { hasSeekerFormChanges } from '../src/components/workspaces/seeker/SeekerProfileForm';
import {
  profileToFormData,
  useSeekerProfileFormState,
} from '../src/components/workspaces/seeker/useSeekerProfileFormState';

const validBasePayload = {
  fullName: 'Rahul Sharma',
  seekerType: 'individual' as const,
  city: 'Indore',
  state: 'Madhya Pradesh',
  district: 'Indore',
  pincode: '452001',
  qualification: 'ITI Electrician',
  institution: 'Govt ITI Indore',
  graduationYear: '2021',
  experienceYears: 2,
  currentRole: 'Electrician',
  experiences: [],
  educations: [],
  certifications: [],
  skills: ['Wiring'],
  languages: ['Hindi'],
  preferredCategories: ['manufacturing' as const],
  preferredLocations: ['Indore'],
  willingToRelocate: false,
  bio: 'Experienced electrician.',
  dpdpConsentGiven: true,
};

const baseFormData: SeekerFormData = {
  formCategories: ['manufacturing'],
  formName: 'Rahul Sharma',
  formPhotoUrl: '',
  formCoverUrl: '',
  formGender: 'Male',
  formDob: '1999-05-14',
  formSeekerType: 'individual',
  formAddress: '',
  formCity: 'Indore',
  formDistrict: 'Indore',
  formState: 'Madhya Pradesh',
  formStateCode: null,
  formDistrictId: null,
  formPincode: '452001',
  formQualification: 'ITI Electrician',
  formInstitution: 'Govt ITI Indore',
  formGraduationYear: '2021',
  formExperienceYears: 2,
  formCurrentRole: 'Electrician',
  formExperiences: [
    {
      id: 'exp-1',
      role: 'Maintenance Electrician',
      company: 'Tata Motors',
      isCurrent: true,
    },
  ],
  formEducations: [],
  formCertifications: [],
  formSkillsInput: 'Wiring, Tally',
  formLanguagesInput: 'Hindi, English',
  formLocationsInput: 'Indore, Pune',
  formWillingToRelocate: false,
  formBio: 'Experienced electrician.',
  formAadhaarLastFour: '',
  formApaarId: '',
  formDpdpConsent: true,
};

const baseProfile: SeekerProfileData = {
  id: 'seeker-1',
  name: 'Rahul Sharma',
  phone: '9876543210',
  email: 'rahul@example.com',
  seekerType: 'individual',
  gender: 'Male',
  dob: '1999-05-14',
  city: 'Indore',
  district: 'Indore',
  state: 'Madhya Pradesh',
  pincode: '452001',
  qualification: 'ITI Electrician',
  institution: 'Govt ITI Indore',
  graduationYear: '2021',
  experienceYears: 2,
  skills: ['Wiring', 'Tally'],
  languages: ['Hindi', 'English'],
  preferredCategories: ['manufacturing'],
  preferredLocations: ['Indore', 'Pune'],
  willingToRelocate: false,
  completionPercentage: 85,
  bio: 'Experienced electrician.',
  dpdpConsentGiven: true,
  isOnboardingComplete: true,
};

describe('Seeker profile validation & state hardening', () => {
  beforeEach(() => {
    hookState.states = [];
    hookState.stateIndex = 0;
  });

  it('rejects whitespace-only fullName and city', () => {
    expect(jobSeekerProfileSchema.safeParse({ ...validBasePayload, fullName: '   ' }).success).toBe(
      false,
    );
    expect(jobSeekerProfileSchema.safeParse({ ...validBasePayload, city: '  \t ' }).success).toBe(
      false,
    );
    expect(
      jobSeekerProfileSchema.safeParse({ ...validBasePayload, fullName: ' A ' }).success,
    ).toBe(false);
    expect(
      jobSeekerProfileSchema.safeParse({ ...validBasePayload, fullName: '  Rahul Sharma  ' })
        .success,
    ).toBe(true);
  });

  it('validates apaarId format and max length (32 chars)', () => {
    expect(jobSeekerProfileSchema.safeParse({ ...validBasePayload, apaarId: '' }).success).toBe(
      true,
    );
    expect(
      jobSeekerProfileSchema.safeParse({ ...validBasePayload, apaarId: 'APAAR-1234-ABCD' }).success,
    ).toBe(true);
    expect(
      jobSeekerProfileSchema.safeParse({ ...validBasePayload, apaarId: 'BAD ID@!' }).success,
    ).toBe(false);
    expect(
      jobSeekerProfileSchema.safeParse({ ...validBasePayload, apaarId: 'A'.repeat(33) }).success,
    ).toBe(false);
  });

  it('validates pincode as 6 digits', () => {
    expect(
      jobSeekerProfileSchema.safeParse({ ...validBasePayload, pincode: '452001' }).success,
    ).toBe(true);
    expect(
      jobSeekerProfileSchema.safeParse({ ...validBasePayload, pincode: '45200' }).success,
    ).toBe(false);
    expect(
      jobSeekerProfileSchema.safeParse({ ...validBasePayload, pincode: '45200A' }).success,
    ).toBe(false);
  });

  it('validates aadhaarLastFour (4 digits only) and dpdpConsentGiven refinement', () => {
    expect(
      jobSeekerProfileSchema.safeParse({
        ...validBasePayload,
        aadhaarLastFour: '7890',
        dpdpConsentGiven: true,
      }).success,
    ).toBe(true);
    expect(
      jobSeekerProfileSchema.safeParse({
        ...validBasePayload,
        aadhaarLastFour: '123456789012',
        dpdpConsentGiven: true,
      }).success,
    ).toBe(false);
    expect(
      jobSeekerProfileSchema.safeParse({
        ...validBasePayload,
        aadhaarLastFour: '7890',
        dpdpConsentGiven: false,
      }).success,
    ).toBe(false);
    expect(
      jobSeekerProfileSchema.safeParse({
        ...validBasePayload,
        apaarId: 'APAAR-1234',
        dpdpConsentGiven: false,
      }).success,
    ).toBe(false);
  });

  it('validates dob as strict past YYYY-MM-DD date or empty string', () => {
    expect(jobSeekerProfileSchema.safeParse({ ...validBasePayload, dob: '' }).success).toBe(true);
    expect(
      jobSeekerProfileSchema.safeParse({ ...validBasePayload, dob: '1999-05-14' }).success,
    ).toBe(true);
    expect(
      jobSeekerProfileSchema.safeParse({ ...validBasePayload, dob: '2099-01-01' }).success,
    ).toBe(false);
    expect(
      jobSeekerProfileSchema.safeParse({ ...validBasePayload, dob: '2020-02-30' }).success,
    ).toBe(false);
    expect(
      jobSeekerProfileSchema.safeParse({ ...validBasePayload, dob: '14-05-1999' }).success,
    ).toBe(false);
  });

  it('validates graduationYear, passingYear, and issueYear as 4-digit years in 1950..currentYear+10', () => {
    const maxYear = String(new Date().getFullYear() + 10);
    const tooFuture = String(new Date().getFullYear() + 11);

    expect(
      jobSeekerProfileSchema.safeParse({ ...validBasePayload, graduationYear: '' }).success,
    ).toBe(true);
    expect(
      jobSeekerProfileSchema.safeParse({ ...validBasePayload, graduationYear: maxYear }).success,
    ).toBe(true);
    expect(
      jobSeekerProfileSchema.safeParse({ ...validBasePayload, graduationYear: '21' }).success,
    ).toBe(false);
    expect(
      jobSeekerProfileSchema.safeParse({ ...validBasePayload, graduationYear: '1949' }).success,
    ).toBe(false);
    expect(
      jobSeekerProfileSchema.safeParse({ ...validBasePayload, graduationYear: tooFuture }).success,
    ).toBe(false);

    expect(
      jobSeekerProfileSchema.safeParse({
        ...validBasePayload,
        educations: [
          {
            id: 'edu-1',
            qualification: 'B.Tech',
            institution: 'IIT',
            passingYear: 'abcd',
          },
        ],
      }).success,
    ).toBe(false);

    expect(
      jobSeekerProfileSchema.safeParse({
        ...validBasePayload,
        certifications: [
          {
            id: 'cert-1',
            title: 'Safety',
            issuer: 'NSDC',
            issueYear: '2099',
          },
        ],
      }).success,
    ).toBe(false);
  });

  it('enforces experienceYears bounds (0..60)', () => {
    expect(
      jobSeekerProfileSchema.safeParse({ ...validBasePayload, experienceYears: 0 }).success,
    ).toBe(true);
    expect(
      jobSeekerProfileSchema.safeParse({ ...validBasePayload, experienceYears: 60 }).success,
    ).toBe(true);
    expect(
      jobSeekerProfileSchema.safeParse({ ...validBasePayload, experienceYears: 61 }).success,
    ).toBe(false);
    expect(
      jobSeekerProfileSchema.safeParse({ ...validBasePayload, experienceYears: -1 }).success,
    ).toBe(false);
  });

  it('validateSocialLinks rejects invalid URLs with error codes instead of clearing', () => {
    const invalid = validateSocialLinks({
      linkedinUrl: 'javascript:alert(1)',
      githubUrl: 'not a url',
      portfolioUrl: 'https://example.com/portfolio',
      twitterUrl: 'twitter.com/rahul',
      instagramUrl: '',
    });

    expect(invalid).toEqual({
      linkedinUrl: 'valUrl',
      githubUrl: 'valUrl',
    });
    expect(validateSocialLinks({})).toEqual({});
  });

  it('hasSeekerFormChanges returns false after add+remove array round-trip', () => {
    const roundTripped: SeekerFormData = {
      ...baseFormData,
      formExperiences: [
        ...baseFormData.formExperiences,
        { id: 'exp-temp', role: 'Helper', company: 'Temp Co', isCurrent: false },
      ].filter((exp) => exp.id !== 'exp-temp'),
      formCategories: [...(baseFormData.formCategories ?? [])],
    };

    expect(hasSeekerFormChanges(baseFormData, roundTripped)).toBe(false);

    const modified: SeekerFormData = {
      ...baseFormData,
      formExperiences: [
        { ...baseFormData.formExperiences[0]!, role: 'Senior Electrician' },
      ],
    };
    expect(hasSeekerFormChanges(baseFormData, modified)).toBe(true);
  });

  it('syncFromProfile clears skills, languages, and preferredLocations when API returns empty arrays', () => {
    const callState = () => {
      hookState.stateIndex = 0;
      return useSeekerProfileFormState(baseProfile);
    };

    const initial = callState();
    expect(initial.formData.formSkillsInput).toBe('Wiring, Tally');
    expect(initial.formData.formLanguagesInput).toBe('Hindi, English');
    expect(initial.formData.formLocationsInput).toBe('Indore, Pune');

    initial.syncFromProfile({
      skills: [],
      languages: [],
      preferredLocations: [],
    });

    const cleared = callState();
    expect(cleared.formData.formSkillsInput).toBe('');
    expect(cleared.formData.formLanguagesInput).toBe('');
    expect(cleared.formData.formLocationsInput).toBe('');

    // Undefined fields preserve existing values
    cleared.syncFromProfile({ name: 'Rahul Updated' });
    const preserved = callState();
    expect(preserved.formData.formName).toBe('Rahul Updated');
    expect(preserved.formData.formSkillsInput).toBe('');
  });

  it('profileToFormData coalesces undefined optional strings so modals never crash on .trim() or .length', () => {
    const sparse = {
      id: 's-sparse',
      name: 'Prathmesh',
      phone: '',
      email: '',
      seekerType: 'individual',
      gender: 'Male',
      dob: undefined,
      address: undefined,
      city: 'Mumbai',
      district: undefined,
      state: undefined,
      pincode: undefined,
      qualification: undefined,
      institution: undefined,
      graduationYear: undefined,
      experienceYears: 0,
      currentRole: undefined,
      skills: [],
      languages: [],
      preferredCategories: [],
      preferredLocations: [],
      willingToRelocate: false,
      completionPercentage: 40,
      bio: undefined,
      dpdpConsentGiven: false,
      isOnboardingComplete: true,
    } as unknown as SeekerProfileData;

    const form = profileToFormData(sparse);
    expect(form.formBio).toBe('');
    expect(form.formDob).toBe('');
    expect(form.formDistrict).toBe('');
    expect(form.formState).toBe('');
    expect(form.formPincode).toBe('');
    expect(form.formQualification).toBe('');
    expect(form.formInstitution).toBe('');
    expect(form.formGraduationYear).toBe('');
    expect(form.formCurrentRole).toBe('');
    expect(() => form.formState.trim()).not.toThrow();
    expect(() => form.formBio.length).not.toThrow();
  });
});
