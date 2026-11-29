/**
 * CACHE-07: Cold vs Warm Verification Harness
 *
 * Runs against local Supabase Postgres + local Redis (REDIS_URL_CACHE)
 * with the full M3 stack (N+1/index fixes + CACHE-01..06).
 *
 * Measures:
 *  - Cold stampede (10 concurrent requests on empty cache -> coalescing & DB queries)
 *  - Warm cache (50 requests @ concurrency 10 -> p50/p95/p99, req/s, DB Q/req)
 *  - CacheService metrics (hits, misses, coalesced, errors, hitRate)
 *  - Redis memory & command stats delta
 */

import 'reflect-metadata';
import { createHmac } from 'node:crypto';
import Redis from 'ioredis';
import { Test } from '@nestjs/testing';
import { FastifyAdapter, type NestFastifyApplication } from '@nestjs/platform-fastify';
import type { SupabaseClient } from '@supabase/supabase-js';

const LOCAL_SUPABASE_URL = process.env['SUPABASE_URL'] || 'http://127.0.0.1:54321';
const LOCAL_JWT_SECRET =
  process.env['SUPABASE_JWT_SECRET'] || 'super-secret-jwt-token-with-at-least-32-characters-long';
const LOCAL_REDIS_URL = process.env['REDIS_URL_CACHE'] || 'redis://127.0.0.1:6379';
const HOT_EMPLOYER_ID = '10000000-0000-4000-a000-000000000001';
const HOT_JOB_ID = '30000000-0000-4000-a000-000000000001';

function assertLocalSafe(): void {
  const appEnv = (process.env['APP_ENV'] || '').trim().toLowerCase();
  const nodeEnv = (process.env['NODE_ENV'] || '').trim().toLowerCase();
  if (appEnv === 'production' || appEnv === 'staging' || nodeEnv === 'production' || nodeEnv === 'staging') {
    throw new Error(`Refusing to run verification in strict env (APP_ENV=${appEnv}, NODE_ENV=${nodeEnv})`);
  }
  const supa = new URL(LOCAL_SUPABASE_URL);
  if (supa.hostname !== '127.0.0.1' && supa.hostname !== 'localhost') {
    throw new Error(`Refusing non-local Supabase URL: ${supa.hostname}`);
  }
}

function signLocalServiceRoleJwt(secret: string): string {
  const b64 = (s: string) => Buffer.from(s).toString('base64url');
  const header = b64(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const now = Math.floor(Date.now() / 1000);
  const payload = b64(JSON.stringify({ role: 'service_role', iss: 'supabase', iat: now, exp: now + 3600 }));
  const sig = createHmac('sha256', secret).update(`${header}.${payload}`).digest('base64url');
  return `${header}.${payload}.${sig}`;
}

function parseCommandStats(info: string): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const line of info.split('\n')) {
    const m = /^cmdstat_([^:]+):calls=(\d+)/.exec(line.trim());
    if (m && m[1] && m[2]) {
      counts[m[1]] = Number(m[2]);
    }
  }
  return counts;
}

function diffCommandStats(before: Record<string, number>, after: Record<string, number>): Record<string, number> {
  const delta: Record<string, number> = {};
  for (const [cmd, afterVal] of Object.entries(after)) {
    const d = afterVal - (before[cmd] ?? 0);
    if (d > 0) delta[cmd] = d;
  }
  return delta;
}

function percentile(sorted: number[], p: number): number {
  if (sorted.length === 0) return 0;
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1));
  return Number((sorted[idx] ?? 0).toFixed(2));
}

async function measureEndpoint(
  baseUrl: string,
  endpoint: string,
  headers: Record<string, string>,
  requests: number,
  concurrency: number,
  getQueryCount: () => number,
  resetQueryCount: () => void,
) {
  resetQueryCount();
  const latencies: number[] = [];
  let errors = 0;
  let nextIdx = 0;

  const tStart = performance.now();
  await Promise.all(
    Array.from({ length: concurrency }, async () => {
      while (true) {
        const idx = nextIdx++;
        if (idx >= requests) break;
        const t0 = performance.now();
        try {
          const res = await fetch(`${baseUrl}${endpoint}`, { headers });
          await res.arrayBuffer();
          if (!res.ok) errors++;
        } catch {
          errors++;
        }
        latencies.push(performance.now() - t0);
      }
    }),
  );
  const totalSec = (performance.now() - tStart) / 1000;
  const totalDbQueries = getQueryCount();
  latencies.sort((a, b) => a - b);

  return {
    endpoint,
    requests,
    rps: Number((requests / totalSec).toFixed(1)),
    p50Ms: percentile(latencies, 50),
    p95Ms: percentile(latencies, 95),
    p99Ms: percentile(latencies, 99),
    totalDbQueries,
    dbQPerReq: Number((totalDbQueries / requests).toFixed(2)),
    errors,
  };
}

async function bootApp(cacheEnabled: boolean) {
  process.env['CACHE_ENABLED'] = cacheEnabled ? 'true' : 'false';
  process.env['CACHE_REFERENCE_ENABLED'] = cacheEnabled ? 'true' : 'false';
  process.env['CACHE_PUBLIC_JOBS_ENABLED'] = cacheEnabled ? 'true' : 'false';
  process.env['CACHE_PUBLIC_PROFILES_ENABLED'] = cacheEnabled ? 'true' : 'false';
  process.env['CACHE_EMPLOYER_DASHBOARD_ENABLED'] = cacheEnabled ? 'true' : 'false';

  const { AppModule } = await import('../../apps/api/src/app.module.js');
  const { SUPABASE_CLIENT } = await import('../../apps/api/src/database/supabase.provider.js');
  const { JwtService } = await import('../../apps/api/src/auth/jwt.service.js');
  const { OtpRedisService } = await import('../../apps/api/src/auth/otp-redis.service.js');
  const { CacheService } = await import('../../apps/api/src/cache/cache.service.js');

  const moduleRef = await Test.createTestingModule({
    imports: [AppModule],
  }).compile();

  const app = moduleRef.createNestApplication<NestFastifyApplication>(new FastifyAdapter());
  await app.init();
  await app.getHttpAdapter().getInstance().ready();

  const supaClient = app.get<SupabaseClient>(SUPABASE_CLIENT);
  let queryCount = 0;
  const origFrom = supaClient.from.bind(supaClient);
  const origRpc = supaClient.rpc.bind(supaClient);
  supaClient.from = ((...args: Parameters<typeof origFrom>) => {
    queryCount++;
    return origFrom(...args);
  }) as typeof origFrom;
  supaClient.rpc = ((...args: Parameters<typeof origRpc>) => {
    queryCount++;
    return origRpc(...args);
  }) as typeof origRpc;

  await app.listen(0, '127.0.0.1');
  const baseUrl = (await app.getUrl()).replace('[::1]', '127.0.0.1');

  const jwtService = app.get(JwtService);
  const otpRedis = app.get(OtpRedisService);
  const cacheService = app.get(CacheService);

  await otpRedis.setAuthState(HOT_EMPLOYER_ID, {
    role: 'employer',
    status: 'active',
    tokenVersion: 0,
  });
  const employerToken = await jwtService.signAccessToken(HOT_EMPLOYER_ID, 0, {
    role: 'employer',
    status: 'active',
  });

  const endpoints = [
    { path: '/jobs?q=developer&city=Mumbai&limit=20', headers: {} },
    { path: '/jobs?employmentType=Full-time&limit=20', headers: {} },
    { path: '/jobs/perf-job-0001', headers: {} },
    { path: '/locations/states', headers: {} },
    { path: '/locations/districts?state=27', headers: {} },
    { path: '/locations/pincode/400001', headers: {} },
    { path: '/profiles/business/perf-company-0001', headers: {} },
    { path: '/jobs/employer/me', headers: { Authorization: `Bearer ${employerToken}` } },
    { path: `/jobs/${HOT_JOB_ID}/applications`, headers: { Authorization: `Bearer ${employerToken}` } },
  ];

  return {
    app,
    baseUrl,
    endpoints,
    cacheService,
    getQueryCount: () => queryCount,
    resetQueryCount: () => {
      queryCount = 0;
    },
  };
}

async function main(): Promise<void> {
  assertLocalSafe();

  process.env['APP_ENV'] = 'development';
  process.env['NODE_ENV'] = 'development';
  process.env['SUPABASE_URL'] = LOCAL_SUPABASE_URL;
  process.env['SUPABASE_SERVICE_ROLE_KEY'] =
    process.env['SUPABASE_SERVICE_ROLE_KEY'] || signLocalServiceRoleJwt(LOCAL_JWT_SECRET);
  process.env['REDIS_URL'] = process.env['REDIS_URL'] || LOCAL_REDIS_URL;
  process.env['REDIS_URL_BULLMQ'] = process.env['REDIS_URL_BULLMQ'] || LOCAL_REDIS_URL;
  process.env['REDIS_URL_AUTH'] = process.env['REDIS_URL_AUTH'] || LOCAL_REDIS_URL;
  process.env['REDIS_URL_CACHE'] = LOCAL_REDIS_URL;
  process.env['JWT_SECRET'] = process.env['JWT_SECRET'] || 'local-benchmark-jwt-secret-32-chars-min';
  process.env['OTP_PEPPER'] = process.env['OTP_PEPPER'] || 'local-benchmark-otp-pepper-32-chars-min';
  process.env['TURNSTILE_SECRET_KEY'] = process.env['TURNSTILE_SECRET_KEY'] || 'local-benchmark-turnstile';
  process.env['RAZORPAY_KEY_ID'] = process.env['RAZORPAY_KEY_ID'] || 'rzp_test_local_benchmark';
  process.env['RAZORPAY_KEY_SECRET'] = process.env['RAZORPAY_KEY_SECRET'] || 'local_benchmark_secret';
  process.env['RAZORPAY_WEBHOOK_SECRET'] = process.env['RAZORPAY_WEBHOOK_SECRET'] || 'local_benchmark_webhook';
  process.env['LOG_LEVEL'] = 'error';

  const redis = new Redis(LOCAL_REDIS_URL);
  const existingKeys = await redis.keys('jobsclick:development:*');
  if (existingKeys.length > 0) {
    await redis.del(...existingKeys);
  }

  // 0. N+1/Index-fixed pass with Cache OFF (50 reqs @ concurrency 10)
  const offCtx = await bootApp(false);
  const cacheOffResults = [];
  try {
    for (const ep of offCtx.endpoints) {
      cacheOffResults.push(
        await measureEndpoint(offCtx.baseUrl, ep.path, ep.headers, 50, 10, offCtx.getQueryCount, offCtx.resetQueryCount),
      );
    }
  } finally {
    await offCtx.app.close();
  }

  // 1 & 2. Cache ON passes (Cold Stampede 10x + Warm 45x @ concurrency 10)
  const onCtx = await bootApp(true);
  try {
    const coldResults = [];
    for (const ep of onCtx.endpoints) {
      coldResults.push(
        await measureEndpoint(onCtx.baseUrl, ep.path, ep.headers, 10, 10, onCtx.getQueryCount, onCtx.resetQueryCount),
      );
    }

    const warmResults = [];
    const warmCmdStatsPerEndpoint: Array<{ endpoint: string; commandsPerReq: number; delta: Record<string, number> }> = [];
    for (const ep of onCtx.endpoints) {
      const cmdBefore = parseCommandStats(await redis.info('commandstats'));
      const res = await measureEndpoint(
        onCtx.baseUrl,
        ep.path,
        ep.headers,
        45,
        10,
        onCtx.getQueryCount,
        onCtx.resetQueryCount,
      );
      const cmdAfter = parseCommandStats(await redis.info('commandstats'));
      const delta = diffCommandStats(cmdBefore, cmdAfter);
      delete delta['info'];
      const totalCmds = Object.values(delta).reduce((a, b) => a + b, 0);
      warmResults.push(res);
      warmCmdStatsPerEndpoint.push({
        endpoint: ep.path,
        commandsPerReq: Number((totalCmds / 45).toFixed(2)),
        delta,
      });
    }

    const metrics = onCtx.cacheService.getMetrics();
    const cacheKeysAfter = await redis.keys('jobsclick:development:*');
    const memInfo = await redis.info('memory');
    const usedMemLine = memInfo.split('\n').find((l) => l.startsWith('used_memory_human:'))?.trim() ?? '';

    console.log('\n[CACHE-07] N+1/Indexes Fixed, Cache OFF (50 reqs @ concurrency 10):');
    console.table(cacheOffResults);
    console.log('\n[CACHE-07] COLD Stampede Pass (10 concurrent reqs on empty cache):');
    console.table(coldResults);
    console.log('\n[CACHE-07] WARM Cache Pass (45 reqs @ concurrency 10):');
    console.table(warmResults);
    console.log('\n[CACHE-07] WARM Redis INFO commandstats delta per endpoint (45 reqs each):');
    console.log(JSON.stringify(warmCmdStatsPerEndpoint, null, 2));
    console.log('\n[CACHE-07] CacheService Metrics:', metrics);
    console.log(`[CACHE-07] Redis Keys Created: ${cacheKeysAfter.length} | ${usedMemLine}`);
  } finally {
    await onCtx.app.close();
    await redis.quit();
  }
}

main()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error('[CACHE-07] Verification failed:', err);
    process.exit(1);
  });
