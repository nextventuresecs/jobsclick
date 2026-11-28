import { describe, it, expect } from 'vitest';
import { validateEnv, isStrictEnv } from '../src/config/env.js';

describe('Worker Environment Configuration (Phase 1.1 Remediation)', () => {
  const baseValidProd = {
    NODE_ENV: 'production',
    REDIS_URL_BULLMQ: 'rediss://default:token@remote-redis.upstash.io:6379',
    REDIS_RESOURCE_ID_BULLMQ: 'prod-bullmq-1',
    SUPABASE_URL: 'https://test-project.supabase.co',
    SUPABASE_SERVICE_ROLE_KEY: 'valid_service_role_key_for_production_workers_not_placeholder',
    APP_URL: 'https://example.com',
    EMAIL_FROM: 'JobsClick Alerts <alerts@example.com>',
  };

  describe('Development & Default Behavior', () => {
    it('provides safe defaults in development mode', () => {
      const env = validateEnv({
        NODE_ENV: 'development',
      });
      expect(env.NODE_ENV).toBe('development');
      expect(env.REDIS_URL).toBe('redis://localhost:6379');
    });

    it('correctly classifies strict vs non-strict environments', () => {
      expect(isStrictEnv('development')).toBe(false);
      expect(isStrictEnv('test')).toBe(false);
      expect(isStrictEnv('production')).toBe(true);
      expect(isStrictEnv('staging')).toBe(true);
      expect(isStrictEnv('')).toBe(true);

      const orig = process.env['NODE_ENV'];
      try {
        delete process.env['NODE_ENV'];
        expect(isStrictEnv()).toBe(true);
      } finally {
        process.env['NODE_ENV'] = orig;
      }
    });
  });

  describe('Production & Staging Fail-Closed Assertions', () => {
    it('accepts completely valid production configuration', () => {
      const env = validateEnv(baseValidProd);
      expect(env.NODE_ENV).toBe('production');
      expect(env.REDIS_URL_BULLMQ).toBe(baseValidProd.REDIS_URL_BULLMQ);
      expect(env.SUPABASE_URL).toBe(baseValidProd.SUPABASE_URL);
    });

    it('fails boot when APP_ENV=production and NODE_ENV=staging', () => {
      expect(() =>
        validateEnv({
          ...baseValidProd,
          APP_ENV: 'production',
          NODE_ENV: 'staging',
        }),
      ).toThrowError(
        /Conflicting environment configuration: APP_ENV=production cannot be combined with NODE_ENV=staging/,
      );
    });

    it('fails boot when APP_ENV=production and NODE_ENV=test', () => {
      expect(() =>
        validateEnv({
          ...baseValidProd,
          APP_ENV: 'production',
          NODE_ENV: 'test',
        }),
      ).toThrowError(
        /Conflicting environment configuration: APP_ENV=production cannot be combined with NODE_ENV=test/,
      );
    });

    it('rejects missing REDIS_URL_BULLMQ in production', () => {
      expect(() =>
        validateEnv({
          ...baseValidProd,
          REDIS_URL_BULLMQ: '',
        }),
      ).toThrowError(/REDIS_URL_BULLMQ must be set/);
    });

    it('rejects localhost REDIS_URL_BULLMQ in production', () => {
      expect(() =>
        validateEnv({
          ...baseValidProd,
          REDIS_URL_BULLMQ: 'rediss://localhost:6379',
        }),
      ).toThrowError(/must not point to localhost/);
    });

    it('rejects plaintext redis:// in production', () => {
      expect(() =>
        validateEnv({
          ...baseValidProd,
          REDIS_URL_BULLMQ: 'redis://remote-redis.upstash.io:6379',
        }),
      ).toThrowError(/REDIS_URL_BULLMQ must start with rediss:\/\//);
    });

    it('rejects REDIS_ALLOW_PLAINTEXT in production/staging (insecure TLS override flags are forbidden)', () => {
      expect(() =>
        validateEnv({
          ...baseValidProd,
          REDIS_ALLOW_PLAINTEXT: '1',
        }),
      ).toThrowError(/REDIS_ALLOW_PLAINTEXT is strictly forbidden/);
    });

    it('rejects DB_ALLOW_INSECURE_TLS in production/staging (insecure TLS override flags are forbidden)', () => {
      expect(() =>
        validateEnv({
          ...baseValidProd,
          DB_ALLOW_INSECURE_TLS: '1',
        }),
      ).toThrowError(/DB_ALLOW_INSECURE_TLS is strictly forbidden/);
    });

    it('permits plaintext redis:// in development mode', () => {
      const env = validateEnv({
        NODE_ENV: 'development',
        REDIS_URL: 'redis://localhost:6379',
      });
      expect(env.REDIS_URL).toBe('redis://localhost:6379');
    });

    it('rejects missing SUPABASE_URL in production', () => {
      expect(() =>
        validateEnv({
          ...baseValidProd,
          SUPABASE_URL: '',
        }),
      ).toThrowError(/SUPABASE_URL must be set/);
    });

    it('rejects localhost SUPABASE_URL in production', () => {
      expect(() =>
        validateEnv({
          ...baseValidProd,
          SUPABASE_URL: 'http://127.0.0.1:54321',
        }),
      ).toThrowError(/must not point to localhost/);
    });

    it('rejects placeholder SUPABASE_SERVICE_ROLE_KEY in production', () => {
      expect(() =>
        validateEnv({
          ...baseValidProd,
          SUPABASE_SERVICE_ROLE_KEY: 'dummy-service-role-key',
        }),
      ).toThrowError(/must be set and not a placeholder/);
    });

    it('rejects USE_MOCK_REDIS in production', () => {
      expect(() =>
        validateEnv({
          ...baseValidProd,
          USE_MOCK_REDIS: 'true',
        }),
      ).toThrowError(/USE_MOCK_REDIS must not be set/);
    });

    it('rejects VITEST in production', () => {
      expect(() =>
        validateEnv({
          ...baseValidProd,
          VITEST: 'true',
        }),
      ).toThrowError(/VITEST must not be set/);
    });
  });

  describe('Test-Mode Safety Gate', () => {
    it('permits local URLs in test mode', () => {
      const env = validateEnv({
        NODE_ENV: 'test',
        REDIS_URL: 'redis://127.0.0.1:6379',
        SUPABASE_URL: 'http://localhost:54321',
      });
      expect(env.REDIS_URL).toBe('redis://127.0.0.1:6379');
      expect(env.SUPABASE_URL).toBe('http://localhost:54321');
    });

    it('rejects unapproved remote URLs in test mode', () => {
      expect(() =>
        validateEnv({
          NODE_ENV: 'test',
          REDIS_URL: 'rediss://unapproved-remote-redis.com:6379',
        }),
      ).toThrowError(/must point to a local host in test mode/);
    });

    it('allows remote URLs in test mode if explicitly listed in TEST_ALLOWED_HOSTS', () => {
      const env = validateEnv({
        NODE_ENV: 'test',
        REDIS_URL: 'rediss://custom-test-redis.com:6379',
        TEST_ALLOWED_HOSTS: 'custom-test-redis.com',
      });
      expect(env.REDIS_URL).toBe('rediss://custom-test-redis.com:6379');
    });
  });

  describe('Staging Tripwire Gate', () => {
    const baseValidStaging = {
      APP_ENV: 'staging',
      REDIS_URL_BULLMQ: 'rediss://default:token@remote-redis.upstash.io:6379',
      REDIS_RESOURCE_ID_BULLMQ: 'staging-bullmq-1',
      SUPABASE_URL: 'https://afxgvtfaofpnlhdsexnp.supabase.co',
      SUPABASE_SERVICE_ROLE_KEY: 'valid_service_role_key_for_production_workers_not_placeholder',
      SENTRY_DSN: 'https://key@sentry.io/123456',
      APP_URL: 'https://staging.jobsclick.live',
      EMAIL_FROM: 'JobsClick Staging Alerts <alerts@staging.jobsclick.live>',
    };

    it('accepts completely valid staging configuration', () => {
      const env = validateEnv(baseValidStaging);
      expect(env.REDIS_URL_BULLMQ).toBe(baseValidStaging.REDIS_URL_BULLMQ);
      expect(env.SUPABASE_URL).toBe(baseValidStaging.SUPABASE_URL);
    });

    it('rejects forbidden production project ref in SUPABASE_URL in staging', () => {
      expect(() =>
        validateEnv({
          ...baseValidStaging,
          SUPABASE_URL: 'https://aspahsnclunutwiqliau.supabase.co',
        }),
      ).toThrowError(/SUPABASE_URL contains forbidden production project ref in staging/);
    });

    it('rejects missing staging project ref in SUPABASE_URL in staging', () => {
      expect(() =>
        validateEnv({
          ...baseValidStaging,
          SUPABASE_URL: 'https://otherproject.supabase.co',
        }),
      ).toThrowError(/SUPABASE_URL must contain staging project ref in staging/);
    });

    it('rejects missing SENTRY_DSN in staging', () => {
      const env = { ...baseValidStaging };
      delete (env as Record<string, string | undefined>)['SENTRY_DSN'];
      expect(() => validateEnv(env)).toThrowError(/SENTRY_DSN must be set in staging/);
    });
  });
});
