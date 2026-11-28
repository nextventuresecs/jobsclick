import { describe, it, expect } from 'vitest';
import { validateStagingTripwire, FORBIDDEN_PRODUCTION_PROJECT_REF } from '../src/staging-tripwire';

describe('validateStagingTripwire (INFRA-07 environment isolation)', () => {
  const validStaging: Record<string, string> = {
    APP_ENV: 'staging',
    DATABASE_URL: 'postgresql://postgres.afxgvtfaofpnlhdsexnp:pw@aws-0.supabase.com:5432/postgres',
    SUPABASE_URL: 'https://afxgvtfaofpnlhdsexnp.supabase.co',
    WEB_URL: 'https://staging.jobsclick.live',
    APP_URL: 'https://staging.jobsclick.live',
    API_URL: 'https://api-staging.jobsclick.live',
    RAZORPAY_KEY_ID: 'rzp_test_1234567890',
    SENTRY_DSN: 'https://key@sentry.io/123456',
    REDIS_RESOURCE_ID_BULLMQ: 'staging-bullmq-1',
    REDIS_RESOURCE_ID_AUTH: 'staging-auth-1',
    QSTASH_URL: 'https://qstash-us-east-1.upstash.io',
  };

  it('passes for clean staging configuration', () => {
    expect(validateStagingTripwire(validStaging)).toEqual([]);
  });

  it('rejects production REDIS_RESOURCE_ID_* tags in staging', () => {
    const errors = validateStagingTripwire({
      ...validStaging,
      REDIS_RESOURCE_ID_BULLMQ: 'prod-bullmq-1',
      REDIS_RESOURCE_ID_AUTH: 'prod-auth-1',
    });
    expect(errors).toContain("REDIS_RESOURCE_ID_BULLMQ must start with 'staging-' in staging");
    expect(errors).toContain("REDIS_RESOURCE_ID_AUTH must start with 'staging-' in staging");
  });

  it('rejects production API_URL (QStash webhook destination) in staging', () => {
    const errors = validateStagingTripwire({
      ...validStaging,
      API_URL: 'https://api.jobsclick.live',
    });
    expect(errors).toContain('API_URL host must not be a non-staging subdomain in staging');
  });

  it('rejects forbidden production Supabase ref in staging', () => {
    const errors = validateStagingTripwire({
      ...validStaging,
      SUPABASE_URL: `https://${FORBIDDEN_PRODUCTION_PROJECT_REF}.supabase.co`,
    });
    expect(errors).toContain('SUPABASE_URL contains forbidden production project ref in staging');
  });

  it('rejects non-https or invalid QSTASH_URL in staging', () => {
    expect(validateStagingTripwire({ ...validStaging, QSTASH_URL: 'http://qstash.local' })).toContain(
      'QSTASH_URL must use https:// in staging',
    );
    expect(validateStagingTripwire({ ...validStaging, QSTASH_URL: 'not-a-url' })).toContain(
      'QSTASH_URL is an invalid URL format in staging',
    );
  });
});
