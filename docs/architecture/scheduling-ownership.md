# Scheduling Ownership Matrix (INFRA-12)

Canonical reference for all recurring and webhook-triggered background operations in JobsClick (`docs/adr/0003-queue-direction-bullmq-worker.md`).

## 1. Ownership Matrix

| Operation | Owner | Queue / Route | Frequency | Idempotency Mechanism | Expected Duration | Retry Policy |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| Payment Reconciliation | **BullMQ** | `payments-reconcile` (`reconcile-periodic`) | Every 10m | `rpc_settle_payment` DB state guard | 1–15s (DB + Razorpay API) | 3x exp (1s) |
| Stale Order Expiry | **BullMQ** | `payments-expire` (`expire-periodic`) | Every 1h | DB status transition guard (`olderThanHours: 48`) | 1–10s (DB batch) | 3x exp (1s) |
| Invoice Outbox | **BullMQ** | `payments-invoice-outbox` (`outbox-periodic`) | Every 1m | `rpc_claim_outbox_batch` (`FOR UPDATE SKIP LOCKED`) + `rpc_complete_outbox` | 1–30s (PDF + Resend) | 3x exp (1s), max 5 DB attempts |
| Consolidated Dispatch Outbox (INFRA-13) | **BullMQ** | `dispatch-outbox` (`dispatch-outbox-periodic`) | Every 1m | `rpc_claim_dispatch_outbox` (`FOR UPDATE SKIP LOCKED`) + `jobId = outbox.id` | <5s (DB claim + enqueue) | 3x exp (1s), max 5 DB attempts -> `dead` |
| Broadcast Watchdog | **BullMQ** | `broadcast-queue` (`broadcast-watchdog`) | Every 15m | DB `status='processing'` + `staleHours: 6` filter | <5s (DB query) | 3x exp (1s) |
| Bulk Roster Import | **BullMQ** | `bulk-import` (event-driven) | On demand | `dispatch_outbox` + `bulk_import_batches` status guard | 10s–10m (50k rows) | 3x exp (1s) |
| Invite Wave SMS | **BullMQ** | `invite-wave` (event-driven) | On demand | `jobId = wave-${waveId}`, Redis batch lock, `claim_pending_invitations` | 5s–10m | 3x exp (1s) |
| DPDP Privacy Erasure | **BullMQ** | `privacy-erasure` (event-driven) | On demand | `deduplication: erasure-${requestId}` + `anonymise_user` | 1–15s | 3x exp (1s) |
| QStash Ping / Health | **QStash** | `POST /webhooks/qstash/ping` | Ad-hoc / manual | `QstashIdempotencyInterceptor` (`qstash_deliveries`) | <100ms | QStash default (3x) |
| QStash PDF Trigger | **QStash** | `POST /webhooks/qstash/generate-pdf` | Event-driven (unused in `src/`) | `QstashIdempotencyInterceptor` + BullMQ `resume-${seekerId}` | <200ms (enqueues to BullMQ) | QStash 3x |
| Legacy QStash Bulk/Invite Webhooks | **Deprecated** | `POST /webhooks/qstash/import-batch`, `send-invite-wave` | None (legacy) | `QstashIdempotencyInterceptor` + DB status guard | N/A | Deprecated (INFRA-11) |

## 2. QStash Migration Evaluation
- **Decision:** Do **NOT** migrate any BullMQ recurring scheduler (`reconcile-periodic`, `expire-periodic`, `outbox-periodic`, `dispatch-outbox-periodic`, `broadcast-watchdog`) to QStash.
- **Rationale:** Every recurring job either runs longer than 30s under load (invoice PDF rendering), requires direct Postgres `FOR UPDATE SKIP LOCKED` transaction coordination, or already runs inside the always-on Railway worker with zero extra HTTP hop/serialization overhead. No QStash `schedules.create` calls exist in the codebase.

## 3. Cutover & Rollback Plan (No-Gap / No-Double-Run)
1. **Single-leader registration:** `scheduleRepeatableJobs` acquires `worker:scheduler-sync:lock` (`SET NX EX 15`) so concurrent rolling-deploy replicas never race `upsertJobScheduler`.
2. **No-double-run:** `upsertJobScheduler` idempotently updates existing BullMQ v6 schedulers by name, and the v5 repeat-job cleanup guard removes any orphaned `waiting`/`delayed` job with the same ID.
3. **Removing/renaming a scheduler:** Always call `queue.removeJobScheduler(oldName)` in the release that removes it, **after** deploying the new scheduler name.
4. **Rollback:** Re-deploy the previous worker image; `upsertJobScheduler` restores the previous cadence on boot without manual Redis cleanup.
