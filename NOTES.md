# Project Notes & Domain Vocabulary

## Domain & Context: SMS & OTP Architecture (AUTH-01, AUTH-03, ADM-05)

### Regulatory Context (TRAI / DLT India)
- **DLT (Distributed Ledger Technology)**: Telecom regulatory mandate in India. Outbound SMS requires:
  1. Principal Entity Registration (Entity ID)
  2. Sender ID / Header Approval (e.g., `INDIAN`, 6 characters alphabetic)
  3. Content Template Registration with static text and `{#var#}` placeholders (e.g., `DLT_1001_OTP_EN`, `DLT_1002_OTP_HI`).
- **Current Status**:
  - `MSG91_AUTH_KEY`: Acquired and valid.
  - `MSG91_SENDER_ID`: Acquired and approved.
  - **DLT Content Templates**: Approved on Jio DLT. The OTP and invite template IDs (EN + HI) are listed in `.env.example` (`MSG91_OTP_TEMPLATE_ID`, `MSG91_OTP_TEMPLATE_ID_HI`, `MSG91_INVITE_TEMPLATE_ID`, `MSG91_INVITE_TEMPLATE_ID_HI`) and are the built-in defaults.
  - **Operational Requirement**: The entire auth, rate limiting, and verification system must stay functional in staging/dev with `SMS_GATEWAY_MODE=sandbox`; production uses `SMS_GATEWAY_MODE=live` now that the templates are approved.

### Architecture & Engine Decisions (Settled via `/loop-me` & `/grilling`)
- **State & Rate-Limit Store**: `ioredis` (installed in `apps/api`), compatible with local Redis and Upstash Redis. Remediates security finding **STF-03** (volatile in-memory `Map`).
- **Sandbox Mode (staging/dev, or any environment without approved templates)**:
  - Reserved QA/test phone range (`+919876543210` through `+919876543219`) always uses static test OTP `123456`.
  - In non-production or when templates are unverified (`SMS_GATEWAY_MODE=sandbox`), live calls log the generated OTP to secure server logs without rejecting the request.
  - Live mode (`SMS_GATEWAY_MODE=live`) dispatches to MSG91 HTTP API only when template IDs are approved.
- **Brute-Force Protection**: Maximum 3 invalid verification attempts per 10-minute OTP window. 3rd failure burns the code and locks the phone number for 15 minutes.
- **Three-Layer Abuse Rate Limiting**:
  1. *Per-Phone*: 60s cooldown between requests, 10 OTP requests/day maximum.
  2. *Per-IP*: Max 20 OTP requests/hour via sliding window.
  3. *Per-Device*: Cloudflare Turnstile bot verification required before dispatch.
- **Spend & Quota Guard**:
  - Configurable via `DAILY_SMS_BUDGET_INR` (default: ₹500/day, ~2,500 segments at ₹0.20/segment).
  - Checkpoint alerts emitted to Sentry / Admin log at 80% and 100% threshold.

## Pending Work & Deferred Decisions (Wiring Audit — 2026-12-23)

- [x] **MSME Broadcast & Onboarding Channel Decision (`ADM-02`, `NOT-01`, `AUTH-01/03`)**: Email-first! MSME outreach/broadcasting and initial registration by MSME Admin prioritize **email** (no separate DLT Broadcast SMS template needed for launch). When MSMEs later sign in, they use **email**, then link/verify their phone via OTP using the **already-approved DLT OTP template** (`JOBSCLICK_OTP_LOGIN_EN` = `1277179301139811147`, header `JOBSCK`). *(Verified active on Jio DLT as of 27-10-2026: `JOBSCLICK_OTP_LOGIN_EN` = `1277179301139811147` and `JOBSCLICK_INVITE_CANDIDATE_HI` = `1277179291746795224`. Follow-up implementation: add email dispatch channel to `broadcast.service.ts` / `MsmeBroadcastConsole.tsx`.)*
- [ ] **`QUEUE_NAMES.ALERTS` Scheduler (`JOB-05`)**: Decide whether to schedule periodic dispatch in `apps/worker/src/config/scheduler-matrix.ts`, trigger `QueueService.publishAlertsJob` on job creation, or defer alerts queue.
- [ ] **`PAYMENTS_REFUND` Queue (`WAL-03`)**: Currently unused because `RazorpayWebhookController` applies refunds/disputes inline. Decide whether to enqueue via BullMQ or remove the unused queue.
- [x] **`seeker_resume_imports` Table**: Intentionally schema-only / deferred — `AGENTS.md` marks AI resume parsing out of scope. Migration remains drafted in `supabase/migrations/20261222160000_seeker_resume_imports.sql`, and types are now synced in `packages/database`.
- [x] **`public_seeker_portfolios_v` View**: Now wired into `ProfileRepository.getPublicPortfolioByHandle` to enforce active-user gating (`u.status = 'active'`, `visibility = 'public'`) before loading portfolio items and social posts.
- [x] **Database Type Sync (Seeker tables/view)**: Added `seeker_portfolio_items`, `seeker_social_posts`, `seeker_resume_imports`, and `public_seeker_portfolios_v` to both `packages/database/src/generated.types.ts` and `packages/database/src/index.ts`. *(Re-run `pnpm db:generate-types` after applying new migrations to any live DB; non-seeker hand-maintained drift in `index.ts` remains to be reconciled.)*
- [ ] **`cleanup_qstash_deliveries` Cleanup Job**: Schedule periodic cleanup for `qstash_deliveries` so the table does not grow unboundedly.
- [ ] **Human Review — Least-Privilege Grants Catch-up**: Review and apply `supabase/migrations/20261223190000_least_privilege_grants_catchup.sql` before switching workloads off `service_role`.
- [x] **Batch 4a — Env, Sentry & Docs**: Synced `.env.example` with missing runtime vars, aligned root `@sentry/node` to `^10.77.1` (run `pnpm install` to update lockfile), and updated `AGENTS.md` to reflect direct MSG91 and custom Redis/Lua rate limiting.
- [x] **Batch 4b — Core i18n & Traceability Refresh**: Localized remaining hardcoded strings in `AdminWorkspace.tsx` and `DistrictReports.tsx` (100% `en.json`/`hi.json` key parity) and refreshed stale `AUTH-03`, `EMP-02`, `MSME-03`, and `MSME-04` entries in `docs/TRACEABILITY.md`. *(Follow-up PR: migrate the 22 secondary `.tsx` files + `packages/ui/src/badge.tsx` to `next-intl`.)*
