# Bulk Students & MSME Employer Registration Pipelines — Fix Order

Create a dedicated fix branch from `origin/integration/staging` (`0d0c5d1`) and remediate in this order:

1. **Wave 1 — Data Integrity & AuthZ (P1)**
   1. **`BULK-AUD-01`**: Check `{ error }` on `job_seeker_profiles`, `business_profiles`, and `invitations` inserts in `apps/worker/src/processors/import.processor.ts`; fail chunk or log per-row errors instead of silently counting failed rows as `valid_rows`.
   2. **`BULK-AUD-02`**: Extract `sector`, `city`, `district` (and `address`) in `ImportProcessor` (`ChunkItem`) and persist them into `business_profiles` for `entityType === 'employer'`.
   3. **`BULK-AUD-03`**: Align `BulkEmployerOnboardPanel.tsx` (`MSME_BULK_ONBOARD_ALLOWED_ROLES`) with `BulkController` / `BulkService` / `authorization-context.ts` (`msme_admin`, `admin`, `intermediary`).

2. **Wave 2 — Pipeline Correctness & Capacity (P2)**
   4. **`BULK-AUD-04`**: Pass `{ upTo: true }` in `apps/web/src/components/workspaces/institution/useBulkUploadState.ts:61` and handle `0` SMS-capable pending rows gracefully.
   5. **`BULK-AUD-05`**: Align Supabase `private` bucket `file_size_limit` (16 MB) with `BulkController` & `xlsx-roster.ts` (or enforce 10 MB consistently).
   6. **`BULK-AUD-08`**: Replace `setInterval` in `useBulkUploadState.ts` with `AbortController` + `setTimeout` cleanup matching `BulkEmployerOnboardPanel.tsx`.
   7. **`BULK-AUD-07` & `BULK-AUD-11`**: Match `upsertedUsers` by `(phone || email)` map instead of array index; add `onConflict`/per-row fallback for `users` race; enqueue/batch welcome emails with `idempotencyKey`.
   8. **`BULK-AUD-06`**: Add `GET /bulk/invites/waves` in `BulkController`/`BulkService` and replace hardcoded mock waves in `InviteWaveScheduler.tsx`.
   9. **`BULK-AUD-09`**: Allow `admin` actors to pass optional `institutionId` when uploading student rosters.

3. **Wave 3 — Hardening & Polish (P3)**
   10. **`BULK-AUD-10`**: HTML-escape `options.source` & `options.name` in `WorkerEmailService.sendBulkOnboardingWelcomeEmail` and fail closed if `WEB_URL` is unset in strict envs.
   11. **`BULK-AUD-12`**: Persist student CSV `stream` (`qualification`) and `passing_year` (`graduation_year`) in `ImportProcessor`.

After each wave, run `pnpm --filter @indian-job-portal/api exec tsc --noEmit`, `pnpm --filter @indian-job-portal/worker exec tsc --noEmit`, `pnpm --filter @indian-job-portal/web exec tsc --noEmit`, `pnpm lint`, and `audit-tests/bulk-pipelines-audit.spec.ts`.
