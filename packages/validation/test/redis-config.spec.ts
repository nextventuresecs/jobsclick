import { describe, it, expect } from 'vitest';
import {
  resolveRedisConfig,
  validateRedisConfigMatrix,
  formatRedisStartupLog,
  hashRedisHost,
  getRedisClientOptions,
} from '../src/redis-config';

describe('resolveRedisConfig & validateRedisConfigMatrix (INFRA-02 / INFRA-01)', () => {
  const STAGING_BULLMQ = 'rediss://default:secret_bullmq_pass@bullmq-staging.upstash.io:6379/0';
  const STAGING_AUTH = 'rediss://default:secret_auth_pass@auth-staging.upstash.io:6379/0';
  const PROD_BULLMQ = 'rediss://default:secret_prod_bull@bullmq-prod.upstash.io:6379/0';
  const PROD_AUTH = 'rediss://default:secret_prod_auth@auth-prod.upstash.io:6379/0';

  const validStagingEnv = {
    NODE_ENV: 'production',
    APP_ENV: 'staging',
    REDIS_URL_BULLMQ: STAGING_BULLMQ,
    REDIS_URL_AUTH: STAGING_AUTH,
    REDIS_RESOURCE_ID_BULLMQ: 'staging-bullmq-1',
    REDIS_RESOURCE_ID_AUTH: 'staging-auth-1',
  };

  const validProdEnv = {
    NODE_ENV: 'production',
    APP_ENV: 'production',
    REDIS_URL_BULLMQ: PROD_BULLMQ,
    REDIS_URL_AUTH: PROD_AUTH,
    REDIS_RESOURCE_ID_BULLMQ: 'prod-bullmq-1',
    REDIS_RESOURCE_ID_AUTH: 'prod-auth-1',
  };

  it('allows generic REDIS_URL fallback in development', () => {
    const bullmq = resolveRedisConfig({ NODE_ENV: 'development', REDIS_URL: 'redis://localhost:6380' }, 'bullmq');
    const auth = resolveRedisConfig({ NODE_ENV: 'development', REDIS_URL: 'redis://localhost:6380' }, 'auth');
    expect(bullmq.url).toBe('redis://localhost:6380');
    expect(auth.url).toBe('redis://localhost:6380');
    expect(bullmq.isMock).toBe(false);
    expect(auth.isMock).toBe(false);
  });

  it('returns mock config in test env when USE_MOCK_REDIS is not false', () => {
    const res = resolveRedisConfig({ NODE_ENV: 'test' }, 'bullmq');
    expect(res.isMock).toBe(true);
    expect(res.hostHash).toBe('mock0000');
  });

  it('resolves distinct bullmq and auth configs in staging and production', () => {
    expect(validateRedisConfigMatrix(validStagingEnv)).toEqual([]);
    expect(validateRedisConfigMatrix(validProdEnv)).toEqual([]);

    const bullmq = resolveRedisConfig(validStagingEnv, 'bullmq');
    const auth = resolveRedisConfig(validStagingEnv, 'auth');
    expect(bullmq.tls).toBe(true);
    expect(auth.tls).toBe(true);
    expect(bullmq.resourceId).toBe('staging-bullmq-1');
    expect(auth.resourceId).toBe('staging-auth-1');
    expect(bullmq.hostHash).not.toBe(auth.hostHash);
  });

  it('rejects generic REDIS_URL fallback in staging/production when role URL is missing', () => {
    const errors = validateRedisConfigMatrix({
      NODE_ENV: 'production',
      APP_ENV: 'staging',
      REDIS_URL: STAGING_BULLMQ,
    });
    expect(errors).toEqual(
      expect.arrayContaining([
        expect.stringContaining('REDIS_URL_BULLMQ must be set in staging'),
        expect.stringContaining('REDIS_URL_AUTH must be set in staging'),
      ]),
    );
  });

  it('rejects plaintext redis:// and localhost/127.0.0.1/::1 in strict envs', () => {
    expect(() =>
      resolveRedisConfig({ ...validStagingEnv, REDIS_URL_BULLMQ: 'redis://bullmq-staging.upstash.io:6379' }, 'bullmq'),
    ).toThrow(/must start with rediss:\/\//);

    for (const localHost of ['localhost', '127.0.0.1', '[::1]']) {
      expect(() =>
        resolveRedisConfig({ ...validProdEnv, REDIS_URL_AUTH: `rediss://default:pass@${localHost}:6379` }, 'auth'),
      ).toThrow(/must not point to localhost/);
    }
  });

  it('rejects USE_MOCK_REDIS, VITEST, and REDIS_ALLOW_PLAINTEXT in strict envs', () => {
    expect(() => resolveRedisConfig({ ...validStagingEnv, USE_MOCK_REDIS: 'true' }, 'bullmq')).toThrow(
      /Mock Redis and test runners are strictly forbidden/,
    );
    expect(() => resolveRedisConfig({ ...validStagingEnv, VITEST: 'true' }, 'bullmq')).toThrow(
      /Mock Redis and test runners are strictly forbidden/,
    );
    expect(() => resolveRedisConfig({ ...validProdEnv, REDIS_ALLOW_PLAINTEXT: '1' }, 'auth')).toThrow(
      /REDIS_ALLOW_PLAINTEXT is strictly forbidden/,
    );
  });

  it('rejects mismatched REDIS_RESOURCE_ID_<ROLE> prefix (e.g. prod tag in staging)', () => {
    expect(() =>
      resolveRedisConfig({ ...validStagingEnv, REDIS_RESOURCE_ID_BULLMQ: 'prod-bullmq-1' }, 'bullmq'),
    ).toThrow(/REDIS_RESOURCE_ID_BULLMQ must start with 'staging-' in staging/);

    expect(() =>
      resolveRedisConfig({ ...validProdEnv, REDIS_RESOURCE_ID_AUTH: 'staging-auth-1' }, 'auth'),
    ).toThrow(/REDIS_RESOURCE_ID_AUTH must start with 'prod-' in production/);
  });

  it('rejects shared Redis host/db or identical resource tags between bullmq and auth in strict envs', () => {
    const sameHostErrors = validateRedisConfigMatrix({
      ...validStagingEnv,
      REDIS_URL_AUTH: STAGING_BULLMQ,
    });
    expect(sameHostErrors).toContain(
      'REDIS_URL_BULLMQ and REDIS_URL_AUTH must not target the same Redis host and database in production/staging',
    );

    const sameTagErrors = validateRedisConfigMatrix({
      ...validStagingEnv,
      REDIS_RESOURCE_ID_AUTH: 'staging-bullmq-1',
    });
    expect(sameTagErrors).toContain(
      'REDIS_RESOURCE_ID_BULLMQ and REDIS_RESOURCE_ID_AUTH must differ in production/staging',
    );
  });

  it('never leaks raw Redis URLs, passwords, or hostnames in thrown errors or startup logs', () => {
    const secretUrl = 'rediss://default:SUPER_SECRET_PASSWORD_999@secret-host.upstash.io:6379';
    try {
      resolveRedisConfig({ ...validStagingEnv, REDIS_URL_BULLMQ: secretUrl.replace('rediss://', 'redis://') }, 'bullmq');
    } catch (err) {
      const msg = (err as Error).message;
      expect(msg).not.toContain('SUPER_SECRET_PASSWORD_999');
      expect(msg).not.toContain('secret-host.upstash.io');
    }

    try {
      resolveRedisConfig({ ...validStagingEnv, REDIS_URL_BULLMQ: 'not-a-url-secret-token' }, 'bullmq');
    } catch (err) {
      const msg = (err as Error).message;
      expect(msg).not.toContain('not-a-url-secret-token');
    }

    const resolved = resolveRedisConfig(validStagingEnv, 'bullmq');
    const logLine = formatRedisStartupLog(resolved);
    expect(logLine).toContain('staging-bullmq-1');
    expect(logLine).toContain(hashRedisHost('bullmq-staging.upstash.io'));
    expect(logLine).not.toContain('secret_bullmq_pass');
    expect(logLine).not.toContain('bullmq-staging.upstash.io');
  });

  it('separates producer vs worker client options under QUEUE_PRODUCER_STRICT (INFRA-03)', () => {
    const resolved = resolveRedisConfig(validProdEnv, 'bullmq');

    const workerOpts = getRedisClientOptions(resolved, 'worker');
    expect(workerOpts.maxRetriesPerRequest).toBeNull();
    expect(workerOpts.enableReadyCheck).toBe(false);

    const legacyProducerOpts = getRedisClientOptions(resolved, 'producer', {});
    expect(legacyProducerOpts.maxRetriesPerRequest).toBeNull();
    expect(legacyProducerOpts.enableOfflineQueue).toBeUndefined();

    const strictProducerOpts = getRedisClientOptions(resolved, 'producer', { QUEUE_PRODUCER_STRICT: 'true' });
    expect(strictProducerOpts.enableOfflineQueue).toBe(false);
    expect(strictProducerOpts.maxRetriesPerRequest).toBe(2);
    expect(strictProducerOpts.connectTimeout).toBe(2000);
    expect(strictProducerOpts.enableReadyCheck).toBe(true);
    expect(strictProducerOpts.retryStrategy(1)).toBeGreaterThanOrEqual(200);
  });

  it('rejects cache sharing host+db or resource ID with bullmq or auth in staging/prod (CACHE-01)', () => {
    const baseWithCache = {
      ...validStagingEnv,
      REDIS_URL_CACHE: 'rediss://:secret_cache_pass@cache-staging.upstash.io:6379',
      REDIS_RESOURCE_ID_CACHE: 'staging-cache-1',
    };

    expect(validateRedisConfigMatrix(baseWithCache)).toEqual([]);

    const sharedHostWithBullmq = validateRedisConfigMatrix({
      ...baseWithCache,
      REDIS_URL_CACHE: validStagingEnv.REDIS_URL_BULLMQ,
    });
    expect(sharedHostWithBullmq).toContain(
      'REDIS_URL_BULLMQ and REDIS_URL_CACHE must not target the same Redis host and database in production/staging',
    );

    const sharedHostWithAuth = validateRedisConfigMatrix({
      ...baseWithCache,
      REDIS_URL_CACHE: validStagingEnv.REDIS_URL_AUTH,
    });
    expect(sharedHostWithAuth).toContain(
      'REDIS_URL_AUTH and REDIS_URL_CACHE must not target the same Redis host and database in production/staging',
    );

    const sharedTagWithBullmq = validateRedisConfigMatrix({
      ...baseWithCache,
      REDIS_RESOURCE_ID_CACHE: 'staging-bullmq-1',
    });
    expect(sharedTagWithBullmq).toContain(
      'REDIS_RESOURCE_ID_BULLMQ and REDIS_RESOURCE_ID_CACHE must differ in production/staging',
    );

    const sharedTagWithAuth = validateRedisConfigMatrix({
      ...baseWithCache,
      REDIS_RESOURCE_ID_CACHE: 'staging-auth-1',
    });
    expect(sharedTagWithAuth).toContain(
      'REDIS_RESOURCE_ID_AUTH and REDIS_RESOURCE_ID_CACHE must differ in production/staging',
    );
  });
});
