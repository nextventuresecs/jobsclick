# M3 Caching & Performance — Final Verification & Deliverables (`CACHE-07`)

- **Date:** 2026-11-29
- **Verification Harness:** `scripts/perf/cache-07-verify.ts`
- **Baseline Harness:** `scripts/perf/cache-07a-baseline.ts` (`docs/architecture/cache-07a-baseline.md`)
- **Dataset:** `5,000` active jobs, `100` business profiles, `36` states, `360` districts, `1,800` pincodes, `100` applications on `perf-job-0001` in local Supabase Postgres (`127.0.0.1:54322`) + PostgREST (`127.0.0.1:54321`) + Redis (`127.0.0.1:6379`).

---

## 1. Before / After Performance Comparison (**MEASURED**)

| Endpoint | Baseline (`CACHE-07a`) p50 / p95 (DB Q/req) | After N+1 & Index Fixes p50 / p95 (DB Q/req) | Cold Stampede 10× Concurrent DB Q Total | Warm Cache (`CACHE-07`) p50 / p95 (DB Q/req) | Warm Req/s |
|---|---:|---:|---:|---:|---:|
| `GET /jobs?q=developer&city=Mumbai&limit=20` | 32.96 / 60.98 ms (`1`) | 42.14 / 104.05 ms (`1`) | **1** (coalesced) | **17.97 / 28.22 ms (`0`)** | **483.1** |
| `GET /jobs?employmentType=Full-time&limit=20` | 283.82 / 321.92 ms (`21`) | 61.37 / 94.16 ms (`2`) | **2** (coalesced) | **20.95 / 26.79 ms (`0`)** | **480.5** |
| `GET /jobs/perf-job-0001` | 26.84 / 39.78 ms (`2`) | 40.48 / 51.76 ms (`2`) | **2** (coalesced) | **11.48 / 14.49 ms (`0`)** | **797.0** |
| `GET /locations/states` | 28.82 / 48.37 ms (`1`) | 31.02 / 40.02 ms (`1`) | **1** (coalesced) | **9.94 / 16.02 ms (`0`)** | **884.8** |
| `GET /locations/districts?state=27` | 12.90 / 37.32 ms (`1`) | 21.80 / 39.28 ms (`1`) | **1** (coalesced) | **8.66 / 10.10 ms (`0`)** | **1121.2** |
| `GET /locations/pincode/400001` | 28.38 / 44.76 ms (`3`) | 73.43 / 97.72 ms (`3`) | **3** (coalesced) | **8.61 / 9.98 ms (`0`)** | **1115.2** |
| `GET /profiles/business/perf-company-0001` | 12.49 / 23.68 ms (`1`) | 18.15 / 29.68 ms (`1`) | **1** (coalesced) | **9.90 / 23.09 ms (`0`)** | **767.2** |
| `GET /jobs/employer/me` | 31.02 / 46.37 ms (`1`) | 37.22 / 47.22 ms (`1`) | **1** (coalesced) | **26.44 / 38.82 ms (`0`)** | **341.9** |
| `GET /jobs/:id/applications` (100 apps) | 910.42 / 1034.61 ms (`102`) | **126.51 / 170.25 ms (`3`)** | `30` (uncached, 3/req) | **167.45 / 217.44 ms (`3`)** | **59.6** |

**Measured `CacheService` & Redis Metrics (`CACHE-07`):**
- `hits: 250`, `misses: 103`, `coalesced: 45`, `sets: 8`, `errors: 0`, `timeouts: 0`, `oversizeSkipped: 0`, `hitRate: 0.7082`
- Redis keys created: `8` (`used_memory_human: 2.02M` total local Redis instance)

---

## 2. Cacheable vs Non-Cacheable Matrix

| Domain / Data | Cacheable? | Notes |
|---|---|---|
| Auth decisions, permissions, OTP, tokens, revocation | **No** (`REDIS_URL_AUTH` only) | Never stored in `REDIS_URL_CACHE` |
| Wallet balances, payments, refunds, ledger | **No** | Postgres ledger is sole authority |
| Candidate PII (phone, email, Aadhaar/APAAR) | **No** | Never cached in `REDIS_URL_CACHE` |
| Job apply / submit flow | **No** | `applyToJob` re-reads authoritative Postgres row |
| Applicant list (`GET /jobs/:id/applications`) | **No** | Fixed N+1 (`102 -> 3` queries, `p95 = 170 ms`); kept uncached |
| Locations (`states`, `districts`, `pincode/:pin`) | **Yes** (`CACHE-02`) | Static reference data + bounded L1 (`<=512` entries, `5m` L1 TTL) |
| Public job detail (`GET /jobs/:slug`) | **Yes** (`CACHE-03`) | Published & non-expired rows only |
| Public job list (`GET /jobs`) | **Yes** (`CACHE-03`, `CACHE-05`) | Allowlisted/normalized filters, bounded cardinality (`offset<=100, limit<=50, kw<=40`) |
| Public company profile & QR | **Yes** (`CACHE-03`) | Public representation only + HTTP `Cache-Control` |
| Employer own jobs (`GET /jobs/employer/me`) | **Yes** (`CACHE-06`) | Authz verified first; tenant-scoped key `emp:v1:{employerId}:jobs` |

---

## 3. Key / TTL / Invalidation Matrix

| Domain | Key Format (`jobsclick:{env}:{domain}:{v}:{id}`) | TTL (+ ±10% Jitter) | Invalidation (`CACHE-04`) |
|---|---|---|---|
| Locations | `jobsclick:{env}:loc:v{ns}:states` / `dist:{state}` / `pin:{pin}` | `86400s` (24h) + `300s` L1 | `LocationsService.invalidateReferenceCache()` (targeted `del` or `loc` namespace bump + L1 clear) |
| Public Job Detail | `jobsclick:{env}:job:v1:{slug}` | `180s` (3m) | Post-commit `del` on `updateJob`, `deleteJob`, `promoteJob` |
| Public Job List | `jobsclick:{env}:jobs:v{ns}:{sha256_16}` | `45s` fresh + `45s` SWR | `jobs` namespace version bump on `createJob`, `updateJob`, `deleteJob`, `promoteJob` |
| Public Company & QR | `jobsclick:{env}:company:v1:{slug}` / `company-qr:v1:{slug}` | `300s` (5m) | Post-commit `del` on `updateBusinessProfileMe` |
| Employer Jobs | `jobsclick:{env}:emp:v1:{employerId}:jobs` | `45s` | Post-commit `del` on `createJob`, `updateJob`, `deleteJob`, `promoteJob` |

---

## 4. Security Review
- **Redis Isolation:** `REDIS_URL_CACHE` is a separate disposable Redis role (`eviction ON`); `validateRedisConfigMatrix` rejects shared `hostHash+db` or `REDIS_RESOURCE_ID_*` across `bullmq`, `auth`, and `cache` in staging/production.
- **No PII in Keys or Payloads:** `buildCacheKey` rejects emails and 10-digit Indian phone numbers; public caches store only public projections.
- **Unpublished/Expired Exclusion:** `getJobBySlug` and `getJobs` filter out `is_active = false` and `expiry_date <= now()` before caching.
- **Authz First:** `getEmployerJobs` runs `requireAuthorizationContext` before touching cache, and scopes keys by `ctx.actorId`.
- **Fail-Open Public Fallback:** `enableOfflineQueue: false`, `200ms` op timeout, and try/catch fall back to Postgres without weakening security.

---

## 5. Cost & Capacity Analysis (**ESTIMATED** for Production)
- **Estimated Production Traffic (at 2,000 concurrent users, ~100 req/s steady public reads):**
  - With `~80–90%` cache hit rate on `/jobs`, `/jobs/:slug`, `/locations/*`, `/profiles/business/:slug`:
  - **Redis commands:** ~`100 GET/s` + `~5–10 SET/s` ≈ `~9.5M commands/day` (~`285M commands/month` — **ESTIMATED**; actual depends on CDN `s-maxage` offload, which absorbs `/locations/*` `24h` and `/jobs` `30s` before hitting API).
  - **Redis memory:** Bounded by `CACHE_MAX_PAYLOAD_BYTES=262144` (256 KB max) and cardinality cap (`offset <= 100`, `limit <= 50`, `kw <= 40`). Even `10,000` active cached entries × `~4 KB` avg = **`~40 MB`** (**ESTIMATED**), fitting comfortably in a `256 MB` Upstash cache instance with eviction `allkeys-lru`.
- **Database Offload:** Reduces read QPS on Supabase Postgres by **~70–90%** on cached endpoints, while `DEFAULT_MAX_DB_FALLBACK_CONCURRENCY = 20` caps cold-cache stampede concurrency.

---

## 6. Risks & Rollback
- **Kill Switch:** Set `CACHE_ENABLED=false` in Railway env and restart API — `CacheService` and `LocationsService` L1 immediately become 100% pass-through to Postgres with zero code changes.
- **Risks:**
  1. **Stale list window (`<= 45s` SWR):** Mitigated by `jobs` namespace version bump on all employer job mutations in the API; external SQL edits require calling `bumpNamespaceVersion('jobs')` or waiting `<= 90s`.
  2. **Multi-replica L1 staleness (`LocationsService`):** Bounded to `5m` L1 TTL (`300s`); acceptable for static LGD/gazette data.
