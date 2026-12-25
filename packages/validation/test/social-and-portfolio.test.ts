import { describe, it, expect } from 'vitest';
import {
  FREE_SOCIAL_POST_LIMIT,
  MAX_SOCIAL_POSTS,
  socialLinksSchema,
  jobSeekerProfileSchema,
  publicSeekerPortfolioSchema,
} from '../src/index.js';

describe('T1: Validation & Domain Contracts', () => {
  it('exports FREE_SOCIAL_POST_LIMIT === 2 and MAX_SOCIAL_POSTS === 6', () => {
    expect(FREE_SOCIAL_POST_LIMIT).toBe(2);
    expect(MAX_SOCIAL_POSTS).toBe(6);
  });

  it('socialLinksSchema accepts valid https URLs and rejects javascript:, tel:, mailto:', () => {
    const valid = socialLinksSchema.parse({
      instagram: 'https://instagram.com/example',
      youtube: 'https://www.youtube.com/@example',
      linkedin: 'https://www.linkedin.com/in/example',
      github: 'https://github.com/example',
      x: 'https://x.com/example',
      facebook: 'https://facebook.com/example',
      behance: 'https://www.behance.net/example',
      portfolio: 'https://example.com',
    });

    expect(valid.github).toBe('https://github.com/example');
    expect(valid.portfolio).toBe('https://example.com');

    expect(() => socialLinksSchema.parse({ portfolio: 'javascript:alert(1)' })).toThrow();
    expect(() => socialLinksSchema.parse({ portfolio: 'tel:+919876543210' })).toThrow();
    expect(() => socialLinksSchema.parse({ portfolio: 'mailto:test@example.com' })).toThrow();
    expect(() => socialLinksSchema.parse({ linkedin: 'javascript://linkedin.com/%0aalert(1)' })).toThrow();
  });

  it('jobSeekerProfileSchema accepts new LinkedIn-style fields', () => {
    const valid = jobSeekerProfileSchema.parse({
      fullName: 'Asha Verma',
      city: 'Pune',
      headline: 'Senior CNC Operator | 5+ yrs Precision Machining',
      employmentType: 'full_time',
      workMode: 'onsite',
      noticePeriod: '15_days',
      openToWork: true,
      socialLinks: {
        linkedin: 'https://www.linkedin.com/in/asha-verma',
        youtube: 'https://www.youtube.com/@ashaworks',
      },
    });

    expect(valid.headline).toBe('Senior CNC Operator | 5+ yrs Precision Machining');
    expect(valid.employmentType).toBe('full_time');
    expect(valid.workMode).toBe('onsite');
    expect(valid.noticePeriod).toBe('15_days');
    expect(valid.openToWork).toBe(true);
    expect(valid.socialLinks?.linkedin).toBe('https://www.linkedin.com/in/asha-verma');

    expect(() =>
      jobSeekerProfileSchema.parse({
        fullName: 'Asha Verma',
        city: 'Pune',
        headline: 'x'.repeat(141),
      }),
    ).toThrow();
  });

  it('publicSeekerPortfolioSchema strips PII while preserving socialLinks and socialPosts', () => {
    const parsed = publicSeekerPortfolioSchema.parse({
      handle: 'asha-verma',
      fullName: 'Asha Verma',
      city: 'Pune',
      availability: 'open',
      indexable: true,
      employmentType: 'full_time',
      workMode: 'hybrid',
      noticePeriod: 'immediate',
      socialLinks: {
        linkedin: 'https://www.linkedin.com/in/asha-verma',
        github: 'https://github.com/asha-verma',
      },
      socialPosts: [
        {
          id: 'post-1',
          platform: 'youtube',
          url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
          title: 'Workshop demo',
          sortOrder: 0,
        },
      ],
      publicSections: {
        showcase: true,
        skills: true,
        experience: true,
        education: true,
        certifications: true,
        social: true,
        institutionBadge: false,
      },
      // Injected sensitive fields that MUST be stripped
      phone: '+919876543210',
      email: 'asha@example.com',
      aadhaarLastFour: '1234',
      dob: '1998-05-12',
      apaarId: 'APAAR123',
      pincode: '411001',
    });

    expect(parsed.socialLinks?.linkedin).toBe('https://www.linkedin.com/in/asha-verma');
    expect(parsed.socialPosts).toHaveLength(1);
    expect(parsed.employmentType).toBe('full_time');
    expect(parsed.workMode).toBe('hybrid');
    expect(parsed.noticePeriod).toBe('immediate');

    expect('phone' in parsed).toBe(false);
    expect('email' in parsed).toBe(false);
    expect('aadhaarLastFour' in parsed).toBe(false);
    expect('dob' in parsed).toBe(false);
    expect('apaarId' in parsed).toBe(false);
    expect('pincode' in parsed).toBe(false);
  });
});
