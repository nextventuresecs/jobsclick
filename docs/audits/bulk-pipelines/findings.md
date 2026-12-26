# Bulk Students & MSME Employer Registration Pipelines — Detailed Findings

Audited against **`origin/integration/staging` (`0d0c5d154fa8f01346ccfaef3f8f09c93ebe2ad4`)** and Supabase staging **`afxgvtfaofpnlhdsexnp`**.

| ID | Severity | Area | Summary | Effort |
|---|---|---|---|---|
| BULK-AUD-01 | **P1** | Worker / DB Integrity | `ImportProcessor` silently ignores `job_seeker_profiles`, `business_profiles`, and `invitations` insert errors (`{ error }`) and still reports `completed` | S |
| BULK-AUD-02 | **P1** | MSME Pipeline | `ImportProcessor` drops `sector`, `city`, `district` (and `address`, `logo_url`) when creating MSME `business_profiles` | S |
| BULK-AUD-03 | **P1** | AuthZ / RBAC | Role mismatch: MSME UI allows `msme_dept` and `platform_admin`, but API `BulkController`/`BulkService` rejects them with `403` | S |
| BULK-AUD-04 | **P2** | Student Invite Wave | `useBulkUploadState.ts` omits `{ upTo: true }` on `previewInviteWave`, failing on mixed/email-only student rosters | S |
| BULK-AUD-05 | **P2** | Storage / Limits | Supabase `private` bucket `file_size_limit` is `10 MB` while API `BulkController` & `xlsx-roster.ts` allow `16 MB` | S |
| BULK-AUD-06 | **P2** | Student UI | `InviteWaveScheduler.tsx` renders hardcoded mock invite waves (`Wave #1..#3`) instead of real DB/API waves | M |
| BULK-AUD-07 | **P2** | Worker Reliability | Positional `deduplicatedChunk[idx]` mapping, non-idempotent chunk retries, missing `(batch_id, phone/email)` uniqueness, and sequential welcome emails in `flushChunk` | M |
| BULK-AUD-08 | **P2** | Student UI | `useBulkUploadState.ts` `setInterval(..., 2000)` lacks unmount cleanup and error/timeout termination | S |
| BULK-AUD-09 | **P2** | Student Pipeline | Admin uploading student roster leaves `institution_id = null` (only resolved from `actor.id`) | S |
| BULK-AUD-10 | **P3** | Email Security | `sendBulkOnboardingWelcomeEmail` interpolates `options.source` unescaped into HTML and falls back to `http://localhost:3000` | S |
| BULK-AUD-11 | **P3** | Worker / DB | Partial `users` unique violation race between `select().in()` and `upsert()` can abort an entire 500-row chunk | M |
| BULK-AUD-12 | **P3** | Student Pipeline | Student CSV template columns `roll_number`, `stream`, `passing_year` are parsed in UI Step 2 but ignored by `ImportProcessor` | M |

---

## Finding Details

### BULK-AUD-01 (P1) — Silent Data Loss & False-Success Reporting in `ImportProcessor`
- **Evidence:**
  - `apps/worker/src/processors/import.processor.ts:318-345` (`job_seeker_profiles`), `368-375` (`business_profiles`), `388-393` (`invitations`), `414` (`validCount += deduplicatedChunk.length`).
  - Reproduced in `audit-tests/bulk-pipelines-audit.spec.ts` (`BULK-05`): when `job_seeker_profiles.insert` and `invitations.insert` return `{ data: null, error: { message: '...' } }`, `process()` still resolves with `{ status: 'completed', validRows: 1, errorRows: 0 }`.
- **Root Cause:** `@supabase/supabase-js` returns `{ data, error }` rather than throwing on SQL/constraint errors. Wrapping calls in `try { ... } catch {}` without checking `if (error)` silently discards failures.
- **Impact:** Users are created in `public.users` (`status = 'invited'`) with **no profile** and **no `invitations` row**, making them invisible to student/MSME directories and unreachable by invite waves, while the batch falsely reports 100% success.
- **Recommended Fix:** Inspect `{ error }` on profile and invitation inserts; fail the chunk or record per-row errors into the error CSV and decrement `validCount` accordingly.

### BULK-AUD-02 (P1) — MSME Employer Template Fields Dropped on Ingestion
- **Evidence:**
  - Template: `apps/web/public/templates/msme_business_onboarding_template.csv` (`company_name,phone,ownership_type,company_size,sector,address,city,district,email,logo_url`).
  - Staging DB schema (`public.business_profiles`): has `sector`, `city`, `district` columns (`character varying`, nullable).
  - Worker: `apps/worker/src/processors/import.processor.ts:348-366` only writes `user_id`, `company_name`, `ownership_type`, `company_size`, `source`, `is_msme: true`.
  - Reproduced in `audit-tests/bulk-pipelines-audit.spec.ts` (`BULK-04`).
- **Impact:** Every MSME employer onboarded via `/company/bulk-onboard` loses its `sector`, `city`, and `district` metadata, breaking district-level MSME reporting (`DistrictReports` / `reports.service.ts`) and employer discovery filters.
- **Recommended Fix:** Extract `sector`, `city`, `district` (and `address` if present) in `ImportProcessor` (`ChunkItem`) and persist them to `business_profiles`.

### BULK-AUD-03 (P1) — Role Mismatch Between MSME UI (`msme_dept`, `platform_admin`) and API (`BulkController` / `BulkService`)
- **Evidence:**
  - UI: `apps/web/src/components/workspaces/admin/BulkEmployerOnboardPanel.tsx:20-30` (`MSME_BULK_ONBOARD_ALLOWED_ROLES = ['msme_admin', 'msme_dept', 'admin', 'platform_admin']`) and `apps/web/src/app/company/bulk-onboard/page.tsx:68` (`openAuthModal('msme_dept')`).
  - API: `apps/api/src/bulk/bulk.controller.ts:29, 77, 83, 94, 100, 106` (`@Roles('admin', 'intermediary', 'msme_admin')`) and `apps/api/src/bulk/bulk.service.ts:1019` (`requireImporter`).
  - Reproduced in `audit-tests/bulk-pipelines-audit.spec.ts` (`BULK-02`): `msme_dept` and `platform_admin` receive `403 Forbidden`.
- **Impact:** Users with `msme_dept` or `platform_admin` roles pass the frontend gate on `/company/bulk-onboard` and then fail with an opaque `uploadFailed` toast when submitting.
- **Recommended Fix:** Align role names across UI, `RolesGuard`, `authorization-context.ts`, and `BulkService` (either normalize `msme_dept` -> `msme_admin` at auth/DB or remove unused legacy aliases from `BulkEmployerOnboardPanel.tsx`).

### BULK-AUD-04 (P2) — Student `useBulkUploadState` Fails on Mixed/Email-Only Rosters (`upTo=true` Missing)
- **Evidence:**
  - `origin/integration/staging` `apps/api/src/bulk/bulk.service.ts:586-607`: `previewInviteWave` counts `invitations` with `status = 'pending' AND phone IS NOT NULL`, throwing `400 WAVE_SIZE_EXCEEDS_AVAILABLE` unless `upTo === true`.
  - `BulkEmployerOnboardPanel.tsx:167` passes `{ upTo: true }`, whereas `apps/web/src/components/workspaces/institution/useBulkUploadState.ts:61` calls `previewInviteWave(newBatchId, waveSize)` without `{ upTo: true }`.
  - Reproduced in `audit-tests/bulk-pipelines-audit.spec.ts` (`BULK-03`).
- **Impact:** Any institution uploading a student roster containing even 1 email-only student sees `Batch Completed` followed immediately by an error toast (`wavePreviewFailed`) and cannot dispatch SMS waves.
- **Recommended Fix:** Pass `{ upTo: true }` in `useBulkUploadState.ts:61` (and skip `previewInviteWave` gracefully when `waveSize === 0` or no phone recipients exist).

### BULK-AUD-05 (P2) — Supabase Storage Bucket Limit (10 MB) Smaller Than API/XLSX Limit (16 MB)
- **Evidence:**
  - Staging DB query on `storage.buckets`: `id = 'private'`, `file_size_limit = 10485760` (10 MB).
  - `apps/api/src/bulk/bulk.controller.ts:34`: `fileSize: 16 * 1024 * 1024` (16 MB).
  - `apps/api/src/bulk/xlsx-roster.ts:76`: `Buffer.byteLength(csv) > 16 * 1024 * 1024`.
- **Impact:** Valid 10–16 MB files (e.g., 50,000-row rosters) pass Fastify multipart and XLSX bounds checks, then fail at `supabase.storage.from('private').upload(...)` with `503 BULK_STORAGE_UNAVAILABLE`.
- **Recommended Fix:** Either raise the `private` bucket `file_size_limit` to `16777216` (16 MB) in Supabase migration/config or align `BulkController` & `xlsx-roster.ts` to `10 MB` (or gzip before upload).

### BULK-AUD-06 (P2) — `InviteWaveScheduler.tsx` Renders Hardcoded Mock Waves
- **Evidence:** `apps/web/src/components/workspaces/institution/InviteWaveScheduler.tsx:17-48` contains static JSX (`Wave #1 - Diploma Mechanical & ITI 2026`, `Wave #2`, `Wave #3`) and makes zero API calls. `BulkController` has no `GET /bulk/invites/waves` endpoint.
- **Impact:** Institutions opening the "Invitations" tab see fake 2026-10-01 wave metrics instead of their real scheduled waves, costs, and claim rates.
- **Recommended Fix:** Add `GET /bulk/invites/waves` (owner-scoped) in `BulkController`/`BulkService` and wire `InviteWaveScheduler` to live data with empty state.

### BULK-AUD-07 (P2) — Non-Idempotent Chunk Retries, Positional Profile Mapping, & Sequential Welcome Emails
- **Evidence:**
  - `apps/worker/src/processors/import.processor.ts:299-301, 350-352`: uses `deduplicatedChunk[idx]` before `.find(...)` to pair `upsertedUsers` with metadata.
  - `apps/worker/src/processors/import.processor.ts:395-409`: runs `await this.emailService.sendBulkOnboardingWelcomeEmail(...)` sequentially in a `for` loop inside `flushChunk` with no `idempotencyKey`.
  - Staging DB constraints: `invitations` has no `UNIQUE(batch_id, phone)` or `UNIQUE(batch_id, email)` constraint.
- **Impact:** On BullMQ retry after a mid-file failure, previously inserted users are re-classified as `Duplicate/Already exists` in `error_rows`, `valid_rows` undercounts, and welcome emails can be duplicated or time out the worker lock on large email batches.
- **Recommended Fix:** Match `upsertedUsers` strictly by `(phone || email)` map (never array index), track per-batch idempotency, and enqueue/batch welcome emails asynchronously with `idempotencyKey`.

### BULK-AUD-08 (P2) — Unbounded `setInterval` Polling Leak in `useBulkUploadState.ts`
- **Evidence:** `apps/web/src/components/workspaces/institution/useBulkUploadState.ts:48-75` creates `const pollInterval = setInterval(...)` inside an event handler with no `useEffect` unmount cleanup, no max-attempt cap, and no termination when `pollBatchStatus` returns `null` (unlike `BulkEmployerOnboardPanel.tsx:154-179`, which properly uses `AbortController` + `setTimeout`).
- **Impact:** Navigating away or closing the workspace leaves orphaned `GET /api/bulk/batches/:id` requests firing every 2 seconds indefinitely.
- **Recommended Fix:** Refactor `useBulkUploadState.ts` to mirror `BulkEmployerOnboardPanel.tsx`'s `useEffect` + `AbortController` polling pattern.

### BULK-AUD-09 (P2) — Admin Student Bulk Upload Sets `institution_id = null`
- **Evidence:** `apps/api/src/bulk/bulk.service.ts:176-191` resolves `institutionId` solely from `institution_profiles` matching `actor.id`.
- **Impact:** When a platform `admin` uploads a student roster on behalf of an institution, `institutionId` is `null`, so `job_seeker_profiles.institution_id` is `null` and `rpc_claim_sponsorship_seats` is skipped.
- **Recommended Fix:** Allow an optional `institutionId` metadata field for `admin` actors (validated against `institution_profiles`), while continuing to derive `institutionId` strictly server-side for `intermediary` actors.

### BULK-AUD-10 (P3) — Unescaped `options.source` in Welcome Email HTML & Localhost Fallback
- **Evidence:** `apps/worker/src/email/email.service.ts:171, 189` interpolates `${options.source}` directly into HTML without escaping, and defaults `webUrl` to `http://localhost:3000` if `WEB_URL` and `APP_URL` are unset.
- **Recommended Fix:** HTML-escape `options.source` and `options.name`; require `WEB_URL`/`APP_URL` in strict envs.

### BULK-AUD-11 (P3) — TOCTOU Unique Violation Race on Concurrent Imports
- **Evidence:** `apps/worker/src/processors/import.processor.ts:231-290` performs a pre-check `select().in()` followed by `users.upsert(...)` without `onConflict` or per-row conflict handling.
- **Impact:** Two concurrent bulk imports containing the same phone number can pass the `select` check and trigger a `23505` unique violation on `users_phone_key`, failing the entire 500-row chunk.
- **Recommended Fix:** Use `onConflict: 'phone', ignoreDuplicates: true` or handle `23505` by splitting/filtering conflicting rows.

### BULK-AUD-12 (P3) — Student CSV Template Fields (`roll_number`, `stream`, `passing_year`) Ignored by Worker
- **Evidence:** `apps/web/src/components/workspaces/institution/csvParser.ts:127` template includes `email,phone,student_name,roll_number,stream,passing_year`, and Step 2 UI previews them, but `import.processor.ts:304-313` only saves `full_name`, `seeker_type`, `source`, `institution_id`.
- **Recommended Fix:** Map `stream` -> `qualification` and `passing_year` -> `graduation_year` (consistent with `QuickAddStudentForm` / `useInstitutionWorkspace.ts:128-129`).
