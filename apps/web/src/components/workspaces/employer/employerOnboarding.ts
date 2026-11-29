const PLACEHOLDER_COMPANY_NAMES = new Set(['enterprise', 'invited employer']);

export interface CompanyOnboardingFields {
  readonly name?: string | null;
  readonly sector?: string | null;
  readonly city?: string | null;
  readonly district?: string | null;
}

/**
 * Derives whether an employer has completed minimum company onboarding
 * rather than leaving default or bulk-import placeholder values.
 */
export function isCompanyOnboardingComplete(profile: CompanyOnboardingFields): boolean {
  const normalizedName = (profile.name ?? '').trim();
  const normalizedSector = (profile.sector ?? '').trim();
  const normalizedCity = (profile.city ?? '').trim();
  const normalizedDistrict = (profile.district ?? '').trim();

  if (!normalizedName || PLACEHOLDER_COMPANY_NAMES.has(normalizedName.toLowerCase())) {
    return false;
  }

  return Boolean(normalizedSector && normalizedCity && normalizedDistrict);
}
