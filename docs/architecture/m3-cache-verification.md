# M3 Caching & Performance Verification Report (CACHE-07)

**Environment:** Local Supabase Postgres (`127.0.0.1:54322`, 5,000 jobs, 100 business profiles, 36 states, 360 districts, 1,800 pincodes, 100 applications on `perf-job-0001`) + Local Redis (`127.0.0.1:6379`).
**Harness:** [`scripts/perf/cache-07-verify.ts`](../../scripts/perf/cache-07-verify.ts)

---

## 1. Before / After Performance Comparison (MEASURED)

Three-way separation of **Baseline (`CACHE-07a`)** vs **After N+1 & Index Fixes (`CACHE_ENABLED=false`)** vs **Warm Cache (`CACHE_ENABLED=true`, all domain flags on)**:

| Endpoint | Baseline p50 / p95 (DB Q/req) | N+1 + Indexes Fixed, Cache OFF p50 / p95 (DB Q/req) | Warm Cache ON p50 / p95 (DB Q/req) | Redis Cmds / Req (Warm) | Warm vs Cache-OFF Speedup (p50) |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `GET /jobs?q=developer&city=Mumbai&limit=20` | — (added in M3) | 72.11ms / 234.20ms (1.0) | 17.29ms / 19.63ms (0.0) | `1.00` (`get`) | **4.2x** (11.9x p95) |
| `GET /jobs?employmentType=Full-time&limit=20` | 283.82ms / 321.92ms (21.0) | 96.09ms / 119.92ms (2.0) | 24.88ms / 31.08ms (0.0) | `1.00` (`get`) | **3.9x** (N+1+idx: 3.0x) |
| `GET /jobs/perf-job-0001` | — | 76.64ms / 94.96ms (2.0) | 18.76ms / 20.07ms (0.0) | `1.00` (`get`) | **4.1x** |
| `GET /locations/states` | — | 44.32ms / 54.37ms (1.0) | 15.84ms / 17.38ms (0.0) | `0.00` (L1 hit) | **2.8x** |
| `GET /locations/districts?state=27` | — | 42.30ms / 62.74ms (1.0) | 15.44ms / 21.66ms (0.0) | `0.00` (L1 hit) | **2.7x** |
| `GET /locations/pincode/400001` | — | 75.61ms / 92.15ms (3.0) | 9.16ms / 22.62ms (0.0) | `0.00` (L1 hit) | **8.3x** |
| `GET /profiles/business/perf-company-0001` | — | 34.91ms / 41.34ms (1.0) | 11.39ms / 15.94ms (0.0) | `1.00` (`get`) | **3.1x** *(flag default `false`)* |
| `GET /jobs/employer/me` (auth) | — | 72.48ms / 94.72ms (1.0) | 24.68ms / 33.15ms (0.0) | `3.00` (`2` auth + `1` cache `get`) | **2.9x** *(flag default `false`)* |
| `GET /jobs/:id/applications` (auth, uncached) | 910.42ms / 1034.61ms (102.0) | 121.98ms / 140.41ms (3.0) | 94.82ms / 119.91ms (3.0) | `2.00` (`2` auth `get`) | **7.5x vs baseline** (N+1 fix only) |

---

## 2. Cold Stampede Coalescing (10 Concurrent Requests on Empty Cache)

| Endpoint | p50 / p95 (ms) | Total DB Queries (for 10 reqs) | DB Q/req | Errors |
| :--- | :--- | :--- | :--- | :--- |
| `GET /jobs?q=developer&city=Mumbai&limit=20` | 58.07 / 58.83 | 1 | 0.10 | 0 |
| `GET /jobs?employmentType=Full-time&limit=20` | 46.96 / 48.20 | 2 | 0.20 | 0 |
| `GET /jobs/perf-job-0001` | 37.58 / 37.73 | 2 | 0.20 | 0 |
| `GET /locations/states` | 44.54 / 46.40 | 1 | 0.10 | 0 |
| `GET /locations/districts?state=27` | 27.40 / 28.30 | 1 | 0.10 | 0 |
| `GET /locations/pincode/400001` | 43.91 / 44.90 | 3 | 0.30 | 0 |
| `GET /profiles/business/perf-company-0001` | 29.73 / 32.12 | 1 | 0.10 | 0 |
| `GET /jobs/employer/me` | 87.68 / 91.04 | 1 | 0.10 | 0 |
| `GET /jobs/:id/applications` (uncached) | 126.80 / 138.40 | 30 | 3.00 | 0 |

---

## 3. Redis `INFO commandstats`, Memory & Cost Analysis

- **CacheService Metrics (Cold + Warm):** `hits: 225`, `misses: 103`, `coalesced: 45`, `sets: 8`, `errors: 0`, `timeouts: 0`, `oversizeSkipped: 0`, `hitRate: 0.686`.
- **Redis Memory:** `8` keys created, `used_memory_human: 2.01M`.
- **Commands per Warm Hit (`INFO commandstats`):**
  - **Versioned `GET /jobs` list:** `1.00 GET/req` (not `2.00`), because `CacheInvalidationService` caches the namespace version in-process for 5 seconds (`LOCAL_NS_MEMO_MS = 5_000`), avoiding an extra Redis `GET` on every hit.
  - **Public job/company detail:** `1.00 GET/req`.
  - **Reference `/locations/*`:** `0.00` Redis commands/req when warm in the bounded L1 cache (`<= 512` entries, 5-minute L1 TTL).
  - **CDN / HTTP Caching:** `GET /jobs` and `GET /jobs/:slug` emit `Cache-Control: public, s-maxage=30, stale-while-revalidate=59`; `/locations/*` emits `Cache-Control: public, max-age=86400`; `/profiles/business/:slug` emits `Cache-Control: public, s-maxage=120, stale-while-revalidate=300`. If Cloudflare is active in front of the API in staging/prod, CDN edge hits reduce origin + Redis traffic further.
- **Estimated Cost @ 20 rps public traffic:** At `1` Redis command per cache hit (or `0` when served by Cloudflare CDN / L1), 20 rps = ~51.8M commands/month worst-case if 100% miss CDN and hit Redis, or far lower with CDN `s-maxage=30` + L1.

---

## 4. Rollout Flags, Marginal Caches & Benchmark Limits

### Feature Flags (All Default `false` for Staged Rollout)
- `CACHE_ENABLED=false` (global kill switch)
- `CACHE_REFERENCE_ENABLED=false` (enable first in staging; verify if Cloudflare already serves `/locations/*`)
- `CACHE_PUBLIC_JOBS_ENABLED=false` (enable second in staging)
- `CACHE_PUBLIC_PROFILES_ENABLED=false` (**held off** — marginal gain on `GET /profiles/business/:slug`)
- `CACHE_EMPLOYER_DASHBOARD_ENABLED=false` (**held off** — marginal gain vs tenant-scope complexity on `GET /jobs/employer/me`)

### Index Migration Notes
- `supabase/migrations/20261130000000_jobs_performance_indexes.sql` (renamed from `20261129100000` to avoid colliding with `20261129100000_dispatch_outbox.sql`).
- Uses `CREATE INDEX IF NOT EXISTS` (standard Supabase migrations run inside a transaction, where `CREATE INDEX CONCURRENTLY` is disallowed by Postgres).
- `idx_jobs_lower_city_active` (`ON public.jobs (lower(city)) WHERE is_active = TRUE`) matches `LOWER(j.city) = LOWER(p_city)` in `search_jobs`.

### Benchmark Limits (Important)
1. **Local vs Staging RTT:** Local Postgres and local Redis run on `127.0.0.1` (<0.5ms RTT). In staging/prod (Railway -> Upstash), each Redis command adds a network round trip, so warm latency will be higher than local numbers.
2. **Synthetic Hit Rate:** The `68.6%` hit rate is from a scripted 10-cold + 45-warm run and does not represent production query diversity.
3. **Next Step in Staging:** Re-run `cache-07-verify.ts` (or staging load test) against real Upstash after enabling `CACHE_ENABLED=true` and `CACHE_PUBLIC_JOBS_ENABLED=true`, and verify `INFO commandstats` and Cloudflare `CF-Cache-Status`.

### Multi-Replica Staleness & Seed Invalidation Notes
- **Multi-replica namespace memo staleness:** `CacheInvalidationService` memoizes namespace versions in-process for `5s` (`LOCAL_NS_MEMO_MS = 5_000`) to avoid an extra Redis `GET` per hit. On multi-replica deployments, a job write on replica A is not observed by replica B for up to `5s` (plus any cached list TTL), which remains within the 30–120s public list freshness window.
- **Location reference invalidation (`loc`):** `LocationsService.invalidateReferenceCache()` exists, but no admin write endpoint currently modifies location seed tables. Reference data therefore refreshes on its 24h Redis TTL (and 5m L1 TTL). When updating location seed data at deploy time, run the helper script:
  - `APP_ENV=staging CACHE_ENABLED=true REDIS_URL_CACHE="..." pnpm --filter @indian-job-portal/api exec tsx ../../scripts/cache/bump-namespace.ts loc`
  - Or manually in Redis using the JSON envelope (`GET jobsclick:<env>:ns:v1:loc` first, then `SET jobsclick:<env>:ns:v1:loc '{"v":1,"data":<current+1>}' EX 2592000`). Do **not** use `INCR` or a bare integer `SET` because values are stored inside a `{"v":1,"data":N}` envelope.
  - Note: after a bump, each API replica can still serve its in-process L1 for up to 5 minutes (`L1_TTL_MS` in `LocationsService`), and the namespace memo adds up to 5s, so seed changes are visible everywhere within about 5 minutes.
