# Redis Topology & Multi-Key Scripting Constraints

## Overview

The authentication and OTP rate limiting subsystem (`AUTH-03`) uses atomic Redis Lua scripts (`checkAndIncrementOtpLimits` and `releaseOtpLimits`) to guarantee that all limits are validated prior to mutating any rate-limit state.

## Architectural Invariants

### 1. Single-Primary Redis Deployment
The atomic check script executes across four distinct keys in a single EVAL transaction:
1. `auth:cooldown:{phone}` (String / EX)
2. `auth:daily:{phone}` (String counter / EX)
3. `auth:ip_rate:{normIp}` (Sorted Set / EX)
4. `auth:ip_phone:{normIp}:{phone}` (String counter / EX)

Because these four keys have different key prefixes and parameters (`phone` vs `normIp`), they hash to different slot numbers in a distributed **Redis Cluster**. Executing a multi-key Lua command across differing hash slots produces a Redis `CROSSSLOT Keys in request don't hash to the same slot` error.

**Requirement:**
- The platform mandates a **single-primary Redis instance** (e.g., standard Railway Redis, AWS ElastiCache for Redis in non-cluster mode, or Redis with Sentinel).
- Cross-slot sharding across Redis Cluster is explicitly unsupported without key-hash tag refactoring.

### 2. Monotonic Time via `redis.call('TIME')`
- The Lua script does not trust application server timestamps (preventing clock drift issues across multi-instance API deployments).
- Monotonic server time is fetched directly within the Lua script via `local time = redis.call('TIME')` and converted to milliseconds:
  `nowMs = tonumber(time[1]) * 1000 + math.floor(tonumber(time[2]) / 1000)`.

### 3. Fail-Closed Connection Policy
- The Auth/OTP Redis client (`REDIS_URL_AUTH` or fallback `REDIS_URL`) is configured with:
  - `enableOfflineQueue: false`
  - `commandTimeout: 2000` (`REDIS_COMMAND_TIMEOUT_MS` default 2-second ceiling)
  - `maxRetriesPerRequest: 1`
  - Exponential reconnect backoff capped at 5s (`retryStrategy`), with `/health/ready` and startup probing failing loudly on `CROSSSLOT` or unavailable Redis.
- If Redis becomes unavailable, requests fail closed within 2 seconds with HTTP 503 (`ServiceUnavailableException`). No SMS messages are dispatched when rate-limiting state cannot be verified.

### 4. Idempotent Rollback (`releaseOtpLimits`)
- When downstream delivery fails (e.g., SMS provider outage), `releaseOtpLimits` is invoked with the exact `zsetMember` returned by `checkAndIncrementOtpLimits`.
- The script checks that counter values are greater than 0 before decrementing (`math.max(0, ...)`), preventing negative counters.
- Double-release calls or calls after key TTL expiration are safely idempotent.

## Role Isolation & Migration (INFRA-01 / INFRA-02)

### Role Allocation
All Redis consumers resolve connections exclusively via `resolveRedisConfig(env, role)` (`packages/validation/src/redis-config.ts`):

| Role | Env URL | Resource ID Tag | Consumer(s) | Topology & Policy |
| :--- | :--- | :--- | :--- | :--- |
| `bullmq` | `REDIS_URL_BULLMQ` | `REDIS_RESOURCE_ID_BULLMQ` | `apps/api` `QueueService`, `apps/worker` (`main.ts`, `InviteProcessor`, `BroadcastProcessor`) | Dedicated Redis; `noeviction`; worker uses `maxRetriesPerRequest: null` |
| `auth` | `REDIS_URL_AUTH` | `REDIS_RESOURCE_ID_AUTH` | `apps/api` `OtpRedisService` | Single-primary required (multi-key Lua `EVAL`); fail-closed (`enableOfflineQueue: false`, `commandTimeout: 2000`, `maxRetriesPerRequest: 1`) |
| `cache` | `REDIS_URL_CACHE` | `REDIS_RESOURCE_ID_CACHE` | Reserved (unused until M3) | Optional until M3 |

Generic `REDIS_URL` fallback is permitted **only** in `development` / `test` (`!isStrictEnv()`). In `staging` and `production`, `REDIS_URL_BULLMQ` and `REDIS_URL_AUTH` are both required, must use `rediss://`, must have distinct host/DBs, and must carry distinct `REDIS_RESOURCE_ID_<ROLE>` tags prefixed with `staging-` or `prod-`.

### Cutover Migration & Rollback (Single Shared `REDIS_URL` -> Isolated `bullmq` + `auth`)
1. **What lives where:**
   - **BullMQ Redis (`REDIS_URL_BULLMQ`):** `bull:<queue>:*` keys, `lock:invite-batch:*`, `lock:invite-job-delays:*`, `broadcast:sent:*`, `broadcast:skips:*`, `worker:scheduler-sync:lock`, and interim `qstash:done:*` / `qstash:lock:*` (moving to Postgres in INFRA-06).
   - **Auth Redis (`REDIS_URL_AUTH`):** `auth:cooldown:*`, `auth:daily:*`, `auth:ip_rate:*`, `auth:ip_phone:*`, `otp:*`, `auth:verify_ip:*`, `user:state:*`.
2. **Cutover procedure:**
   - Provision two separate Upstash Redis databases (`noeviction` enabled on both; `auth` must be single-primary).
   - Schedule a short maintenance window or drain active BullMQ queues (`bulk-import`, `invite-wave`) before switching `REDIS_URL_BULLMQ` so in-flight jobs complete on the old instance.
   - OTP and rate-limit counters have short TTLs (60s–24h) and are safe to let expire naturally on the old instance (or run a brief maintenance window during cutover).
   - Set `REDIS_URL_BULLMQ`, `REDIS_URL_AUTH`, `REDIS_RESOURCE_ID_BULLMQ`, `REDIS_RESOURCE_ID_AUTH` in Railway for `api` and `worker` and redeploy.
3. **Rollback:**
   - Point `REDIS_URL_BULLMQ` and `REDIS_URL_AUTH` back to the previous Redis URLs (and revert the PR if `REDIS_RESOURCE_ID_*` validation must be bypassed) and redeploy.

### Producer vs Worker Client Policy (`QUEUE_PRODUCER_STRICT`, INFRA-03)
- **Worker (`apps/worker/src/main.ts`):** Always uses `maxRetriesPerRequest: null` (required by BullMQ blocking commands).
- **Producer (`apps/api/src/queue/queue.service.ts`):** When `QUEUE_PRODUCER_STRICT=true`, sets `enableOfflineQueue: false`, `maxRetriesPerRequest: 2`, `connectTimeout: 2000`, `enableReadyCheck: true`, and jittered `retryStrategy` while keeping the 3s `QUEUE_PUBLISH_TIMEOUT_MS` deadline and `503 QUEUE_UNAVAILABLE`.
- **Deterministic `invite-wave` `jobId`:** `publishInviteWaveJob` uses `jobId: wave-${waveId}` so duplicate enqueues after timeout are deduplicated by BullMQ.
- **Rollback:** Set `QUEUE_PRODUCER_STRICT=false` (or unset) to revert producer client options immediately.

### Durable Transactional Outbox (`OUTBOX_DURABLE_DISPATCH`, INFRA-13)
- `public.dispatch_outbox` (`supabase/migrations/20261129100000_dispatch_outbox.sql`) provides transactional outbox durability for `privacy-erasure`, `bulk-import`, and `invite-wave` (reusing `private_payments.outbox` `FOR UPDATE SKIP LOCKED` mechanics; `refunds` already write to `private_payments.outbox` inside `rpc_apply_refund`).
- Enable with `OUTBOX_DURABLE_DISPATCH=true` (after applying the migration). When enabled, `AdminService.requestAccountDeletion` and `BulkService` write the business row + outbox row in ONE Postgres transaction, attempt immediate BullMQ enqueue with `jobId = outbox.id`, and mark `dispatched` on success; if Redis is unavailable, the worker's single consolidated `dispatch-outbox-periodic` scheduler (60s) drains pending rows with bounded exponential backoff (`max_attempts = 5` -> `dead`).
- **Rollback:** Set `OUTBOX_DURABLE_DISPATCH=false` to revert to immediate enqueue + fail-fast; any pending `dispatch_outbox` rows continue draining safely while `dispatch-outbox` worker is active.
