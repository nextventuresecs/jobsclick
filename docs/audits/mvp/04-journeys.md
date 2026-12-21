# Staging journey audit

Reviewed cached `integration/staging` at `f243207`. No Playwright journey specs or CI job for the five requested journeys exist at this ref. Source and existing test files can establish component coverage. Journey results require a deployed revision, seeded test principals, and working provider test paths.

| Journey | Source evidence | Release status |
| --- | --- | --- |
| J1 Seeker and apply-to-decision | Existing API and web tests cover resume ownership and account role routing. Application status and notifications need end-to-end evidence. Wallet checkout needs separate test-mode clearance under #129. | UNVERIFIED |
| J2 Sponsored seeker | Settlement and seat claim paths exist. Institution employment linkage and targeted job visibility need verification and scope reconciliation. | UNVERIFIED |
| J3 Institution and public profile | Existing source has public profile lookup, inquiry handling and bulk upload. Verify live public metadata, social media and private error reports. Placement dashboard is P2 under the client decision. | UNVERIFIED |
| J4 MSME and employer | Source has restricted employer intake and employer onboarding. MSME invitation scheduling and district report wiring are gaps. Public employer social embeds have no rendering caller. | UNVERIFIED |
| J5 Authorization regression | Existing role and BFF tests are present. Full owner-operated authorization gate for this revision has no result in this run. | UNVERIFIED |

The shell runner failed to resolve the staging hostname (`curl` exit 6). The in-app browser reached `/hi` and displayed a Hindi title, Hindi main content, locale-prefixed navigation and an unavailable-jobs message. The deployed commit and raw first response were not established. Build, lint, typecheck, tests and DB gates passed for `f243207`. The staging job later passed migration application and failed on the worker log probe. The local release script now scopes that probe to the requested service and environment. Exact-deployment staging evidence and Playwright traces remain unavailable. [Base staging job](https://github.com/nextventuresecs/jobsclick/actions/runs/46314020674/job/141508802654)

CI source defines typecheck, lint, tests, migration consistency, database catalog checks, PostgREST smoke and fresh-database drill in `.github/workflows/ci.yml`. The release job separately checks staging service identities. No test fixture path for unattended phone OTP, Turnstile and Razorpay was established for this run. Confirm approved isolated test identities and provider configuration before recording journey results or changing a shared environment.
