import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import RedisMock from 'ioredis-mock';
import { validateRedisConfigMatrix } from '@indian-job-portal/validation';
import {
  CacheService,
  MAX_MGET_KEYS,
  applyTtlJitter,
  type CacheRedisLike,
} from '../src/cache/cache.service.js';
import { buildCacheKey } from '../src/cache/cache.keys.js';

describe('CACHE-01: CacheService & Key Foundation', () => {
  const origEnv = { ...process.env };

  beforeEach(() => {
    process.env = { ...origEnv };
    process.env['CACHE_ENABLED'] = 'true';
    delete process.env['CACHE_OP_TIMEOUT_MS'];
    delete process.env['CACHE_MAX_PAYLOAD_BYTES'];
  });

  afterEach(() => {
    process.env = { ...origEnv };
  });

  it('performs get/set/del and tracks hit/miss metrics', async () => {
    const redis = new RedisMock() as unknown as CacheRedisLike;
    const cache = new CacheService(redis);
    const key = buildCacheKey({ domain: 'loc', version: 1, id: 'states', env: 'test' });

    expect(await cache.get(key)).toBeNull();
    expect(await cache.set(key, [{ code: 27 }], 60)).toBe(true);
    expect(await cache.get(key)).toEqual([{ code: 27 }]);
    expect(await cache.del(key)).toBe(1);
    expect(await cache.get(key)).toBeNull();

    const m = cache.getMetrics();
    expect(m.hits).toBe(1);
    expect(m.misses).toBe(2);
    expect(m.sets).toBe(1);
    expect(m.dels).toBe(1);
  });

  it('expires entries after TTL', async () => {
    const redis = new RedisMock() as unknown as CacheRedisLike;
    const cache = new CacheService(redis);
    const key = buildCacheKey({ domain: 'job', version: 1, id: 'slug-1', env: 'test' });

    await cache.set(key, { title: 'Dev' }, 1, { jitterRatio: 0 });
    expect(await cache.get(key)).toEqual({ title: 'Dev' });

    await new Promise((r) => setTimeout(r, 1100));
    expect(await cache.get(key)).toBeNull();
  });

  it('applies bounded TTL jitter', () => {
    expect(applyTtlJitter(100, 0.1, () => 0)).toBe(90);
    expect(applyTtlJitter(100, 0.1, () => 1)).toBe(110);
    expect(applyTtlJitter(1, 0.5, () => 0)).toBe(1);
  });

  it('falls back gracefully on Redis errors and op timeouts', async () => {
    process.env['CACHE_OP_TIMEOUT_MS'] = '50';
    const failingClient: CacheRedisLike = {
      get: vi.fn().mockRejectedValue(new Error('ECONNREFUSED')),
      set: vi.fn().mockRejectedValue(new Error('ECONNREFUSED')),
      del: vi.fn().mockRejectedValue(new Error('ECONNREFUSED')),
      mget: vi.fn().mockImplementation(() => new Promise((r) => setTimeout(() => r([]), 200))),
    };
    const cache = new CacheService(failingClient);
    const key = buildCacheKey({ domain: 'loc', version: 1, id: 'states', env: 'test' });

    expect(await cache.get(key)).toBeNull();
    expect(await cache.set(key, { ok: true }, 60)).toBe(false);
    expect(await cache.del(key)).toBe(0);
    expect((await cache.mget([key])).size).toBe(0);

    const loader = vi.fn().mockResolvedValue({ fromDb: true });
    expect(await cache.getOrSet(key, 60, loader)).toEqual({ fromDb: true });
    expect(loader).toHaveBeenCalledTimes(1);

    const m = cache.getMetrics();
    expect(m.errors).toBeGreaterThanOrEqual(4);
    expect(m.timeouts).toBeGreaterThanOrEqual(1);
  });

  it('ignores corrupt JSON and mismatched schema versions', async () => {
    const rawStore = new Map<string, string>();
    const client: CacheRedisLike = {
      get: async (k) => rawStore.get(k) ?? null,
      set: async (k, v) => {
        rawStore.set(k, v);
        return 'OK';
      },
      del: async (...ks) => ks.filter((k) => rawStore.delete(k)).length,
      mget: async (...ks) => ks.map((k) => rawStore.get(k) ?? null),
    };
    const cache = new CacheService(client);
    const kCorrupt = buildCacheKey({ domain: 'job', version: 1, id: 'corrupt', env: 'test' });
    const kOld = buildCacheKey({ domain: 'job', version: 2, id: 'old-ver', env: 'test' });

    rawStore.set(kCorrupt, '{not-valid-json');
    rawStore.set(kOld, JSON.stringify({ v: 1, data: { stale: true } }));

    expect(await cache.get(kCorrupt)).toBeNull();
    expect(await cache.get(kOld, { version: 2 })).toBeNull();
    expect((await cache.mget([kCorrupt, kOld], { version: 2 })).size).toBe(0);
  });

  it('coalesces concurrent misses into a single loader execution', async () => {
    const redis = new RedisMock() as unknown as CacheRedisLike;
    const cache = new CacheService(redis);
    const key = buildCacheKey({ domain: 'jobs', version: 1, id: 'hot-list', env: 'test' });

    const loader = vi.fn().mockImplementation(async () => {
      await new Promise((r) => setTimeout(r, 30));
      return { items: [1, 2, 3] };
    });

    const results = await Promise.all(
      Array.from({ length: 10 }, () => cache.getOrSet(key, 60, loader)),
    );

    expect(loader).toHaveBeenCalledTimes(1);
    for (const r of results) {
      expect(r).toEqual({ items: [1, 2, 3] });
    }
    expect(cache.getMetrics().coalesced).toBe(9);
  });

  it('enforces bounded mget limit and oversize payload limit', async () => {
    process.env['CACHE_MAX_PAYLOAD_BYTES'] = '1024';
    const redis = new RedisMock() as unknown as CacheRedisLike;
    const cache = new CacheService(redis);

    const tooManyKeys = Array.from({ length: MAX_MGET_KEYS + 1 }, (_, i) =>
      buildCacheKey({ domain: 'job', version: 1, id: `k-${i}`, env: 'test' }),
    );
    await expect(cache.mget(tooManyKeys)).rejects.toThrow(/MAX_MGET_KEYS/);

    const key = buildCacheKey({ domain: 'job', version: 1, id: 'big', env: 'test' });
    const huge = { text: 'x'.repeat(2048) };
    expect(await cache.set(key, huge, 60)).toBe(false);
    expect(await cache.get(key)).toBeNull();
    expect(cache.getMetrics().oversizeSkipped).toBe(1);
  });

  it('provides exact no-cache parity when CACHE_ENABLED=false', async () => {
    process.env['CACHE_ENABLED'] = 'false';
    const redis = new RedisMock() as unknown as CacheRedisLike;
    const spyGet = vi.spyOn(redis, 'get');
    const spySet = vi.spyOn(redis, 'set');
    const cache = new CacheService(redis);

    expect(cache.isEnabled()).toBe(false);
    const key = buildCacheKey({ domain: 'loc', version: 1, id: 'states', env: 'test' });
    let calls = 0;
    const v1 = await cache.getOrSet(key, 60, async () => ++calls);
    const v2 = await cache.getOrSet(key, 60, async () => ++calls);

    expect(v1).toBe(1);
    expect(v2).toBe(2);
    expect(spyGet).not.toHaveBeenCalled();
    expect(spySet).not.toHaveBeenCalled();
  });

  it('isolates keys by environment and rejects raw email/phone PII in keys', () => {
    const devKey = buildCacheKey({ domain: 'job', version: 1, id: 'slug-1', env: 'development' });
    const prodKey = buildCacheKey({ domain: 'job', version: 1, id: 'slug-1', env: 'production' });
    expect(devKey).toBe('jobsclick:development:job:v1:slug-1');
    expect(prodKey).toBe('jobsclick:production:job:v1:slug-1');
    expect(devKey).not.toBe(prodKey);

    expect(() =>
      buildCacheKey({ domain: 'emp', version: 1, id: 'user@example.com', env: 'test' }),
    ).toThrow(/PII/);
    expect(() =>
      buildCacheKey({ domain: 'emp', version: 1, id: '9876543210', env: 'test' }),
    ).toThrow(/PII/);
    // 6-digit pincode is allowed
    expect(buildCacheKey({ domain: 'loc', version: 1, id: 'pin:400001', env: 'test' })).toBe(
      'jobsclick:test:loc:v1:pin:400001',
    );
  });

  it('enforces cache Redis isolation from bullmq and auth in strict environments', () => {
    const errors = validateRedisConfigMatrix({
      APP_ENV: 'staging',
      NODE_ENV: 'production',
      REDIS_URL_BULLMQ: 'rediss://default:pass1@bullmq.upstash.io:6379/0',
      REDIS_RESOURCE_ID_BULLMQ: 'staging-bullmq-1',
      REDIS_URL_AUTH: 'rediss://default:pass2@auth.upstash.io:6379/0',
      REDIS_RESOURCE_ID_AUTH: 'staging-auth-1',
      REDIS_URL_CACHE: 'rediss://default:pass2@auth.upstash.io:6379/0',
      REDIS_RESOURCE_ID_CACHE: 'staging-auth-1',
    });

    expect(errors.some((e) => e.includes('REDIS_RESOURCE_ID_AUTH and REDIS_RESOURCE_ID_CACHE'))).toBe(true);
    expect(errors.some((e) => e.includes('REDIS_URL_AUTH and REDIS_URL_CACHE'))).toBe(true);
  });

  it('defaults CACHE_ENABLED and domain flags to false when unset', () => {
    delete process.env['CACHE_ENABLED'];
    delete process.env['CACHE_PUBLIC_JOBS_ENABLED'];
    const redis = new RedisMock() as unknown as CacheRedisLike;
    const cache = new CacheService(redis);
    expect(cache.isEnabled()).toBe(false);
    expect(cache.isDomainEnabled('CACHE_PUBLIC_JOBS_ENABLED')).toBe(false);

    process.env['CACHE_ENABLED'] = 'true';
    expect(cache.isEnabled()).toBe(true);
    expect(cache.isDomainEnabled('CACHE_PUBLIC_JOBS_ENABLED')).toBe(false);

    process.env['CACHE_PUBLIC_JOBS_ENABLED'] = 'true';
    expect(cache.isDomainEnabled('CACHE_PUBLIC_JOBS_ENABLED')).toBe(true);
  });

  it('falls back to DB cleanly when Redis disconnects mid-run', async () => {
    let redisAlive = true;
    const store = new Map<string, string>();
    const flakyRedis: CacheRedisLike = {
      async get(k) {
        if (!redisAlive) throw new Error('Connection is closed');
        return store.get(k) ?? null;
      },
      async set(k, v) {
        if (!redisAlive) throw new Error('Connection is closed');
        store.set(k, v);
        return 'OK';
      },
      async del(...keys) {
        if (!redisAlive) throw new Error('Connection is closed');
        let n = 0;
        for (const k of keys) if (store.delete(k)) n++;
        return n;
      },
      async mget(...keys) {
        if (!redisAlive) throw new Error('Connection is closed');
        return keys.map((k) => store.get(k) ?? null);
      },
    };

    const cache = new CacheService(flakyRedis);
    const key = buildCacheKey({ domain: 'job', version: 1, id: 'mid-run-drop', env: 'test' });
    let dbCalls = 0;
    const loader = async () => {
      dbCalls++;
      return { id: 'j1', calls: dbCalls };
    };

    // Warm hit while Redis is up
    expect(await cache.getOrSet(key, 60, loader)).toEqual({ id: 'j1', calls: 1 });
    expect(await cache.getOrSet(key, 60, loader)).toEqual({ id: 'j1', calls: 1 });
    expect(dbCalls).toBe(1);

    // Simulate Redis stopping mid-run
    redisAlive = false;
    expect(await cache.getOrSet(key, 60, loader)).toEqual({ id: 'j1', calls: 2 });
    expect(dbCalls).toBe(2);
    expect(cache.getMetrics().errors).toBeGreaterThan(0);
  });
});
