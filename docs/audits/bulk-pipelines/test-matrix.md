# Bulk Students & MSME Employer Registration Pipelines — Test Matrix

Branch: `origin/integration/staging` (`0d0c5d154fa8f01346ccfaef3f8f09c93ebe2ad4`)

| Area / Test Case | Status | Evidence / Result |
|---|---|---|
| **Validation:** `packages/validation/test/bulk.test.ts` | **PASS** | `2/2` passed (`pnpm --filter @indian-job-portal/validation exec vitest run test/bulk.test.ts`) |
| **Worker Ingestion & 50k Streaming:** `apps/worker/test/import.processor.spec.ts` | **PASS** | `9/9` passed (including 50,000-row streaming benchmark in `2203ms`) |
| **Worker Contact-Only & Error Sanitization:** `apps/worker/test/import-contacts.spec.ts` | **PASS** | `4/4` passed |
| **Worker Invite Isolation & Claim-Before-Send:** `invite-isolation.spec.ts`, `invite-idempotency.spec.ts`, `invite-lock-lifecycle.spec.ts` | **PASS** | `8/8` passed (`21/21` total worker tests passed) |
| **Web Bulk UI & Gate:** `apps/web/test/bulk-onboard.spec.ts`, `bulk-upload.test.tsx` | **PASS** | `4/4` passed |
| **Adversarial Audit Spec:** `audit-tests/bulk-pipelines-audit.spec.ts` | **PASS (Reproduced 4 bugs)** | `BULK-01` Aadhaar block PASS; `BULK-02` role mismatch reproduced; `BULK-03` `previewInviteWave` `upTo=false` failure reproduced; `BULK-04` MSME fields dropped reproduced; `BULK-05` silent DB error swallowing reproduced |
| **Staging API Auth Guard Probes:** 8 endpoints on `api-staging.jobsclick.live` (`/bulk/batches/file`, `/bulk/batches/:id`, `/bulk/batches/:id/error-report`, `/bulk/invites/preview`, `/bulk/invites/schedule`, `/profiles/institution/students` GET/POST, `/admin/metrics`) | **PASS** | All 8 returned `401` unauthenticated |
| **Staging Web Route & Templates:** `/company/bulk-onboard`, `.csv`, `.xlsx` on `staging.jobsclick.live` | **PASS** | All 3 returned `200` (`193167B`, `91B`, `1496B`) |
| **Staging DB RLS & RPC Audit:** `afxgvtfaofpnlhdsexnp` | **PASS (1 Gap)** | All 8 bulk tables `rowsecurity = true, policy_count = 0`; outbox & invite RPCs `EXECUTE` restricted; `storage.buckets` `private` `file_size_limit = 10485760` (10 MB < API 16 MB limit) |
| **Live Authenticated E2E Upload & Invite Wave on Staging** | **BLOCKED** | Read-only audit without minted `intermediary` / `msme_admin` JWT session; `chrome_devtools` MCP disabled in this session |
