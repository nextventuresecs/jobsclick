import { describe, expect, it } from 'vitest';
import {
  buildLocationSubmissionKey,
  customLocationNameSchema,
  normalizeLocationLabel,
  reviewLocationSubmissionSchema,
  submitCustomLocationSchema,
} from '../src/locations.js';

describe('locations validation schemas', () => {
  it('normalizes whitespace and NFKC unicode', () => {
    expect(normalizeLocationLabel('  New   Delhi\t')).toBe('New Delhi');
    expect(buildLocationSubmissionKey(37, null, '  Sankoo ')).toBe('state:37|dist:sankoo');
    expect(buildLocationSubmissionKey(null, ' Ladakh ', ' Sankoo ')).toBe(
      'state_name:ladakh|dist:sankoo',
    );
  });

  it('accepts valid English and Devanagari district names', () => {
    expect(customLocationNameSchema.parse('  Sankoo  ')).toBe('Sankoo');
    expect(customLocationNameSchema.parse('इंदौर')).toBe('इंदौर');
    expect(customLocationNameSchema.parse('South-West Delhi (Rural)')).toBe(
      'South-West Delhi (Rural)',
    );
  });

  it('rejects XSS, formula injection, URLs, BiDi overrides, and out-of-range lengths', () => {
    const badInputs = [
      '<script>alert(1)</script>',
      "=CMD|'/C calc'",
      '+SUM(A1:A2)',
      '-1+2',
      '@mention',
      'http://spam.in',
      'www.spam.in',
      'Sankoo\u202Eevil',
      'A',
      'x'.repeat(81),
      'Bad\u0000Name',
    ];
    for (const input of badInputs) {
      const result = customLocationNameSchema.safeParse(input);
      expect(result.success, `expected "${input}" to fail`).toBe(false);
    }
  });

  it('validates submitCustomLocationSchema constraints', () => {
    expect(
      submitCustomLocationSchema.safeParse({
        stateCode: 37,
        customDistrictName: 'Sankoo',
        entityType: 'job_seeker_profile',
      }).success,
    ).toBe(true);

    // Must provide at least one custom name
    expect(
      submitCustomLocationSchema.safeParse({
        stateCode: 37,
        entityType: 'job',
      }).success,
    ).toBe(false);

    // Must not provide both stateCode and customStateName
    expect(
      submitCustomLocationSchema.safeParse({
        stateCode: 37,
        customStateName: 'Ladakh',
        customDistrictName: 'Sankoo',
        entityType: 'job',
      }).success,
    ).toBe(false);

    // Rejects unknown fields (.strict())
    expect(
      submitCustomLocationSchema.safeParse({
        stateCode: 37,
        customDistrictName: 'Sankoo',
        entityType: 'job',
        source: 'lgd',
      }).success,
    ).toBe(false);
  });

  it('requires resolvedDistrictId when merging a submission', () => {
    expect(
      reviewLocationSubmissionSchema.safeParse({ action: 'merge' }).success,
    ).toBe(false);
    expect(
      reviewLocationSubmissionSchema.safeParse({
        action: 'merge',
        resolvedDistrictId: '11111111-1111-4111-8111-111111111111',
      }).success,
    ).toBe(true);
    expect(
      reviewLocationSubmissionSchema.safeParse({ action: 'reject', reviewNote: 'Duplicate' })
        .success,
    ).toBe(true);
  });
});
