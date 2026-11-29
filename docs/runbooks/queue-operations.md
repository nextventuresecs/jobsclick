# Queue, Redis & QStash Operations Runbook (INFRA-14)

## 1. Measured Baselines & Alert Thresholds

| Signal | Measured Baseline | Warning Threshold | Critical Threshold | Source |
| :--- | :--- | :--- | :--- | :--- |
| Worker cold boot + 10 queues (32s) | `1,172` Redis commands (`evalsha: 102`, `bzpopmin: 63`) | `> 5,000` cmds/min sustained idle | `> 80%` Upstash daily/plan limit | `INFO commandstats` (isolated `redis:7-alpine`) |
| Worker readiness probe | `1` `EVAL`/min (`~1,440`/day, `<0.3%` Free tier) | `2` consecutive probe failures | `> 60s` `WORKER_READY_FILE` stale | `apps/worker/src/health.ts` |
| Queue `oldestWaitingAgeSeconds` | `0s` idle | `> 120s` (`bulk-import`/`invite-wave`) | `> 600s` | `worker.metrics.sample` (opt-in `METRICS_SAMPLER_ENABLED=true`, leader-locked, default 300s = `~2,880` cmds/day) |
| `dispatch_outbox` pending age | `< 60s` (1m outbox tick) | `> 300s` | `dead_count > 0` | `rpc_dispatch_outbox_metrics()` |
| Worker RSS memory | `~90–150 MB` idle | `> 380 MB` (75% of 512MB) | `> 460 MB` (OOM risk during PDF/50k) | `worker.metrics.sample` (`memoryRssMb`) |
| `redisErrors` | `0` | `>= 3` in 5m | `> 0` `REDIS_QUOTA_EXHAUSTED` / `AUTH` | `worker.metrics.sample` + Sentry |

*Upstash command usage should be monitored via the Upstash Console / Prometheus integration rather than high-frequency Redis polling.*

---

## 2. Playbooks

### Playbook A — Failed-Job Replay
1. Inspect the failed job in Bull-Board (`/admin/queues/ui`) or `GET /admin/metrics` — **never** log PII from job data (`sanitizeFailedJobData` strips `phone`/`email`/`csvContent`).
2. Confirm the root cause (e.g., transient Supabase timeout or MSG91 5xx) is resolved.
3. For BullMQ failed jobs: retry via Bull-Board UI or `await job.retry()`. All consumers (`invite-wave`, `bulk-import`, `privacy-erasure`, `broadcast-queue`) are idempotent.
4. For `public.dispatch_outbox` rows in `status = 'dead'`:
   ```sql
   UPDATE public.dispatch_outbox
   SET status = 'pending', attempts = 0, next_attempt_at = now(), updated_at = now()
   WHERE id = '<outbox_uuid>' AND status = 'dead';
   ```

### Playbook B — Redis Outage (`bullmq` or `auth`)
1. Check `GET /health/ready` on API and worker logs (`[Worker Readiness]`).
2. **`auth` Redis outage:** OTP endpoints intentionally **fail closed** (`503`). Do not bypass OTP rate limits; restore Upstash `auth` connectivity or failover.
3. **`bullmq` Redis outage:** With `OUTBOX_DURABLE_DISPATCH=true`, `privacy-erasure`, `bulk-import`, and `invite-wave` writes remain safely queued in `public.dispatch_outbox` and drain automatically once `bullmq` Redis recovers.

### Playbook C — Upstash Quota Exhausted (`ERR max requests limit exceeded`)
1. Worker classifies `REDIS_QUOTA_EXHAUSTED` as **permanent** (`INFRA-08`) and exits `1` once (no crash-loop).
2. Verify in Upstash Console whether `bullmq` is on Free tier instead of Fixed plan, or if a runaway retry/polling loop occurred.
3. Upgrade/reset quota in Upstash Console, ensure `WORKER_TUNED_POLLING=true` is set, and redeploy/restart the Railway worker service.

### Playbook D — QStash DLQ / Failed Deliveries
1. Check Upstash QStash Console DLQ and `public.qstash_deliveries` (`WHERE status = 'in_flight'` or failed deliveries).
2. If a delivery is stuck `in_flight` past `locked_until`, `claim_qstash_delivery` allows safe re-claim on retry; never return 2xx before `complete_qstash_delivery` succeeds.
3. Replay from QStash DLQ UI after confirming the target endpoint (`/webhooks/qstash/generate-pdf`, `/ping`) is healthy.

### Playbook E — Emergency Feature-Flag Rollback
All M1/M2 behavioural changes are guarded by env flags (reversible without code rollback):
- `WORKER_TUNED_POLLING=false` (reverts BullMQ polling to defaults)
- `QUEUE_PRODUCER_STRICT=false` (reverts strict producer client options)
- `QSTASH_POSTGRES_IDEMPOTENCY=false` (reverts QStash idempotency to `bullmq` Redis)
- `OUTBOX_DURABLE_DISPATCH=false` (reverts to immediate enqueue + fail-fast)
- `METRICS_SAMPLER_ENABLED=false` (disables periodic queue depth sampling)
