import { Inject, Injectable, Logger, Optional, type OnModuleDestroy } from '@nestjs/common';
import Redis from 'ioredis';
import {
  formatRedisStartupLog,
  isStrictEnv,
  isTestEnv,
  resolveRedisConfig,
} from '@indian-job-portal/validation';

export const CACHE_REDIS_CLIENT = Symbol('CACHE_REDIS_CLIENT');
export const MAX_MGET_KEYS = 50;
export const DEFAULT_OP_TIMEOUT_MS = 200;
export const DEFAULT_MAX_PAYLOAD_BYTES = 262_144; // 256 KB
export const DEFAULT_JITTER_RATIO = 0.1;
export const DEFAULT_MAX_DB_FALLBACK_CONCURRENCY = 20;

export interface SwrEnvelope<T> {
  readonly value: T;
  readonly freshUntil: number;
}

export interface CacheEnvelope<T> {
  readonly v: number;
  readonly data: T;
}

export interface CacheGetOptions {
  readonly version?: number;
}

export interface CacheSetOptions {
  readonly version?: number;
  readonly jitterRatio?: number;
}

export interface CacheGetOrSetOptions extends CacheSetOptions {
  readonly skipCache?: boolean;
}

export interface CacheMetricsSnapshot {
  readonly enabled: boolean;
  readonly hits: number;
  readonly misses: number;
  readonly errors: number;
  readonly timeouts: number;
  readonly coalesced: number;
  readonly oversizeSkipped: number;
  readonly sets: number;
  readonly dels: number;
  readonly hitRate: number;
}

export interface CacheRedisLike {
  get(key: string): Promise<string | null>;
  set(key: string, value: string, expiryMode: 'EX', time: number): Promise<unknown>;
  del(...keys: string[]): Promise<number>;
  mget(...keys: string[]): Promise<Array<string | null>>;
  incr?(key: string): Promise<number>;
  quit?(): Promise<unknown>;
  disconnect?(): void;
  on?(event: string, listener: (...args: unknown[]) => void): unknown;
}

class CacheTimeoutError extends Error {
  constructor(ms: number) {
    super(`Cache operation timed out after ${ms}ms`);
    this.name = 'CacheTimeoutError';
  }
}

export function applyTtlJitter(ttlSeconds: number, jitterRatio = DEFAULT_JITTER_RATIO, randomFn = Math.random): number {
  const base = Math.max(1, Math.round(ttlSeconds));
  const clampedRatio = Math.max(0, Math.min(0.5, jitterRatio));
  if (clampedRatio === 0) return base;
  const factor = 1 + (randomFn() * 2 - 1) * clampedRatio;
  return Math.max(1, Math.round(base * factor));
}

@Injectable()
export class CacheService implements OnModuleDestroy {
  private readonly logger = new Logger(CacheService.name);
  private readonly client: CacheRedisLike | null;
  private readonly ownsClient: boolean;
  private readonly opTimeoutMs: number;
  private readonly maxPayloadBytes: number;
  private readonly maxFallbackConcurrency = DEFAULT_MAX_DB_FALLBACK_CONCURRENCY;
  private activeFallbacks = 0;
  private readonly fallbackWaiters: Array<() => void> = [];
  private readonly inFlight = new Map<string, Promise<unknown>>();
  private readonly metrics = {
    hits: 0,
    misses: 0,
    errors: 0,
    timeouts: 0,
    coalesced: 0,
    oversizeSkipped: 0,
    sets: 0,
    dels: 0,
  };

  constructor(@Optional() @Inject(CACHE_REDIS_CLIENT) injectedClient?: CacheRedisLike) {
    this.opTimeoutMs = this.parseBoundedInt(process.env['CACHE_OP_TIMEOUT_MS'], DEFAULT_OP_TIMEOUT_MS, 50, 1000);
    this.maxPayloadBytes = this.parseBoundedInt(
      process.env['CACHE_MAX_PAYLOAD_BYTES'],
      DEFAULT_MAX_PAYLOAD_BYTES,
      1024,
      1_048_576,
    );

    if (injectedClient) {
      this.client = injectedClient;
      this.ownsClient = false;
      return;
    }

    if (!this.isFlagEnabled()) {
      this.client = null;
      this.ownsClient = false;
      return;
    }

    const rawCacheUrl = process.env['REDIS_URL_CACHE']?.trim();
    if (isStrictEnv() && !rawCacheUrl) {
      this.logger.warn('CACHE_ENABLED=true but REDIS_URL_CACHE is not set in strict env; running in DB pass-through mode.');
      this.client = null;
      this.ownsClient = false;
      return;
    }

    if (isTestEnv() && !rawCacheUrl) {
      // Test environment without explicit REDIS_URL_CACHE stays in pass-through unless a client is injected
      this.client = null;
      this.ownsClient = false;
      return;
    }

    try {
      const resolved = resolveRedisConfig(process.env, 'cache');
      this.logger.log(formatRedisStartupLog(resolved));
      const redis = new Redis(resolved.url, {
        enableOfflineQueue: false,
        commandTimeout: this.opTimeoutMs,
        maxRetriesPerRequest: 1,
        lazyConnect: true,
        retryStrategy: (times) => Math.min(times * 200, 5000),
      });
      redis.on('error', (err) => {
        this.logger.warn(`Cache Redis client error (fallback to DB): ${err.message}`);
      });
      // Initiate background connect during bootstrap so enableOfflineQueue:false doesn't drop first-wave ops
      void redis.connect().catch(() => {
        // Handled by error listener & retryStrategy
      });
      this.client = redis;
      this.ownsClient = true;
      // Initiate background connect at startup so first-wave requests do not hit enableOfflineQueue:false
      void redis.connect().catch((err) => {
        this.logger.warn(
          `Cache Redis initial connect failed (will retry / fallback to DB): ${err instanceof Error ? err.message : String(err)}`,
        );
      });
    } catch (err) {
      this.logger.warn(
        `Cache Redis initialization failed; falling back to DB pass-through: ${err instanceof Error ? err.message : String(err)}`,
      );
      this.client = null;
      this.ownsClient = false;
    }
  }

  private parseBoundedInt(raw: string | undefined, fallback: number, min: number, max: number): number {
    if (!raw) return fallback;
    const n = Number(raw);
    if (!Number.isFinite(n)) return fallback;
    return Math.max(min, Math.min(max, Math.round(n)));
  }

  private isFlagEnabled(): boolean {
    const raw = process.env['CACHE_ENABLED'];
    if (raw === undefined || raw.trim() === '') return false;
    const norm = raw.trim().toLowerCase();
    return norm === 'true' || norm === '1' || norm === 'yes';
  }

  isEnabled(): boolean {
    return this.isFlagEnabled() && this.client !== null;
  }

  isDomainEnabled(envVarName: string): boolean {
    if (!this.isEnabled()) return false;
    const raw = process.env[envVarName];
    if (raw === undefined || raw.trim() === '') return false;
    const norm = raw.trim().toLowerCase();
    return norm === 'true' || norm === '1' || norm === 'yes';
  }

  private async withTimeout<T>(op: Promise<T>): Promise<T> {
    let timer: NodeJS.Timeout | undefined;
    try {
      return await Promise.race([
        op,
        new Promise<never>((_, reject) => {
          timer = setTimeout(() => reject(new CacheTimeoutError(this.opTimeoutMs)), this.opTimeoutMs);
        }),
      ]);
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  private recordError(err: unknown): void {
    this.metrics.errors++;
    if (err instanceof CacheTimeoutError) {
      this.metrics.timeouts++;
    }
  }

  private parseEnvelope<T>(raw: string, expectedVersion: number): T | null {
    try {
      const parsed = JSON.parse(raw) as Partial<CacheEnvelope<T>>;
      if (!parsed || typeof parsed !== 'object' || parsed.v !== expectedVersion || !('data' in parsed)) {
        return null;
      }
      return parsed.data as T;
    } catch {
      return null;
    }
  }

  async get<T>(key: string, options?: CacheGetOptions): Promise<T | null> {
    if (!this.isEnabled() || !this.client) return null;
    const expectedVersion = options?.version ?? 1;
    try {
      const raw = await this.withTimeout(this.client.get(key));
      if (raw === null) {
        this.metrics.misses++;
        return null;
      }
      const value = this.parseEnvelope<T>(raw, expectedVersion);
      if (value === null) {
        this.metrics.misses++;
        return null;
      }
      this.metrics.hits++;
      return value;
    } catch (err) {
      this.recordError(err);
      return null;
    }
  }

  async set<T>(key: string, value: T, ttlSeconds: number, options?: CacheSetOptions): Promise<boolean> {
    if (!this.isEnabled() || !this.client) return false;
    const version = options?.version ?? 1;
    let payload: string;
    try {
      payload = JSON.stringify({ v: version, data: value } satisfies CacheEnvelope<T>);
    } catch {
      this.metrics.errors++;
      return false;
    }

    const byteLength = Buffer.byteLength(payload, 'utf8');
    if (byteLength > this.maxPayloadBytes) {
      this.metrics.oversizeSkipped++;
      this.logger.warn(`Skipping cache write for key "${key}": payload ${byteLength}B exceeds ${this.maxPayloadBytes}B`);
      return false;
    }

    const ttl = applyTtlJitter(ttlSeconds, options?.jitterRatio ?? DEFAULT_JITTER_RATIO);
    try {
      await this.withTimeout(this.client.set(key, payload, 'EX', ttl));
      this.metrics.sets++;
      return true;
    } catch (err) {
      this.recordError(err);
      return false;
    }
  }

  async del(...keys: string[]): Promise<number> {
    if (!this.isEnabled() || !this.client || keys.length === 0) return 0;
    try {
      const deleted = await this.withTimeout(this.client.del(...keys));
      this.metrics.dels += deleted;
      return deleted;
    } catch (err) {
      this.recordError(err);
      return 0;
    }
  }

  async incr(key: string): Promise<number | null> {
    if (!this.isEnabled() || !this.client || typeof this.client.incr !== 'function') return null;
    try {
      return await this.withTimeout(this.client.incr(key));
    } catch (err) {
      this.recordError(err);
      return null;
    }
  }

  async mget<T>(keys: string[], options?: CacheGetOptions): Promise<Map<string, T>> {
    const out = new Map<string, T>();
    if (keys.length === 0) return out;
    if (keys.length > MAX_MGET_KEYS) {
      throw new Error(`Cache mget key count (${keys.length}) exceeds MAX_MGET_KEYS (${MAX_MGET_KEYS})`);
    }
    if (!this.isEnabled() || !this.client) return out;

    const expectedVersion = options?.version ?? 1;
    try {
      const rows = await this.withTimeout(this.client.mget(...keys));
      for (let i = 0; i < keys.length; i++) {
        const raw = rows[i];
        if (raw == null) {
          this.metrics.misses++;
          continue;
        }
        const key = keys[i];
        if (!key) continue;
        const parsed = this.parseEnvelope<T>(raw, expectedVersion);
        if (parsed === null) {
          this.metrics.misses++;
          continue;
        }
        this.metrics.hits++;
        out.set(key, parsed);
      }
      return out;
    } catch (err) {
      this.recordError(err);
      return new Map<string, T>();
    }
  }

  /**
   * Read-through helper with in-process single-flight request coalescing.
   * When CACHE_ENABLED=false or skipCache=true, invokes loader() directly.
   */
  async getOrSet<T>(
    key: string,
    ttlSeconds: number,
    loader: () => Promise<T>,
    options?: CacheGetOrSetOptions,
  ): Promise<T> {
    if (!this.isEnabled() || options?.skipCache) {
      return loader();
    }

    const cached = await this.get<T>(key, options);
    if (cached !== null) {
      return cached;
    }

    const existing = this.inFlight.get(key) as Promise<T> | undefined;
    if (existing) {
      this.metrics.coalesced++;
      return existing;
    }

    const flight = (async () => {
      try {
        const fresh = await this.runBoundedFallback(loader);
        await this.set(key, fresh, ttlSeconds, options);
        return fresh;
      } finally {
        this.inFlight.delete(key);
      }
    })();

    this.inFlight.set(key, flight);
    return flight;
  }

  /**
   * CACHE-05: Bounded DB fallback concurrency limiter to prevent thundering-herd
   * DB pool exhaustion when cache is cold or Redis is unavailable.
   */
  async runBoundedFallback<T>(loader: () => Promise<T>): Promise<T> {
    if (this.activeFallbacks >= this.maxFallbackConcurrency) {
      await new Promise<void>((resolve) => {
        this.fallbackWaiters.push(resolve);
      });
    }
    this.activeFallbacks++;
    try {
      return await loader();
    } finally {
      this.activeFallbacks--;
      const next = this.fallbackWaiters.shift();
      if (next) next();
    }
  }

  /**
   * CACHE-05: Stale-While-Revalidate read-through with coalescing and bounded DB concurrency.
   * Stores `{ value, freshUntil }` with Redis TTL = `ttlSeconds + swrSeconds`.
   */
  async getOrSetSwr<T>(
    key: string,
    ttlSeconds: number,
    swrSeconds: number,
    loader: () => Promise<T>,
    options?: CacheGetOrSetOptions,
  ): Promise<T> {
    if (!this.isEnabled() || options?.skipCache) {
      return this.runBoundedFallback(loader);
    }

    const totalTtl = Math.max(1, ttlSeconds + swrSeconds);
    const cached = await this.get<SwrEnvelope<T>>(key, options);
    if (cached !== null) {
      if (Date.now() > cached.freshUntil && !this.inFlight.has(key)) {
        // Trigger one coalesced background refresh without blocking caller
        const refresh = (async () => {
          try {
            const fresh = await this.runBoundedFallback(loader);
            await this.set<SwrEnvelope<T>>(
              key,
              { value: fresh, freshUntil: Date.now() + ttlSeconds * 1000 },
              totalTtl,
              options,
            );
            return fresh;
          } catch (err) {
            this.logger.warn(
              `SWR background refresh failed for "${key}": ${err instanceof Error ? err.message : String(err)}`,
            );
            return cached.value;
          } finally {
            this.inFlight.delete(key);
          }
        })();
        this.inFlight.set(key, refresh);
        void refresh;
      }
      return cached.value;
    }

    const existing = this.inFlight.get(key) as Promise<T> | undefined;
    if (existing) {
      this.metrics.coalesced++;
      return existing;
    }

    const flight = (async () => {
      try {
        const fresh = await this.runBoundedFallback(loader);
        await this.set<SwrEnvelope<T>>(
          key,
          { value: fresh, freshUntil: Date.now() + ttlSeconds * 1000 },
          totalTtl,
          options,
        );
        return fresh;
      } finally {
        this.inFlight.delete(key);
      }
    })();

    this.inFlight.set(key, flight);
    return flight;
  }

  getMetrics(): CacheMetricsSnapshot {
    const totalReads = this.metrics.hits + this.metrics.misses;
    return {
      enabled: this.isEnabled(),
      ...this.metrics,
      hitRate: totalReads > 0 ? Number((this.metrics.hits / totalReads).toFixed(4)) : 0,
    };
  }

  async onModuleDestroy(): Promise<void> {
    if (!this.ownsClient || !this.client) return;
    try {
      if (typeof this.client.quit === 'function') {
        await this.client.quit();
      } else if (typeof this.client.disconnect === 'function') {
        this.client.disconnect();
      }
    } catch {
      this.client.disconnect?.();
    }
  }
}
