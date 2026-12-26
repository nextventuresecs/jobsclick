import { describe, it, expect } from 'vitest';
import {
  publicSlugSchema,
  publicBusinessDirectoryItemSchema,
  publicInstitutionDirectoryItemSchema,
} from '@indian-job-portal/validation';

describe('Public directory slug validation', () => {
  it('keeps publicSlugSchema strictly 12-char Crockford base32', () => {
    expect(publicSlugSchema.safeParse('te38ck919cgh').success).toBe(true);
    expect(publicSlugSchema.safeParse('qa-malwa-motors').success).toBe(false);
    expect(publicSlugSchema.safeParse('22222222-2222-4222-8222-222222222104').success).toBe(false);
  });

  it('accepts Crockford and legacy lowercase hyphenated slugs in publicBusinessDirectoryItemSchema', () => {
    const base = { companyName: 'QA Malwa Motors Pvt Ltd' };
    expect(publicBusinessDirectoryItemSchema.safeParse({ ...base, slug: 'te38ck919cgh' }).success).toBe(true);
    expect(publicBusinessDirectoryItemSchema.safeParse({ ...base, slug: 'qa-malwa-motors' }).success).toBe(true);
  });

  it('rejects UUIDs and invalid characters in publicBusinessDirectoryItemSchema', () => {
    const base = { companyName: 'QA Malwa Motors Pvt Ltd' };
    expect(
      publicBusinessDirectoryItemSchema.safeParse({ ...base, slug: '22222222-2222-4222-8222-222222222104' }).success,
    ).toBe(false);
    expect(publicBusinessDirectoryItemSchema.safeParse({ ...base, slug: '../evil' }).success).toBe(false);
    expect(publicBusinessDirectoryItemSchema.safeParse({ ...base, slug: 'bad slug!' }).success).toBe(false);
  });

  it('accepts legacy lowercase hyphenated slugs and rejects UUIDs in publicInstitutionDirectoryItemSchema', () => {
    const base = { institutionName: 'QA Indore Tech', institutionType: 'iti' };
    expect(publicInstitutionDirectoryItemSchema.safeParse({ ...base, slug: 'qa-indore-tech-institute' }).success).toBe(true);
    expect(
      publicInstitutionDirectoryItemSchema.safeParse({ ...base, slug: '22222222-2222-4222-8222-222222222103' }).success,
    ).toBe(false);
  });
});
