# Bulk Students & MSME Employer Registration Pipelines — Audit Summary

- **Audited Branch / Commit:** `origin/integration/staging` (`0d0c5d154fa8f01346ccfaef3f8f09c93ebe2ad4`)
- **Staging Environment:** `https://staging.jobsclick.live` | `https://api-staging.jobsclick.live` | Supabase Staging (`afxgvtfaofpnlhdsexnp`, `jobsclick-staging`)
- **Audit Scope:**
  1. **Bulk Students Upload & Register Pipeline** (Institution / Admin CSV & XLSX upload, BullMQ worker ingestion, `invitations` & `invite_waves` SMS dispatch, `useBulkUploadState`, `BulkUploadModal`, `InviteWaveScheduler`, `QuickAddStudentForm`)
  2. **Employee / MSME Business Bulk Registration Upload Pipeline** (`/company/bulk-onboard`, `BulkEmployerOnboardPanel`, MSME templates, `BulkController` + `ImportProcessor` `entityType: 'employer'`)
- **Mode:** AUDIT ONLY (no application code, migrations, or config modified; adversarial tests added under `audit-tests/bulk-pipelines-audit.spec.ts`).
- **Verdict:** **NO-GO for production launch** (3 **P1** correctness/data-loss/authz defects, 6 **P2** robustness/UX/capacity defects, 3 **P3** polish defects).

---

## Architecture & Sequence Flow (`origin/integration/staging` `0d0c5d1`)

```mermaid
sequenceDiagram
  autonumber
  actor User as Institution / MSME Admin
  participant Web as Next.js Web + BFF (/api/bulk/*)
  participant API as NestJS API (BulkController/Service)
  participant Storage as Supabase Storage ('private' bucket, 10MB limit)
  participant DB as Supabase Postgres (RLS deny-all)
  participant Queue as BullMQ (bulk-import / invite-wave)
  participant Worker as Worker (ImportProcessor / InviteProcessor)
  participant Ext as Resend / MSG91

  User->>Web: Upload .csv/.xlsx + source + entityType (student|employer)
  Web->>API: POST /bulk/batches/file (multipart <=16MB)
  API->>API: xlsxRosterToCsv (zip-bomb guard) + parseCsv (blocks Aadhaar)
  API->>Storage: Upload CSV to bulk-imports/{actorId}/{batchId}.csv
  API->>DB: Insert bulk_import_batches (or rpc_create_bulk_import_with_outbox)
  API->>Queue: Enqueue bulk-import { batchId, storagePath, institutionId }
  API-->>Web: 201 { id, status: 'queued', totalRows }

  Queue->>Worker: ImportProcessor.process (500-row streaming chunks)
  Worker->>DB: Deduplicate users (phone/email) -> upsert users (status='invited', source)
  Worker->>DB: Insert job_seeker_profiles / business_profiles + invitations
  Worker->>DB: rpc_claim_sponsorship_seats (if student + institutionId)
  Worker->>Ext: Send welcome email per email row (sequential)
  Worker->>Storage: Upload error CSV (bulk-imports/{batchId}-errors.csv)
  Worker->>DB: Update bulk_import_batches (status='completed', valid_rows, error_rows)

  Web->>API: Poll GET /bulk/batches/:id (every 2s)
  User->>API: POST /bulk/invites/preview (?upTo=true on MSME panel)
  API-->>User: { waveSize, costPerSmsInr, totalCostInr }
  User->>API: POST /bulk/invites/schedule -> BullMQ invite-wave
  Queue->>Worker: InviteProcessor (Redis batch lock + claim_pending_invitations)
  Worker->>Ext: MSG91 DLT SMS (staging allowlist gated)
```

---

## Top Risks & Findings

1. **[P1] `BULK-AUD-01` — Silent Data Loss & False-Success Reporting in `ImportProcessor`:** Profile (`job_seeker_profiles`, `business_profiles`) and `invitations` inserts wrap Supabase calls in `try { ... } catch {}` without checking `{ error }`, causing failed inserts to be silently ignored while `valid_rows` and `status: 'completed'` still report 100% success (`apps/worker/src/processors/import.processor.ts:318-393`).
2. **[P1] `BULK-AUD-02` — MSME Employer Template Fields (`sector`, `city`, `district`, `address`, `logo_url`) Dropped on Ingestion:** The MSME template and `BulkEmployerOnboardPanel` collect `sector`, `city`, `district`, `address`, `logo_url`, and `business_profiles` has those columns in staging DB, yet `ImportProcessor` omits them completely (`apps/worker/src/processors/import.processor.ts:348-366`).
3. **[P1] `BULK-AUD-03` — Role Mismatch Between MSME UI & API (`msme_dept`, `platform_admin`):** `BulkEmployerOnboardPanel.tsx:25-30` (`canAccessMsmeBulkOnboard`) and `/company/bulk-onboard` (`openAuthModal('msme_dept')`) grant access to `msme_dept` and `platform_admin`, but `BulkController` (`@Roles('admin', 'intermediary', 'msme_admin')`) and `BulkService.requireImporter` reject them with `403 Forbidden`.
4. **[P2] `BULK-AUD-04` — Student `useBulkUploadState` Fails on Mixed/Email-Only Rosters:** `useBulkUploadState.ts:61` calls `previewInviteWave(newBatchId, waveSize)` without `{ upTo: true }`, triggering `400 WAVE_SIZE_EXCEEDS_AVAILABLE` whenever any valid student row lacks a `phone` (fixed only on `BulkEmployerOnboardPanel.tsx:167` in `0d0c5d1`, not in student upload).
5. **[P2] `BULK-AUD-05` — Storage Bucket Size Limit (10 MB) vs API/XLSX Limit (16 MB):** Supabase staging `private` bucket `file_size_limit` is `10485760` bytes (10 MB), whereas `BulkController` and `xlsx-roster.ts` allow 16 MB, causing 10–16 MB 50k-row uploads to fail with `503 BULK_STORAGE_UNAVAILABLE`.
6. **[P2] `BULK-AUD-06` — `InviteWaveScheduler.tsx` Displays Hardcoded Mock Waves:** The Institution Invitations tab (`InviteWaveScheduler.tsx:17-48`) renders static mock waves (`Wave #1`..`Wave #3` from `2026-10-01`) with no API endpoint or live DB data.
7. **[P2] `BULK-AUD-07` — Non-Idempotent Chunk Retries & Positional Profile Mapping Bug:** `ImportProcessor` lacks `UNIQUE(batch_id, phone/email)` on `invitations`, maps profiles by array index (`deduplicatedChunk[idx]`) before contact matching, and sends welcome emails sequentially per row inside `flushChunk` without idempotency keys.
8. **[P2] `BULK-AUD-08` — Unbounded Polling Leak in `useBulkUploadState.ts`:** `setInterval(..., 2000)` has no unmount cleanup, no max-retry/timeout, and never stops on network/auth failure.
9. **[P2] `BULK-AUD-09` — Admin Student Bulk Upload Sets `institution_id = null`:** `BulkService.registerBulkImport` only looks up `institution_profiles` by `actor.id`, so platform admins uploading a student roster for an institution produce unlinked student profiles (`institution_id: null`).
10. **[P3] `BULK-AUD-10..12` — Unescaped `source` in Welcome Email HTML, `WEB_URL` Localhost Fallback, & Minor Schema/UX Gaps.**

---

## Staging Verification Snapshot

- **Live Staging API (`api-staging.jobsclick.live`):** All 8 bulk & quick-add endpoints (`/bulk/batches/file`, `/bulk/batches/:id`, `/bulk/batches/:id/error-report`, `/bulk/invites/preview`, `/bulk/invites/schedule`, `/profiles/institution/students`, `/admin/metrics`) enforce JWT auth (`401` unauthenticated).
- **Live Staging Web (`staging.jobsclick.live`):** `/company/bulk-onboard` (`200`) renders sign-in gate cleanly; both MSME templates (`.csv` 91B, `.xlsx` 1496B) are served (`200`).
- **Supabase Staging DB (`afxgvtfaofpnlhdsexnp`):** All 8 bulk tables have RLS enabled (`policy_count = 0` deny-all backstop); `dispatch_outbox` (`0` pending, `0` dead), `bulk_import_batches` (`0`), `invite_waves` (`0`), `invitations` (`0`).
- **Note:** End-to-end authenticated UI/worker execution on live staging was **NOT** run because no `intermediary` / `msme_admin` JWT session was minted in this read-only audit, and `chrome_devtools` MCP was disabled in this session.
