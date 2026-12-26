export type EmploymentTypeMessageKey =
  | 'fullTime'
  | 'partTime'
  | 'contract'
  | 'apprenticeship'
  | 'shiftBased';

export type ExperienceLevelMessageKey =
  | 'fresher'
  | 'oneToTwoYears'
  | 'threeToFiveYears'
  | 'fivePlusYears';

const EMPLOYMENT_KEY_MAP: Readonly<Record<string, EmploymentTypeMessageKey>> = {
  'full-time': 'fullTime',
  full_time: 'fullTime',
  'full time': 'fullTime',
  'part-time': 'partTime',
  part_time: 'partTime',
  'part time': 'partTime',
  contract: 'contract',
  apprenticeship: 'apprenticeship',
  'shift-based': 'shiftBased',
  shift_based: 'shiftBased',
  'shift based': 'shiftBased',
};

const EXPERIENCE_KEY_MAP: Readonly<Record<string, ExperienceLevelMessageKey>> = {
  fresher: 'fresher',
  '1-2 years': 'oneToTwoYears',
  '1_2_years': 'oneToTwoYears',
  '1-2_years': 'oneToTwoYears',
  '3-5 years': 'threeToFiveYears',
  '3_5_years': 'threeToFiveYears',
  '3-5_years': 'threeToFiveYears',
  '5+ years': 'fivePlusYears',
  '5_plus_years': 'fivePlusYears',
  '5_years_plus': 'fivePlusYears',
};

function normalizeEnumToken(raw?: string | null): string {
  return (raw ?? '').trim().toLowerCase().replace(/\s+/g, ' ');
}

export function getEmploymentTypeKey(raw?: string | null): EmploymentTypeMessageKey | null {
  const normalized = normalizeEnumToken(raw);
  return EMPLOYMENT_KEY_MAP[normalized] ?? null;
}

export function getExperienceLevelKey(raw?: string | null): ExperienceLevelMessageKey | null {
  const normalized = normalizeEnumToken(raw);
  return EXPERIENCE_KEY_MAP[normalized] ?? null;
}

export function formatFallbackEnumLabel(raw: string): string {
  return raw
    .trim()
    .split(/[_\s]+/)
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
    .join(' ');
}

export type EnterpriseSizeKey = 'micro' | 'small' | 'medium' | 'large';
export type OwnershipTypeKey =
  | 'proprietorship'
  | 'partnership'
  | 'privateLimited'
  | 'llp'
  | 'publicLimited'
  | 'cooperative'
  | 'trust';

const SIZE_KEY_MAP: Readonly<Record<string, EnterpriseSizeKey>> = {
  micro: 'micro',
  small: 'small',
  medium: 'medium',
  large: 'large',
};

const OWNERSHIP_KEY_MAP: Readonly<Record<string, OwnershipTypeKey>> = {
  proprietorship: 'proprietorship',
  partnership: 'partnership',
  private_limited: 'privateLimited',
  'private limited': 'privateLimited',
  llp: 'llp',
  public_limited: 'publicLimited',
  'public limited': 'publicLimited',
  cooperative: 'cooperative',
  trust: 'trust',
};

export const ENTERPRISE_SIZE_ADMIN_KEYS: Readonly<Record<EnterpriseSizeKey, 'sizeMicro' | 'sizeSmall' | 'sizeMedium' | 'sizeLarge'>> = {
  micro: 'sizeMicro',
  small: 'sizeSmall',
  medium: 'sizeMedium',
  large: 'sizeLarge',
};

export const OWNERSHIP_TYPE_ADMIN_KEYS: Readonly<Record<
  OwnershipTypeKey,
  | 'ownershipProprietorship'
  | 'ownershipPartnership'
  | 'ownershipPrivateLimited'
  | 'ownershipLlp'
  | 'ownershipPublicLimited'
  | 'ownershipCooperative'
  | 'ownershipTrust'
>> = {
  proprietorship: 'ownershipProprietorship',
  partnership: 'ownershipPartnership',
  privateLimited: 'ownershipPrivateLimited',
  llp: 'ownershipLlp',
  publicLimited: 'ownershipPublicLimited',
  cooperative: 'ownershipCooperative',
  trust: 'ownershipTrust',
};

export function getEnterpriseSizeKey(raw?: string | null): EnterpriseSizeKey | null {
  return SIZE_KEY_MAP[normalizeEnumToken(raw)] ?? null;
}

export function getOwnershipTypeKey(raw?: string | null): OwnershipTypeKey | null {
  return OWNERSHIP_KEY_MAP[normalizeEnumToken(raw)] ?? null;
}
