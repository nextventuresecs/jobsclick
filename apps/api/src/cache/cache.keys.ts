import { getAppEnv } from '@indian-job-portal/validation';

export interface CacheKeyParts {
  readonly domain: string;
  readonly version: number | string;
  readonly id: string;
  readonly env?: string;
}

const SAFE_SEGMENT_RE = /^[a-z0-9][a-z0-9._:-]{0,127}$/i;
const EMAIL_LIKE_RE = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/;
const PHONE_LIKE_RE = /(?:^|[^0-9])(?:\+?91)?[6-9][0-9]{9}(?:$|[^0-9])/;
const MAX_KEY_LENGTH = 256;

/**
 * Builds an environment-isolated cache key:
 * `jobsclick:{env}:{domain}:{version}:{id}`
 *
 * Rejects whitespace, raw email addresses, and raw phone numbers in keys.
 */
export function buildCacheKey(parts: CacheKeyParts): string {
  const envName = (parts.env ?? getAppEnv()).trim().toLowerCase();
  const domain = parts.domain.trim().toLowerCase();
  const version = typeof parts.version === 'number' ? `v${parts.version}` : parts.version.trim().toLowerCase();
  const id = parts.id.trim();

  if (!SAFE_SEGMENT_RE.test(envName)) {
    throw new Error(`Invalid cache key env segment: "${envName}"`);
  }
  if (!SAFE_SEGMENT_RE.test(domain)) {
    throw new Error(`Invalid cache key domain segment: "${domain}"`);
  }
  if (!SAFE_SEGMENT_RE.test(version)) {
    throw new Error(`Invalid cache key version segment: "${version}"`);
  }
  if (!id || /\s/.test(id)) {
    throw new Error('Cache key id must be non-empty and contain no whitespace');
  }
  if (EMAIL_LIKE_RE.test(id) || PHONE_LIKE_RE.test(id)) {
    throw new Error('Cache key id must not contain raw email or phone PII');
  }

  const key = `jobsclick:${envName}:${domain}:${version}:${id}`;
  if (key.length > MAX_KEY_LENGTH) {
    throw new Error(`Cache key exceeds maximum length (${MAX_KEY_LENGTH}): ${key.length}`);
  }
  return key;
}
