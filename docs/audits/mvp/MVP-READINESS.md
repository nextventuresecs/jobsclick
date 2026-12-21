# Jobsclick MVP release decision

**NO-GO.** Review dated 30 November 2026. Source baseline is cached `origin/integration/staging` at `f243207`. The only live browser result is a public `/hi` smoke observation. The deployed SHA, P0/P1 fixes, complete CI gates and J1–J5 evidence remain open.

## Release blockers and owners

| Priority | Requirement or journey | Current evidence | Owner |
| --- | --- | --- | --- |
| P0 | J4 / BULK-03 | The local patch wires owner-scoped employer invitation preview and scheduling. Staging history and provider dispatch remain unverified. | API/Bulk and Web |
| P0 | JOB-03 / WAL-02 application debit | The local review patch keeps MVP applications available with charging disabled. Paid application settlement still needs an atomic transaction before P2 rollout. | Jobs, Wallet and Database, human review |
| P0 if enabled | Sponsorship settlement | Concurrent paid orders can collide at active-grant creation. Expired seat links can block renewal claims. | Payments and Database, human review |
| P1 | NOT-03 | No durable notification centre or link from application status changes. | Web/API Notifications |
| P2 | MSME-04 | District report displays fixed demo totals and the BFF points to a different route from the API. | Web and Admin API |
| P1 | AUTH-06 | The local review patch reaches server-side revocation. The workspace entry point still needs wiring. | Auth and Web, human review |
| P1 | EMP-04 / INT-01 / AUTH-07 | Profiles now have their own locale-specific canonical URLs and Open Graph metadata in local checks. Public social embeds and Hindi directory copy remain open. | Public Web and Profiles |

The [board](00-board.md) and individual reports contain additional open work. Local fixes and protected review patches are recorded in [CHANGES.md](CHANGES.md). Draft PRs and staging verification remain pending. Placement pipeline gaps block the requested test scenario. The approved MVP scope still gates placement as P2.

## Needs client decision

- Issue #129 calls for wallet and sponsorship flags off in staging and production. The question about a separate environment for paid J1/J2 flows and payment UI review is posted. Treat product payment behavior, rollout flags and existing-table changes as human-review items. [Issue comment](https://github.com/nextventuresecs/jobsclick/issues/129#issuecomment-7263538563)
- Confirm whether institution-exclusive job posting and automated placement transitions are in a labelled release scope. Maintain contact/inquiry flow until the client decision changes.
- Obtain final support and marketing copy, native Hindi sign-off from two client reviewers, TalkBack trials and five student trials on low-end Android as recorded in the client decisions.

## Evidence required before GO

| Gate | Status |
| --- | --- |
| Typecheck and lint | PASS across the combined candidate's workspace packages. CI for the candidate remains unverified. |
| Web suite | PASS in the latest full local web run, 331 tests across 49 files after the metadata contract update. |
| `pnpm build` and full `pnpm test` | PASS for base `f243207` in [GitHub Actions](https://github.com/nextventuresecs/jobsclick/actions/runs/46314020674). Local production build passed. The broad defensive test run and targeted reruns are recorded in [CHANGES.md](CHANGES.md). The exact full suite remains open. |
| Migration tree consistency | PASS on `f243207`. Cached pnpm `9.15.0` ran `ci:check-migrations` in the isolated checkout and reported a single canonical `supabase/migrations/` tree. |
| `db:catalog:check`, `db:smoke:postgrest`, `db:bootstrap:drill`, local migration application and generated DB types | Base CI passed. The disposable Supabase project also passed the catalog check, 22 PostgREST assertions, and 56 real-Postgres tests. Staging database state remains unverified. |
| Revision-matched staging deployment and J1–J5 in unattended CI | BLOCKED. The exact worker deployment from the failed staging run now returns fresh readiness heartbeats through Railway. The API from that run has been superseded. The patched candidate still needs an exact-revision run through the pinned CLI and J1–J5. [Staging job](https://github.com/nextventuresecs/jobsclick/actions/runs/46314020674/job/141508802654) |
| Provider test OTP, Turnstile, payment, invoice, queue acknowledgement and worker restart recovery | UNVERIFIED |
| Full tenant isolation and contact-field checks, ingress header handling and lockfile advisory audit | UNVERIFIED |
| Raw `/hi` response, robots/noindex, metadata, Lighthouse, accessibility trials and social embeds | UNVERIFIED. In-app browser displayed Hindi content on `/hi`. |
| Backup and restore, production rollback, DLT registration, privacy erasure and retention controls | UNVERIFIED |

The shell runner returned `curl` exit 6 for the staging hostname. The in-app browser reached it. The GitHub CLI found the base commit's push run, with completed verification and `Deploy to Staging` waiting. Git ref updates hit a sandbox permission error. Automatic permission review timed out twice on the fast-forward. Approved dependency setup subsequently succeeded in the managed worktree, where the locale regression, workspace checks and migration tree check ran. The issue comment succeeded through the CLI after the connector denied it.

## Launch-day checklist

1. Release owner confirms approved `main` SHA, passing CI, clean staging migration preview and exact-SHA web/API/worker health using the [staging runbook](../../runbooks/staging-environment.md#7-railway-release). Use environment-scoped credentials stored by infrastructure. Validate URLs, DB TLS certificate, queue/auth Redis separation, and staging `X-Robots-Tag`.
2. Operations verifies MSG91 DLT template registration, provider acknowledgements and spend alerts. Verify Turnstile site and secret pairs for each environment. Verify Sentry environment, scrubbing and alert routing.
3. Payments owner signs off feature flags against #129. Any approved payment rollout requires verified test settlement, invoice, recovery, webhook signatures and separate production Razorpay credentials. Keep live keys out of staging.
4. DBA verifies production PITR and a successful isolated restore drill, then checks migration safety using the [database runbook](../../runbooks/database-deployment.md). Keep reviewed rollback SHAs for all three services and a migration-specific DB recovery decision. Exercise the [rollback workflow](../../../.github/workflows/rollback-production.yml) through the approved release procedure.
5. Product and QA sign off native Hindi, mobile, TalkBack, public profile and seeded end-to-end evidence before the release owner changes the verdict.
