import { Inject, Injectable, Logger } from '@nestjs/common';
import { buildCacheKey } from './cache.keys.js';
import { CacheService, type CacheGetOrSetOptions } from './cache.service.js';

// 30-day TTL: if the namespace key expires, version resets to 1. This is safe only because
// cached entry TTLs (max 24h) are far shorter than 30 days, so old entries cannot resurface.
const NAMESPACE_TTL_SECONDS = 30 * 86_400;
const LOCAL_NS_MEMO_MS = 5_000; // 5s short local memo to avoid extra Redis hop per request

/**
 * CACHE-04: Reusable cache invalidation framework.
 * - Targeted post-commit key deletion (no KEYS / SCAN flush)
 * - Namespace version bump for broad fan-out invalidation
 * - Read-repopulate race guard (checks namespace version before writing)
 */
@Injectable()
export class CacheInvalidationService {
  private readonly logger = new Logger(CacheInvalidationService.name);
  private readonly localNsMemo = new Map<string, { version: number; expiresAt: number }>();
  private readonly inFlightVersioned = new Map<string, Promise<unknown>>();

  constructor(@Inject(CacheService) private readonly cacheService: CacheService) {}

  private nsKey(domain: string): string {
    return buildCacheKey({ domain: 'ns', version: 1, id: domain });
  }

  async getNamespaceVersion(domain: string): Promise<number> {
    if (!this.cacheService.isEnabled()) return 1;

    const now = Date.now();
    const memo = this.localNsMemo.get(domain);
    if (memo && memo.expiresAt > now) {
      return memo.version;
    }

    const key = this.nsKey(domain);
    const stored = await this.cacheService.get<number>(key, { version: 1 });
    const version = typeof stored === 'number' && Number.isInteger(stored) && stored >= 1 ? stored : 1;
    this.localNsMemo.set(domain, { version, expiresAt: now + LOCAL_NS_MEMO_MS });
    return version;
  }

  /**
   * Bumps the namespace version for `domain` (e.g., on broad/list invalidation).
   * Note: read-then-write is non-atomic; concurrent bumps collapsing into one is harmless for invalidation.
   * Never throws on Redis failure so committed DB writes are unaffected.
   */
  async bumpNamespaceVersion(domain: string): Promise<number> {
    this.localNsMemo.delete(domain);
    if (!this.cacheService.isEnabled()) return 1;

    const key = this.nsKey(domain);
    const current = await this.cacheService.get<number>(key, { version: 1 });
    const next = (typeof current === 'number' && Number.isInteger(current) && current >= 1 ? current : 1) + 1;
    await this.cacheService.set(key, next, NAMESPACE_TTL_SECONDS, { version: 1, jitterRatio: 0 });
    this.localNsMemo.set(domain, { version: next, expiresAt: Date.now() + LOCAL_NS_MEMO_MS });
    return next;
  }

  /**
   * Post-commit targeted delete. Swallows errors and logs warning.
   */
  async invalidateKeys(keys: readonly string[]): Promise<number> {
    if (keys.length === 0) return 0;
    try {
      return await this.cacheService.del(...keys);
    } catch (err) {
      this.logger.warn(
        `Targeted cache invalidation failed: ${err instanceof Error ? err.message : String(err)}`,
      );
      return 0;
    }
  }

  /**
   * Read-through with write-vs-repopulate race protection:
   * Captures namespace version before calling `loader()`, and skips writing to Redis
   * if the namespace version was bumped while `loader()` was in flight.
   */
  async getOrSetVersioned<T>(
    domain: string,
    idBuilder: (nsVersion: number) => string,
    ttlSeconds: number,
    loader: () => Promise<T>,
    options?: CacheGetOrSetOptions,
  ): Promise<T> {
    if (!this.cacheService.isEnabled() || options?.skipCache) {
      return loader();
    }

    const nsBefore = await this.getNamespaceVersion(domain);
    const key = buildCacheKey({ domain, version: nsBefore, id: idBuilder(nsBefore) });

    const cached = await this.cacheService.get<T>(key, options);
    if (cached !== null) {
      return cached;
    }

    const existing = this.inFlightVersioned.get(key) as Promise<T> | undefined;
    if (existing) {
      return existing;
    }

    const pending = (async () => {
      const fresh = await loader();
      // Re-check namespace version after loader completes to prevent stale repopulation
      this.localNsMemo.delete(domain);
      const nsAfter = await this.getNamespaceVersion(domain);
      if (nsAfter === nsBefore) {
        await this.cacheService.set(key, fresh, ttlSeconds, options);
      }
      return fresh;
    })();

    this.inFlightVersioned.set(key, pending);
    try {
      return await pending;
    } finally {
      if (this.inFlightVersioned.get(key) === pending) {
        this.inFlightVersioned.delete(key);
      }
    }
  }

  clearLocalMemo(domain?: string): void {
    if (domain) {
      this.localNsMemo.delete(domain);
    } else {
      this.localNsMemo.clear();
    }
  }
}
