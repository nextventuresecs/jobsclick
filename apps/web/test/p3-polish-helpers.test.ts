import { describe, expect, it } from 'vitest';
import { formatAddressLine, formatLocationPair } from '../src/lib/format-location.js';
import { getAvatarInitial, extractGreetingName } from '../src/lib/display-identity.js';
import {
  ENTERPRISE_SIZE_ADMIN_KEYS,
  OWNERSHIP_TYPE_ADMIN_KEYS,
} from '../src/lib/job-enum-labels.js';

describe('format-location helpers (P3)', () => {
  it('removes empty parts, case-insensitive duplicates, and National placeholder', () => {
    expect(formatAddressLine(['', 'Indore', 'indore', 'Madhya Pradesh'])).toBe(
      'Indore, Madhya Pradesh',
    );
    expect(formatAddressLine(['Plot 42', 'Indore', 'National', 'MP'])).toBe(
      'Plot 42, Indore, MP',
    );
    expect(formatAddressLine([null, undefined, '   ', 'national'])).toBe('');
  });

  it('deduplicates city and district pairs cleanly', () => {
    expect(formatLocationPair('Indore', 'Indore')).toBe('Indore');
    expect(formatLocationPair('Indore', 'indore')).toBe('Indore');
    expect(formatLocationPair('Pithampur', 'Dhar')).toBe('Pithampur, Dhar');
    expect(formatLocationPair(' ', 'National')).toBe('');
  });
});

describe('display-identity helpers (P3)', () => {
  it('derives avatar initial from userName (Unicode-safe) or role fallback', () => {
    expect(getAvatarInitial(undefined, 'platform_admin')).toBe('A');
    expect(getAvatarInitial(undefined, 'msme_dept')).toBe('M');
    expect(getAvatarInitial(undefined, 'employer')).toBe('E');
    expect(getAvatarInitial(undefined, 'institution')).toBe('I');
    expect(getAvatarInitial(undefined, 'jobseeker')).toBe('J');
    expect(getAvatarInitial('   ', null)).toBe('U');
    expect(getAvatarInitial('rahul sharma', 'jobseeker')).toBe('R');
    expect(getAvatarInitial('आशा देवी', 'jobseeker')).toBe('आ');
  });

  it('returns formal trimmed full name for greeting without naive splitting', () => {
    expect(extractGreetingName('Rahul Sharma')).toBe('Rahul Sharma');
    expect(extractGreetingName('  Rahul   Sharma  ')).toBe('Rahul Sharma');
    expect(extractGreetingName('Dr. Priya Verma')).toBe('Dr. Priya Verma');
    expect(extractGreetingName('आशा')).toBe('आशा');
    expect(extractGreetingName('   ')).toBe('');
    expect(extractGreetingName(undefined)).toBe('');
  });
});

describe('shared admin enum key maps (P2 minor)', () => {
  it('exports complete enterprise size and ownership type maps', () => {
    expect(ENTERPRISE_SIZE_ADMIN_KEYS).toEqual({
      micro: 'sizeMicro',
      small: 'sizeSmall',
      medium: 'sizeMedium',
      large: 'sizeLarge',
    });
    expect(OWNERSHIP_TYPE_ADMIN_KEYS).toEqual({
      proprietorship: 'ownershipProprietorship',
      partnership: 'ownershipPartnership',
      privateLimited: 'ownershipPrivateLimited',
      llp: 'ownershipLlp',
      publicLimited: 'ownershipPublicLimited',
      cooperative: 'ownershipCooperative',
      trust: 'ownershipTrust',
    });
  });
});
