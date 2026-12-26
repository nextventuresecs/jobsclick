export interface SeekerFeatureFlags {
  readonly seekerProfileV2: boolean;
  readonly publicPortfolio: boolean;
  readonly profileShare: boolean;
  readonly resumeAutofill: boolean;
  readonly socialPosts: boolean;
}

export const DEFAULT_FEATURE_FLAGS: SeekerFeatureFlags = {
  seekerProfileV2: false,
  publicPortfolio: false,
  profileShare: false,
  resumeAutofill: false,
  socialPosts: false,
};

function isEnabled(value: string | undefined): boolean {
  return (value ?? '').trim().toLowerCase() === 'true';
}

/**
 * Server-side feature flags (all default to false).
 * Call only from Server Components or Route Handlers.
 */
export function getServerFeatureFlags(): SeekerFeatureFlags {
  return {
    seekerProfileV2: isEnabled(process.env['FEATURE_SEEKER_PROFILE_V2']),
    publicPortfolio: isEnabled(process.env['FEATURE_PUBLIC_PORTFOLIO']),
    profileShare: isEnabled(process.env['FEATURE_PROFILE_SHARE']),
    resumeAutofill: isEnabled(process.env['FEATURE_RESUME_AUTOFILL']),
    socialPosts: isEnabled(process.env['FEATURE_SOCIAL_POSTS']),
  };
}
