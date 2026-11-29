/**
 * CACHE-07a: Repeatable Baseline Measurement Harness
 *
 * Measures BEFORE any caching or index/N+1 fixes:
 *  1. Seeds a deterministic, local-only benchmark dataset (states, districts, pincodes,
 *     employers, business_profiles, 5,000 jobs, 100 seekers + 100 applications on hot job).
 *  2. Runs EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON) on candidate SQL / RPC queries.
 *  3. Boots apps/api (NestJS + Fastify) against local Supabase PostgREST + local Redis,
 *     counts exact DB queries per endpoint, and captures real HTTP p50/p95/p99 + req/s.
 *
 * Usage:
 *   pnpm --filter @indian-job-portal/api exec tsx ../../scripts/perf/cache-07a-baseline.ts
 */

import 'reflect-metadata';
import { createHmac } from 'node:crypto';
import pg from 'pg';
import { Test } from '@nestjs/testing';
import { FastifyAdapter, type NestFastifyApplication } from '@nestjs/platform-fastify';
import type { SupabaseClient } from '@supabase/supabase-js';

const { Client } = pg;

const LOCAL_DB_URL =
  process.env['DATABASE_URL'] && !process.env['DATABASE_URL'].includes('pooler.supabase.com')
    ? process.env['DATABASE_URL']
    : 'postgresql://postgres:postgres@127.0.0.1:54322/postgres';

const LOCAL_SUPABASE_URL = process.env['SUPABASE_URL'] || 'http://127.0.0.1:54321';
const LOCAL_JWT_SECRET =
  process.env['SUPABASE_JWT_SECRET'] || 'super-secret-jwt-token-with-at-least-32-characters-long';

function assertLocalSafeEnvironment(): void {
  const appEnv = (process.env['APP_ENV'] || '').trim().toLowerCase();
  const nodeEnv = (process.env['NODE_ENV'] || '').trim().toLowerCase();
  if (appEnv === 'production' || appEnv === 'staging' || nodeEnv === 'production' || nodeEnv === 'staging') {
    throw new Error(`Refusing to run benchmark in strict environment (APP_ENV=${appEnv}, NODE_ENV=${nodeEnv})`);
  }
  const parsedDb = new URL(LOCAL_DB_URL);
  if (parsedDb.hostname !== '127.0.0.1' && parsedDb.hostname !== 'localhost') {
    throw new Error(`Refusing to run benchmark against non-local database host: ${parsedDb.hostname}`);
  }
  const parsedSupa = new URL(LOCAL_SUPABASE_URL);
  if (parsedSupa.hostname !== '127.0.0.1' && parsedSupa.hostname !== 'localhost') {
    throw new Error(`Refusing to run benchmark against non-local Supabase URL: ${parsedSupa.hostname}`);
  }
}

function signLocalServiceRoleJwt(secret: string): string {
  const b64 = (s: string) => Buffer.from(s).toString('base64url');
  const header = b64(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const now = Math.floor(Date.now() / 1000);
  const payload = b64(
    JSON.stringify({
      role: 'service_role',
      iss: 'supabase',
      iat: now,
      exp: now + 3600,
    }),
  );
  const sig = createHmac('sha256', secret).update(`${header}.${payload}`).digest('base64url');
  return `${header}.${payload}.${sig}`;
}

function deterministicUuid(prefix: string, index: number): string {
  const hex = index.toString(16).padStart(12, '0');
  return `${prefix}-0000-4000-a000-${hex}`;
}

// Use pure hex prefixes for valid UUIDs
const HEX_EMPLOYER = '10000000';
const HEX_SEEKER = '20000000';
const HEX_JOB = '30000000';
const HEX_DISTRICT = '40000000';
const HEX_BIZ = '50000000';
const HEX_SEEKER_PROFILE = '60000000';
const HEX_APP = '70000000';

const HOT_EMPLOYER_ID = deterministicUuid(HEX_EMPLOYER, 1);
const HOT_JOB_ID = deterministicUuid(HEX_JOB, 1);

async function seedBenchmarkDataset(db: pg.Client): Promise<void> {
  console.log('[CACHE-07a] Seeding deterministic local benchmark dataset...');

  // 1. States (36 rows, lgd_code 1..36, with 27 = Maharashtra)
  await db.query(`
    INSERT INTO public.states (lgd_code, name_en, name_hi, is_ut)
    SELECT
      g,
      CASE WHEN g = 27 THEN 'Maharashtra' ELSE 'Perf State ' || lpad(g::text, 2, '0') END,
      'राज्य ' || g::text,
      (g > 28)
    FROM generate_series(1, 36) AS g
    ON CONFLICT (lgd_code) DO NOTHING;
  `);

  // 2. Districts (360 rows: 10 per state)
  await db.query(`
    INSERT INTO public.districts (id, lgd_code, state_code, name_en, name_hi, is_active, source)
    SELECT
      ('${HEX_DISTRICT}-0000-4000-a000-' || lpad(to_hex(((s - 1) * 10 + d)), 12, '0'))::uuid,
      900000 + (s - 1) * 10 + d,
      s,
      CASE WHEN s = 27 AND d = 1 THEN 'Mumbai' ELSE 'Perf District ' || s || '-' || d END,
      'जिला ' || s || '-' || d,
      TRUE,
      'lgd'
    FROM generate_series(1, 36) AS s,
         generate_series(1, 10) AS d
    ON CONFLICT (id) DO NOTHING;
  `);

  // 3. Pincodes (1,800 rows: 5 per district; ensure 400001 maps to Maharashtra/Mumbai)
  await db.query(`
    INSERT INTO public.pincodes (pincode, state_code, district_id, ambiguous, candidate_district_ids)
    VALUES (
      '400001',
      27,
      ('${HEX_DISTRICT}-0000-4000-a000-' || lpad(to_hex((27 - 1) * 10 + 1), 12, '0'))::uuid,
      FALSE,
      '{}'
    )
    ON CONFLICT (pincode) DO NOTHING;
  `);

  await db.query(`
    INSERT INTO public.pincodes (pincode, state_code, district_id, ambiguous, candidate_district_ids)
    SELECT
      (400001 + idx)::text,
      ((idx - 1) / 50) + 1,
      ('${HEX_DISTRICT}-0000-4000-a000-' || lpad(to_hex(((idx - 1) / 5) + 1), 12, '0'))::uuid,
      FALSE,
      '{}'
    FROM generate_series(1, 1800) AS idx
    ON CONFLICT (pincode) DO NOTHING;
  `);

  // 4. Employer users (100) + business_profiles (100)
  await db.query(`
    INSERT INTO public.users (id, phone, role, status, source, token_version)
    SELECT
      ('${HEX_EMPLOYER}-0000-4000-a000-' || lpad(to_hex(i), 12, '0'))::uuid,
      '91000' || lpad(i::text, 5, '0'),
      'employer',
      'active',
      'perf_seed',
      0
    FROM generate_series(1, 100) AS i
    ON CONFLICT (id) DO NOTHING;
  `);

  await db.query(`
    INSERT INTO public.business_profiles (
      id, user_id, company_name, ownership_type, company_size, sector, city, district, public_slug
    )
    SELECT
      ('${HEX_BIZ}-0000-4000-a000-' || lpad(to_hex(i), 12, '0'))::uuid,
      ('${HEX_EMPLOYER}-0000-4000-a000-' || lpad(to_hex(i), 12, '0'))::uuid,
      'Perf Company ' || lpad(i::text, 4, '0'),
      'private',
      CASE (i % 3) WHEN 0 THEN 'micro' WHEN 1 THEN 'small' ELSE 'medium' END,
      'technology',
      (ARRAY['Mumbai','Delhi','Bengaluru','Pune','Jaipur','Lucknow','Hyderabad','Chennai','Kolkata','Ahmedabad'])[1 + (i % 10)],
      'Mumbai',
      'perf-company-' || lpad(i::text, 4, '0')
    FROM generate_series(1, 100) AS i
    ON CONFLICT (id) DO NOTHING;
  `);

  // 5. Jobs (5,000 rows; perf-job-0001 belongs to HOT_EMPLOYER_ID)
  await db.query(`
    INSERT INTO public.jobs (
      id, employer_id, title, description, category, employment_type,
      min_pay, max_pay, city, skills, openings, is_active, is_featured,
      featured_until, public_slug, created_at
    )
    SELECT
      ('${HEX_JOB}-0000-4000-a000-' || lpad(to_hex(i), 12, '0'))::uuid,
      ('${HEX_EMPLOYER}-0000-4000-a000-' || lpad(to_hex(1 + ((i - 1) % 100)), 12, '0'))::uuid,
      CASE WHEN i % 4 = 0 THEN 'Senior Software Developer ' || i
           WHEN i % 4 = 1 THEN 'Field Sales Executive ' || i
           WHEN i % 4 = 2 THEN 'Warehouse Logistics Coordinator ' || i
           ELSE 'Plant Operations Technician ' || i END,
      'Benchmark job description for software developer, typescript, postgres, and operations role #' || i,
      (ARRAY['technology','sales_operations','logistics_supply','manufacturing','blue','white'])[1 + (i % 6)]::job_category,
      (ARRAY['Full-time','Part-time','Contract','Apprenticeship','Shift-based'])[1 + (i % 5)],
      15000 + ((i % 10) * 2000),
      35000 + ((i % 10) * 5000),
      (ARRAY['Mumbai','Delhi','Bengaluru','Pune','Jaipur','Lucknow','Hyderabad','Chennai','Kolkata','Ahmedabad'])[1 + ((i - 1) % 10)],
      ARRAY['typescript','postgresql','communication'],
      2,
      TRUE,
      (i % 20 = 0),
      CASE WHEN i % 20 = 0 THEN NOW() + INTERVAL '7 days' ELSE NULL END,
      'perf-job-' || lpad(i::text, 4, '0'),
      NOW() - ((i % 720) * INTERVAL '1 hour')
    FROM generate_series(1, 5000) AS i
    ON CONFLICT (id) DO UPDATE SET employment_type = EXCLUDED.employment_type;
  `);

  // 6. Seeker users (100) + job_seeker_profiles (100) + applications (100 on HOT_JOB_ID)
  await db.query(`
    INSERT INTO public.users (id, phone, role, status, source, token_version)
    SELECT
      ('${HEX_SEEKER}-0000-4000-a000-' || lpad(to_hex(i), 12, '0'))::uuid,
      '92000' || lpad(i::text, 5, '0'),
      'job_seeker',
      'active',
      'perf_seed',
      0
    FROM generate_series(1, 100) AS i
    ON CONFLICT (id) DO NOTHING;
  `);

  await db.query(`
    INSERT INTO public.job_seeker_profiles (
      id, user_id, full_name, seeker_type, skills, public_slug
    )
    SELECT
      ('${HEX_SEEKER_PROFILE}-0000-4000-a000-' || lpad(to_hex(i), 12, '0'))::uuid,
      ('${HEX_SEEKER}-0000-4000-a000-' || lpad(to_hex(i), 12, '0'))::uuid,
      'Perf Seeker ' || lpad(i::text, 4, '0'),
      'individual',
      ARRAY['typescript','postgresql'],
      'perf-seeker-' || lpad(i::text, 4, '0')
    FROM generate_series(1, 100) AS i
    ON CONFLICT (id) DO NOTHING;
  `);

  await db.query(`
    INSERT INTO public.applications (id, job_id, applicant_id, status)
    SELECT
      ('${HEX_APP}-0000-4000-a000-' || lpad(to_hex(i), 12, '0'))::uuid,
      '${HOT_JOB_ID}'::uuid,
      ('${HEX_SEEKER}-0000-4000-a000-' || lpad(to_hex(i), 12, '0'))::uuid,
      'applied'
    FROM generate_series(1, 100) AS i
    ON CONFLICT (job_id, applicant_id) DO NOTHING;
  `);

  await db.query(`
    ANALYZE public.states, public.districts, public.pincodes,
            public.users, public.business_profiles,
            public.job_seeker_profiles, public.jobs, public.applications;
  `);
  console.log('[CACHE-07a] Seed + ANALYZE complete.');
}

interface ExplainSummary {
  name: string;
  planningMs: number;
  executionMs: number;
  actualRows: number;
  sharedHit: number;
  sharedRead: number;
  topPlan: string;
  scanNodes: string[];
}

function collectPlanNodes(node: Record<string, unknown>, out: string[]): void {
  const nodeType = String(node['Node Type'] || 'Unknown');
  const relation = node['Relation Name'] ? `(${String(node['Relation Name'])})` : '';
  const index = node['Index Name'] ? `[${String(node['Index Name'])}]` : '';
  out.push(`${nodeType}${relation}${index}`);
  const plans = node['Plans'];
  if (Array.isArray(plans)) {
    for (const child of plans) {
      if (child && typeof child === 'object') {
        collectPlanNodes(child as Record<string, unknown>, out);
      }
    }
  }
}

async function runExplainSuite(db: pg.Client): Promise<ExplainSummary[]> {
  const queries: Array<{ name: string; sql: string; params?: unknown[] }> = [
    {
      name: 'search_jobs RPC (q=developer, city=Mumbai)',
      sql: `EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON) SELECT * FROM public.search_jobs('developer', 'Mumbai', NULL, NULL, 20, 0)`,
    },
    {
      name: 'GET /jobs fallback (employment_type=Full-time)',
      sql: `EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON) SELECT * FROM public.jobs WHERE is_active = true AND employment_type = 'Full-time' ORDER BY created_at DESC, id DESC LIMIT 20 OFFSET 0`,
    },
    {
      name: 'GET /jobs/:slug (by public_slug)',
      sql: `EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON) SELECT * FROM public.jobs WHERE public_slug = 'perf-job-0001'`,
    },
    {
      name: 'GET /locations/states',
      sql: `EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON) SELECT lgd_code, name_en, name_hi, is_ut FROM public.states ORDER BY name_en ASC`,
    },
    {
      name: 'GET /locations/districts?state=27',
      sql: `EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON) SELECT id, lgd_code, state_code, name_en, name_hi, is_active, source, effective_from, notes FROM public.districts WHERE state_code = 27 AND is_active = true ORDER BY name_en ASC`,
    },
    {
      name: 'GET /locations/pincode/400001',
      sql: `EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON) SELECT * FROM public.pincodes WHERE pincode = '400001'`,
    },
    {
      name: 'GET /profiles/business/:slug',
      sql: `EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON) SELECT * FROM public.business_profiles WHERE public_slug = 'perf-company-0001'`,
    },
    {
      name: 'GET /jobs/employer/me',
      sql: `EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON) SELECT * FROM public.jobs WHERE employer_id = '${HOT_EMPLOYER_ID}'::uuid ORDER BY created_at DESC`,
    },
    {
      name: 'GET /jobs/:id/applications (100 apps)',
      sql: `EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON) SELECT * FROM public.applications WHERE job_id = '${HOT_JOB_ID}'::uuid ORDER BY created_at DESC`,
    },
  ];

  const results: ExplainSummary[] = [];
  for (const q of queries) {
    const res = await db.query(q.sql, q.params);
    const planJson = res.rows[0]?.['QUERY PLAN']?.[0] as Record<string, unknown>;
    const rootPlan = planJson['Plan'] as Record<string, unknown>;
    const scanNodes: string[] = [];
    collectPlanNodes(rootPlan, scanNodes);
    results.push({
      name: q.name,
      planningMs: Number(planJson['Planning Time'] ?? 0),
      executionMs: Number(planJson['Execution Time'] ?? 0),
      actualRows: Number(rootPlan['Actual Rows'] ?? 0),
      sharedHit: Number(rootPlan['Shared Hit Blocks'] ?? 0),
      sharedRead: Number(rootPlan['Shared Read Blocks'] ?? 0),
      topPlan: String(rootPlan['Node Type'] ?? 'Unknown'),
      scanNodes: scanNodes.slice(0, 6),
    });
  }
  return results;
}

interface HttpBenchResult {
  endpoint: string;
  requests: number;
  concurrency: number;
  errors: number;
  rps: number;
  p50Ms: number;
  p95Ms: number;
  p99Ms: number;
  maxMs: number;
  avgBytes: number;
  dbQueriesPerReq: number;
}

function percentile(sorted: number[], p: number): number {
  if (sorted.length === 0) return 0;
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1));
  return Number(sorted[idx].toFixed(2));
}

async function runHttpBenchmark(
  baseUrl: string,
  endpoint: string,
  headers: Record<string, string>,
  getQueryCount: () => number,
  resetQueryCount: () => void,
  requests = 100,
  concurrency = 10,
  warmup = 10,
): Promise<HttpBenchResult> {
  // Warmup + single-request DB query count check
  for (let i = 0; i < warmup; i++) {
    await fetch(`${baseUrl}${endpoint}`, { headers });
  }
  resetQueryCount();
  const singleRes = await fetch(`${baseUrl}${endpoint}`, { headers });
  const singleBody = await singleRes.text();
  if (!singleRes.ok) {
    console.warn(`[CACHE-07a] Non-OK sample for ${endpoint}: status=${singleRes.status} body=${singleBody}`);
  }
  const dbQueriesPerReq = getQueryCount();

  // Concurrent load run
  const latencies: number[] = [];
  let errors = 0;
  let totalBytes = 0;
  let nextIdx = 0;

  const startedAt = performance.now();
  const workers = Array.from({ length: concurrency }, async () => {
    while (true) {
      const idx = nextIdx++;
      if (idx >= requests) break;
      const t0 = performance.now();
      try {
        const res = await fetch(`${baseUrl}${endpoint}`, { headers });
        const buf = await res.arrayBuffer();
        totalBytes += buf.byteLength;
        if (!res.ok) {
          errors++;
        }
      } catch {
        errors++;
      }
      latencies.push(performance.now() - t0);
    }
  });
  await Promise.all(workers);
  const totalSec = (performance.now() - startedAt) / 1000;
  latencies.sort((a, b) => a - b);

  return {
    endpoint,
    requests,
    concurrency,
    errors,
    rps: Number((requests / totalSec).toFixed(1)),
    p50Ms: percentile(latencies, 50),
    p95Ms: percentile(latencies, 95),
    p99Ms: percentile(latencies, 99),
    maxMs: Number((latencies[latencies.length - 1] ?? 0).toFixed(2)),
    avgBytes: Math.round(totalBytes / Math.max(1, requests)),
    dbQueriesPerReq,
  };
}

async function main(): Promise<void> {
  assertLocalSafeEnvironment();

  // Configure local development env before importing AppModule
  process.env['APP_ENV'] = 'development';
  process.env['NODE_ENV'] = 'development';
  process.env['SUPABASE_URL'] = LOCAL_SUPABASE_URL;
  process.env['SUPABASE_SERVICE_ROLE_KEY'] =
    process.env['SUPABASE_SERVICE_ROLE_KEY'] || signLocalServiceRoleJwt(LOCAL_JWT_SECRET);
  process.env['REDIS_URL'] = process.env['REDIS_URL'] || 'redis://127.0.0.1:6379';
  process.env['REDIS_URL_BULLMQ'] = process.env['REDIS_URL_BULLMQ'] || 'redis://127.0.0.1:6379';
  process.env['REDIS_URL_AUTH'] = process.env['REDIS_URL_AUTH'] || 'redis://127.0.0.1:6379';
  process.env['JWT_SECRET'] = process.env['JWT_SECRET'] || 'local-benchmark-jwt-secret-32-chars-min';
  process.env['OTP_PEPPER'] = process.env['OTP_PEPPER'] || 'local-benchmark-otp-pepper-32-chars-min';
  process.env['TURNSTILE_SECRET_KEY'] = process.env['TURNSTILE_SECRET_KEY'] || 'local-benchmark-turnstile';
  process.env['RAZORPAY_KEY_ID'] = process.env['RAZORPAY_KEY_ID'] || 'rzp_test_local_benchmark';
  process.env['RAZORPAY_KEY_SECRET'] = process.env['RAZORPAY_KEY_SECRET'] || 'local_benchmark_secret';
  process.env['RAZORPAY_WEBHOOK_SECRET'] = process.env['RAZORPAY_WEBHOOK_SECRET'] || 'local_benchmark_webhook';
  process.env['LOG_LEVEL'] = 'error';

  const db = new Client({ connectionString: LOCAL_DB_URL });
  await db.connect();

  let app: NestFastifyApplication | undefined;
  try {
    await seedBenchmarkDataset(db);
    const explainResults = await runExplainSuite(db);

    console.log('\n[CACHE-07a] EXPLAIN (ANALYZE, BUFFERS) Results (5,000 jobs, 100 apps on hot job):');
    console.table(
      explainResults.map((r) => ({
        Query: r.name,
        'Plan (ms)': r.planningMs.toFixed(3),
        'Exec (ms)': r.executionMs.toFixed(3),
        Rows: r.actualRows,
        'Hit/Read Blks': `${r.sharedHit}/${r.sharedRead}`,
        Nodes: r.scanNodes.join(' -> '),
      })),
    );

    // Dynamically import AppModule after env is set
    const { AppModule } = await import('../../apps/api/src/app.module.js');
    const { ThrottlerGuard } = await import('../../apps/api/node_modules/@nestjs/throttler/dist/index.js');
    const { SUPABASE_CLIENT } = await import('../../apps/api/src/database/supabase.provider.js');
    const { JwtService } = await import('../../apps/api/src/auth/jwt.service.js');
    const { OtpRedisService } = await import('../../apps/api/src/auth/otp-redis.service.js');

    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(ThrottlerGuard)
      .useValue({ canActivate: () => true })
      .compile();

    app = moduleRef.createNestApplication<NestFastifyApplication>(new FastifyAdapter());
    await app.init();
    await app.getHttpAdapter().getInstance().ready();

    // Instrument SUPABASE_CLIENT to count .from() and .rpc() calls per request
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

    // Prepare authenticated employer JWT + auth:state in Redis
    const jwtService = app.get(JwtService);
    const otpRedis = app.get(OtpRedisService);
    await otpRedis.setAuthState(HOT_EMPLOYER_ID, {
      role: 'employer',
      status: 'active',
      tokenVersion: 0,
    });
    const employerToken = await jwtService.signAccessToken(HOT_EMPLOYER_ID, 0, {
      role: 'employer',
      status: 'active',
    });

    const publicHeaders = {};
    const employerHeaders = { Authorization: `Bearer ${employerToken}` };

    const endpoints: Array<{ path: string; headers: Record<string, string> }> = [
      { path: '/jobs?q=developer&city=Mumbai&limit=20', headers: publicHeaders },
      { path: '/jobs?employmentType=Full-time&limit=20', headers: publicHeaders },
      { path: '/jobs/perf-job-0001', headers: publicHeaders },
      { path: '/locations/states', headers: publicHeaders },
      { path: '/locations/districts?state=27', headers: publicHeaders },
      { path: '/locations/pincode/400001', headers: publicHeaders },
      { path: '/profiles/business/perf-company-0001', headers: publicHeaders },
      { path: '/jobs/employer/me', headers: employerHeaders },
      { path: `/jobs/${HOT_JOB_ID}/applications`, headers: employerHeaders },
    ];

    const httpResults: HttpBenchResult[] = [];
    for (const ep of endpoints) {
      const res = await runHttpBenchmark(
        baseUrl,
        ep.path,
        ep.headers,
        () => queryCount,
        () => {
          queryCount = 0;
        },
        50,
        10,
        5,
      );
      httpResults.push(res);
    }

    console.log('\n[CACHE-07a] Live HTTP Baseline (50 reqs @ concurrency 10, real local Postgres + Redis):');
    console.table(
      httpResults.map((r) => ({
        Endpoint: r.endpoint,
        'Req/s': r.rps,
        'p50 (ms)': r.p50Ms,
        'p95 (ms)': r.p95Ms,
        'p99 (ms)': r.p99Ms,
        'Max (ms)': r.maxMs,
        'DB Q/req': r.dbQueriesPerReq,
        'Avg Bytes': r.avgBytes,
        Errors: r.errors,
      })),
    );
  } finally {
    if (app) {
      await app.close();
    }
    await db.end();
  }
}

main()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error('[CACHE-07a] Benchmark failed:', err);
    process.exit(1);
  });
