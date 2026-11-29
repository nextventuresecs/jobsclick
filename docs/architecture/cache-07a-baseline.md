# CACHE-07a: Baseline Measurement Report (Pre-Optimization)

- **Date:** 2026-11-29
- **Harness:** `scripts/perf/cache-07a-baseline.ts`
- **Command:** `pnpm --filter @indian-job-portal/api exec tsx ../../scripts/perf/cache-07a-baseline.ts`
- **Environment:** Local Supabase PostgreSQL (`127.0.0.1:54322`), local PostgREST (`127.0.0.1:54321`), local Redis (`127.0.0.1:6379`), NestJS Fastify `AppModule` (`APP_ENV=development`, `NODE_ENV=development`), **no response cache enabled**.
- **Seeded Dataset:** `36` states, `360` districts, `1,800` pincodes, `100` business profiles, `5,000` active jobs (`5%` featured), `100` applications on `perf-job-0001` (`30000000-0000-4000-a000-000000000001`).

> All numbers below are **MEASURED** in local isolated execution against real Postgres + PostgREST + Redis.

---

## 1. Live HTTP Baseline (50 requests @ concurrency 10, 5 warmup)

| Endpoint | Req/s | p50 (ms) | p95 (ms) | p99 (ms) | Max (ms) | DB Q/req | Avg Bytes | Errors |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| `GET /jobs?q=developer&city=Mumbai&limit=20` (RPC `search_jobs`) | 254.2 | 32.96 | 60.98 | 63.01 | 63.01 | 1 | 12109 | 0 |
| `GET /jobs?employmentType=Full-time&limit=20` (PostgREST fallback) | 33.4 | 283.82 | 321.92 | 326.31 | 326.31 | **21** | 12271 | 0 |
| `GET /jobs/perf-job-0001` | 337.8 | 26.84 | 39.78 | 43.03 | 43.03 | 2 | 601 | 0 |
| `GET /locations/states` | 334.2 | 28.82 | 48.37 | 48.80 | 48.80 | 1 | 2972 | 0 |
| `GET /locations/districts?state=27` | 555.3 | 12.90 | 37.32 | 37.44 | 37.44 | 1 | 1685 | 0 |
| `GET /locations/pincode/400001` | 306.4 | 28.38 | 44.76 | 45.93 | 45.93 | 3 | 403 | 0 |
| `GET /profiles/business/perf-company-0001` | 641.7 | 12.49 | 23.68 | 23.73 | 23.73 | 1 | 180 | 0 |
| `GET /jobs/employer/me` (50 jobs) | 296.4 | 31.02 | 46.37 | 48.20 | 48.20 | 1 | 35892 | 0 |
| `GET /jobs/:id/applications` (100 apps) | 10.7 | **910.42** | **1034.61** | **1049.13** | 1049.13 | **102** | 40401 | 0 |

---

## 2. Postgres `EXPLAIN (ANALYZE, BUFFERS)` Baseline (5,000 jobs, 100 apps)

| Query | Plan (ms) | Exec (ms) | Rows | Shared Hit/Read | Plan Nodes |
|---|---:|---:|---:|---:|---|
| `search_jobs` RPC (`q=developer`, `city=Mumbai`) | 0.072 | 6.325 | 20 | 1892/0 | `Function Scan` |
| `GET /jobs` fallback (`employment_type='Full-time'`) | 0.210 | 1.585 | 20 | 1154/0 | `Limit -> Sort -> Seq Scan(jobs)` |
| `GET /jobs/:slug` (`public_slug`) | 0.065 | 0.033 | 1 | 3/0 | `Index Scan(jobs)[idx_jobs_public_slug]` |
| `GET /locations/states` | 0.065 | 0.057 | 36 | 1/0 | `Sort -> Seq Scan(states)` |
| `GET /locations/districts?state=27` | 0.348 | 0.095 | 10 | 6/0 | `Sort -> Bitmap Heap Scan(districts) -> Bitmap Index Scan[idx_districts_state_code]` |
| `GET /locations/pincode/400001` | 0.115 | 0.029 | 1 | 3/0 | `Index Scan(pincodes)[pincodes_pkey]` |
| `GET /profiles/business/:slug` | 0.187 | 0.035 | 1 | 3/0 | `Seq Scan(business_profiles)` |
| `GET /jobs/employer/me` | 0.068 | 0.182 | 50 | 101/0 | `Sort -> Bitmap Heap Scan(jobs) -> Bitmap Index Scan[idx_jobs_employer_id]` |
| `GET /jobs/:id/applications` (100 apps) | 0.106 | 0.043 | 100 | 2/0 | `Sort -> Seq Scan(applications)` |

---

## 3. Bottlenecks Confirmed (Fix-First Before Caching)

1. **N+1 on `GET /jobs/:id/applications` (`102` DB queries/req, `p95 = 1034.61 ms`):**
   - Exceeds the `500 ms` API SLA by `>2x`.
   - Cause: `JobsService.getJobApplications` loops over every application row and awaits `profileRepository.findSeekerProfileByUserId(app.applicant_id)`.
   - Fix-first: Batch-fetch seeker profiles in 1 query (`WHERE user_id = ANY(...)` / `.in('user_id', ids)`), plus paginate applications.
2. **N+1 + `Seq Scan` on `GET /jobs?employmentType=...` (`21` DB queries/req, `p95 = 321.92 ms`):**
   - `search_jobs` RPC does not support `employment_type` (or `companyId`), forcing fallback to PostgREST + N+1 `findBusinessProfileByUserId` per job row, plus `Seq Scan(jobs)` (`1,154` blocks).
   - Fix-first: Support `p_employment_type` and `p_company_slug` in `search_jobs` (or batch-fetch `business_profiles` on fallback) and add partial/composite index on `jobs(is_active, employment_type, created_at DESC)` and `jobs(lower(city))` / `jobs(employer_id, created_at DESC)`.
3. **2-query sequential fetch on `GET /jobs/:slug` (`2` DB queries/req):**
   - Fetches `jobs` then `business_profiles` sequentially; can use a single joined/view read (`public_jobs` / `PublicDiscoveryRepository`).
4. **3-query lookup on `GET /locations/pincode/:pin` (`3` DB queries/req):**
   - High-cacheability static reference data; ideal for `CACHE-02` (`24h` TTL).
