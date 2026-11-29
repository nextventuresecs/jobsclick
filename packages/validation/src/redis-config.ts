import { getAppEnv, isStrictEnv, type AppEnv } from './runtime-env';

export type RedisRole = 'bullmq' | 'auth' | 'cache';

export interface ResolvedRedisConfig {
  role: RedisRole;
  url: string;
  tls: boolean;
  resourceId: string | null;
  hostHash: string;
  db: string;
  isMock: boolean;
  appEnv: AppEnv;
}

const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '::1', '[::1]']);

const ROLE_URL_ENV: Record<RedisRole, string> = {
  bullmq: 'REDIS_URL_BULLMQ',
  auth: 'REDIS_URL_AUTH',
  cache: 'REDIS_URL_CACHE',
};

const ROLE_RESOURCE_ENV: Record<RedisRole, string> = {
  bullmq: 'REDIS_RESOURCE_ID_BULLMQ',
  auth: 'REDIS_RESOURCE_ID_AUTH',
  cache: 'REDIS_RESOURCE_ID_CACHE',
};

const ROLE_DEFAULT_LOCAL_URL: Record<RedisRole, string> = {
  bullmq: 'redis://localhost:6379',
  auth: 'redis://127.0.0.1:6379',
  cache: 'redis://localhost:6379',
};

/**
 * Returns an 8-character deterministic hex hash of the Redis hostname (browser-safe,
 * no Node built-ins) so logs and errors can correlate endpoints without exposing raw hosts.
 */
export function hashRedisHost(host: string): string {
  const norm = host.trim().toLowerCase();
  let h1 = 0x811c9dc5;
  for (let i = 0; i < norm.length; i += 1) {
    h1 ^= norm.charCodeAt(i);
    h1 = Math.imul(h1, 0x01000193);
  }
  return (h1 >>> 0).toString(16).padStart(8, '0');
}

function getExpectedResourcePrefix(appEnv: AppEnv): string | null {
  if (appEnv === 'staging') return 'staging-';
  if (appEnv === 'production') return 'prod-';
  return null;
}

function isTruthyFlag(val: string | undefined): boolean {
  if (!val) return false;
  const norm = val.trim().toLowerCase();
  return norm === '1' || norm === 'true';
}

/**
 * Central Redis configuration resolver for all platform roles ('bullmq' | 'auth' | 'cache').
 *
 * - In staging/production (strict):
 *   - Role-specific URL env var (e.g. REDIS_URL_BULLMQ, REDIS_URL_AUTH) is required; no fallback to REDIS_URL.
 *   - URL must be parseable, use rediss://, and must not target localhost/127.0.0.1/::1.
 *   - USE_MOCK_REDIS and REDIS_ALLOW_PLAINTEXT are strictly rejected.
 *   - REDIS_RESOURCE_ID_<ROLE> is required and its prefix must match APP_ENV ('staging-' or 'prod-').
 * - In development/test (non-strict):
 *   - Falls back to REDIS_URL, then role local default.
 *   - Never includes raw URLs, passwords, or hostnames in thrown errors.
 */
export function resolveRedisConfig(
  env: Record<string, string | undefined>,
  role: RedisRole,
): ResolvedRedisConfig {
  const appEnv = getAppEnv(env);
  const strict = isStrictEnv(env);
  const urlVar = ROLE_URL_ENV[role];
  const resourceVar = ROLE_RESOURCE_ENV[role];

  if (strict) {
    if (isTruthyFlag(env['USE_MOCK_REDIS']) || Boolean(env['VITEST'])) {
      throw new Error('Mock Redis and test runners are strictly forbidden in strict/production environments');
    }
    if (isTruthyFlag(env['REDIS_ALLOW_PLAINTEXT'])) {
      throw new Error(
        'REDIS_ALLOW_PLAINTEXT is strictly forbidden in production/staging. Insecure TLS override flags are rejected.',
      );
    }
  }

  const isMock =
    !strict &&
    (env['USE_MOCK_REDIS'] === 'true' ||
      env['USE_MOCK_REDIS'] === '1' ||
      (env['USE_MOCK_REDIS'] !== 'false' &&
        env['USE_MOCK_REDIS'] !== '0' &&
        (appEnv === 'test' || Boolean(env['VITEST']))));

  const roleUrl = env[urlVar]?.trim();
  const genericUrl = env['REDIS_URL']?.trim();
  const rawResourceId = env[resourceVar]?.trim() || null;

  if (isMock) {
    return {
      role,
      url: ROLE_DEFAULT_LOCAL_URL[role],
      tls: false,
      resourceId: rawResourceId,
      hostHash: 'mock0000',
      db: '0',
      isMock: true,
      appEnv,
    };
  }

  let effectiveUrl: string;
  if (strict) {
    if (!roleUrl) {
      throw new Error(`${urlVar} must be set in ${appEnv}`);
    }
    effectiveUrl = roleUrl;
  } else {
    effectiveUrl = roleUrl || genericUrl || ROLE_DEFAULT_LOCAL_URL[role];
  }

  let parsed: URL;
  try {
    parsed = new URL(effectiveUrl);
  } catch {
    throw new Error(`${urlVar} is not a valid Redis URL`);
  }

  if (parsed.protocol !== 'redis:' && parsed.protocol !== 'rediss:') {
    throw new Error(`${urlVar} must use redis:// or rediss:// protocol`);
  }

  const host = parsed.hostname.toLowerCase();
  if (!host) {
    throw new Error(`${urlVar} must include a valid hostname`);
  }

  if (strict && LOCAL_HOSTS.has(host)) {
    throw new Error(`${urlVar} must not point to localhost, 127.0.0.1, or ::1 in ${appEnv}`);
  }

  const tls = parsed.protocol === 'rediss:';
  if (strict && !tls) {
    throw new Error(`${urlVar} must start with rediss:// in ${appEnv}`);
  }

  const expectedPrefix = getExpectedResourcePrefix(appEnv);
  if (expectedPrefix) {
    if (!rawResourceId) {
      throw new Error(`${resourceVar} must be set in ${appEnv}`);
    }
    if (!rawResourceId.startsWith(expectedPrefix)) {
      throw new Error(`${resourceVar} must start with '${expectedPrefix}' in ${appEnv}`);
    }
  }

  const dbSegment = parsed.pathname.replace(/^\//, '').split('/')[0] || '0';

  return {
    role,
    url: effectiveUrl,
    tls,
    resourceId: rawResourceId,
    hostHash: hashRedisHost(host),
    db: dbSegment,
    isMock: false,
    appEnv,
  };
}

/**
 * Validates all required Redis roles and cross-role isolation invariants.
 * Returns an array of human-readable error strings (never containing secrets or URLs).
 */
export function validateRedisConfigMatrix(
  env: Record<string, string | undefined>,
  options?: { requireAuth?: boolean; requireBullmq?: boolean; requireCache?: boolean },
): string[] {
  const errors: string[] = [];
  const strict = isStrictEnv(env);
  const requireBullmq = options?.requireBullmq ?? true;
  const requireAuth = options?.requireAuth ?? true;
  const requireCache = options?.requireCache ?? Boolean(env['REDIS_URL_CACHE']?.trim());

  let bullmqCfg: ResolvedRedisConfig | null = null;
  let authCfg: ResolvedRedisConfig | null = null;
  let cacheCfg: ResolvedRedisConfig | null = null;

  if (requireBullmq) {
    try {
      bullmqCfg = resolveRedisConfig(env, 'bullmq');
    } catch (err) {
      errors.push(err instanceof Error ? err.message : String(err));
    }
  }

  if (requireAuth) {
    try {
      authCfg = resolveRedisConfig(env, 'auth');
    } catch (err) {
      errors.push(err instanceof Error ? err.message : String(err));
    }
  }

  if (requireCache) {
    try {
      cacheCfg = resolveRedisConfig(env, 'cache');
    } catch (err) {
      errors.push(err instanceof Error ? err.message : String(err));
    }
  }

  if (strict) {
    const active: Array<{ cfg: ResolvedRedisConfig; urlEnv: string; idEnv: string }> = [];
    if (bullmqCfg && !bullmqCfg.isMock) {
      active.push({ cfg: bullmqCfg, urlEnv: 'REDIS_URL_BULLMQ', idEnv: 'REDIS_RESOURCE_ID_BULLMQ' });
    }
    if (authCfg && !authCfg.isMock) {
      active.push({ cfg: authCfg, urlEnv: 'REDIS_URL_AUTH', idEnv: 'REDIS_RESOURCE_ID_AUTH' });
    }
    if (cacheCfg && !cacheCfg.isMock) {
      active.push({ cfg: cacheCfg, urlEnv: 'REDIS_URL_CACHE', idEnv: 'REDIS_RESOURCE_ID_CACHE' });
    }

    for (let i = 0; i < active.length; i++) {
      for (let j = i + 1; j < active.length; j++) {
        const a = active[i];
        const b = active[j];
        if (!a || !b) continue;
        if (a.cfg.resourceId && b.cfg.resourceId && a.cfg.resourceId === b.cfg.resourceId) {
          errors.push(`${a.idEnv} and ${b.idEnv} must differ in production/staging`);
        }
        if (a.cfg.hostHash === b.cfg.hostHash && a.cfg.db === b.cfg.db) {
          errors.push(
            `${a.urlEnv} and ${b.urlEnv} must not target the same Redis host and database in production/staging`,
          );
        }
      }
    }
  }

  return errors;
}

/**
 * Formats a secret-free startup log line for a resolved Redis role.
 */
export function formatRedisStartupLog(resolved: ResolvedRedisConfig): string {
  return `[Redis:${resolved.role}] resourceId=${resolved.resourceId ?? 'local'} hostHash=${resolved.hostHash} tls=${resolved.tls} mock=${resolved.isMock}`;
}

export type RedisClientType = 'producer' | 'worker';

export interface RedisClientOptions {
  maxRetriesPerRequest: number | null;
  enableReadyCheck: boolean;
  enableOfflineQueue?: boolean;
  connectTimeout?: number;
  tls?: Record<string, never>;
  retryStrategy: (times: number) => number;
}

/**
 * Separates BullMQ producer vs worker ioredis connection policies (INFRA-03).
 * - Worker: always uses maxRetriesPerRequest: null (required by BullMQ blocking commands).
 * - Producer: when QUEUE_PRODUCER_STRICT=true, disables offline queue buffering,
 *   caps maxRetriesPerRequest, sets connectTimeout, and uses jittered backoff.
 */
export function getRedisClientOptions(
  resolved: ResolvedRedisConfig,
  clientType: RedisClientType,
  env: Record<string, string | undefined> = {},
): RedisClientOptions {
  const tls = resolved.tls ? {} : undefined;

  if (clientType === 'worker') {
    return {
      maxRetriesPerRequest: null,
      enableReadyCheck: false,
      tls,
      retryStrategy: (times: number) => Math.min(times * 200, 5000),
    };
  }

  const strictProducer = isTruthyFlag(env['QUEUE_PRODUCER_STRICT']);
  if (!strictProducer) {
    return {
      maxRetriesPerRequest: null,
      enableReadyCheck: false,
      tls,
      retryStrategy: (times: number) => Math.min(times * 200, 5000),
    };
  }

  return {
    enableOfflineQueue: false,
    maxRetriesPerRequest: 2,
    connectTimeout: 2000,
    enableReadyCheck: true,
    tls,
    retryStrategy: (times: number) => Math.min(times * 200, 5000) + Math.floor(Math.random() * 150),
  };
}
