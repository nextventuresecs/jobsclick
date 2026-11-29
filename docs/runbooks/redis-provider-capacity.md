# Redis Provider Capacity, Eviction & Restart Baseline (INFRA-04)

## 1. Eviction Policy (`noeviction` Required)

- **BullMQ (`REDIS_URL_BULLMQ`):** BullMQ (`v6.3.15`) strictly requires `maxmemory-policy = noeviction` (`https://docs.bullmq.io/guide/going-to-production`). If Redis evicts keys under memory pressure, active job locks, delayed sets, or job metadata can be silently dropped.
- **Upstash Default:** Upstash Redis disables eviction by default (behaving like `noeviction` and returning OOM on write when full) unless eviction is explicitly toggled on (`https://upstash.com/docs/redis/features/eviction`). **Eviction must remain OFF** on both `bullmq` and `auth` databases.
- **Read-Only Verification:** Run `node scripts/infra/verify-redis-provider.mjs` against a target environment. It executes read-only `PING`, `INFO`, `CONFIG GET maxmemory-policy`, and a 2-key `EVAL` probe without mutating or deleting any keys, and never logs raw URLs.

## 2. Upstash Plan & Command Cost Baseline

- **Pay-As-You-Go vs Fixed Plan (`https://upstash.com/docs/redis/overall/pricing`):**
  - BullMQ workers poll Redis continuously for waiting, delayed, and stalled jobs. With 10 workers active in production (`apps/worker/src/main.ts`), default `drainDelay: 5s` and `stalledInterval: 30s` generate steady background command volume even when queues are idle.
  - On **Pay-As-You-Go**, every idle poll command is billed per request, causing avoidable cost spikes.
  - **Recommendation:** Use an Upstash **Fixed** plan for `bullmq` (flat-rate command ceiling) and tune `drainDelay` / `stalledInterval` via `INFRA-05`. Keep `auth` on an isolated single-primary instance so queue spikes never consume OTP quota.

### 2.1 Worker Polling & Lock Tuning (`WORKER_TUNED_POLLING`, INFRA-05)
Centralized in `apps/worker/src/config/worker-options.ts` (gated by `WORKER_TUNED_POLLING=true`, default `false` = BullMQ defaults):
- **Staging:** `drainDelay: 60s`, `stalledInterval: 120s`, `lockDuration: 60s` (`120s` for `bulk-import`, `pdf-generator`, `invite-wave`).
- **Production:** `drainDelay: 20s`, `stalledInterval: 30s`, `lockDuration: 30s` (`120s` for `bulk-import`, `pdf-generator`, `invite-wave`).
- **Constraints:** `lockDuration` must exceed the longest event-loop/heartbeat gap (`pdf-generator` cold renders can take ~12s), and `stalledInterval >= lockDuration`. PDF concurrency remains `10` until production memory profiling justifies lowering it.
- **Rollback:** Set `WORKER_TUNED_POLLING=false` (or unset) to revert immediately to BullMQ defaults.

### 2.2 Queue Retention & Payload Policy (`INFRA-11`)
- `getQueueJobOptions(queueName, env)` (`packages/validation/src/queues.ts`) enforces BOTH `age` and `count` on `removeOnComplete` and `removeOnFail` across all queues (including `PAYMENTS_*` queues):
  - **Staging:** `removeOnComplete: { age: 3600, count: 100 }`, `removeOnFail: { age: 86400, count: 200 }`.
  - **Production:** `removeOnComplete: { age: 86400, count: 1000 }`, `removeOnFail: { age: 604800, count: 1000 }`.
- Legacy inline `csvContent` upload (`POST /bulk/batches`) and QStash `import-batch` webhook are deprecated (log warning; set `BULK_REJECT_LEGACY_CSV=true` after one release to reject). `import.processor.ts` remains compatible with in-flight `csvContent` jobs for one release.
- **Rollback:** Set `BULK_REJECT_LEGACY_CSV=false` (default) to re-allow legacy inline CSV uploads.

## 3. Railway Restart & Healthcheck Policy

- **API (`apps/api`):** HTTP readiness/liveness via `/health` and `/health/ready`; Railway should use `ON_FAILURE` restart policy with bounded retries.
- **Worker (`apps/worker`):** Private service (no public HTTP ingress). Readiness is tracked via `WORKER_READY_FILE` (`apps/worker/src/main.ts:518-550`), `apps/worker/Dockerfile` `HEALTHCHECK`, and throttled Redis `EVAL` probe (`60s` healthy / `10s` failing, `3s` timeout in `apps/worker/src/health.ts`).
- **Startup & Shutdown (`INFRA-08`):** `apps/worker/src/config/lifecycle.ts` classifies startup errors into `permanent` (`REDIS_QUOTA_EXHAUSTED`, `REDIS_AUTH_FAILED`, `REDIS_CLUSTER_CROSSSLOT`, `INVALID_CONFIGURATION` — exit `1` once, no hot loop) vs `transient` (bounded exponential backoff + jitter up to `WORKER_STARTUP_MAX_WAIT_MS=60000`). `workers.run()` is not called until `waitUntilReady()` and `scheduleRepeatableJobs()` succeed. On `SIGTERM`/`SIGINT`, all workers are paused immediately, active jobs drain up to `WORKER_SHUTDOWN_TIMEOUT_MS=25000` (inside Railway's default `30s` `terminationGracePeriod`), queues close, and Redis `quit()`s cleanly.
- **Railway Settings (`REQUIRES HUMAN ACTION`):** Verify `ON_FAILURE` restart policy (`maxRetries >= 3`), `healthcheckPath` on API (`/health`), Docker `HEALTHCHECK` on worker (`apps/worker/Dockerfile`), and `terminationGracePeriod >= 30s` (> `WORKER_SHUTDOWN_TIMEOUT_MS`).

## 4. Human Action Checklist (REQUIRES HUMAN ACTION)

Live provider settings cannot be verified from source control. An operator must verify in the Upstash & Railway consoles:
- [ ] **Upstash Console (`bullmq` DB, staging & prod):** Eviction = **Disabled (`noeviction`)**; plan = **Fixed** (or Pay-As-You-Go budget alert configured); memory limit & max connections sufficient for 10 workers + API producers.
- [ ] **Upstash Console (`auth` DB, staging & prod):** Eviction = **Disabled (`noeviction`)**; **single-primary** (non-clustered, no CROSSSLOT); separate database from `bullmq`.
- [ ] **Upstash Resource Tags:** Confirm `REDIS_RESOURCE_ID_BULLMQ` and `REDIS_RESOURCE_ID_AUTH` in Railway match the actual Upstash database names/IDs.
- [ ] **Railway Service Settings:** Confirm `api` and `worker` restart policy (`ON_FAILURE`), healthcheck path/timeout, and `ENABLE_P2_*` flags in staging vs production.
