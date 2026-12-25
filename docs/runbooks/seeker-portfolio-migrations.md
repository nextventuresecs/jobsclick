# Runbook — Seeker Portfolio Migrations (Staging & Production)

> **DO NOT run these commands against production without human approval and a verified backup.**

## Migrations covered (additive, backward-compatible)
1. `20261222120000_seeker_rich_profile_media.sql` (hardened draft)
2. `20261222130000_seeker_profile_visibility.sql`
3. `20261222140000_seeker_portfolio_items.sql`
4. `20261222150000_seeker_social_posts.sql`
5. `20261222160000_seeker_resume_imports.sql`

Matching rollback scripts live in `supabase/rollbacks/*.down.sql`.

---

## Step 1 — Local Verification (before touching any remote env)
```bash
supabase db reset
supabase db lint
```
Verify:
- `anon` and `authenticated` have **zero** SELECT/INSERT/UPDATE/DELETE grants on `job_seeker_profiles`, `seeker_portfolio_items`, `seeker_social_posts`, `seeker_resume_imports`.
- `jobsclick_api` has scoped CRUD on those tables; `jobsclick_worker` has SELECT/UPDATE on `seeker_resume_imports`.
- Every new table has `relrowsecurity = true`.
- Re-generate database types if schema changes were applied: `pnpm --filter @indian-job-portal/database generate`.

## Step 2 — Backup Staging
- In Supabase Dashboard → **Database → Backups**, trigger/confirm a recent backup (or `pg_dump` schema + data) before applying.

## Step 3 — Link & Dry-Run on Staging
```bash
supabase link --project-ref <STAGING_PROJECT_REF>
supabase db push --dry-run
```
Review every statement in the dry-run output. Confirm **zero** destructive statements (`DROP`, `TRUNCATE`, `DELETE`).

## Step 4 — Apply to Staging & Smoke Test
```bash
supabase db push
```
Smoke checks on Staging:
1. Verify existing seeker profile fetch/save still works with `FEATURE_PUBLIC_PORTFOLIO=false`.
2. Confirm `/p/non-existent-handle` returns HTTP `404`.
3. Confirm private/unpublished profiles return HTTP `404`.
4. Run `db:catalog:check` and `db:smoke:postgrest` (CI gates per ADR 0002).
5. Verify rollback readiness against a disposable branch/local DB (`supabase/rollbacks/*.down.sql` in reverse order: `160000 → 150000 → 140000 → 130000 → 120000`).

## Step 5 — Human Approval Gate
- Post staging dry-run output, smoke test logs, and backup timestamp on the PR/issue.
- Wait for explicit human approval before linking Production.

## Step 6 — Production Rollout
```bash
supabase link --project-ref <PRODUCTION_PROJECT_REF>
supabase db push --dry-run
# Review again!
supabase db push
```
Keep all new feature flags (`FEATURE_PUBLIC_PORTFOLIO`, `FEATURE_PROFILE_SHARE`, `FEATURE_RESUME_AUTOFILL`, `FEATURE_SOCIAL_POSTS`) **off** (`false`) until smoke tests pass, then enable gradually.
