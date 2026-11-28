# QStash Webhook Inventory, Hardening & Idempotency Runbook (INFRA-06 / INFRA-15)

## 1. Inventory (Publishers, Handlers, Schedules)

- **Publishers (`apps/api/src/qstash/qstash.service.ts`):**
  - `PdfTaskService.dispatchPdfGeneration` -> publishes to `${API_URL}/webhooks/qstash/generate-pdf` (`deduplicationId: pdf_${seekerId}`).
  - `BulkService.cancelMessage` -> legacy best-effort `cancelMessage(wave.qstash_message_id)` only (per ADR-0003).
- **Webhook Handlers (all protected by `QstashSignatureGuard` + `QstashIdempotencyInterceptor`):**
  - `POST /webhooks/qstash/ping` (`apps/api/src/qstash/qstash-webhook.controller.ts`)
  - `POST /webhooks/qstash/generate-pdf` (`apps/api/src/qstash/qstash-webhook.controller.ts`) -> enqueues BullMQ `pdf-generator` job
  - `POST /webhooks/qstash/import-batch` (`apps/api/src/bulk/bulk.controller.ts`, deprecated per ADR-0003)
  - `POST /webhooks/qstash/send-invite-wave` (`apps/api/src/bulk/bulk.controller.ts`, deprecated per ADR-0003)
- **Schedules:** No recurring QStash schedules are defined; repeatable jobs run via BullMQ `upsertJobScheduler` (`apps/worker/src/main.ts`).

## 2. Security & Payload Hygiene

- **Signing Keys (`QstashSignatureGuard`):** Raw-body `Upstash-Signature` verification via `@upstash/qstash` `Receiver`. In `staging`/`production`, `QSTASH_NEXT_SIGNING_KEY` is required whenever QStash is configured and never silently falls back to `QSTASH_CURRENT_SIGNING_KEY`.
- **No Test-Bypass in Strict Envs:** `QstashSignatureGuard` forces `isTestMode = false` whenever `isStrictEnv()` is true, and `validateEnv()` rejects `NODE_ENV=test` / `VITEST` in `staging`/`production`.
- **Payloads:** Webhook payloads carry IDs only (never phones, emails, Aadhaar, or tokens).

## 3. Idempotency & 2xx Guarantee (`qstash_deliveries`)

- **Rule:** No QStash handler may return `2xx` until the idempotency record is marked `completed`. Failure to persist `completed` releases the processing lock and returns `503 QSTASH_IDEMPOTENCY_UNAVAILABLE` so QStash retries safely.
- **Durable Postgres Store (`QSTASH_POSTGRES_IDEMPOTENCY=true`):** Uses `public.qstash_deliveries` (`supabase/migrations/20261129000000_qstash_deliveries.sql`) with `claim_qstash_delivery` (`INSERT ... ON CONFLICT DO NOTHING`), `complete_qstash_delivery`, and `cleanup_qstash_deliveries(48)`.
- **Interim Mode (`QSTASH_POSTGRES_IDEMPOTENCY=false`):** Uses queue Redis (`qstash:done:*`, `qstash:lock:*`) fail-closed in strict envs, **only safe while `noeviction` is verified (INFRA-04)**.

## 4. Retry & DLQ Policy

- `QstashService.publishTask` sets `retries: 3` by default. Concurrent duplicate deliveries receive `503 QSTASH_DELIVERY_IN_FLIGHT` so QStash backs off.
- **REQUIRES HUMAN ACTION:** In Upstash QStash Console, verify signing keys (`CURRENT` + `NEXT`), confirm DLQ retention/alerts for exhausted retries, and apply `20261129000000_qstash_deliveries.sql` per `docs/runbooks/database-deployment.md` before setting `QSTASH_POSTGRES_IDEMPOTENCY=true`.

## 5. Rollback

Set `QSTASH_POSTGRES_IDEMPOTENCY=false` (keeping `noeviction` on queue Redis) or revert the PR.
