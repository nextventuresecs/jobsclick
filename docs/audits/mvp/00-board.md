# Jobsclick MVP readiness board

**NO-GO**. Local `integration/staging` started at `a555771`, seven commits behind the cached `origin/integration/staging` at `f243207`. Existing edits in the checkout belong to the user. Source reports use the newer ref. The live browser check did not establish the deployed SHA.

## Plan

The release plan and payment test scope question are posted on [issue #129](https://github.com/nextventuresecs/jobsclick/issues/129#issuecomment-7263538563).

1 December 2026. The combined candidate applies the MVP fixes and the approved Zod upgrade to the same `f243207` baseline. The [follow-up on issue #129](https://github.com/nextventuresecs/jobsclick/issues/129#issuecomment-7288428835) records the verification plan and requests the remaining notification, verified-business and social-provider decisions.

1. Wave 1 maps entry points and requirement coverage, then traces tenant boundaries, queue and DB contracts, payments, journeys, and marketing on the same ref.
2. Wave 2 takes P0 before P1. Use a failing regression for each fix and preserve the UI freeze. Keep protected changes in draft PRs for human review.
3. Wave 3 verifies the applicable checks and records the release verdict and changes. A missing result stays `UNVERIFIED`.

| Owner | Scope | Report | State |
| --- | --- | --- | --- |
| A1 | Inventory and functional coverage | [Inventory](01-inventory.md), [coverage matrix](01-requirement-coverage.md) | Source inventory and coverage recorded |
| A2 | Defensive security source review | [Security](02-security.md) | Partial |
| A3 | Web, API, queue, and DB linkage | [Linkage](03-linkage.md) | Source findings recorded |
| A4 | Staging journey coverage | [Journeys](04-journeys.md) | UNVERIFIED |
| A5 | Payments and sponsorship | [Payments](05-payments.md) | Source findings recorded |
| A6 | Public pages and marketing | [Marketing](06-marketing.md) | Partial, Hindi homepage browser smoke observed |
| F1 / F2 | Fixes and payment UI | [Changes](CHANGES.md) | Six local change areas verified in focused checks. Payment UI blocked on P2 scope. |
| V1 | Launch sign-off | [Readiness](MVP-READINESS.md) | NO-GO, runtime gates open |

## Findings

| ID | Priority | Area | Evidence | Owner | PR | Status |
| --- | --- | --- | --- | --- | --- | --- |
| A3-01 / BULK-03 | P0 | MSME onboarding | Owned employer batches support invite preview and scheduling. Wave status mutations include the batch and actor-owned wave in the database predicate for tenant roles. Platform admins retain cross-tenant access. | Bulk API and Web | — | Local fix. 37 focused bulk tests passed. Staging provider and history unverified. |
| A3-02–04 | P0 for requested journeys | Placement and exclusivity | Client-only transitions, missing application bridge, missing target-job contract. Placement is P2 in the client decisions. | Institution, Jobs, Product | — | OPEN / scope decision |
| A3-05 / NOT-03 | P1 | Notifications | Process-local records, no real notification centre or application-status dispatch. | API and Web | — | OPEN |
| A3-06 / MSME-04 | P2 | District reports | Mismatched BFF route and fixed demo totals. PRD assigns district reporting to P2. | Admin API and Web | — | Deferred by scope |
| A3-08 / BULK-02 | P1 | Roster errors | Completed institution imports link to the private CSV. API retains owner checks and audit logging. | Bulk API and Web | — | Local fix, focused checks passed |
| A3-07 / JOB-01 | P1 | Employer jobs | The workspace can edit a title and description and confirm closure through the owner-scoped API. Existing vacancy fields are preserved. | Web | — | Local wiring. Focused proxy and client tests passed. Staging unverified. |
| A3-09–11 | P1 | Other broken links | Admin sample data remains open. Wallet and job alerts are P2. Durable outbox acknowledgement needs a retry-safe contract before activation. | Web/API/Worker owners | — | OPEN |
| A5-01 / JOB-03 / WAL-02 | P0 | Application debit | MVP apply skips wallet writes when recharge flags are off. Paid apply still needs one database transaction. | Jobs, Wallet, DB | — | MVP patch verified locally. Human review required. P2 atomicity open. |
| A5-02–05 | P0 if enabled | Payments and sponsorship | Renewal, parallel checkout settlement, import claim failure and stale checkout success. | Payments, Worker, DB | — | OPEN / human review |
| A5-06–10 | P1 if enabled | Payment receipt and UI | Invoice identifier, rendering, quote persistence, expiry and live totals. | Payments and Web | — | OPEN / human review |
| AUTH-06 | P1 | Session revocation | Browser client and same-origin route forward all-device revocation and clear the local cookie after success. No workspace calls the all-device action yet. | Auth and Web | — | Local patch. Human review and UI entry point open. |
| AUTH-07 | P1 | Institution directory navigation | Hindi search, filter, profile and onboarding links preserve `/hi` on `codex/AUTH-07-institution-directory-locale`. Red/green regression verified. | Web | — | FIXED locally |
| INT-01 / AUTH-07 | P1 | Public institution directory | Live published rows replace sample cards. Profile links use public slugs. Initial list is capped at 100. | Web and Profiles | — | Local fix. Directory pagination and live staging verification open. |
| INT-01 / EMP-04 / AUTH-07 / JOB-02 | P1 | Public profiles | Employer social links persist through the authenticated editor. Public company and institution profiles use their own localized canonical URLs and Open Graph metadata. The directory has its own canonical. | Web and Profiles | — | Local profile and metadata tests passed. Public embeds and Hindi directory copy remain open. |
| Security validation | Release gate | Database, OTP, erasure and ingress | Defensive source traces only. Runtime and full coverage evidence remain open. | Security and DBA | — | UNVERIFIED |
| Staging readiness | Release gate | Railway worker verification | Read-only Railway checks confirmed fresh heartbeats on the exact worker deployment from the failed staging run. The patched verifier accepted the live logs. The checksummed Railway 5.71.0 binary confirms the probe arguments. | Release and Worker | — | Live worker healthy. Candidate deployment is pending. The authorized staging project token is available to the CI release job. |
| Draft publication | Release gate | Combined MVP and Zod 4 | The approved defensive gate passed locally with 1,638 application tests, one skip and 60 database tests. Hosted staging accepts only `main` or `integration/staging` and requires a reviewer. | Release and repository owners | — | Local checks passed. The exact candidate still needs hosted verification and an eligible staging ref. |
| Dependency audit | Release gate | Production dependency versions | The combined candidate uses Zod 4.6.7 and nestjs-zod 5.6.0. The latest registry audit returned zero high or critical and three moderate advisories. | Security and API | — | Local severity gate passed. Low-end device performance remains unverified. |

Source review, fix execution and release verification remain distinct in the linked reports. No `/compact` action is exposed in this API session. This board records state at the end of the pass.

The isolated catalog and 22 PostgREST checks passed. Each of the six failing suites in the first broad run subsequently passed in a focused rerun. The full web run passed 325 tests and the employer BFF test passed afterward. The second broad run passed 1,624 tests. Its six mock-queue failures passed in the correct mode, and the real Postgres run passed 56 tests. See [CHANGES.md](CHANGES.md) for run details and review scope.

Before the Railway and metadata follow-up, the combined candidate passed workspace typecheck, lint, production build, the 65-asset credential scan, and all 22 PostgREST checks. The isolated run passed 1,616 tests across 196 suites with one skipped location-seed test. The mock queue contracts passed 18 tests and real Postgres passed 56. Earlier totals above refer to pre-combination worktrees.

The follow-up rerun passed 18 release fixtures, the catalog check, 22 PostgREST checks, 18 queue mock tests, and 56 real Postgres tests. The broader isolated run found one outdated static metadata assertion after 1,617 passes. After updating it, the full web suite passed all 331 tests. The [changes log](CHANGES.md) records both runs. The required full-suite result and live staging worker evidence remain open.
