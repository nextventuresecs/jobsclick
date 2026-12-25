# Job seeker staging retest

## Staging acceptance after PR #213 · 21 December 2026

[PR #213](https://github.com/nextventuresecs/jobsclick/pull/213) removed a local store write that failed before the profile reached Supabase in strict mode. [Deployment](https://github.com/nextventuresecs/jobsclick/actions/runs/50760667754) passed all six checks and staging deployment. Production and release tagging were skipped. Earlier entries below describe previous revisions.

| Check | Observed after deployment |
| --- | --- |
| JS-02 location | Both state reads returned 36. Madhya Pradesh districts and PIN 456001 included Ujjain. Before #213, the authenticated picker and PIN autofill worked. Next, Back and Keep editing retained draft data. |
| JOB-02 discovery | Electrician in Ujjain with Fresher and 7 days returned one result. 5+ years excluded it. Developer in Indore returned one. Invalid postedDays=2 now returns 400 INVALID_JOB_FILTERS. English and Hindi details returned 200 with JobPosting markup on recheck after one failed request. |
| Access | Anonymous profile, applications and wallet balance returned 401. RLS enabled on all 36 public tables. Only SELECT grants to anon and authenticated were on public_jobs and public_business_profiles. |
| Database | All three slug functions have fixed search paths. Only payments_gateway_payment_uq remains for gateway payment IDs, with its unique partial condition intact. No performance warnings. The sole security warning is [leaked-password protection](https://supabase.com/docs/guides/auth/password-security#password-strength-and-leaked-password-protection), unavailable on Free. No plan change. |
| Baseline | Two synthetic jobs, zero profiles, applications and payments, two ledger entries. API packs returned 404 FEATURE_DISABLED. |

## 21 December 2026 follow-up

**Release hold.** [PR #210](https://github.com/nextventuresecs/jobsclick/pull/210) merged into integration/staging at 7b9d18b. All six checks and the [staging deployment](https://github.com/nextventuresecs/jobsclick/actions/runs/50750049990) passed. Production deployment was skipped.

### After deployment

- Verified running API and web deployment IDs. Restored reference caching. First state read returned the stale empty array, then three successive reads returned 36. Redis TTL refreshed. Two subsequent reads returned 36. State 23 returned 55 districts including Ujjain. PIN 456001 returned Ujjain.
- Electrician, Ujjain, Fresher and 7 days returned one result. The 5+ years filter now excludes it. A nonexistent keyword returned zero. Developer in Indore returned one result. Anonymous access to profile, applications and balance still returned 401.
- In the browser, switching English to Hindi retained all four filters. Hindi results and detail fit a 360 × 800 viewport. Apply on the synthetic Electrician job opened Hindi sign-in. No application was sent.
- Unsupported postedDays=2 returned 500. Isolated Fastify tests reproduced 500 for this and unknown experience. [PR #212](https://github.com/nextventuresecs/jobsclick/pull/212) returns HTTP 400 with INVALID_JOB_FILTERS. Targeted tests, lint and typecheck passed. Local full jobs suite could not start without Supabase and Redis.
- [PR #211](https://github.com/nextventuresecs/jobsclick/pull/211) revision b52cdf3 adds the reviewed index cleanup. Rollback test confirmed the duplicate disappeared while the canonical index remained. The security gate and database integration tests passed.

### Before deployment

- API and web health returned 200. Two state reads returned 36 entries. State 23 included Ujjain, and PIN 456001 resolved to Ujjain. Reference caching remained disabled while the stale Redis entry contained an empty array.
- English and Hindi searches and job detail returned the test listing. A nonexistent keyword returned zero jobs. The older API incorrectly returned the fresher vacancy for a 5+ years filter. This is a negative control for the new revision.
- Anonymous profile, applications and balance reads returned 401. Packs returned FEATURE_DISABLED. Staging held two test jobs, no profiles, applications or payments, and two ledger entries. No sandbox payment was attempted. Railway masked configuration values.
- After merge, 64 focused tests passed in 14 files, including location, profile, CV, checkout visibility, test-key validation and signature handling. These checks cannot establish a completed provider payment.
- [PR #211](https://github.com/nextventuresecs/jobsclick/pull/211) pins search paths. The first version passed Supabase tests but failed fresh PostgreSQL bootstrap because pgcrypto was installed under a different schema. Revision a4584d1 derives the schema from the extension catalog. Staging rollback test showed three unpinned functions before the change, zero during the test and successful slug generation. No persisted schema change.
- Both gateway payment indexes are valid standalone unique indexes with the same column and non-null predicate. Neither backs a constraint or replica identity. Retain payments_gateway_payment_uq when removing payments_gateway_payment_id_idx after payment review. [Duplicate index guidance](https://supabase.com/docs/guides/database/database-linter?lint=0009_duplicate_index).
- Staging organization uses Free. [Leaked-password protection requires Pro or higher](https://supabase.com/docs/guides/auth/password-security#password-strength-and-leaked-password-protection). No billing or auth settings changed.

## Original record

**Release hold** · 20 December 2026 · [Draft PR 210](https://github.com/nextventuresecs/jobsclick/pull/210) · revision c61c02d · [CI evidence](https://github.com/nextventuresecs/jobsclick/actions/runs/50650094746)

## Staging repairs verified before the code deployment

| Finding | Cause and action | Result |
| --- | --- | --- |
| Search unavailable | Server-rendered jobs used API_URL, absent on the Railway web service. Set it to the public staging API origin. The staging database also had zero vacancies. Added two clearly marked, time-limited test jobs under a synthetic employer. | Filtered API, English and Hindi web searches and the job detail returned HTTP 200 with the test listing. Chrome showed both fixtures on the home page. |
| Only Not listed | All three location tables were empty. Verified publisher file hashes, ran the repository seed transformation and inserted the resulting reference rows on staging. An empty Redis state list persisted after the load. Temporarily disabled staging API reference caching. | 36 states and UTs, 792 districts, 19,586 PINs. The API returned 36 states and resolved 456001 to Madhya Pradesh. The previously open Chrome page still had the old list. Refresh required sign-in, so the authenticated picker remains unconfirmed. |
| Blank profile | Staging had zero seeker profile rows. The API constructed a non-UUID for the UUID primary key and discarded demographics. A local regression reproduced the invalid ID. The previous screenshot alone cannot establish an earlier successful save. | Fixed in the PR. Existing user data cannot be reconstructed from the screenshot. |
| Checkout | Staging packs returned FEATURE_DISABLED. No payment flags changed and no live charge or order was created. | Verified disabled behavior, no provider checkout completed. |

## Verification of the proposed revision

- Workspace typecheck and lint passed. The selected local suite passed 404 tests in 61 files. A separate overlapping configuration and checkout suite passed 155 tests. Docker Desktop stayed in startup. Local database-backed payment tests initially failed with connection refusal.
- GitHub CI passed 1,718 application tests in 209 files and 71 real Postgres tests in 9 files. Logs include payment creation, verification, wallet endpoints, 16 webhook tests and 10 settlement tests. Simulated gateway checks do not verify provider credentials or callback delivery.
- CI passed the catalog, defense contracts, PostgREST smoke, fresh bootstrap, builds and Trivy scans for web, API and worker. Both deployment jobs were skipped.
- On staging all 36 public tables had RLS and zero direct table grants for anon or authenticated. Anonymous profile, application and balance requests returned 401. These checks do not establish isolation for every privileged application request.
- Open Supabase warnings include leaked password protection, duplicate payment index and mutable search paths on three invoker functions (generate_public_slug, ensure_public_slug, enforce_public_slug_immutable). No security-policy changes were made.

## Remaining acceptance checks

1. Human review of checkout visibility and consent rendering per AGENTS.md. Merge to integration/staging only after approval, then verify the running revision.
2. In a fresh authorized test session check profile save and reload, PIN and manual location, draft preservation, consent accuracy, English/Hindi switching, small screens, CV export and contact masking. Apply only to a synthetic listing and verify its title, employer and status in the tracker.
3. Verify a dedicated Razorpay test-mode configuration before enabling sandbox checkout. Confirm cancellation, authorized versus captured states, verified callback, replay behavior and exactly one ledger credit. No production flags or live charges.
4. Re-enable the reference cache after the old empty entry expires or is invalidated. Recheck cold and warm reads. Resolve or document the outstanding advisor warnings and review any database changes separately.
