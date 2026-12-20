import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { NotFoundException } from '@nestjs/common';
import RedisMock from 'ioredis-mock';
import { CacheService, type CacheRedisLike } from '../src/cache/cache.service.js';
import { CacheInvalidationService } from '../src/cache/cache-invalidation.service.js';
import { LocationsService } from '../src/locations/locations.service.js';

describe('CACHE-02 + CACHE-04: Locations Reference Cache & Invalidation', () => {
  const origEnv = { ...process.env };

  const mockRepo = {
    findAllStates: vi.fn(),
    findDistrictsByState: vi.fn(),
    findPincode: vi.fn(),
    findStateByCode: vi.fn(),
    findDistrictById: vi.fn(),
    findDistrictsByIds: vi.fn(),
  };

  beforeEach(() => {
    vi.resetAllMocks();
    process.env = { ...origEnv };
    process.env['CACHE_ENABLED'] = 'true';
    process.env['CACHE_REFERENCE_ENABLED'] = 'true';
  });

  afterEach(() => {
    process.env = { ...origEnv };
  });

  async function createIsolatedCache() {
    const redis = new RedisMock() as unknown as CacheRedisLike & { flushall(): Promise<unknown> };
    await redis.flushall();
    const cache = new CacheService(redis);
    const invalidation = new CacheInvalidationService(cache);
    const service = new LocationsService(mockRepo as never, cache, invalidation);
    return { redis, cache, invalidation, service };
  }

  it('JS-02 recovers after an empty roster is populated without a 24-hour wait', async () => {
    const { service } = await createIsolatedCache();
    mockRepo.findAllStates.mockResolvedValueOnce([]).mockResolvedValueOnce([
      { lgd_code: 23, name_en: 'Madhya Pradesh', name_hi: null, is_ut: false },
    ]);
    expect((await service.getStates()).states).toHaveLength(0);
    expect((await service.getStates()).states).toHaveLength(1);
  });

  it('caches states, districts, and pincode lookups across L1 and Redis', async () => {
    const { cache, invalidation, service } = await createIsolatedCache();

    mockRepo.findAllStates.mockResolvedValue([
      { lgd_code: 27, name_en: 'Maharashtra', name_hi: 'महाराष्ट्र', is_ut: false },
    ]);
    mockRepo.findDistrictsByState.mockResolvedValue([
      {
        id: 'd1',
        lgd_code: 490,
        state_code: 27,
        name_en: 'Mumbai',
        name_hi: 'मुंबई',
        is_active: true,
        source: 'lgd',
      },
    ]);
    mockRepo.findPincode.mockResolvedValue({
      pincode: '400001',
      state_code: 27,
      district_id: 'd1',
      ambiguous: false,
      candidate_district_ids: [],
    });
    mockRepo.findStateByCode.mockResolvedValue({
      lgd_code: 27,
      name_en: 'Maharashtra',
      name_hi: 'महाराष्ट्र',
      is_ut: false,
    });
    mockRepo.findDistrictById.mockResolvedValue({
      id: 'd1',
      lgd_code: 490,
      state_code: 27,
      name_en: 'Mumbai',
      name_hi: 'मुंबई',
      is_active: true,
      source: 'lgd',
    });

    // First call -> DB; second call -> L1 hit
    const s1 = await service.getStates();
    const s2 = await service.getStates();
    expect(s1).toEqual(s2);
    expect(mockRepo.findAllStates).toHaveBeenCalledTimes(1);

    const d1 = await service.getDistricts(27);
    const d2 = await service.getDistricts(27);
    expect(d1).toEqual(d2);
    expect(mockRepo.findDistrictsByState).toHaveBeenCalledTimes(1);

    const p1 = await service.lookupPincode('400001');
    const p2 = await service.lookupPincode('400001');
    expect(p1).toEqual(p2);
    expect(mockRepo.findPincode).toHaveBeenCalledTimes(1);

    // Fresh service instance (empty L1) still hits Redis without hitting DB
    const service2 = new LocationsService(mockRepo as never, cache, invalidation);
    await service2.getStates();
    expect(mockRepo.findAllStates).toHaveBeenCalledTimes(1);
  });

  it('does not cache missing pincodes', async () => {
    const { service } = await createIsolatedCache();

    mockRepo.findPincode.mockResolvedValue(null);

    await expect(service.lookupPincode('999999')).rejects.toThrow(NotFoundException);
    await expect(service.lookupPincode('999999')).rejects.toThrow(NotFoundException);
    expect(mockRepo.findPincode).toHaveBeenCalledTimes(2);
  });

  it('invalidates targeted keys and bumps namespace version on admin write', async () => {
    const { invalidation, service } = await createIsolatedCache();

    mockRepo.findAllStates.mockResolvedValue([
      { lgd_code: 27, name_en: 'Maharashtra', name_hi: null, is_ut: false },
    ]);
    await service.getStates();
    expect(mockRepo.findAllStates).toHaveBeenCalledTimes(1);

    // Targeted delete
    await service.invalidateReferenceCache({ states: true });
    mockRepo.findAllStates.mockResolvedValue([
      { lgd_code: 27, name_en: 'Maharashtra Updated', name_hi: null, is_ut: false },
    ]);
    const afterDel = await service.getStates();
    expect(afterDel.states[0]?.nameEn).toBe('Maharashtra Updated');
    expect(mockRepo.findAllStates).toHaveBeenCalledTimes(2);

    // Namespace bump invalidates all location keys without KEYS/SCAN
    await service.invalidateReferenceCache({ bumpNamespace: true });
    expect(await invalidation.getNamespaceVersion('loc')).toBe(2);
    await service.getStates();
    expect(mockRepo.findAllStates).toHaveBeenCalledTimes(3);
  });

  it('prevents write-vs-repopulate race when namespace bumps during slow DB load', async () => {
    const { invalidation, service } = await createIsolatedCache();

    let resolveLoad!: (rows: unknown[]) => void;
    mockRepo.findAllStates.mockImplementationOnce(
      () =>
        new Promise((r) => {
          resolveLoad = r;
        }),
    );

    const slowReadPromise = service.getStates();
    // Wait a tick so slowReadPromise captures nsBefore=1 and starts loader
    await new Promise((r) => setTimeout(r, 10));

    // Concurrent admin write bumps namespace version to 2
    await invalidation.bumpNamespaceVersion('loc');

    // Now stale slow load resolves with old data
    resolveLoad([{ lgd_code: 1, name_en: 'Stale State', name_hi: null, is_ut: false }]);
    const staleResp = await slowReadPromise;
    expect(staleResp.states[0]?.nameEn).toBe('Stale State');

    // Next read on ns=2 must NOT get the stale value from ns=1
    mockRepo.findAllStates.mockResolvedValueOnce([
      { lgd_code: 1, name_en: 'Fresh State', name_hi: null, is_ut: false },
    ]);
    // Clear L1 to verify Redis itself was not polluted for ns=2
    await service.invalidateReferenceCache({ bumpNamespace: false });
    const freshResp = await service.getStates();
    expect(freshResp.states[0]?.nameEn).toBe('Fresh State');
  });

  it('bypasses both L1 and Redis when CACHE_ENABLED=false', async () => {
    process.env['CACHE_ENABLED'] = 'false';
    const { redis, service } = await createIsolatedCache();
    const spyGet = vi.spyOn(redis, 'get');

    mockRepo.findAllStates.mockResolvedValue([
      { lgd_code: 27, name_en: 'Maharashtra', name_hi: null, is_ut: false },
    ]);

    await service.getStates();
    await service.getStates();

    expect(mockRepo.findAllStates).toHaveBeenCalledTimes(2);
    expect(spyGet).not.toHaveBeenCalled();
  });

  it('requires JSON envelope for manual namespace bump and rejects bare integer writes', async () => {
    const { redis, invalidation, service } = await createIsolatedCache();
    mockRepo.findAllStates.mockResolvedValue([
      { lgd_code: 27, name_en: 'Maharashtra', name_hi: null, is_ut: false },
    ]);

    // Warm v1
    await service.getStates();
    expect(await invalidation.getNamespaceVersion('loc')).toBe(1);

    // Bare integer (without {"v":1,"data":N} envelope) is ignored and stays at v1
    await redis.set('jobsclick:test:ns:v1:loc', '3', 'EX', 2592000);
    invalidation.clearLocalMemo('loc');
    expect(await invalidation.getNamespaceVersion('loc')).toBe(1);

    // Documented JSON envelope bumps version to 2 and forces DB reload
    await redis.set('jobsclick:test:ns:v1:loc', JSON.stringify({ v: 1, data: 2 }), 'EX', 2592000);
    invalidation.clearLocalMemo('loc');
    expect(await invalidation.getNamespaceVersion('loc')).toBe(2);

    mockRepo.findAllStates.mockResolvedValueOnce([
      { lgd_code: 27, name_en: 'Maharashtra Updated', name_hi: null, is_ut: false },
    ]);
    const reloaded = await service.getStates();
    expect(reloaded.states[0]?.nameEn).toBe('Maharashtra Updated');
    expect(mockRepo.findAllStates).toHaveBeenCalledTimes(2);
  });
});
