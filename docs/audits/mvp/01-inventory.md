# Wave 1 A1 function inventory

Source is cached origin/integration/staging at f2432074c314e0c158f8430bae43837decd3df57. No target code was executed. Requirement IDs in the source index are mapping hints. End-to-end wiring and test execution remain UNVERIFIED unless the findings explicitly establish a break in source.

The inventory covers 394 tracked paths under apps/web/src, apps/api/src, apps/worker/src, packages and supabase/migrations. It scans 387 TypeScript, TSX and SQL paths. Literal decorators, JSX tags and declarations form the index. Individual review remains for conditional behavior, wrapped controls, indirect callbacks, multiline SQL declarations, form schema alignment, accessibility and complete function-level wiring.

## Reviewed findings

| ID | Priority | Area | Evidence | Impact | Fix | Status |
| --- | --- | --- | --- | --- | --- | --- |
| A1-01 AUTH-06 | P1 | Sign out all devices | AppContext.tsx:159 ignores its all-devices flag. auth.controller.ts:151 exposes the API action. | Browser sign-out clears its own session only. | Wire existing API revocation through a same-origin handler and verify revocation of both sessions. Human-review draft. | OPEN |
| A1-02 NOT-03 | P1 | Notifications | admin.controller.ts:99 exposes notification routes. admin.service.ts:57,324–334 stores and seeds records in process memory. No web caller or notification centre found. | Users lack durable in-app status notifications and read tracking. | Persist and surface user-scoped notifications. | OPEN |
| A1-03 EMP-04 / INT-01 | P1 | Social profiles | social-embed.tsx:85 exports an unused component. CompanyGovAndSocialFields.tsx:54–62 captures employer URLs. No institution fields or public mount found. | Public visitors cannot view requested social embeds. | Reuse existing embed and employer fields. Capture institution URLs and validate platform-specific paths. | OPEN |
| A1-04 EMP-05 | P1 | Employer lifecycle | EmployerJobList.tsx:71–96 exposes view, applicants and promotion. jobs.controller.ts:102,113 exposes update and delete. BFF omits both. | Employers cannot edit, close or delete jobs in the workspace. | Wire lifecycle routes and resolve how to expose absent controls under the UI freeze. | OPEN |
| A1-05 INT-01 | P1 | Public listing | institutions/page.tsx:79–92 requests `GET /profiles/institution`, which has no matching NestJS decorator. It uses SAMPLE_INSTITUTIONS on empty or failed reads. | The directory can show fictional institutions instead of real records. | Add a bounded public listing over the approved projection and render explicit empty or service-error states. | OPEN |
| A1-06 ADM-01 / ADM-02 | P1 | Admin analytics | AdminWorkspace.tsx:145,175,274 uses sample companies for the tab count, fallback metric and directory. | Operators see fictional firms or counts. | Connect live scoped business records and distinguish empty from error. | OPEN |
| A1-07 MSME-04 | P1 for requested staging journey | District reports | DistrictReports.tsx:20–33 has hardcoded totals. admin.controller.ts:170 differs from the BFF route. | Operators can see fictional metrics. | Align the path and connect live data. Keep PRD P2 gating. | OPEN |
| A1-08 INT-04 | P0 for requested placement journey | Pipeline stages | PlacementDashboard.tsx:295–347 advances and rejects by changing local state only. placement.controller.ts:58 requires a stage suffix that the catch-all BFF omits. InstitutionWorkspace.tsx:194 renders the placement tab without a visible feature check at the mount. | A stage can appear to change while the API never sees it. Refresh discards that local update. | Wire the existing stage route, update state after server acknowledgement, and honor the client-mandated placement gate. | OPEN |
| A1-09 JS-04 | P1 | Resume builder | Seeker workspace provides a profile editor, CV preview and PDF download. Full builder and template selector were not found in web source. | Full-scope template selection remains unavailable. | Resolve presentation scope under the UI freeze before adding it. | OPEN |

A dedicated Next route already forwards the privacy request to the API. Worker durability remains UNVERIFIED. Type-only sample imports do not count as sample-data fallbacks.

## Browser API origin review

| Caller | Source trace | Result |
| --- | --- | --- |
| `AuthModal` | `AuthModal.tsx:158,227,374–387` calls unauthenticated OTP endpoints, then calls the same-origin session endpoint. | Public entry flow. Staging CORS and OTP delivery remain UNVERIFIED. |
| `StateDistrictPicker` | `StateDistrictPicker.tsx:127,161,199` calls states, districts and PIN reads. `locations.controller.ts:13,20,31` marks the reads public. | Legitimate public calls. Availability and locale labels remain UNVERIFIED. |
| `PublicInstitutionTabs` | `PublicInstitutionTabs.tsx:65` posts an inquiry from the public profile. `profiles.controller.ts:189–192` validates it server-side. | Public submission. User journey remains UNVERIFIED. |
| `InstitutionCmsEditor` | `InstitutionCmsEditor.tsx:141–142,188,282` passes the origin into helpers. `institutionApi.ts:49` uses it for public CMS. Its protected reads and writes use `/api/bff` at lines 62, 79 and 97. | The origin reference alone does not break owner authentication. |
| Seeker recommendations | `useSeekerWorkspace.ts:75–84` uses direct `GET /jobs`. `seekerApi.ts:25,81,115` uses BFF for protected profile and application operations. | Direct recommendations are public. Confirm separately whether the requested sponsored-only journey needs a scoped discovery surface. The recommendations request swallows failures. |

## Form routes reviewed in source

| Form | Route and validation evidence | Gap |
| --- | --- | --- |
| Phone and email OTP, phone link | `AuthModal.tsx` dispatches OTP and creates the session. The dedicated `api/auth/link-phone` handlers forward authenticated link requests. | Client and server schema parity, challenge refresh, provider delivery and retry remain UNVERIFIED. |
| Seeker, employer, institution profiles | `profiles.controller.ts:63,99,151` parses the shared profile schemas. The seeker and institution workspace hooks apply their shared schema before saving. `useEmployerWorkspace.ts:190` explicitly validates Udyam. | Employer full-field client validation, identity consent and media handling remain UNVERIFIED. |
| Job post and apply | `useEmployerWorkspace.ts:105` parses `createJobSchema`. `employerApi.ts:91` and `JobApplyButton.tsx` call the BFF. `jobs.controller.ts` owns both operations. | Submit idempotency, multi-role stage effects and credit charging remain UNVERIFIED. |
| CMS, inquiry and quick-add | `profiles.controller.ts:137,183,191,206` invokes shared schema parsing. `useInstitutionWorkspace.ts:221` uses BFF for quick-add. The CMS owner mutations use BFF. | Quick-add field parity, durable record retention and operator status behavior remain UNVERIFIED. |
| Bulk upload and invite scheduling | `api/bulk/batches/file/route.ts` and `api/bulk/invites/[action]/route.ts` handle protected browser calls. `institutionApi.ts:26,36` separates preview and schedule. | Size and row limits, provider acknowledgements and retry behavior remain UNVERIFIED. |
| Privacy erasure and search alerts | `ErasureRequestSection.tsx:16` calls the dedicated route. `SaveSearchAlertModal.tsx:39` calls BFF, which allows POST only. | Erasure durability remains UNVERIFIED. Alert retrieval through BFF is missing. |
| Recharge, sponsorship and broadcast | Dedicated Next routes exist for order and verification, plus BFF broadcast preview and dispatch. | Failed, cancelled and retried orders, quotes, invoices and real status transitions remain UNVERIFIED. |

## Source index

### Web pages and route handlers

38 indexed entries.

| Source | Entry | Exists | Wired end-to-end | Tested | Requirement ID |
| --- | --- | --- | --- | --- | --- |
| [page.tsx:1](../../../apps/web/src/app/auth/callback/page.tsx#L1) | /auth/callback | Yes | UNVERIFIED | UNVERIFIED | AUTH-01–06 |
| [page.tsx:1](../../../apps/web/src/app/auth/verify-email/page.tsx#L1) | /auth/verify-email | Yes | UNVERIFIED | UNVERIFIED | AUTH-01–06 |
| [page.tsx:1](../../../apps/web/src/app/company/[id]/page.tsx#L1) | /company/[id] | Yes | UNVERIFIED | UNVERIFIED | EMP-01–05 |
| [page.tsx:1](../../../apps/web/src/app/company/bulk-onboard/page.tsx#L1) | /company/bulk-onboard | Yes | UNVERIFIED | UNVERIFIED | BULK-01–06 |
| [page.tsx:1](../../../apps/web/src/app/company/page.tsx#L1) | /company | Yes | UNVERIFIED | UNVERIFIED | EMP-01–05 |
| [page.tsx:1](../../../apps/web/src/app/how-it-works/page.tsx#L1) | /how-it-works | Yes | UNVERIFIED | UNVERIFIED | — |
| [page.tsx:1](../../../apps/web/src/app/institution/[id]/page.tsx#L1) | /institution/[id] | Yes | UNVERIFIED | UNVERIFIED | INT-01 |
| [page.tsx:1](../../../apps/web/src/app/institutions/page.tsx#L1) | /institutions | Yes | UNVERIFIED | UNVERIFIED | INT-01 |
| [page.tsx:1](../../../apps/web/src/app/jobs/[id]/page.tsx#L1) | /jobs/[id] | Yes | UNVERIFIED | UNVERIFIED | JOB-01–04 |
| [page.tsx:1](../../../apps/web/src/app/jobs/page.tsx#L1) | /jobs | Yes | UNVERIFIED | UNVERIFIED | JOB-01–04 |
| [page.tsx:1](../../../apps/web/src/app/page.tsx#L1) | / | Yes | UNVERIFIED | UNVERIFIED | — |
| [page.tsx:1](../../../apps/web/src/app/privacy/page.tsx#L1) | /privacy | Yes | UNVERIFIED | UNVERIFIED | ADM-03 |
| [robots.ts:1](../../../apps/web/src/app/robots.ts#L1) | /robots.txt | Yes | UNVERIFIED | UNVERIFIED | — |
| [sitemap.ts:1](../../../apps/web/src/app/sitemap.ts#L1) | /sitemap.xml | Yes | UNVERIFIED | UNVERIFIED | — |
| [page.tsx:1](../../../apps/web/src/app/workspace/page.tsx#L1) | /workspace | Yes | UNVERIFIED | UNVERIFIED | — |
| [route.ts:5](../../../apps/web/src/app/api/auth/link-phone/send/route.ts#L5) | POST /api/auth/link-phone/send | Yes | UNVERIFIED | UNVERIFIED | AUTH-01–06 |
| [route.ts:6](../../../apps/web/src/app/api/auth/link-phone/verify/route.ts#L6) | POST /api/auth/link-phone/verify | Yes | UNVERIFIED | UNVERIFIED | AUTH-01–06 |
| [route.ts:22](../../../apps/web/src/app/api/auth/session/route.ts#L22) | GET /api/auth/session | Yes | UNVERIFIED | UNVERIFIED | AUTH-01–06 |
| [route.ts:52](../../../apps/web/src/app/api/auth/session/route.ts#L52) | POST /api/auth/session | Yes | UNVERIFIED | UNVERIFIED | AUTH-01–06 |
| [route.ts:94](../../../apps/web/src/app/api/auth/session/route.ts#L94) | DELETE /api/auth/session | Yes | UNVERIFIED | UNVERIFIED | AUTH-01–06 |
| [route.ts:88](../../../apps/web/src/app/api/bff/[...path]/route.ts#L88) | GET /api/bff/[...path] | Yes | UNVERIFIED | UNVERIFIED | — |
| [route.ts:92](../../../apps/web/src/app/api/bff/[...path]/route.ts#L92) | POST /api/bff/[...path] | Yes | UNVERIFIED | UNVERIFIED | — |
| [route.ts:96](../../../apps/web/src/app/api/bff/[...path]/route.ts#L96) | PUT /api/bff/[...path] | Yes | UNVERIFIED | UNVERIFIED | — |
| [route.ts:100](../../../apps/web/src/app/api/bff/[...path]/route.ts#L100) | PATCH /api/bff/[...path] | Yes | UNVERIFIED | UNVERIFIED | — |
| [route.ts:104](../../../apps/web/src/app/api/bff/[...path]/route.ts#L104) | DELETE /api/bff/[...path] | Yes | UNVERIFIED | UNVERIFIED | — |
| [route.ts:6](../../../apps/web/src/app/api/bulk/batches/[id]/route.ts#L6) | GET /api/bulk/batches/[id] | Yes | UNVERIFIED | UNVERIFIED | BULK-01–06 |
| [route.ts:4](../../../apps/web/src/app/api/bulk/batches/file/route.ts#L4) | POST /api/bulk/batches/file | Yes | UNVERIFIED | UNVERIFIED | BULK-01–06 |
| [route.ts:4](../../../apps/web/src/app/api/bulk/invites/[action]/route.ts#L4) | POST /api/bulk/invites/[action] | Yes | UNVERIFIED | UNVERIFIED | BULK-01–06 |
| [route.ts:3](../../../apps/web/src/app/api/health/route.ts#L3) | GET /api/health | Yes | UNVERIFIED | UNVERIFIED | — |
| [route.ts:6](../../../apps/web/src/app/api/institution/sponsorship/create-order/route.ts#L6) | POST /api/institution/sponsorship/create-order | Yes | UNVERIFIED | UNVERIFIED | INT-05, WAL-05 |
| [route.ts:6](../../../apps/web/src/app/api/institution/sponsorship/quote/route.ts#L6) | POST /api/institution/sponsorship/quote | Yes | UNVERIFIED | UNVERIFIED | INT-05, WAL-05 |
| [route.ts:6](../../../apps/web/src/app/api/institution/sponsorship/status/route.ts#L6) | GET /api/institution/sponsorship/status | Yes | UNVERIFIED | UNVERIFIED | INT-05, WAL-05 |
| [route.ts:6](../../../apps/web/src/app/api/privacy/erasure/route.ts#L6) | POST /api/privacy/erasure | Yes | UNVERIFIED | UNVERIFIED | ADM-03 |
| [route.ts:6](../../../apps/web/src/app/api/profiles/seeker/me/pdf/route.ts#L6) | GET /api/profiles/seeker/me/pdf | Yes | UNVERIFIED | UNVERIFIED | JS-03, JS-04 |
| [route.ts:15](../../../apps/web/src/app/api/sentry-test/route.ts#L15) | GET /api/sentry-test | Yes | UNVERIFIED | UNVERIFIED | — |
| [route.ts:6](../../../apps/web/src/app/api/wallet/balance/route.ts#L6) | GET /api/wallet/balance | Yes | UNVERIFIED | UNVERIFIED | WAL-01–06 |
| [route.ts:6](../../../apps/web/src/app/api/wallet/create-order/route.ts#L6) | POST /api/wallet/create-order | Yes | UNVERIFIED | UNVERIFIED | WAL-01–06 |
| [route.ts:6](../../../apps/web/src/app/api/wallet/verify/route.ts#L6) | POST /api/wallet/verify | Yes | UNVERIFIED | UNVERIFIED | WAL-01–06 |

### NestJS endpoint decorators

100 indexed entries.

| Source | Entry | Exists | Wired end-to-end | Tested | Requirement ID |
| --- | --- | --- | --- | --- | --- |
| [admin.controller.ts:42](../../../apps/api/src/admin/admin.controller.ts#L42) | PUT /admin/users/:id/role | Yes | UNVERIFIED | UNVERIFIED | ADM-01, ADM-02 |
| [admin.controller.ts:56](../../../apps/api/src/admin/admin.controller.ts#L56) | PUT /admin/users/:id/status | Yes | UNVERIFIED | UNVERIFIED | ADM-01, ADM-02 |
| [admin.controller.ts:69](../../../apps/api/src/admin/admin.controller.ts#L69) | GET /admin/audit-logs | Yes | UNVERIFIED | UNVERIFIED | ADM-03 |
| [admin.controller.ts:75](../../../apps/api/src/admin/admin.controller.ts#L75) | POST /admin/audit-logs | Yes | UNVERIFIED | UNVERIFIED | ADM-03 |
| [admin.controller.ts:87](../../../apps/api/src/admin/admin.controller.ts#L87) | GET /admin/export | Yes | UNVERIFIED | UNVERIFIED | ADM-01, ADM-02 |
| [admin.controller.ts:99](../../../apps/api/src/admin/admin.controller.ts#L99) | GET /notifications | Yes | UNVERIFIED | UNVERIFIED | NOT-03 |
| [admin.controller.ts:108](../../../apps/api/src/admin/admin.controller.ts#L108) | PUT /notifications/:id/read | Yes | UNVERIFIED | UNVERIFIED | NOT-03 |
| [admin.controller.ts:119](../../../apps/api/src/admin/admin.controller.ts#L119) | POST /privacy/request-deletion | Yes | UNVERIFIED | UNVERIFIED | ADM-03 |
| [admin.controller.ts:130](../../../apps/api/src/admin/admin.controller.ts#L130) | POST /resume/generate | Yes | UNVERIFIED | UNVERIFIED | JS-03, JS-04 |
| [admin.controller.ts:145](../../../apps/api/src/admin/admin.controller.ts#L145) | GET /admin/reports/analytics | Yes | UNVERIFIED | UNVERIFIED | ADM-02 |
| [admin.controller.ts:152](../../../apps/api/src/admin/admin.controller.ts#L152) | POST /admin/broadcast/preview | Yes | UNVERIFIED | UNVERIFIED | MSME-03 |
| [admin.controller.ts:158](../../../apps/api/src/admin/admin.controller.ts#L158) | POST /admin/broadcast/dispatch | Yes | UNVERIFIED | UNVERIFIED | MSME-03 |
| [admin.controller.ts:170](../../../apps/api/src/admin/admin.controller.ts#L170) | GET /admin/reports/district-employment | Yes | UNVERIFIED | UNVERIFIED | ADM-02 |
| [auth.controller.ts:36](../../../apps/api/src/auth/auth.controller.ts#L36) | POST /auth | Yes | UNVERIFIED | UNVERIFIED | AUTH-01–06 |
| [auth.controller.ts:48](../../../apps/api/src/auth/auth.controller.ts#L48) | POST /auth | Yes | UNVERIFIED | UNVERIFIED | AUTH-01–06 |
| [auth.controller.ts:65](../../../apps/api/src/auth/auth.controller.ts#L65) | POST /auth/email/send-otp | Yes | UNVERIFIED | UNVERIFIED | AUTH-01–06 |
| [auth.controller.ts:77](../../../apps/api/src/auth/auth.controller.ts#L77) | POST /auth/email/verify-otp | Yes | UNVERIFIED | UNVERIFIED | AUTH-01–06 |
| [auth.controller.ts:89](../../../apps/api/src/auth/auth.controller.ts#L89) | POST /auth/oauth/exchange | Yes | UNVERIFIED | UNVERIFIED | AUTH-01–06 |
| [auth.controller.ts:100](../../../apps/api/src/auth/auth.controller.ts#L100) | POST /auth/link-phone/send | Yes | UNVERIFIED | UNVERIFIED | AUTH-01–06 |
| [auth.controller.ts:115](../../../apps/api/src/auth/auth.controller.ts#L115) | POST /auth/link-phone/verify | Yes | UNVERIFIED | UNVERIFIED | AUTH-01–06 |
| [auth.controller.ts:130](../../../apps/api/src/auth/auth.controller.ts#L130) | POST /auth/email/add | Yes | UNVERIFIED | UNVERIFIED | AUTH-01–06 |
| [auth.controller.ts:142](../../../apps/api/src/auth/auth.controller.ts#L142) | POST /auth/email/verify | Yes | UNVERIFIED | UNVERIFIED | AUTH-01–06 |
| [auth.controller.ts:151](../../../apps/api/src/auth/auth.controller.ts#L151) | POST /auth/sign-out-all | Yes | UNVERIFIED | UNVERIFIED | AUTH-01–06 |
| [bulk.controller.ts:30](../../../apps/api/src/bulk/bulk.controller.ts#L30) | POST /bulk/batches/file | Yes | UNVERIFIED | UNVERIFIED | BULK-01–06 |
| [bulk.controller.ts:63](../../../apps/api/src/bulk/bulk.controller.ts#L63) | POST /bulk/batches | Yes | UNVERIFIED | UNVERIFIED | BULK-01–06 |
| [bulk.controller.ts:74](../../../apps/api/src/bulk/bulk.controller.ts#L74) | POST /webhooks/qstash/import-batch | Yes | UNVERIFIED | UNVERIFIED | BULK-01–06 |
| [bulk.controller.ts:83](../../../apps/api/src/bulk/bulk.controller.ts#L83) | POST /webhooks/qstash/send-invite-wave | Yes | UNVERIFIED | UNVERIFIED | BULK-01–06 |
| [bulk.controller.ts:91](../../../apps/api/src/bulk/bulk.controller.ts#L91) | GET /bulk/batches/:id | Yes | UNVERIFIED | UNVERIFIED | BULK-01–06 |
| [bulk.controller.ts:97](../../../apps/api/src/bulk/bulk.controller.ts#L97) | GET /bulk/batches/:id/error-report | Yes | UNVERIFIED | UNVERIFIED | BULK-01–06 |
| [bulk.controller.ts:109](../../../apps/api/src/bulk/bulk.controller.ts#L109) | POST /bulk/invites/preview | Yes | UNVERIFIED | UNVERIFIED | BULK-01–06 |
| [bulk.controller.ts:115](../../../apps/api/src/bulk/bulk.controller.ts#L115) | POST /bulk/invites/schedule | Yes | UNVERIFIED | UNVERIFIED | BULK-01–06 |
| [bulk.controller.ts:121](../../../apps/api/src/bulk/bulk.controller.ts#L121) | PUT /bulk/invites/waves/:waveId | Yes | UNVERIFIED | UNVERIFIED | BULK-01–06 |
| [bulk.controller.ts:131](../../../apps/api/src/bulk/bulk.controller.ts#L131) | GET /admin/metrics | Yes | UNVERIFIED | UNVERIFIED | BULK-01–06 |
| [bulk.controller.ts:137](../../../apps/api/src/bulk/bulk.controller.ts#L137) | GET /admin/queues | Yes | UNVERIFIED | UNVERIFIED | BULK-01–06 |
| [health.controller.ts:30](../../../apps/api/src/health/health.controller.ts#L30) | GET /health | Yes | UNVERIFIED | UNVERIFIED | — |
| [health.controller.ts:43](../../../apps/api/src/health/health.controller.ts#L43) | GET /health/live | Yes | UNVERIFIED | UNVERIFIED | — |
| [health.controller.ts:51](../../../apps/api/src/health/health.controller.ts#L51) | GET /health/uptime | Yes | UNVERIFIED | UNVERIFIED | — |
| [health.controller.ts:62](../../../apps/api/src/health/health.controller.ts#L62) | GET /health/ready | Yes | UNVERIFIED | UNVERIFIED | — |
| [health.controller.ts:142](../../../apps/api/src/health/health.controller.ts#L142) | POST /health/test-error | Yes | UNVERIFIED | UNVERIFIED | — |
| [jobs.controller.ts:46](../../../apps/api/src/jobs/jobs.controller.ts#L46) | POST /jobs | Yes | UNVERIFIED | UNVERIFIED | JOB-01–04 |
| [jobs.controller.ts:54](../../../apps/api/src/jobs/jobs.controller.ts#L54) | GET /jobs/employer/me | Yes | UNVERIFIED | UNVERIFIED | EMP-01–05 |
| [jobs.controller.ts:60](../../../apps/api/src/jobs/jobs.controller.ts#L60) | GET /jobs | Yes | UNVERIFIED | UNVERIFIED | JOB-01–04 |
| [jobs.controller.ts:68](../../../apps/api/src/jobs/jobs.controller.ts#L68) | GET /jobs/applications/my | Yes | UNVERIFIED | UNVERIFIED | JOB-03 |
| [jobs.controller.ts:74](../../../apps/api/src/jobs/jobs.controller.ts#L74) | POST /jobs/alerts | Yes | UNVERIFIED | UNVERIFIED | JOB-06 |
| [jobs.controller.ts:84](../../../apps/api/src/jobs/jobs.controller.ts#L84) | GET /jobs/alerts | Yes | UNVERIFIED | UNVERIFIED | JOB-06 |
| [jobs.controller.ts:92](../../../apps/api/src/jobs/jobs.controller.ts#L92) | GET /jobs/:slug | Yes | UNVERIFIED | UNVERIFIED | JOB-01–04 |
| [jobs.controller.ts:102](../../../apps/api/src/jobs/jobs.controller.ts#L102) | PUT /jobs/:id | Yes | UNVERIFIED | UNVERIFIED | JOB-01–04 |
| [jobs.controller.ts:113](../../../apps/api/src/jobs/jobs.controller.ts#L113) | DELETE /jobs/:id | Yes | UNVERIFIED | UNVERIFIED | JOB-01–04 |
| [jobs.controller.ts:119](../../../apps/api/src/jobs/jobs.controller.ts#L119) | POST /jobs/:id/promote | Yes | UNVERIFIED | UNVERIFIED | JOB-01–04 |
| [jobs.controller.ts:132](../../../apps/api/src/jobs/jobs.controller.ts#L132) | POST /jobs/:id/apply | Yes | UNVERIFIED | UNVERIFIED | JOB-03 |
| [jobs.controller.ts:138](../../../apps/api/src/jobs/jobs.controller.ts#L138) | GET /jobs/:id/applications | Yes | UNVERIFIED | UNVERIFIED | JOB-03 |
| [jobs.controller.ts:144](../../../apps/api/src/jobs/jobs.controller.ts#L144) | PUT /jobs/applications/:appId/status | Yes | UNVERIFIED | UNVERIFIED | JOB-03 |
| [jobs.controller.ts:156](../../../apps/api/src/jobs/jobs.controller.ts#L156) | POST /jobs/applications/:appId/interview-invite | Yes | UNVERIFIED | UNVERIFIED | JOB-03 |
| [locations.controller.ts:14](../../../apps/api/src/locations/locations.controller.ts#L14) | GET /locations/states | Yes | UNVERIFIED | UNVERIFIED | JS-02, EMP-01, INT-01 |
| [locations.controller.ts:21](../../../apps/api/src/locations/locations.controller.ts#L21) | GET /locations/districts | Yes | UNVERIFIED | UNVERIFIED | JS-02, EMP-01, INT-01 |
| [locations.controller.ts:32](../../../apps/api/src/locations/locations.controller.ts#L32) | GET /locations/pincode/:pin | Yes | UNVERIFIED | UNVERIFIED | JS-02, EMP-01, INT-01 |
| [placement.controller.ts:32](../../../apps/api/src/placement/placement.controller.ts#L32) | GET /placement/tie-ups | Yes | UNVERIFIED | UNVERIFIED | INT-04 |
| [placement.controller.ts:38](../../../apps/api/src/placement/placement.controller.ts#L38) | POST /placement/tie-ups | Yes | UNVERIFIED | UNVERIFIED | INT-04 |
| [placement.controller.ts:45](../../../apps/api/src/placement/placement.controller.ts#L45) | GET /placement/pipeline | Yes | UNVERIFIED | UNVERIFIED | INT-04 |
| [placement.controller.ts:51](../../../apps/api/src/placement/placement.controller.ts#L51) | POST /placement/batch-share | Yes | UNVERIFIED | UNVERIFIED | INT-04 |
| [placement.controller.ts:58](../../../apps/api/src/placement/placement.controller.ts#L58) | PATCH /placement/pipeline/:id/stage | Yes | UNVERIFIED | UNVERIFIED | INT-04 |
| [profiles.controller.ts:52](../../../apps/api/src/profiles/profiles.controller.ts#L52) | GET /profiles/seeker/me | Yes | UNVERIFIED | UNVERIFIED | JS-01, JS-02 |
| [profiles.controller.ts:57](../../../apps/api/src/profiles/profiles.controller.ts#L57) | PUT /profiles/seeker/me | Yes | UNVERIFIED | UNVERIFIED | JS-01, JS-02 |
| [profiles.controller.ts:69](../../../apps/api/src/profiles/profiles.controller.ts#L69) | GET /profiles/seeker/me/pdf | Yes | UNVERIFIED | UNVERIFIED | JS-03, JS-04 |
| [profiles.controller.ts:80](../../../apps/api/src/profiles/profiles.controller.ts#L80) | GET /profiles/seeker/:slug | Yes | UNVERIFIED | UNVERIFIED | JS-01, JS-02 |
| [profiles.controller.ts:89](../../../apps/api/src/profiles/profiles.controller.ts#L89) | GET /profiles/business/me | Yes | UNVERIFIED | UNVERIFIED | EMP-01–05 |
| [profiles.controller.ts:94](../../../apps/api/src/profiles/profiles.controller.ts#L94) | PUT /profiles/business/me | Yes | UNVERIFIED | UNVERIFIED | EMP-01–05 |
| [profiles.controller.ts:104](../../../apps/api/src/profiles/profiles.controller.ts#L104) | GET /profiles/business/:slug | Yes | UNVERIFIED | UNVERIFIED | EMP-01–05 |
| [profiles.controller.ts:115](../../../apps/api/src/profiles/profiles.controller.ts#L115) | GET /profiles/business/:slug/qr | Yes | UNVERIFIED | UNVERIFIED | EMP-03 |
| [profiles.controller.ts:126](../../../apps/api/src/profiles/profiles.controller.ts#L126) | GET /profiles/institution/students | Yes | UNVERIFIED | UNVERIFIED | INT-01 |
| [profiles.controller.ts:132](../../../apps/api/src/profiles/profiles.controller.ts#L132) | POST /profiles/institution/students | Yes | UNVERIFIED | UNVERIFIED | INT-01 |
| [profiles.controller.ts:141](../../../apps/api/src/profiles/profiles.controller.ts#L141) | GET /profiles/institution/me | Yes | UNVERIFIED | UNVERIFIED | INT-01 |
| [profiles.controller.ts:146](../../../apps/api/src/profiles/profiles.controller.ts#L146) | PUT /profiles/institution/me | Yes | UNVERIFIED | UNVERIFIED | INT-01 |
| [profiles.controller.ts:156](../../../apps/api/src/profiles/profiles.controller.ts#L156) | GET /profiles/institution/:slug | Yes | UNVERIFIED | UNVERIFIED | INT-01 |
| [profiles.controller.ts:170](../../../apps/api/src/profiles/profiles.controller.ts#L170) | GET /profiles/institution/:slug/cms | Yes | UNVERIFIED | UNVERIFIED | INT-02 |
| [profiles.controller.ts:178](../../../apps/api/src/profiles/profiles.controller.ts#L178) | PUT /profiles/institution/cms | Yes | UNVERIFIED | UNVERIFIED | INT-02 |
| [profiles.controller.ts:189](../../../apps/api/src/profiles/profiles.controller.ts#L189) | POST /profiles/institution/inquiries | Yes | UNVERIFIED | UNVERIFIED | INT-03 |
| [profiles.controller.ts:195](../../../apps/api/src/profiles/profiles.controller.ts#L195) | GET /profiles/institution/inquiries | Yes | UNVERIFIED | UNVERIFIED | INT-03 |
| [profiles.controller.ts:200](../../../apps/api/src/profiles/profiles.controller.ts#L200) | PUT /profiles/institution/inquiries/:id/status | Yes | UNVERIFIED | UNVERIFIED | INT-03 |
| [qstash-webhook.controller.ts:14](../../../apps/api/src/qstash/qstash-webhook.controller.ts#L14) | POST /webhooks/qstash/ping | Yes | UNVERIFIED | UNVERIFIED | — |
| [qstash-webhook.controller.ts:26](../../../apps/api/src/qstash/qstash-webhook.controller.ts#L26) | POST /webhooks/qstash/generate-pdf | Yes | UNVERIFIED | UNVERIFIED | — |
| [institution-sponsorship.controller.ts:44](../../../apps/api/src/wallet/institution-sponsorship.controller.ts#L44) | GET / | Yes | UNVERIFIED | UNVERIFIED | INT-05, WAL-05 |
| [institution-sponsorship.controller.ts:59](../../../apps/api/src/wallet/institution-sponsorship.controller.ts#L59) | POST / | Yes | UNVERIFIED | UNVERIFIED | INT-05, WAL-05 |
| [institution-sponsorship.controller.ts:73](../../../apps/api/src/wallet/institution-sponsorship.controller.ts#L73) | GET / | Yes | UNVERIFIED | UNVERIFIED | INT-05, WAL-05 |
| [institution-sponsorship.controller.ts:113](../../../apps/api/src/wallet/institution-sponsorship.controller.ts#L113) | POST / | Yes | UNVERIFIED | UNVERIFIED | INT-05, WAL-05 |
| [institution-sponsorship.controller.ts:129](../../../apps/api/src/wallet/institution-sponsorship.controller.ts#L129) | GET / | Yes | UNVERIFIED | UNVERIFIED | INT-05, WAL-05 |
| [razorpay.webhook.ts:37](../../../apps/api/src/wallet/razorpay.webhook.ts#L37) | POST / | Yes | UNVERIFIED | UNVERIFIED | WAL-01–06 |
| [wallet.controller.ts:54](../../../apps/api/src/wallet/wallet.controller.ts#L54) | GET /wallet/packs | Yes | UNVERIFIED | UNVERIFIED | WAL-01–06 |
| [wallet.controller.ts:61](../../../apps/api/src/wallet/wallet.controller.ts#L61) | GET /wallet/balance | Yes | UNVERIFIED | UNVERIFIED | WAL-01–06 |
| [wallet.controller.ts:67](../../../apps/api/src/wallet/wallet.controller.ts#L67) | GET /wallet/transactions | Yes | UNVERIFIED | UNVERIFIED | WAL-01–06 |
| [wallet.controller.ts:76](../../../apps/api/src/wallet/wallet.controller.ts#L76) | POST /wallet/recharge/create-order | Yes | UNVERIFIED | UNVERIFIED | WAL-01–06 |
| [wallet.controller.ts:90](../../../apps/api/src/wallet/wallet.controller.ts#L90) | POST /wallet/recharge/verify | Yes | UNVERIFIED | UNVERIFIED | WAL-01–06 |
| [wallet.controller.ts:146](../../../apps/api/src/wallet/wallet.controller.ts#L146) | GET /wallet/invoices | Yes | UNVERIFIED | UNVERIFIED | WAL-01–06 |
| [wallet.controller.ts:153](../../../apps/api/src/wallet/wallet.controller.ts#L153) | GET /wallet/invoice/:paymentId | Yes | UNVERIFIED | UNVERIFIED | WAL-01–06 |
| [wallet.controller.ts:163](../../../apps/api/src/wallet/wallet.controller.ts#L163) | GET /wallet/invoice/:paymentId/html | Yes | UNVERIFIED | UNVERIFIED | WAL-01–06 |
| [wallet.controller.ts:175](../../../apps/api/src/wallet/wallet.controller.ts#L175) | POST /wallet/grant | Yes | UNVERIFIED | UNVERIFIED | WAL-01–06 |
| [wallet.controller.ts:190](../../../apps/api/src/wallet/wallet.controller.ts#L190) | POST /wallet/unlock-contact | Yes | UNVERIFIED | UNVERIFIED | WAL-01–06 |
| [wallet.controller.ts:204](../../../apps/api/src/wallet/wallet.controller.ts#L204) | POST /wallet/feature-job | Yes | UNVERIFIED | UNVERIFIED | WAL-01–06 |
| [wallet.controller.ts:218](../../../apps/api/src/wallet/wallet.controller.ts#L218) | GET /wallet/costs | Yes | UNVERIFIED | UNVERIFIED | WAL-01–06 |
| [wallet.controller.ts:225](../../../apps/api/src/wallet/wallet.controller.ts#L225) | PUT /wallet/costs | Yes | UNVERIFIED | UNVERIFIED | WAL-01–06 |

### Catch-all BFF rules

25 indexed entries.

| Source | Entry | Exists | Wired end-to-end | Tested | Requirement ID |
| --- | --- | --- | --- | --- | --- |
| [route.ts:16](../../../apps/web/src/app/api/bff/[...path]/route.ts#L16) | 'GET', 'PUT' /^\/profiles\/seeker\/me$/ | Yes | UNVERIFIED | UNVERIFIED | JS-01, JS-02 |
| [route.ts:17](../../../apps/web/src/app/api/bff/[...path]/route.ts#L17) | 'GET', 'PUT' /^\/profiles\/business\/me$/ | Yes | UNVERIFIED | UNVERIFIED | EMP-01–05 |
| [route.ts:18](../../../apps/web/src/app/api/bff/[...path]/route.ts#L18) | 'GET', 'PUT' /^\/profiles\/institution\/me$/ | Yes | UNVERIFIED | UNVERIFIED | INT-01 |
| [route.ts:19](../../../apps/web/src/app/api/bff/[...path]/route.ts#L19) | 'GET', 'POST' /^\/profiles\/institution\/students$/ | Yes | UNVERIFIED | UNVERIFIED | INT-01 |
| [route.ts:20](../../../apps/web/src/app/api/bff/[...path]/route.ts#L20) | 'PUT' /^\/profiles\/institution\/cms$/ | Yes | UNVERIFIED | UNVERIFIED | INT-02 |
| [route.ts:21](../../../apps/web/src/app/api/bff/[...path]/route.ts#L21) | 'GET' /^\/profiles\/institution\/inquiries$/ | Yes | UNVERIFIED | UNVERIFIED | INT-03 |
| [route.ts:24](../../../apps/web/src/app/api/bff/[...path]/route.ts#L24) | 'PUT' /^\/profiles\/institution\/inquiries\/[A-Za-z0-9_-]+\/status$/ | Yes | UNVERIFIED | UNVERIFIED | INT-03 |
| [route.ts:26](../../../apps/web/src/app/api/bff/[...path]/route.ts#L26) | 'GET', 'POST' /^\/jobs$/ | Yes | UNVERIFIED | UNVERIFIED | JOB-01–04 |
| [route.ts:27](../../../apps/web/src/app/api/bff/[...path]/route.ts#L27) | 'GET' /^\/jobs\/employer\/me$/ | Yes | UNVERIFIED | UNVERIFIED | EMP-01–05 |
| [route.ts:28](../../../apps/web/src/app/api/bff/[...path]/route.ts#L28) | 'GET' /^\/jobs\/applications\/my$/ | Yes | UNVERIFIED | UNVERIFIED | JOB-03 |
| [route.ts:29](../../../apps/web/src/app/api/bff/[...path]/route.ts#L29) | 'POST' /^\/jobs\/alerts$/ | Yes | UNVERIFIED | UNVERIFIED | JOB-06 |
| [route.ts:30](../../../apps/web/src/app/api/bff/[...path]/route.ts#L30) | 'POST' /^\/jobs\/[A-Za-z0-9_-]+\/apply$/ | Yes | UNVERIFIED | UNVERIFIED | JOB-03 |
| [route.ts:31](../../../apps/web/src/app/api/bff/[...path]/route.ts#L31) | 'POST' /^\/jobs\/[A-Za-z0-9_-]+\/promote$/ | Yes | UNVERIFIED | UNVERIFIED | JOB-01–04 |
| [route.ts:32](../../../apps/web/src/app/api/bff/[...path]/route.ts#L32) | 'GET' /^\/jobs\/[A-Za-z0-9_-]+\/applications$/ | Yes | UNVERIFIED | UNVERIFIED | JOB-03 |
| [route.ts:35](../../../apps/web/src/app/api/bff/[...path]/route.ts#L35) | 'PUT', 'PATCH' /^\/jobs\/applications\/[A-Za-z0-9_-]+\/status$/ | Yes | UNVERIFIED | UNVERIFIED | JOB-03 |
| [route.ts:39](../../../apps/web/src/app/api/bff/[...path]/route.ts#L39) | 'POST' /^\/jobs\/applications\/[A-Za-z0-9_-]+\/interview-invite$/ | Yes | UNVERIFIED | UNVERIFIED | JOB-03 |
| [route.ts:41](../../../apps/web/src/app/api/bff/[...path]/route.ts#L41) | 'GET', 'POST' /^\/placement\/tie-ups$/ | Yes | UNVERIFIED | UNVERIFIED | INT-04 |
| [route.ts:42](../../../apps/web/src/app/api/bff/[...path]/route.ts#L42) | 'GET' /^\/placement\/pipeline$/ | Yes | UNVERIFIED | UNVERIFIED | INT-04 |
| [route.ts:43](../../../apps/web/src/app/api/bff/[...path]/route.ts#L43) | 'PATCH' /^\/placement\/pipeline\/[A-Za-z0-9_-]+$/ | Yes | UNVERIFIED | UNVERIFIED | INT-04 |
| [route.ts:44](../../../apps/web/src/app/api/bff/[...path]/route.ts#L44) | 'GET' /^\/admin\/audit-logs$/ | Yes | UNVERIFIED | UNVERIFIED | ADM-03 |
| [route.ts:45](../../../apps/web/src/app/api/bff/[...path]/route.ts#L45) | 'GET' /^\/admin\/reports\/analytics$/ | Yes | UNVERIFIED | UNVERIFIED | ADM-02 |
| [route.ts:46](../../../apps/web/src/app/api/bff/[...path]/route.ts#L46) | 'GET' /^\/admin\/reports\/districts$/ | Yes | UNVERIFIED | UNVERIFIED | ADM-02 |
| [route.ts:47](../../../apps/web/src/app/api/bff/[...path]/route.ts#L47) | 'POST' /^\/admin\/broadcast\/preview$/ | Yes | UNVERIFIED | UNVERIFIED | MSME-03 |
| [route.ts:48](../../../apps/web/src/app/api/bff/[...path]/route.ts#L48) | 'POST' /^\/admin\/broadcast\/dispatch$/ | Yes | UNVERIFIED | UNVERIFIED | MSME-03 |
| [route.ts:49](../../../apps/web/src/app/api/bff/[...path]/route.ts#L49) | 'GET' /^\/wallet\/invoice\/[A-Za-z0-9_-]+\/html$/ | Yes | UNVERIFIED | UNVERIFIED | WAL-01–06 |

### Worker processors

6 indexed entries.

| Source | Entry | Exists | Wired end-to-end | Tested | Requirement ID |
| --- | --- | --- | --- | --- | --- |
| [alerts.processor.ts:1](../../../apps/worker/src/processors/alerts.processor.ts#L1) | alerts.processor.ts | Yes | UNVERIFIED | UNVERIFIED | JOB-06 |
| [broadcast.processor.ts:1](../../../apps/worker/src/processors/broadcast.processor.ts#L1) | broadcast.processor.ts | Yes | UNVERIFIED | UNVERIFIED | MSME-03 |
| [import.processor.ts:1](../../../apps/worker/src/processors/import.processor.ts#L1) | import.processor.ts | Yes | UNVERIFIED | UNVERIFIED | BULK-01–06 |
| [invite.processor.ts:1](../../../apps/worker/src/processors/invite.processor.ts#L1) | invite.processor.ts | Yes | UNVERIFIED | UNVERIFIED | BULK-01–06 |
| [pdf.processor.ts:1](../../../apps/worker/src/processors/pdf.processor.ts#L1) | pdf.processor.ts | Yes | UNVERIFIED | UNVERIFIED | — |
| [privacy-erasure.processor.ts:1](../../../apps/worker/src/processors/privacy-erasure.processor.ts#L1) | privacy-erasure.processor.ts | Yes | UNVERIFIED | UNVERIFIED | ADM-03 |

### Database function declarations

75 indexed entries.

| Source | Entry | Exists | Wired end-to-end | Tested | Requirement ID |
| --- | --- | --- | --- | --- | --- |
| [20261008000001_db_schema_v1_rls.sql:69](../../../supabase/migrations/20261008000001_db_schema_v1_rls.sql#L69) | prevent_audit_log_modification | Yes | UNVERIFIED | UNVERIFIED | ADM-03 |
| [20261015000001_harden_security_linter_remediations.sql:8](../../../supabase/migrations/20261015000001_harden_security_linter_remediations.sql#L8) | public.prevent_audit_log_modification | Yes | UNVERIFIED | UNVERIFIED | ADM-03 |
| [20261016000000_audit_log_immutability.sql:5](../../../supabase/migrations/20261016000000_audit_log_immutability.sql#L5) | public.prevent_audit_log_modification | Yes | UNVERIFIED | UNVERIFIED | ADM-03 |
| [20261017000000_credit_ledgers_and_rls.sql:12](../../../supabase/migrations/20261017000000_credit_ledgers_and_rls.sql#L12) | prevent_credit_ledger_modification | Yes | UNVERIFIED | UNVERIFIED | WAL-01–06 |
| [20261024000000_msme_broadcast_and_district_reports.sql:97](../../../supabase/migrations/20261024000000_msme_broadcast_and_district_reports.sql#L97) | get_district_employment_reports | Yes | UNVERIFIED | UNVERIFIED | MSME-03 |
| [20261025100000_atomic_job_promotion_procedure.sql:5](../../../supabase/migrations/20261025100000_atomic_job_promotion_procedure.sql#L5) | promote_job_with_ledger | Yes | UNVERIFIED | UNVERIFIED | JOB-01–04 |
| [20261025200000_jobs_full_text_search_and_ranking.sql:9](../../../supabase/migrations/20261025200000_jobs_full_text_search_and_ranking.sql#L9) | public.jobs_update_fts | Yes | UNVERIFIED | UNVERIFIED | JOB-01–04 |
| [20261025200000_jobs_full_text_search_and_ranking.sql:41](../../../supabase/migrations/20261025200000_jobs_full_text_search_and_ranking.sql#L41) | search_jobs | Yes | UNVERIFIED | UNVERIFIED | JOB-01–04 |
| [20261025300000_alert_deliveries_and_job_alerts_rls.sql:6](../../../supabase/migrations/20261025300000_alert_deliveries_and_job_alerts_rls.sql#L6) | public.prevent_alert_delivery_modification | Yes | UNVERIFIED | UNVERIFIED | JOB-06 |
| [20261026100000_atomic_application_deduction_procedure.sql:5](../../../supabase/migrations/20261026100000_atomic_application_deduction_procedure.sql#L5) | deduct_application_credit_with_ledger | Yes | UNVERIFIED | UNVERIFIED | WAL-01–06 |
| [20261026200000_atomic_contact_unlock_procedure.sql:5](../../../supabase/migrations/20261026200000_atomic_contact_unlock_procedure.sql#L5) | unlock_contact_with_ledger | Yes | UNVERIFIED | UNVERIFIED | — |
| [20261026300000_get_user_credit_balance.sql:4](../../../supabase/migrations/20261026300000_get_user_credit_balance.sql#L4) | get_user_credit_balance | Yes | UNVERIFIED | UNVERIFIED | WAL-01–06 |
| [20261102000000_users_token_version.sql:8](../../../supabase/migrations/20261102000000_users_token_version.sql#L8) | increment_token_version | Yes | UNVERIFIED | UNVERIFIED | — |
| [20261102100000_user_mutations_and_starter_credits.sql:62](../../../supabase/migrations/20261102100000_user_mutations_and_starter_credits.sql#L62) | grant_starter_credits | Yes | UNVERIFIED | UNVERIFIED | WAL-01–06 |
| [20261102100000_user_mutations_and_starter_credits.sql:93](../../../supabase/migrations/20261102100000_user_mutations_and_starter_credits.sql#L93) | trigger_auto_grant_starter_credits | Yes | UNVERIFIED | UNVERIFIED | WAL-01–06 |
| [20261102100000_user_mutations_and_starter_credits.sql:122](../../../supabase/migrations/20261102100000_user_mutations_and_starter_credits.sql#L122) | trigger_auto_bump_token_version | Yes | UNVERIFIED | UNVERIFIED | WAL-01–06 |
| [20261110000001_lockdown_definer_functions.sql:10](../../../supabase/migrations/20261110000001_lockdown_definer_functions.sql#L10) | public.increment_token_version | Yes | UNVERIFIED | UNVERIFIED | — |
| [20261110000001_lockdown_definer_functions.sql:43](../../../supabase/migrations/20261110000001_lockdown_definer_functions.sql#L43) | public.get_district_employment_reports | Yes | UNVERIFIED | UNVERIFIED | MSME-04 |
| [20261110000001_lockdown_definer_functions.sql:103](../../../supabase/migrations/20261110000001_lockdown_definer_functions.sql#L103) | public.promote_job_with_ledger | Yes | UNVERIFIED | UNVERIFIED | JOB-01–04 |
| [20261110000001_lockdown_definer_functions.sql:217](../../../supabase/migrations/20261110000001_lockdown_definer_functions.sql#L217) | public.deduct_application_credit_with_ledger | Yes | UNVERIFIED | UNVERIFIED | WAL-01–06 |
| [20261110000001_lockdown_definer_functions.sql:310](../../../supabase/migrations/20261110000001_lockdown_definer_functions.sql#L310) | public.unlock_contact_with_ledger | Yes | UNVERIFIED | UNVERIFIED | — |
| [20261110000001_lockdown_definer_functions.sql:389](../../../supabase/migrations/20261110000001_lockdown_definer_functions.sql#L389) | public.get_user_credit_balance | Yes | UNVERIFIED | UNVERIFIED | WAL-01–06 |
| [20261110000002_rls_pii_and_policy_fixes.sql:82](../../../supabase/migrations/20261110000002_rls_pii_and_policy_fixes.sql#L82) | public.search_jobs | Yes | UNVERIFIED | UNVERIFIED | JOB-01–04 |
| [20261110000003_dpdp_erasure_model.sql:49](../../../supabase/migrations/20261110000003_dpdp_erasure_model.sql#L49) | public.anonymise_user | Yes | UNVERIFIED | UNVERIFIED | ADM-03 |
| [20261110000004_prohibit_truncate.sql:7](../../../supabase/migrations/20261110000004_prohibit_truncate.sql#L7) | public.prohibit_truncate_trigger | Yes | UNVERIFIED | UNVERIFIED | — |
| [20261110000005_prohibit_truncate_invoker.sql:7](../../../supabase/migrations/20261110000005_prohibit_truncate_invoker.sql#L7) | public.prohibit_truncate_trigger | Yes | UNVERIFIED | UNVERIFIED | — |
| [20261115000000_public_slugs.sql:6](../../../supabase/migrations/20261115000000_public_slugs.sql#L6) | generate_public_slug | Yes | UNVERIFIED | UNVERIFIED | — |
| [20261115000000_public_slugs.sql:21](../../../supabase/migrations/20261115000000_public_slugs.sql#L21) | enforce_public_slug_immutable | Yes | UNVERIFIED | UNVERIFIED | — |
| [20261115000000_public_slugs.sql:30](../../../supabase/migrations/20261115000000_public_slugs.sql#L30) | ensure_public_slug | Yes | UNVERIFIED | UNVERIFIED | — |
| [20261115100000_public_views_and_rpc_slugs.sql:94](../../../supabase/migrations/20261115100000_public_views_and_rpc_slugs.sql#L94) | public.search_jobs | Yes | UNVERIFIED | UNVERIFIED | JOB-01–04 |
| [20261118085644_public_api_projection_reads.sql:12](../../../supabase/migrations/20261118085644_public_api_projection_reads.sql#L12) | public.search_public_jobs | Yes | UNVERIFIED | UNVERIFIED | JOB-01–04 |
| [20261118085644_public_api_projection_reads.sql:37](../../../supabase/migrations/20261118085644_public_api_projection_reads.sql#L37) | public.read_public_institution_cms | Yes | UNVERIFIED | UNVERIFIED | INT-02 |
| [20261121000100_money_schema.sql:130](../../../supabase/migrations/20261121000100_money_schema.sql#L130) | private_payments.reject_mutation | Yes | UNVERIFIED | UNVERIFIED | WAL-01–06 |
| [20261121000200_money_security.sql:68](../../../supabase/migrations/20261121000200_money_security.sql#L68) | public.rpc_settle_payment | Yes | UNVERIFIED | UNVERIFIED | WAL-01–06 |
| [20261121000300_wallet_settlement.sql:24](../../../supabase/migrations/20261121000300_wallet_settlement.sql#L24) | private_payments.audit | Yes | UNVERIFIED | UNVERIFIED | WAL-01–06 |
| [20261121000300_wallet_settlement.sql:47](../../../supabase/migrations/20261121000300_wallet_settlement.sql#L47) | private_payments.settle_payment | Yes | UNVERIFIED | UNVERIFIED | WAL-01–06 |
| [20261121000300_wallet_settlement.sql:132](../../../supabase/migrations/20261121000300_wallet_settlement.sql#L132) | public.rpc_settle_payment | Yes | UNVERIFIED | UNVERIFIED | WAL-01–06 |
| [20261121000300_wallet_settlement.sql:159](../../../supabase/migrations/20261121000300_wallet_settlement.sql#L159) | private_payments.charge_application | Yes | UNVERIFIED | UNVERIFIED | WAL-01–06 |
| [20261121000300_wallet_settlement.sql:229](../../../supabase/migrations/20261121000300_wallet_settlement.sql#L229) | public.rpc_charge_application | Yes | UNVERIFIED | UNVERIFIED | WAL-01–06 |
| [20261121000300_wallet_settlement.sql:248](../../../supabase/migrations/20261121000300_wallet_settlement.sql#L248) | private_payments.get_balance | Yes | UNVERIFIED | UNVERIFIED | WAL-01–06 |
| [20261121000300_wallet_settlement.sql:257](../../../supabase/migrations/20261121000300_wallet_settlement.sql#L257) | public.rpc_get_balance | Yes | UNVERIFIED | UNVERIFIED | WAL-01–06 |
| [20261121000400_sponsorship.sql:12](../../../supabase/migrations/20261121000400_sponsorship.sql#L12) | private_payments.guard_seeker_link_columns | Yes | UNVERIFIED | UNVERIFIED | INT-05, WAL-05 |
| [20261121000400_sponsorship.sql:40](../../../supabase/migrations/20261121000400_sponsorship.sql#L40) | private_payments.claim_seats | Yes | UNVERIFIED | UNVERIFIED | INT-05, WAL-05 |
| [20261121000400_sponsorship.sql:83](../../../supabase/migrations/20261121000400_sponsorship.sql#L83) | private_payments.claim_sponsorship_seats | Yes | UNVERIFIED | UNVERIFIED | INT-05, WAL-05 |
| [20261121000400_sponsorship.sql:133](../../../supabase/migrations/20261121000400_sponsorship.sql#L133) | public.rpc_claim_sponsorship_seats | Yes | UNVERIFIED | UNVERIFIED | INT-05, WAL-05 |
| [20261121000400_sponsorship.sql:146](../../../supabase/migrations/20261121000400_sponsorship.sql#L146) | private_payments.create_sponsorship_grant | Yes | UNVERIFIED | UNVERIFIED | INT-05, WAL-05 |
| [20261121000400_sponsorship.sql:214](../../../supabase/migrations/20261121000400_sponsorship.sql#L214) | private_payments.settle_payment | Yes | UNVERIFIED | UNVERIFIED | INT-05, WAL-05 |
| [20261121000500_refunds_invoices.sql:25](../../../supabase/migrations/20261121000500_refunds_invoices.sql#L25) | private_payments.validate_gstin | Yes | UNVERIFIED | UNVERIFIED | WAL-01–06 |
| [20261121000500_refunds_invoices.sql:95](../../../supabase/migrations/20261121000500_refunds_invoices.sql#L95) | private_payments.apply_refund | Yes | UNVERIFIED | UNVERIFIED | WAL-01–06 |
| [20261121000500_refunds_invoices.sql:268](../../../supabase/migrations/20261121000500_refunds_invoices.sql#L268) | public.rpc_apply_refund | Yes | UNVERIFIED | UNVERIFIED | WAL-01–06 |
| [20261121000500_refunds_invoices.sql:289](../../../supabase/migrations/20261121000500_refunds_invoices.sql#L289) | private_payments.record_dispute | Yes | UNVERIFIED | UNVERIFIED | WAL-01–06 |
| [20261121000500_refunds_invoices.sql:330](../../../supabase/migrations/20261121000500_refunds_invoices.sql#L330) | public.rpc_record_dispute | Yes | UNVERIFIED | UNVERIFIED | WAL-01–06 |
| [20261121000500_refunds_invoices.sql:352](../../../supabase/migrations/20261121000500_refunds_invoices.sql#L352) | private_payments.issue_invoice | Yes | UNVERIFIED | UNVERIFIED | WAL-01–06 |
| [20261121000500_refunds_invoices.sql:523](../../../supabase/migrations/20261121000500_refunds_invoices.sql#L523) | public.rpc_issue_invoice | Yes | UNVERIFIED | UNVERIFIED | WAL-01–06 |
| [20261121000500_refunds_invoices.sql:542](../../../supabase/migrations/20261121000500_refunds_invoices.sql#L542) | private_payments.claim_outbox_batch | Yes | UNVERIFIED | UNVERIFIED | WAL-01–06 |
| [20261121000500_refunds_invoices.sql:563](../../../supabase/migrations/20261121000500_refunds_invoices.sql#L563) | public.rpc_claim_outbox_batch | Yes | UNVERIFIED | UNVERIFIED | WAL-01–06 |
| [20261121000500_refunds_invoices.sql:585](../../../supabase/migrations/20261121000500_refunds_invoices.sql#L585) | private_payments.complete_outbox | Yes | UNVERIFIED | UNVERIFIED | WAL-01–06 |
| [20261121000500_refunds_invoices.sql:603](../../../supabase/migrations/20261121000500_refunds_invoices.sql#L603) | public.rpc_complete_outbox | Yes | UNVERIFIED | UNVERIFIED | WAL-01–06 |
| [20261121000500_refunds_invoices.sql:622](../../../supabase/migrations/20261121000500_refunds_invoices.sql#L622) | private_payments.check_stuck_outbox | Yes | UNVERIFIED | UNVERIFIED | WAL-01–06 |
| [20261121000500_refunds_invoices.sql:632](../../../supabase/migrations/20261121000500_refunds_invoices.sql#L632) | public.rpc_check_stuck_outbox | Yes | UNVERIFIED | UNVERIFIED | WAL-01–06 |
| [20261122130000_search_jobs_invoker_hardening.sql:13](../../../supabase/migrations/20261122130000_search_jobs_invoker_hardening.sql#L13) | public.search_jobs | Yes | UNVERIFIED | UNVERIFIED | JOB-01–04 |
| [20261127000100_invite_claim_and_language.sql:16](../../../supabase/migrations/20261127000100_invite_claim_and_language.sql#L16) | public.claim_pending_invitations | Yes | UNVERIFIED | UNVERIFIED | — |
| [20261127000100_invite_claim_and_language.sql:56](../../../supabase/migrations/20261127000100_invite_claim_and_language.sql#L56) | public.reclaim_stale_sending_invitations | Yes | UNVERIFIED | UNVERIFIED | — |
| [20261128100000_dpdp_erasure_requests.sql:48](../../../supabase/migrations/20261128100000_dpdp_erasure_requests.sql#L48) | public.record_erased_user_artifacts | Yes | UNVERIFIED | UNVERIFIED | ADM-03 |
| [20261129000000_qstash_deliveries.sql:23](../../../supabase/migrations/20261129000000_qstash_deliveries.sql#L23) | public.claim_qstash_delivery | Yes | UNVERIFIED | UNVERIFIED | — |
| [20261129000000_qstash_deliveries.sql:71](../../../supabase/migrations/20261129000000_qstash_deliveries.sql#L71) | public.complete_qstash_delivery | Yes | UNVERIFIED | UNVERIFIED | — |
| [20261129000000_qstash_deliveries.sql:95](../../../supabase/migrations/20261129000000_qstash_deliveries.sql#L95) | public.release_qstash_delivery | Yes | UNVERIFIED | UNVERIFIED | — |
| [20261129000000_qstash_deliveries.sql:109](../../../supabase/migrations/20261129000000_qstash_deliveries.sql#L109) | public.cleanup_qstash_deliveries | Yes | UNVERIFIED | UNVERIFIED | — |
| [20261129100000_dispatch_outbox.sql:33](../../../supabase/migrations/20261129100000_dispatch_outbox.sql#L33) | public.rpc_create_privacy_erasure_with_outbox | Yes | UNVERIFIED | UNVERIFIED | ADM-03 |
| [20261129100000_dispatch_outbox.sql:106](../../../supabase/migrations/20261129100000_dispatch_outbox.sql#L106) | public.rpc_create_bulk_import_with_outbox | Yes | UNVERIFIED | UNVERIFIED | BULK-01–06 |
| [20261129100000_dispatch_outbox.sql:161](../../../supabase/migrations/20261129100000_dispatch_outbox.sql#L161) | public.rpc_create_invite_wave_with_outbox | Yes | UNVERIFIED | UNVERIFIED | — |
| [20261129100000_dispatch_outbox.sql:205](../../../supabase/migrations/20261129100000_dispatch_outbox.sql#L205) | public.rpc_claim_dispatch_outbox | Yes | UNVERIFIED | UNVERIFIED | — |
| [20261129100000_dispatch_outbox.sql:256](../../../supabase/migrations/20261129100000_dispatch_outbox.sql#L256) | public.rpc_complete_dispatch_outbox | Yes | UNVERIFIED | UNVERIFIED | — |
| [20261129100000_dispatch_outbox.sql:275](../../../supabase/migrations/20261129100000_dispatch_outbox.sql#L275) | public.rpc_fail_dispatch_outbox | Yes | UNVERIFIED | UNVERIFIED | — |
| [20261129100000_dispatch_outbox.sql:303](../../../supabase/migrations/20261129100000_dispatch_outbox.sql#L303) | public.rpc_dispatch_outbox_metrics | Yes | UNVERIFIED | UNVERIFIED | — |

### Web components

92 indexed entries.

| Source | Entry | Exists | Wired end-to-end | Tested | Requirement ID |
| --- | --- | --- | --- | --- | --- |
| [page.tsx:10](../../../apps/web/src/app/auth/callback/page.tsx#L10) | AuthCallbackPage | Yes | UNVERIFIED | UNVERIFIED | AUTH-01–06 |
| [page.tsx:8](../../../apps/web/src/app/auth/verify-email/page.tsx#L8) | VerifyEmailPage | Yes | UNVERIFIED | UNVERIFIED | AUTH-01–06 |
| [page.tsx:34](../../../apps/web/src/app/company/[id]/page.tsx#L34) | PublicCompanyPage | Yes | UNVERIFIED | UNVERIFIED | EMP-01–05 |
| [page.tsx:16](../../../apps/web/src/app/company/bulk-onboard/page.tsx#L16) | BulkOnboardSkeleton | Yes | UNVERIFIED | UNVERIFIED | BULK-01–06 |
| [page.tsx:30](../../../apps/web/src/app/company/bulk-onboard/page.tsx#L30) | EmployerBulkOnboardPage | Yes | UNVERIFIED | UNVERIFIED | BULK-01–06 |
| [page.tsx:24](../../../apps/web/src/app/company/page.tsx#L24) | CompaniesDirectoryPage | Yes | UNVERIFIED | UNVERIFIED | EMP-01–05 |
| [error.tsx:7](../../../apps/web/src/app/error.tsx#L7) | ErrorBoundary | Yes | UNVERIFIED | UNVERIFIED | — |
| [global-error.tsx:6](../../../apps/web/src/app/global-error.tsx#L6) | GlobalError | Yes | UNVERIFIED | UNVERIFIED | — |
| [page.tsx:203](../../../apps/web/src/app/how-it-works/page.tsx#L203) | StepCard | Yes | UNVERIFIED | UNVERIFIED | — |
| [page.tsx:228](../../../apps/web/src/app/how-it-works/page.tsx#L228) | HowItWorksPage | Yes | UNVERIFIED | UNVERIFIED | — |
| [page.tsx:40](../../../apps/web/src/app/institution/[id]/page.tsx#L40) | PublicInstitutionPage | Yes | UNVERIFIED | UNVERIFIED | INT-01 |
| [page.tsx:71](../../../apps/web/src/app/institutions/page.tsx#L71) | InstitutionsDirectoryPage | Yes | UNVERIFIED | UNVERIFIED | INT-01 |
| [page.tsx:43](../../../apps/web/src/app/jobs/[id]/page.tsx#L43) | JobDetailUnavailable | Yes | UNVERIFIED | UNVERIFIED | JOB-01–04 |
| [page.tsx:67](../../../apps/web/src/app/jobs/[id]/page.tsx#L67) | JobDetailContent | Yes | UNVERIFIED | UNVERIFIED | JOB-01–04 |
| [page.tsx:323](../../../apps/web/src/app/jobs/[id]/page.tsx#L323) | JobDetailPage | Yes | UNVERIFIED | UNVERIFIED | JOB-01–04 |
| [page.tsx:82](../../../apps/web/src/app/jobs/page.tsx#L82) | JobsListPage | Yes | UNVERIFIED | UNVERIFIED | JOB-01–04 |
| [layout.tsx:31](../../../apps/web/src/app/layout.tsx#L31) | RootLayout | Yes | UNVERIFIED | UNVERIFIED | — |
| [page.tsx:115](../../../apps/web/src/app/page.tsx#L115) | HomePage | Yes | UNVERIFIED | UNVERIFIED | — |
| [page.tsx:7](../../../apps/web/src/app/privacy/page.tsx#L7) | PrivacyPolicyPage | Yes | UNVERIFIED | UNVERIFIED | ADM-03 |
| [page.tsx:12](../../../apps/web/src/app/workspace/page.tsx#L12) | WorkspaceSkeleton | Yes | UNVERIFIED | UNVERIFIED | — |
| [page.tsx:38](../../../apps/web/src/app/workspace/page.tsx#L38) | WorkspacePage | Yes | UNVERIFIED | UNVERIFIED | — |
| [ClientProviders.tsx:10](../../../apps/web/src/components/ClientProviders.tsx#L10) | ClientProviders | Yes | UNVERIFIED | UNVERIFIED | — |
| [AuthModal.tsx:24](../../../apps/web/src/components/auth/AuthModal.tsx#L24) | AuthModal | Yes | UNVERIFIED | UNVERIFIED | AUTH-01–06 |
| [LinkPhoneModal.tsx:10](../../../apps/web/src/components/auth/LinkPhoneModal.tsx#L10) | LinkPhoneModal | Yes | UNVERIFIED | UNVERIFIED | AUTH-01–06 |
| [LinkPhoneModal.tsx:15](../../../apps/web/src/components/auth/LinkPhoneModal.tsx#L15) | PhoneLinkForm | Yes | UNVERIFIED | UNVERIFIED | AUTH-01–06 |
| [ProfileQrShareCard.tsx:34](../../../apps/web/src/components/common/ProfileQrShareCard.tsx#L34) | ProfileQrShareCard | Yes | UNVERIFIED | UNVERIFIED | EMP-03 |
| [RoleSwitcherModal.tsx:27](../../../apps/web/src/components/common/RoleSwitcherModal.tsx#L27) | RoleSwitcherModal | Yes | UNVERIFIED | UNVERIFIED | — |
| [StateDistrictPicker.tsx:82](../../../apps/web/src/components/common/StateDistrictPicker.tsx#L82) | StateDistrictPicker | Yes | UNVERIFIED | UNVERIFIED | JS-02, EMP-01, INT-01 |
| [home-marketing-actions.tsx:8](../../../apps/web/src/components/home-marketing-actions.tsx#L8) | HireWorkersAction | Yes | UNVERIFIED | UNVERIFIED | — |
| [home-marketing-actions.tsx:81](../../../apps/web/src/components/home-marketing-actions.tsx#L81) | MobileJobsAction | Yes | UNVERIFIED | UNVERIFIED | JOB-01–04 |
| [JobApplyButton.tsx:20](../../../apps/web/src/components/jobs/JobApplyButton.tsx#L20) | JobApplyButton | Yes | UNVERIFIED | UNVERIFIED | JOB-03 |
| [JobsFilterPanel.tsx:49](../../../apps/web/src/components/jobs/JobsFilterPanel.tsx#L49) | JobsFilterPanel | Yes | UNVERIFIED | UNVERIFIED | JOB-01–04 |
| [SaveSearchAlertModal.tsx:15](../../../apps/web/src/components/jobs/SaveSearchAlertModal.tsx#L15) | SaveSearchAlertModal | Yes | UNVERIFIED | UNVERIFIED | JOB-06 |
| [language-switcher.tsx:8](../../../apps/web/src/components/language-switcher.tsx#L8) | LanguageSwitcher | Yes | UNVERIFIED | UNVERIFIED | AUTH-07 |
| [Footer.tsx:27](../../../apps/web/src/components/layout/Footer.tsx#L27) | Footer | Yes | UNVERIFIED | UNVERIFIED | — |
| [Navbar.tsx:34](../../../apps/web/src/components/layout/Navbar.tsx#L34) | Navbar | Yes | UNVERIFIED | UNVERIFIED | — |
| [ErasureRequestSection.tsx:8](../../../apps/web/src/components/privacy/ErasureRequestSection.tsx#L8) | ErasureRequestSection | Yes | UNVERIFIED | UNVERIFIED | ADM-03 |
| [social-embed.tsx:85](../../../apps/web/src/components/social-embed.tsx#L85) | SocialEmbed | Yes | UNVERIFIED | UNVERIFIED | EMP-04 |
| [ToastContainer.tsx:33](../../../apps/web/src/components/ui/ToastContainer.tsx#L33) | ToastContainer | Yes | UNVERIFIED | UNVERIFIED | — |
| [RechargeModal.tsx:62](../../../apps/web/src/components/wallet/RechargeModal.tsx#L62) | RechargeModal | Yes | UNVERIFIED | UNVERIFIED | WAL-01–06 |
| [AdminWorkspace.tsx:27](../../../apps/web/src/components/workspaces/AdminWorkspace.tsx#L27) | AdminWorkspace | Yes | UNVERIFIED | UNVERIFIED | — |
| [EmployerWorkspace.tsx:20](../../../apps/web/src/components/workspaces/EmployerWorkspace.tsx#L20) | EmployerWorkspace | Yes | UNVERIFIED | UNVERIFIED | EMP-01–05 |
| [InstitutionWorkspace.tsx:32](../../../apps/web/src/components/workspaces/InstitutionWorkspace.tsx#L32) | InstitutionWorkspace | Yes | UNVERIFIED | UNVERIFIED | INT-01 |
| [SeekerWorkspace.tsx:16](../../../apps/web/src/components/workspaces/SeekerWorkspace.tsx#L16) | SeekerWorkspace | Yes | UNVERIFIED | UNVERIFIED | JS-01, JS-02 |
| [BulkEmployerOnboardPanel.tsx:140](../../../apps/web/src/components/workspaces/admin/BulkEmployerOnboardPanel.tsx#L140) | BulkEmployerOnboardPanel | Yes | UNVERIFIED | UNVERIFIED | BULK-01–06 |
| [DistrictReports.tsx:31](../../../apps/web/src/components/workspaces/admin/DistrictReports.tsx#L31) | DistrictReports | Yes | UNVERIFIED | UNVERIFIED | MSME-04 |
| [MsmeBroadcastConsole.tsx:84](../../../apps/web/src/components/workspaces/admin/MsmeBroadcastConsole.tsx#L84) | MsmeBroadcastConsole | Yes | UNVERIFIED | UNVERIFIED | MSME-03 |
| [ApplicantDetailModal.tsx:18](../../../apps/web/src/components/workspaces/employer/ApplicantDetailModal.tsx#L18) | ApplicantDetailModal | Yes | UNVERIFIED | UNVERIFIED | JOB-03 |
| [ApplicantTable.tsx:20](../../../apps/web/src/components/workspaces/employer/ApplicantTable.tsx#L20) | ApplicantTable | Yes | UNVERIFIED | UNVERIFIED | JOB-03 |
| [CompanyBasicDetailsFields.tsx:13](../../../apps/web/src/components/workspaces/employer/CompanyBasicDetailsFields.tsx#L13) | CompanyBasicDetailsFields | Yes | UNVERIFIED | UNVERIFIED | EMP-01–05 |
| [CompanyGovAndSocialFields.tsx:8](../../../apps/web/src/components/workspaces/employer/CompanyGovAndSocialFields.tsx#L8) | CompanyGovAndSocialFields | Yes | UNVERIFIED | UNVERIFIED | EMP-04 |
| [CompanyProfileCard.tsx:15](../../../apps/web/src/components/workspaces/employer/CompanyProfileCard.tsx#L15) | CompanyProfileCard | Yes | UNVERIFIED | UNVERIFIED | EMP-01–05 |
| [CompanyProfileForm.tsx:80](../../../apps/web/src/components/workspaces/employer/CompanyProfileForm.tsx#L80) | CompanyProfileForm | Yes | UNVERIFIED | UNVERIFIED | EMP-01–05 |
| [EmployerHeader.tsx:30](../../../apps/web/src/components/workspaces/employer/EmployerHeader.tsx#L30) | EmployerHeader | Yes | UNVERIFIED | UNVERIFIED | EMP-01–05 |
| [EmployerJobList.tsx:17](../../../apps/web/src/components/workspaces/employer/EmployerJobList.tsx#L17) | EmployerJobList | Yes | UNVERIFIED | UNVERIFIED | EMP-01–05 |
| [EmployerOverviewTab.tsx:16](../../../apps/web/src/components/workspaces/employer/EmployerOverviewTab.tsx#L16) | EmployerOverviewTab | Yes | UNVERIFIED | UNVERIFIED | EMP-01–05 |
| [JobPostForm.tsx:58](../../../apps/web/src/components/workspaces/employer/JobPostForm.tsx#L58) | JobPostForm | Yes | UNVERIFIED | UNVERIFIED | EMP-01–05 |
| [JobPostFormFields.tsx:10](../../../apps/web/src/components/workspaces/employer/JobPostFormFields.tsx#L10) | JobPostFormFields | Yes | UNVERIFIED | UNVERIFIED | EMP-01–05 |
| [PromoteJobModal.tsx:19](../../../apps/web/src/components/workspaces/employer/PromoteJobModal.tsx#L19) | PromoteJobModal | Yes | UNVERIFIED | UNVERIFIED | EMP-01–05 |
| [WalkInQrCard.tsx:11](../../../apps/web/src/components/workspaces/employer/WalkInQrCard.tsx#L11) | WalkInQrCard | Yes | UNVERIFIED | UNVERIFIED | EMP-03 |
| [BulkUploadModal.tsx:22](../../../apps/web/src/components/workspaces/institution/BulkUploadModal.tsx#L22) | BulkUploadModal | Yes | UNVERIFIED | UNVERIFIED | BULK-01–06 |
| [BulkUploadStep1.tsx:16](../../../apps/web/src/components/workspaces/institution/BulkUploadStep1.tsx#L16) | BulkUploadStep1 | Yes | UNVERIFIED | UNVERIFIED | BULK-01–06 |
| [CampusQrCard.tsx:12](../../../apps/web/src/components/workspaces/institution/CampusQrCard.tsx#L12) | CampusQrCard | Yes | UNVERIFIED | UNVERIFIED | EMP-03 |
| [InstitutionCmsEditor.tsx:41](../../../apps/web/src/components/workspaces/institution/InstitutionCmsEditor.tsx#L41) | InstitutionCmsEditor | Yes | UNVERIFIED | UNVERIFIED | INT-02 |
| [InstitutionGovernanceFields.tsx:8](../../../apps/web/src/components/workspaces/institution/InstitutionGovernanceFields.tsx#L8) | InstitutionGovernanceFields | Yes | UNVERIFIED | UNVERIFIED | INT-01 |
| [InstitutionHeader.tsx:26](../../../apps/web/src/components/workspaces/institution/InstitutionHeader.tsx#L26) | InstitutionHeader | Yes | UNVERIFIED | UNVERIFIED | INT-01 |
| [InstitutionOverviewTab.tsx:16](../../../apps/web/src/components/workspaces/institution/InstitutionOverviewTab.tsx#L16) | InstitutionOverviewTab | Yes | UNVERIFIED | UNVERIFIED | INT-01 |
| [InstitutionProfileCard.tsx:23](../../../apps/web/src/components/workspaces/institution/InstitutionProfileCard.tsx#L23) | InstitutionProfileCard | Yes | UNVERIFIED | UNVERIFIED | INT-01 |
| [InstitutionProfileForm.tsx:64](../../../apps/web/src/components/workspaces/institution/InstitutionProfileForm.tsx#L64) | InstitutionProfileForm | Yes | UNVERIFIED | UNVERIFIED | INT-01 |
| [InviteWaveScheduler.tsx:6](../../../apps/web/src/components/workspaces/institution/InviteWaveScheduler.tsx#L6) | InviteWaveScheduler | Yes | UNVERIFIED | UNVERIFIED | INT-01 |
| [PlacementDashboard.tsx:46](../../../apps/web/src/components/workspaces/institution/PlacementDashboard.tsx#L46) | PlacementDashboard | Yes | UNVERIFIED | UNVERIFIED | INT-04 |
| [PublicInstitutionTabs.tsx:26](../../../apps/web/src/components/workspaces/institution/PublicInstitutionTabs.tsx#L26) | PublicInstitutionTabs | Yes | UNVERIFIED | UNVERIFIED | INT-01 |
| [QuickAddStudentForm.tsx:26](../../../apps/web/src/components/workspaces/institution/QuickAddStudentForm.tsx#L26) | QuickAddStudentForm | Yes | UNVERIFIED | UNVERIFIED | INT-01 |
| [SponsorshipCard.tsx:47](../../../apps/web/src/components/workspaces/institution/SponsorshipCard.tsx#L47) | SponsorshipCard | Yes | UNVERIFIED | UNVERIFIED | INT-05, WAL-05 |
| [StudentDirectoryTable.tsx:24](../../../apps/web/src/components/workspaces/institution/StudentDirectoryTable.tsx#L24) | StudentDirectoryTable | Yes | UNVERIFIED | UNVERIFIED | INT-01 |
| [SeekerApplicationsList.tsx:14](../../../apps/web/src/components/workspaces/seeker/SeekerApplicationsList.tsx#L14) | SeekerApplicationsList | Yes | UNVERIFIED | UNVERIFIED | JS-01, JS-02 |
| [SeekerDemographicsFields.tsx:14](../../../apps/web/src/components/workspaces/seeker/SeekerDemographicsFields.tsx#L14) | SeekerDemographicsFields | Yes | UNVERIFIED | UNVERIFIED | JS-01, JS-02 |
| [SeekerDigitalCvPreview.tsx:16](../../../apps/web/src/components/workspaces/seeker/SeekerDigitalCvPreview.tsx#L16) | SeekerDigitalCvPreview | Yes | UNVERIFIED | UNVERIFIED | JS-03, JS-04 |
| [SeekerHeader.tsx:22](../../../apps/web/src/components/workspaces/seeker/SeekerHeader.tsx#L22) | SeekerHeader | Yes | UNVERIFIED | UNVERIFIED | JS-01, JS-02 |
| [SeekerKycAndEduFields.tsx:12](../../../apps/web/src/components/workspaces/seeker/SeekerKycAndEduFields.tsx#L12) | SeekerKycAndEduFields | Yes | UNVERIFIED | UNVERIFIED | JS-01, JS-02 |
| [SeekerOverviewTab.tsx:32](../../../apps/web/src/components/workspaces/seeker/SeekerOverviewTab.tsx#L32) | SeekerOverviewTab | Yes | UNVERIFIED | UNVERIFIED | JS-01, JS-02 |
| [SeekerProfileCard.tsx:14](../../../apps/web/src/components/workspaces/seeker/SeekerProfileCard.tsx#L14) | SeekerProfileCard | Yes | UNVERIFIED | UNVERIFIED | JS-01, JS-02 |
| [SeekerProfileForm.tsx:30](../../../apps/web/src/components/workspaces/seeker/SeekerProfileForm.tsx#L30) | SeekerProfileForm | Yes | UNVERIFIED | UNVERIFIED | JS-01, JS-02 |
| [SeekerSkillsAndPrefsFields.tsx:12](../../../apps/web/src/components/workspaces/seeker/SeekerSkillsAndPrefsFields.tsx#L12) | SeekerSkillsAndPrefsFields | Yes | UNVERIFIED | UNVERIFIED | JS-01, JS-02 |
| [AppContext.tsx:47](../../../apps/web/src/context/AppContext.tsx#L47) | AppProvider | Yes | UNVERIFIED | UNVERIFIED | — |
| [EmptyState.tsx:11](../../../packages/ui/src/EmptyState.tsx#L11) | EmptyState | Yes | UNVERIFIED | UNVERIFIED | — |
| [JobsClickLogo.tsx:19](../../../packages/ui/src/JobsClickLogo.tsx#L19) | JobsClickLogo | Yes | UNVERIFIED | UNVERIFIED | JOB-01–04 |
| [SectionCard.tsx:20](../../../packages/ui/src/SectionCard.tsx#L20) | SectionCard | Yes | UNVERIFIED | UNVERIFIED | — |
| [badge.tsx:134](../../../packages/ui/src/badge.tsx#L134) | CategoryBadge | Yes | UNVERIFIED | UNVERIFIED | — |
| [badge.tsx:217](../../../packages/ui/src/badge.tsx#L217) | StatusBadge | Yes | UNVERIFIED | UNVERIFIED | — |
| [badge.tsx:278](../../../packages/ui/src/badge.tsx#L278) | JobStatusBadge | Yes | UNVERIFIED | UNVERIFIED | JOB-01–04 |
| [button.tsx:30](../../../packages/ui/src/button.tsx#L30) | Button | Yes | UNVERIFIED | UNVERIFIED | — |

### Web hooks

12 indexed entries.

| Source | Entry | Exists | Wired end-to-end | Tested | Requirement ID |
| --- | --- | --- | --- | --- | --- |
| [useRazorpayCheckout.ts:107](../../../apps/web/src/components/wallet/useRazorpayCheckout.ts#L107) | useRazorpayCheckout | Yes | UNVERIFIED | UNVERIFIED | WAL-01–06 |
| [useWalletBalance.ts:33](../../../apps/web/src/components/wallet/useWalletBalance.ts#L33) | useWalletBalance | Yes | UNVERIFIED | UNVERIFIED | WAL-01–06 |
| [useCompanyProfileState.ts:6](../../../apps/web/src/components/workspaces/employer/useCompanyProfileState.ts#L6) | useCompanyProfileState | Yes | UNVERIFIED | UNVERIFIED | EMP-01–05 |
| [useEmployerWorkspace.ts:24](../../../apps/web/src/components/workspaces/employer/useEmployerWorkspace.ts#L24) | useEmployerWorkspace | Yes | UNVERIFIED | UNVERIFIED | EMP-01–05 |
| [useJobPostFormState.ts:7](../../../apps/web/src/components/workspaces/employer/useJobPostFormState.ts#L7) | useJobPostFormState | Yes | UNVERIFIED | UNVERIFIED | EMP-01–05 |
| [useBulkUploadState.ts:9](../../../apps/web/src/components/workspaces/institution/useBulkUploadState.ts#L9) | useBulkUploadState | Yes | UNVERIFIED | UNVERIFIED | BULK-01–06 |
| [useInstitutionProfileState.ts:6](../../../apps/web/src/components/workspaces/institution/useInstitutionProfileState.ts#L6) | useInstitutionProfileState | Yes | UNVERIFIED | UNVERIFIED | INT-01 |
| [useInstitutionWorkspace.ts:57](../../../apps/web/src/components/workspaces/institution/useInstitutionWorkspace.ts#L57) | useInstitutionWorkspace | Yes | UNVERIFIED | UNVERIFIED | INT-01 |
| [useSeekerProfileFormState.ts:36](../../../apps/web/src/components/workspaces/seeker/useSeekerProfileFormState.ts#L36) | useSeekerProfileFormState | Yes | UNVERIFIED | UNVERIFIED | JS-01, JS-02 |
| [useSeekerWorkspace.ts:46](../../../apps/web/src/components/workspaces/seeker/useSeekerWorkspace.ts#L46) | useSeekerWorkspace | Yes | UNVERIFIED | UNVERIFIED | JS-01, JS-02 |
| [AppContext.tsx:226](../../../apps/web/src/context/AppContext.tsx#L226) | useAppContext | Yes | UNVERIFIED | UNVERIFIED | — |
| [AppContext.tsx:234](../../../apps/web/src/context/AppContext.tsx#L234) | useApp | Yes | UNVERIFIED | UNVERIFIED | — |

### Web controls and handlers

533 indexed entries.

| Source | Entry | Exists | Wired end-to-end | Tested | Requirement ID |
| --- | --- | --- | --- | --- | --- |
| [page.tsx:126](../../../apps/web/src/app/auth/callback/page.tsx#L126) | &lt;button | Yes | UNVERIFIED | UNVERIFIED | AUTH-01–06 |
| [page.tsx:128](../../../apps/web/src/app/auth/callback/page.tsx#L128) | onClick={() => router.replace('/')} | Yes | UNVERIFIED | UNVERIFIED | AUTH-01–06 |
| [page.tsx:86](../../../apps/web/src/app/auth/verify-email/page.tsx#L86) | &lt;button | Yes | UNVERIFIED | UNVERIFIED | AUTH-01–06 |
| [page.tsx:90](../../../apps/web/src/app/auth/verify-email/page.tsx#L90) | onClick={verify} | Yes | UNVERIFIED | UNVERIFIED | AUTH-01–06 |
| [page.tsx:99](../../../apps/web/src/app/auth/verify-email/page.tsx#L99) | &lt;Link | Yes | UNVERIFIED | UNVERIFIED | AUTH-01–06 |
| [page.tsx:100](../../../apps/web/src/app/auth/verify-email/page.tsx#L100) | href="/" | Yes | UNVERIFIED | UNVERIFIED | AUTH-01–06 |
| [page.tsx:139](../../../apps/web/src/app/company/[id]/page.tsx#L139) | &lt;Link | Yes | UNVERIFIED | UNVERIFIED | EMP-01–05 |
| [page.tsx:140](../../../apps/web/src/app/company/[id]/page.tsx#L140) | href="/company" | Yes | UNVERIFIED | UNVERIFIED | EMP-01–05 |
| [page.tsx:162](../../../apps/web/src/app/company/[id]/page.tsx#L162) | &lt;a | Yes | UNVERIFIED | UNVERIFIED | EMP-01–05 |
| [page.tsx:163](../../../apps/web/src/app/company/[id]/page.tsx#L163) | href="#qr-section" | Yes | UNVERIFIED | UNVERIFIED | EMP-03 |
| [page.tsx:245](../../../apps/web/src/app/company/[id]/page.tsx#L245) | &lt;Link | Yes | UNVERIFIED | UNVERIFIED | EMP-01–05 |
| [page.tsx:246](../../../apps/web/src/app/company/[id]/page.tsx#L246) | href="/jobs" | Yes | UNVERIFIED | UNVERIFIED | EMP-01–05 |
| [page.tsx:264](../../../apps/web/src/app/company/[id]/page.tsx#L264) | &lt;Link | Yes | UNVERIFIED | UNVERIFIED | EMP-01–05 |
| [page.tsx:265](../../../apps/web/src/app/company/[id]/page.tsx#L265) | href={&#96;/jobs/${job.id}&#96;} | Yes | UNVERIFIED | UNVERIFIED | EMP-01–05 |
| [page.tsx:293](../../../apps/web/src/app/company/[id]/page.tsx#L293) | &lt;Link href={&#96;/jobs/${job.id}&#96;}> | Yes | UNVERIFIED | UNVERIFIED | EMP-01–05 |
| [page.tsx:294](../../../apps/web/src/app/company/[id]/page.tsx#L294) | &lt;Button variant="primary" size="sm" className="min-h-11 rounded-xl px-4 font-semibold"> | Yes | UNVERIFIED | UNVERIFIED | EMP-01–05 |
| [page.tsx:311](../../../apps/web/src/app/company/[id]/page.tsx#L311) | &lt;Link | Yes | UNVERIFIED | UNVERIFIED | EMP-01–05 |
| [page.tsx:312](../../../apps/web/src/app/company/[id]/page.tsx#L312) | href="/jobs" | Yes | UNVERIFIED | UNVERIFIED | EMP-01–05 |
| [page.tsx:43](../../../apps/web/src/app/company/bulk-onboard/page.tsx#L43) | &lt;Link href="/" className="hover:text-brand-orange"> | Yes | UNVERIFIED | UNVERIFIED | BULK-01–06 |
| [page.tsx:47](../../../apps/web/src/app/company/bulk-onboard/page.tsx#L47) | &lt;Link href="/company" className="hover:text-brand-orange"> | Yes | UNVERIFIED | UNVERIFIED | BULK-01–06 |
| [page.tsx:72](../../../apps/web/src/app/company/bulk-onboard/page.tsx#L72) | &lt;Button | Yes | UNVERIFIED | UNVERIFIED | BULK-01–06 |
| [page.tsx:76](../../../apps/web/src/app/company/bulk-onboard/page.tsx#L76) | onClick={() => openAuthModal('msme_dept')} | Yes | UNVERIFIED | UNVERIFIED | BULK-01–06 |
| [page.tsx:80](../../../apps/web/src/app/company/bulk-onboard/page.tsx#L80) | &lt;Link | Yes | UNVERIFIED | UNVERIFIED | BULK-01–06 |
| [page.tsx:81](../../../apps/web/src/app/company/bulk-onboard/page.tsx#L81) | href="/" | Yes | UNVERIFIED | UNVERIFIED | BULK-01–06 |
| [page.tsx:104](../../../apps/web/src/app/company/bulk-onboard/page.tsx#L104) | &lt;Link | Yes | UNVERIFIED | UNVERIFIED | BULK-01–06 |
| [page.tsx:105](../../../apps/web/src/app/company/bulk-onboard/page.tsx#L105) | href="/workspace" | Yes | UNVERIFIED | UNVERIFIED | BULK-01–06 |
| [page.tsx:110](../../../apps/web/src/app/company/bulk-onboard/page.tsx#L110) | &lt;Link | Yes | UNVERIFIED | UNVERIFIED | BULK-01–06 |
| [page.tsx:111](../../../apps/web/src/app/company/bulk-onboard/page.tsx#L111) | href="/" | Yes | UNVERIFIED | UNVERIFIED | BULK-01–06 |
| [page.tsx:119](../../../apps/web/src/app/company/page.tsx#L119) | &lt;form | Yes | UNVERIFIED | UNVERIFIED | EMP-01–05 |
| [page.tsx:149](../../../apps/web/src/app/company/page.tsx#L149) | &lt;Button type="submit" variant="primary" size="md" className="min-h-12 flex-1 rounded-xl px-6 font-semibold sm:flex-initial"> | Yes | UNVERIFIED | UNVERIFIED | EMP-01–05 |
| [page.tsx:154](../../../apps/web/src/app/company/page.tsx#L154) | &lt;Link | Yes | UNVERIFIED | UNVERIFIED | EMP-01–05 |
| [page.tsx:155](../../../apps/web/src/app/company/page.tsx#L155) | href="/company" | Yes | UNVERIFIED | UNVERIFIED | EMP-01–05 |
| [page.tsx:188](../../../apps/web/src/app/company/page.tsx#L188) | &lt;Link | Yes | UNVERIFIED | UNVERIFIED | EMP-01–05 |
| [page.tsx:189](../../../apps/web/src/app/company/page.tsx#L189) | href={&#96;/company/${comp.id}&#96;} | Yes | UNVERIFIED | UNVERIFIED | EMP-01–05 |
| [page.tsx:235](../../../apps/web/src/app/company/page.tsx#L235) | &lt;Link | Yes | UNVERIFIED | UNVERIFIED | EMP-01–05 |
| [page.tsx:236](../../../apps/web/src/app/company/page.tsx#L236) | href={&#96;/company/${comp.id}&#96;} | Yes | UNVERIFIED | UNVERIFIED | EMP-01–05 |
| [page.tsx:257](../../../apps/web/src/app/company/page.tsx#L257) | &lt;Link | Yes | UNVERIFIED | UNVERIFIED | EMP-01–05 |
| [page.tsx:258](../../../apps/web/src/app/company/page.tsx#L258) | href="/company" | Yes | UNVERIFIED | UNVERIFIED | EMP-01–05 |
| [error.tsx:25](../../../apps/web/src/app/error.tsx#L25) | &lt;button | Yes | UNVERIFIED | UNVERIFIED | — |
| [error.tsx:26](../../../apps/web/src/app/error.tsx#L26) | onClick={() => reset()} | Yes | UNVERIFIED | UNVERIFIED | — |
| [global-error.tsx:25](../../../apps/web/src/app/global-error.tsx#L25) | &lt;button | Yes | UNVERIFIED | UNVERIFIED | — |
| [global-error.tsx:26](../../../apps/web/src/app/global-error.tsx#L26) | onClick={() => reset()} | Yes | UNVERIFIED | UNVERIFIED | — |
| [page.tsx:354](../../../apps/web/src/app/how-it-works/page.tsx#L354) | &lt;a | Yes | UNVERIFIED | UNVERIFIED | — |
| [page.tsx:355](../../../apps/web/src/app/how-it-works/page.tsx#L355) | href="#candidates" | Yes | UNVERIFIED | UNVERIFIED | — |
| [page.tsx:364](../../../apps/web/src/app/how-it-works/page.tsx#L364) | &lt;a | Yes | UNVERIFIED | UNVERIFIED | — |
| [page.tsx:365](../../../apps/web/src/app/how-it-works/page.tsx#L365) | href="#employers" | Yes | UNVERIFIED | UNVERIFIED | EMP-01–05 |
| [page.tsx:374](../../../apps/web/src/app/how-it-works/page.tsx#L374) | &lt;a | Yes | UNVERIFIED | UNVERIFIED | — |
| [page.tsx:375](../../../apps/web/src/app/how-it-works/page.tsx#L375) | href="#institutions" | Yes | UNVERIFIED | UNVERIFIED | INT-01 |
| [page.tsx:425](../../../apps/web/src/app/how-it-works/page.tsx#L425) | &lt;Link | Yes | UNVERIFIED | UNVERIFIED | — |
| [page.tsx:426](../../../apps/web/src/app/how-it-works/page.tsx#L426) | href="/jobs" | Yes | UNVERIFIED | UNVERIFIED | JOB-01–04 |
| [page.tsx:473](../../../apps/web/src/app/how-it-works/page.tsx#L473) | &lt;Link | Yes | UNVERIFIED | UNVERIFIED | — |
| [page.tsx:474](../../../apps/web/src/app/how-it-works/page.tsx#L474) | href="/workspace" | Yes | UNVERIFIED | UNVERIFIED | — |
| [page.tsx:521](../../../apps/web/src/app/how-it-works/page.tsx#L521) | &lt;Link | Yes | UNVERIFIED | UNVERIFIED | — |
| [page.tsx:522](../../../apps/web/src/app/how-it-works/page.tsx#L522) | href="/institutions" | Yes | UNVERIFIED | UNVERIFIED | INT-01 |
| [page.tsx:575](../../../apps/web/src/app/how-it-works/page.tsx#L575) | &lt;Link | Yes | UNVERIFIED | UNVERIFIED | — |
| [page.tsx:576](../../../apps/web/src/app/how-it-works/page.tsx#L576) | href="/jobs" | Yes | UNVERIFIED | UNVERIFIED | JOB-01–04 |
| [page.tsx:584](../../../apps/web/src/app/how-it-works/page.tsx#L584) | &lt;Link | Yes | UNVERIFIED | UNVERIFIED | — |
| [page.tsx:585](../../../apps/web/src/app/how-it-works/page.tsx#L585) | href="/workspace" | Yes | UNVERIFIED | UNVERIFIED | — |
| [page.tsx:593](../../../apps/web/src/app/how-it-works/page.tsx#L593) | &lt;Link | Yes | UNVERIFIED | UNVERIFIED | — |
| [page.tsx:594](../../../apps/web/src/app/how-it-works/page.tsx#L594) | href="/institutions" | Yes | UNVERIFIED | UNVERIFIED | INT-01 |
| [page.tsx:136](../../../apps/web/src/app/institution/[id]/page.tsx#L136) | &lt;Link | Yes | UNVERIFIED | UNVERIFIED | INT-01 |
| [page.tsx:137](../../../apps/web/src/app/institution/[id]/page.tsx#L137) | href="/" | Yes | UNVERIFIED | UNVERIFIED | INT-01 |
| [page.tsx:173](../../../apps/web/src/app/institution/[id]/page.tsx#L173) | &lt;a | Yes | UNVERIFIED | UNVERIFIED | INT-01 |
| [page.tsx:174](../../../apps/web/src/app/institution/[id]/page.tsx#L174) | href="#qr-section" | Yes | UNVERIFIED | UNVERIFIED | EMP-03 |
| [page.tsx:231](../../../apps/web/src/app/institution/[id]/page.tsx#L231) | &lt;a | Yes | UNVERIFIED | UNVERIFIED | INT-01 |
| [page.tsx:232](../../../apps/web/src/app/institution/[id]/page.tsx#L232) | href={safeHttpUrl(institution.website)!} | Yes | UNVERIFIED | UNVERIFIED | INT-01 |
| [page.tsx:181](../../../apps/web/src/app/institutions/page.tsx#L181) | &lt;Link | Yes | UNVERIFIED | UNVERIFIED | INT-01 |
| [page.tsx:182](../../../apps/web/src/app/institutions/page.tsx#L182) | href="#institutional-onboarding" | Yes | UNVERIFIED | UNVERIFIED | INT-01 |
| [page.tsx:190](../../../apps/web/src/app/institutions/page.tsx#L190) | &lt;Link | Yes | UNVERIFIED | UNVERIFIED | INT-01 |
| [page.tsx:191](../../../apps/web/src/app/institutions/page.tsx#L191) | href="/workspace" | Yes | UNVERIFIED | UNVERIFIED | INT-01 |
| [page.tsx:226](../../../apps/web/src/app/institutions/page.tsx#L226) | &lt;form | Yes | UNVERIFIED | UNVERIFIED | INT-01 |
| [page.tsx:279](../../../apps/web/src/app/institutions/page.tsx#L279) | &lt;button | Yes | UNVERIFIED | UNVERIFIED | INT-01 |
| [page.tsx:296](../../../apps/web/src/app/institutions/page.tsx#L296) | &lt;Link | Yes | UNVERIFIED | UNVERIFIED | INT-01 |
| [page.tsx:298](../../../apps/web/src/app/institutions/page.tsx#L298) | href={&#96;/institutions?type=${t.key}${query ? &#96;&query=${encodeURIComponent(query)}&#96; : ''}&#96;} | Yes | UNVERIFIED | UNVERIFIED | INT-01 |
| [page.tsx:310](../../../apps/web/src/app/institutions/page.tsx#L310) | &lt;Link | Yes | UNVERIFIED | UNVERIFIED | INT-01 |
| [page.tsx:311](../../../apps/web/src/app/institutions/page.tsx#L311) | href="/institutions" | Yes | UNVERIFIED | UNVERIFIED | INT-01 |
| [page.tsx:350](../../../apps/web/src/app/institutions/page.tsx#L350) | &lt;Link | Yes | UNVERIFIED | UNVERIFIED | INT-01 |
| [page.tsx:351](../../../apps/web/src/app/institutions/page.tsx#L351) | href="/institutions" | Yes | UNVERIFIED | UNVERIFIED | INT-01 |
| [page.tsx:390](../../../apps/web/src/app/institutions/page.tsx#L390) | &lt;Link href={&#96;/institution/${inst.id}&#96;} className={focusRing}> | Yes | UNVERIFIED | UNVERIFIED | INT-01 |
| [page.tsx:450](../../../apps/web/src/app/institutions/page.tsx#L450) | &lt;Link | Yes | UNVERIFIED | UNVERIFIED | INT-01 |
| [page.tsx:451](../../../apps/web/src/app/institutions/page.tsx#L451) | href={&#96;/institution/${inst.id}&#96;} | Yes | UNVERIFIED | UNVERIFIED | INT-01 |
| [page.tsx:539](../../../apps/web/src/app/institutions/page.tsx#L539) | &lt;Link | Yes | UNVERIFIED | UNVERIFIED | INT-01 |
| [page.tsx:540](../../../apps/web/src/app/institutions/page.tsx#L540) | href="/workspace" | Yes | UNVERIFIED | UNVERIFIED | INT-01 |
| [page.tsx:548](../../../apps/web/src/app/institutions/page.tsx#L548) | &lt;Link | Yes | UNVERIFIED | UNVERIFIED | INT-01 |
| [page.tsx:549](../../../apps/web/src/app/institutions/page.tsx#L549) | href="/how-it-works#institutions" | Yes | UNVERIFIED | UNVERIFIED | INT-01 |
| [page.tsx:54](../../../apps/web/src/app/jobs/[id]/page.tsx#L54) | &lt;a | Yes | UNVERIFIED | UNVERIFIED | JOB-01–04 |
| [page.tsx:56](../../../apps/web/src/app/jobs/[id]/page.tsx#L56) | href={&#96;${prefix}/jobs/${encodeURIComponent(slug)}&#96;} | Yes | UNVERIFIED | UNVERIFIED | JOB-01–04 |
| [page.tsx:118](../../../apps/web/src/app/jobs/[id]/page.tsx#L118) | &lt;Link href={prefix + '/jobs'} className={linkStyle}> | Yes | UNVERIFIED | UNVERIFIED | JOB-01–04 |
| [page.tsx:139](../../../apps/web/src/app/jobs/[id]/page.tsx#L139) | &lt;Link | Yes | UNVERIFIED | UNVERIFIED | JOB-01–04 |
| [page.tsx:140](../../../apps/web/src/app/jobs/[id]/page.tsx#L140) | href={companyPath} | Yes | UNVERIFIED | UNVERIFIED | EMP-01–05 |
| [page.tsx:248](../../../apps/web/src/app/jobs/[id]/page.tsx#L248) | {companyPath && &lt;Link href={companyPath} className={linkStyle}>{t('companyLink')}&lt;/Link>} | Yes | UNVERIFIED | UNVERIFIED | EMP-01–05 |
| [page.tsx:263](../../../apps/web/src/app/jobs/[id]/page.tsx#L263) | &lt;a href={whatsappHref} className={linkStyle}> | Yes | UNVERIFIED | UNVERIFIED | JOB-01–04 |
| [page.tsx:306](../../../apps/web/src/app/jobs/[id]/page.tsx#L306) | &lt;a | Yes | UNVERIFIED | UNVERIFIED | JOB-01–04 |
| [page.tsx:307](../../../apps/web/src/app/jobs/[id]/page.tsx#L307) | href={whatsappHref} | Yes | UNVERIFIED | UNVERIFIED | JOB-01–04 |
| [page.tsx:210](../../../apps/web/src/app/jobs/page.tsx#L210) | &lt;a href="#job-results" className={'sr-only focus:not-sr-only focus:inline-flex focus:min-h-12 focus:items-center focus:bg-white focus:px-4 ' + focusClass}> | Yes | UNVERIFIED | UNVERIFIED | JOB-01–04 |
| [page.tsx:232](../../../apps/web/src/app/jobs/page.tsx#L232) | &lt;form | Yes | UNVERIFIED | UNVERIFIED | JOB-01–04 |
| [page.tsx:280](../../../apps/web/src/app/jobs/page.tsx#L280) | &lt;Button type="submit" className="min-h-12 w-full rounded-xl px-6 sm:w-auto"> | Yes | UNVERIFIED | UNVERIFIED | JOB-01–04 |
| [page.tsx:330](../../../apps/web/src/app/jobs/page.tsx#L330) | &lt;Link | Yes | UNVERIFIED | UNVERIFIED | JOB-01–04 |
| [page.tsx:331](../../../apps/web/src/app/jobs/page.tsx#L331) | href={href({ ...filters, [key]: '' })} | Yes | UNVERIFIED | UNVERIFIED | JOB-01–04 |
| [page.tsx:340](../../../apps/web/src/app/jobs/page.tsx#L340) | &lt;Link | Yes | UNVERIFIED | UNVERIFIED | JOB-01–04 |
| [page.tsx:341](../../../apps/web/src/app/jobs/page.tsx#L341) | href={jobsPath} | Yes | UNVERIFIED | UNVERIFIED | JOB-01–04 |
| [page.tsx:357](../../../apps/web/src/app/jobs/page.tsx#L357) | &lt;form action={jobsPath} method="GET" className="mt-5 flex justify-center"> | Yes | UNVERIFIED | UNVERIFIED | JOB-01–04 |
| [page.tsx:362](../../../apps/web/src/app/jobs/page.tsx#L362) | &lt;Button type="submit" variant="outline" className="min-h-12 rounded-xl"> | Yes | UNVERIFIED | UNVERIFIED | JOB-01–04 |
| [page.tsx:402](../../../apps/web/src/app/jobs/page.tsx#L402) | &lt;Link | Yes | UNVERIFIED | UNVERIFIED | JOB-01–04 |
| [page.tsx:403](../../../apps/web/src/app/jobs/page.tsx#L403) | href={detailPath} | Yes | UNVERIFIED | UNVERIFIED | JOB-01–04 |
| [page.tsx:451](../../../apps/web/src/app/jobs/page.tsx#L451) | &lt;Link | Yes | UNVERIFIED | UNVERIFIED | JOB-01–04 |
| [page.tsx:452](../../../apps/web/src/app/jobs/page.tsx#L452) | href={detailPath + '#apply'} | Yes | UNVERIFIED | UNVERIFIED | JOB-03 |
| [page.tsx:473](../../../apps/web/src/app/jobs/page.tsx#L473) | &lt;Link | Yes | UNVERIFIED | UNVERIFIED | JOB-01–04 |
| [page.tsx:474](../../../apps/web/src/app/jobs/page.tsx#L474) | href={jobsPath} | Yes | UNVERIFIED | UNVERIFIED | JOB-01–04 |
| [page.tsx:489](../../../apps/web/src/app/jobs/page.tsx#L489) | &lt;Link | Yes | UNVERIFIED | UNVERIFIED | JOB-01–04 |
| [page.tsx:491](../../../apps/web/src/app/jobs/page.tsx#L491) | href={href({ ...filters, page: pageNumber > 2 ? pageNumber - 1 : '' })} | Yes | UNVERIFIED | UNVERIFIED | JOB-01–04 |
| [page.tsx:501](../../../apps/web/src/app/jobs/page.tsx#L501) | &lt;Link | Yes | UNVERIFIED | UNVERIFIED | JOB-01–04 |
| [page.tsx:503](../../../apps/web/src/app/jobs/page.tsx#L503) | href={href({ ...filters, page: pageNumber + 1 })} | Yes | UNVERIFIED | UNVERIFIED | JOB-01–04 |
| [layout.tsx:56](../../../apps/web/src/app/layout.tsx#L56) | &lt;link rel="alternate" hrefLang="en" href={enUrl} /> | Yes | UNVERIFIED | UNVERIFIED | — |
| [layout.tsx:57](../../../apps/web/src/app/layout.tsx#L57) | &lt;link rel="alternate" hrefLang="hi" href={hiUrl} /> | Yes | UNVERIFIED | UNVERIFIED | — |
| [layout.tsx:58](../../../apps/web/src/app/layout.tsx#L58) | &lt;link rel="alternate" hrefLang="x-default" href={enUrl} /> | Yes | UNVERIFIED | UNVERIFIED | — |
| [page.tsx:129](../../../apps/web/src/app/page.tsx#L129) | &lt;a | Yes | UNVERIFIED | UNVERIFIED | — |
| [page.tsx:130](../../../apps/web/src/app/page.tsx#L130) | href="#home-main" | Yes | UNVERIFIED | UNVERIFIED | — |
| [page.tsx:157](../../../apps/web/src/app/page.tsx#L157) | &lt;form | Yes | UNVERIFIED | UNVERIFIED | — |
| [page.tsx:216](../../../apps/web/src/app/page.tsx#L216) | &lt;Button type="submit" variant="primary" size="lg" className="w-full sm:w-auto"> | Yes | UNVERIFIED | UNVERIFIED | — |
| [page.tsx:229](../../../apps/web/src/app/page.tsx#L229) | &lt;Link | Yes | UNVERIFIED | UNVERIFIED | — |
| [page.tsx:231](../../../apps/web/src/app/page.tsx#L231) | href={jobsPath + '?category=' + category} | Yes | UNVERIFIED | UNVERIFIED | JOB-01–04 |
| [page.tsx:269](../../../apps/web/src/app/page.tsx#L269) | &lt;Link href={jobsPath} className={roleCardClass}> | Yes | UNVERIFIED | UNVERIFIED | JOB-01–04 |
| [page.tsx:289](../../../apps/web/src/app/page.tsx#L289) | &lt;Link href={localePrefix + '/institutions'} className={roleCardClass}> | Yes | UNVERIFIED | UNVERIFIED | INT-01 |
| [page.tsx:323](../../../apps/web/src/app/page.tsx#L323) | &lt;Link | Yes | UNVERIFIED | UNVERIFIED | — |
| [page.tsx:324](../../../apps/web/src/app/page.tsx#L324) | href={jobsPath} | Yes | UNVERIFIED | UNVERIFIED | JOB-01–04 |
| [page.tsx:340](../../../apps/web/src/app/page.tsx#L340) | &lt;Link | Yes | UNVERIFIED | UNVERIFIED | — |
| [page.tsx:341](../../../apps/web/src/app/page.tsx#L341) | href={jobsPath + '?category=' + categoryKey} | Yes | UNVERIFIED | UNVERIFIED | JOB-01–04 |
| [page.tsx:421](../../../apps/web/src/app/page.tsx#L421) | &lt;Link | Yes | UNVERIFIED | UNVERIFIED | — |
| [page.tsx:422](../../../apps/web/src/app/page.tsx#L422) | href={jobsPath} | Yes | UNVERIFIED | UNVERIFIED | JOB-01–04 |
| [page.tsx:437](../../../apps/web/src/app/page.tsx#L437) | &lt;Link | Yes | UNVERIFIED | UNVERIFIED | — |
| [page.tsx:438](../../../apps/web/src/app/page.tsx#L438) | href={jobsPath + '/' + encodeURIComponent(job.id)} | Yes | UNVERIFIED | UNVERIFIED | JOB-01–04 |
| [page.tsx:504](../../../apps/web/src/app/page.tsx#L504) | &lt;Link | Yes | UNVERIFIED | UNVERIFIED | — |
| [page.tsx:505](../../../apps/web/src/app/page.tsx#L505) | href={jobsPath} | Yes | UNVERIFIED | UNVERIFIED | JOB-01–04 |
| [page.tsx:514](../../../apps/web/src/app/page.tsx#L514) | &lt;Link | Yes | UNVERIFIED | UNVERIFIED | — |
| [page.tsx:515](../../../apps/web/src/app/page.tsx#L515) | href={localePrefix + '/company'} | Yes | UNVERIFIED | UNVERIFIED | EMP-01–05 |
| [page.tsx:546](../../../apps/web/src/app/page.tsx#L546) | &lt;Link | Yes | UNVERIFIED | UNVERIFIED | — |
| [page.tsx:547](../../../apps/web/src/app/page.tsx#L547) | href={localePrefix + '/company'} | Yes | UNVERIFIED | UNVERIFIED | EMP-01–05 |
| [page.tsx:575](../../../apps/web/src/app/page.tsx#L575) | &lt;Link | Yes | UNVERIFIED | UNVERIFIED | — |
| [page.tsx:576](../../../apps/web/src/app/page.tsx#L576) | href={localePrefix + '/how-it-works'} | Yes | UNVERIFIED | UNVERIFIED | AUTH-07 |
| [page.tsx:603](../../../apps/web/src/app/page.tsx#L603) | &lt;Link | Yes | UNVERIFIED | UNVERIFIED | — |
| [page.tsx:604](../../../apps/web/src/app/page.tsx#L604) | href={localePrefix + '/how-it-works'} | Yes | UNVERIFIED | UNVERIFIED | AUTH-07 |
| [page.tsx:613](../../../apps/web/src/app/page.tsx#L613) | &lt;Link | Yes | UNVERIFIED | UNVERIFIED | — |
| [page.tsx:614](../../../apps/web/src/app/page.tsx#L614) | href={localePrefix + '/workspace'} | Yes | UNVERIFIED | UNVERIFIED | AUTH-07 |
| [page.tsx:658](../../../apps/web/src/app/page.tsx#L658) | &lt;MobileJobsAction href={jobsPath} label={t('findWork')} /> | Yes | UNVERIFIED | UNVERIFIED | JOB-01–04 |
| [AuthModal.tsx:463](../../../apps/web/src/components/auth/AuthModal.tsx#L463) | &lt;button | Yes | UNVERIFIED | UNVERIFIED | AUTH-01–06 |
| [AuthModal.tsx:465](../../../apps/web/src/components/auth/AuthModal.tsx#L465) | onClick={closeAuthModal} | Yes | UNVERIFIED | UNVERIFIED | AUTH-01–06 |
| [AuthModal.tsx:481](../../../apps/web/src/components/auth/AuthModal.tsx#L481) | &lt;button | Yes | UNVERIFIED | UNVERIFIED | AUTH-01–06 |
| [AuthModal.tsx:485](../../../apps/web/src/components/auth/AuthModal.tsx#L485) | onClick={() => setSelectedRole('job_seeker')} | Yes | UNVERIFIED | UNVERIFIED | JS-01, JS-02 |
| [AuthModal.tsx:495](../../../apps/web/src/components/auth/AuthModal.tsx#L495) | &lt;button | Yes | UNVERIFIED | UNVERIFIED | AUTH-01–06 |
| [AuthModal.tsx:499](../../../apps/web/src/components/auth/AuthModal.tsx#L499) | onClick={() => setSelectedRole('employer')} | Yes | UNVERIFIED | UNVERIFIED | AUTH-01–06 |
| [AuthModal.tsx:512](../../../apps/web/src/components/auth/AuthModal.tsx#L512) | &lt;a | Yes | UNVERIFIED | UNVERIFIED | AUTH-01–06 |
| [AuthModal.tsx:513](../../../apps/web/src/components/auth/AuthModal.tsx#L513) | href="/institutions#institutional-onboarding" | Yes | UNVERIFIED | UNVERIFIED | AUTH-01–06 |
| [AuthModal.tsx:514](../../../apps/web/src/components/auth/AuthModal.tsx#L514) | onClick={closeAuthModal} | Yes | UNVERIFIED | UNVERIFIED | AUTH-01–06 |
| [AuthModal.tsx:524](../../../apps/web/src/components/auth/AuthModal.tsx#L524) | &lt;button | Yes | UNVERIFIED | UNVERIFIED | AUTH-01–06 |
| [AuthModal.tsx:526](../../../apps/web/src/components/auth/AuthModal.tsx#L526) | onClick={handleGoogleSignIn} | Yes | UNVERIFIED | UNVERIFIED | AUTH-01–06 |
| [AuthModal.tsx:562](../../../apps/web/src/components/auth/AuthModal.tsx#L562) | &lt;button | Yes | UNVERIFIED | UNVERIFIED | AUTH-01–06 |
| [AuthModal.tsx:564](../../../apps/web/src/components/auth/AuthModal.tsx#L564) | onClick={() => { | Yes | UNVERIFIED | UNVERIFIED | AUTH-01–06 |
| [AuthModal.tsx:578](../../../apps/web/src/components/auth/AuthModal.tsx#L578) | &lt;button | Yes | UNVERIFIED | UNVERIFIED | AUTH-01–06 |
| [AuthModal.tsx:580](../../../apps/web/src/components/auth/AuthModal.tsx#L580) | onClick={() => { | Yes | UNVERIFIED | UNVERIFIED | AUTH-01–06 |
| [AuthModal.tsx:613](../../../apps/web/src/components/auth/AuthModal.tsx#L613) | &lt;form | Yes | UNVERIFIED | UNVERIFIED | AUTH-01–06 |
| [AuthModal.tsx:614](../../../apps/web/src/components/auth/AuthModal.tsx#L614) | onSubmit={authChannel === 'phone' ? handleRequestOtp : handleRequestEmailOtp} | Yes | UNVERIFIED | UNVERIFIED | AUTH-01–06 |
| [AuthModal.tsx:684](../../../apps/web/src/components/auth/AuthModal.tsx#L684) | &lt;a | Yes | UNVERIFIED | UNVERIFIED | AUTH-01–06 |
| [AuthModal.tsx:685](../../../apps/web/src/components/auth/AuthModal.tsx#L685) | href="/privacy" | Yes | UNVERIFIED | UNVERIFIED | ADM-03 |
| [AuthModal.tsx:734](../../../apps/web/src/components/auth/AuthModal.tsx#L734) | &lt;button | Yes | UNVERIFIED | UNVERIFIED | AUTH-01–06 |
| [AuthModal.tsx:748](../../../apps/web/src/components/auth/AuthModal.tsx#L748) | &lt;form onSubmit={handleVerifyOtp} className="mt-6 space-y-5" noValidate> | Yes | UNVERIFIED | UNVERIFIED | AUTH-01–06 |
| [AuthModal.tsx:810](../../../apps/web/src/components/auth/AuthModal.tsx#L810) | &lt;button | Yes | UNVERIFIED | UNVERIFIED | AUTH-01–06 |
| [AuthModal.tsx:812](../../../apps/web/src/components/auth/AuthModal.tsx#L812) | onClick={() => { | Yes | UNVERIFIED | UNVERIFIED | AUTH-01–06 |
| [AuthModal.tsx:823](../../../apps/web/src/components/auth/AuthModal.tsx#L823) | &lt;button | Yes | UNVERIFIED | UNVERIFIED | AUTH-01–06 |
| [AuthModal.tsx:826](../../../apps/web/src/components/auth/AuthModal.tsx#L826) | onClick={() => (authChannel === 'phone' ? void handleRequestOtp() : void handleRequestEmailOtp())} | Yes | UNVERIFIED | UNVERIFIED | AUTH-01–06 |
| [AuthModal.tsx:835](../../../apps/web/src/components/auth/AuthModal.tsx#L835) | &lt;button | Yes | UNVERIFIED | UNVERIFIED | AUTH-01–06 |
| [LinkPhoneModal.tsx:244](../../../apps/web/src/components/auth/LinkPhoneModal.tsx#L244) | &lt;form onSubmit={handleSendOtp} className="mt-5 space-y-4" noValidate> | Yes | UNVERIFIED | UNVERIFIED | AUTH-01–06 |
| [LinkPhoneModal.tsx:276](../../../apps/web/src/components/auth/LinkPhoneModal.tsx#L276) | &lt;button | Yes | UNVERIFIED | UNVERIFIED | AUTH-01–06 |
| [LinkPhoneModal.tsx:286](../../../apps/web/src/components/auth/LinkPhoneModal.tsx#L286) | &lt;form onSubmit={handleVerifyOtp} className="mt-5 space-y-5" noValidate> | Yes | UNVERIFIED | UNVERIFIED | AUTH-01–06 |
| [LinkPhoneModal.tsx:320](../../../apps/web/src/components/auth/LinkPhoneModal.tsx#L320) | &lt;button | Yes | UNVERIFIED | UNVERIFIED | AUTH-01–06 |
| [LinkPhoneModal.tsx:322](../../../apps/web/src/components/auth/LinkPhoneModal.tsx#L322) | onClick={() => { | Yes | UNVERIFIED | UNVERIFIED | AUTH-01–06 |
| [LinkPhoneModal.tsx:333](../../../apps/web/src/components/auth/LinkPhoneModal.tsx#L333) | &lt;button | Yes | UNVERIFIED | UNVERIFIED | AUTH-01–06 |
| [LinkPhoneModal.tsx:336](../../../apps/web/src/components/auth/LinkPhoneModal.tsx#L336) | onClick={() => void handleSendOtp()} | Yes | UNVERIFIED | UNVERIFIED | AUTH-01–06 |
| [LinkPhoneModal.tsx:343](../../../apps/web/src/components/auth/LinkPhoneModal.tsx#L343) | &lt;button | Yes | UNVERIFIED | UNVERIFIED | AUTH-01–06 |
| [ProfileQrShareCard.tsx:162](../../../apps/web/src/components/common/ProfileQrShareCard.tsx#L162) | &lt;Button | Yes | UNVERIFIED | UNVERIFIED | EMP-03 |
| [ProfileQrShareCard.tsx:166](../../../apps/web/src/components/common/ProfileQrShareCard.tsx#L166) | onClick={handleCopyLink} | Yes | UNVERIFIED | UNVERIFIED | EMP-03 |
| [ProfileQrShareCard.tsx:176](../../../apps/web/src/components/common/ProfileQrShareCard.tsx#L176) | &lt;Button | Yes | UNVERIFIED | UNVERIFIED | EMP-03 |
| [ProfileQrShareCard.tsx:180](../../../apps/web/src/components/common/ProfileQrShareCard.tsx#L180) | onClick={handleDownloadQr} | Yes | UNVERIFIED | UNVERIFIED | EMP-03 |
| [ProfileQrShareCard.tsx:270](../../../apps/web/src/components/common/ProfileQrShareCard.tsx#L270) | &lt;Button | Yes | UNVERIFIED | UNVERIFIED | EMP-03 |
| [ProfileQrShareCard.tsx:274](../../../apps/web/src/components/common/ProfileQrShareCard.tsx#L274) | onClick={handleCopyLink} | Yes | UNVERIFIED | UNVERIFIED | EMP-03 |
| [ProfileQrShareCard.tsx:290](../../../apps/web/src/components/common/ProfileQrShareCard.tsx#L290) | &lt;Button | Yes | UNVERIFIED | UNVERIFIED | EMP-03 |
| [ProfileQrShareCard.tsx:294](../../../apps/web/src/components/common/ProfileQrShareCard.tsx#L294) | onClick={handleNativeShare} | Yes | UNVERIFIED | UNVERIFIED | EMP-03 |
| [ProfileQrShareCard.tsx:301](../../../apps/web/src/components/common/ProfileQrShareCard.tsx#L301) | &lt;Button | Yes | UNVERIFIED | UNVERIFIED | EMP-03 |
| [ProfileQrShareCard.tsx:305](../../../apps/web/src/components/common/ProfileQrShareCard.tsx#L305) | onClick={handleDownloadQr} | Yes | UNVERIFIED | UNVERIFIED | EMP-03 |
| [ProfileQrShareCard.tsx:312](../../../apps/web/src/components/common/ProfileQrShareCard.tsx#L312) | &lt;Button | Yes | UNVERIFIED | UNVERIFIED | EMP-03 |
| [ProfileQrShareCard.tsx:316](../../../apps/web/src/components/common/ProfileQrShareCard.tsx#L316) | onClick={handlePrint} | Yes | UNVERIFIED | UNVERIFIED | EMP-03 |
| [RoleSwitcherModal.tsx:115](../../../apps/web/src/components/common/RoleSwitcherModal.tsx#L115) | &lt;button | Yes | UNVERIFIED | UNVERIFIED | — |
| [RoleSwitcherModal.tsx:117](../../../apps/web/src/components/common/RoleSwitcherModal.tsx#L117) | onClick={closeRoleSwitcher} | Yes | UNVERIFIED | UNVERIFIED | — |
| [RoleSwitcherModal.tsx:134](../../../apps/web/src/components/common/RoleSwitcherModal.tsx#L134) | &lt;button | Yes | UNVERIFIED | UNVERIFIED | — |
| [RoleSwitcherModal.tsx:136](../../../apps/web/src/components/common/RoleSwitcherModal.tsx#L136) | onClick={() => logout()} | Yes | UNVERIFIED | UNVERIFIED | — |
| [RoleSwitcherModal.tsx:150](../../../apps/web/src/components/common/RoleSwitcherModal.tsx#L150) | &lt;button | Yes | UNVERIFIED | UNVERIFIED | — |
| [RoleSwitcherModal.tsx:153](../../../apps/web/src/components/common/RoleSwitcherModal.tsx#L153) | onClick={() => { | Yes | UNVERIFIED | UNVERIFIED | — |
| [home-marketing-actions.tsx:31](../../../apps/web/src/components/home-marketing-actions.tsx#L31) | return &lt;Link href={workspacePath} className={className}>{content}&lt;/Link>; | Yes | UNVERIFIED | UNVERIFIED | — |
| [home-marketing-actions.tsx:35](../../../apps/web/src/components/home-marketing-actions.tsx#L35) | &lt;button | Yes | UNVERIFIED | UNVERIFIED | — |
| [home-marketing-actions.tsx:38](../../../apps/web/src/components/home-marketing-actions.tsx#L38) | onClick={() => { | Yes | UNVERIFIED | UNVERIFIED | — |
| [home-marketing-actions.tsx:100](../../../apps/web/src/components/home-marketing-actions.tsx#L100) | &lt;Link | Yes | UNVERIFIED | UNVERIFIED | — |
| [home-marketing-actions.tsx:101](../../../apps/web/src/components/home-marketing-actions.tsx#L101) | href={href} | Yes | UNVERIFIED | UNVERIFIED | — |
| [JobApplyButton.tsx:156](../../../apps/web/src/components/jobs/JobApplyButton.tsx#L156) | &lt;Button | Yes | UNVERIFIED | UNVERIFIED | JOB-03 |
| [JobApplyButton.tsx:162](../../../apps/web/src/components/jobs/JobApplyButton.tsx#L162) | onClick={handleApply} | Yes | UNVERIFIED | UNVERIFIED | JOB-03 |
| [JobsFilterPanel.tsx:74](../../../apps/web/src/components/jobs/JobsFilterPanel.tsx#L74) | &lt;button | Yes | UNVERIFIED | UNVERIFIED | JOB-01–04 |
| [JobsFilterPanel.tsx:76](../../../apps/web/src/components/jobs/JobsFilterPanel.tsx#L76) | onClick={() => setIsOpen((prev) => !prev)} | Yes | UNVERIFIED | UNVERIFIED | JOB-01–04 |
| [JobsFilterPanel.tsx:100](../../../apps/web/src/components/jobs/JobsFilterPanel.tsx#L100) | &lt;Link | Yes | UNVERIFIED | UNVERIFIED | JOB-01–04 |
| [JobsFilterPanel.tsx:101](../../../apps/web/src/components/jobs/JobsFilterPanel.tsx#L101) | href={jobsPath} | Yes | UNVERIFIED | UNVERIFIED | JOB-01–04 |
| [JobsFilterPanel.tsx:190](../../../apps/web/src/components/jobs/JobsFilterPanel.tsx#L190) | &lt;button | Yes | UNVERIFIED | UNVERIFIED | JOB-01–04 |
| [SaveSearchAlertModal.tsx:76](../../../apps/web/src/components/jobs/SaveSearchAlertModal.tsx#L76) | &lt;Button | Yes | UNVERIFIED | UNVERIFIED | JOB-06 |
| [SaveSearchAlertModal.tsx:80](../../../apps/web/src/components/jobs/SaveSearchAlertModal.tsx#L80) | onClick={() => setIsOpen(true)} | Yes | UNVERIFIED | UNVERIFIED | JOB-06 |
| [SaveSearchAlertModal.tsx:95](../../../apps/web/src/components/jobs/SaveSearchAlertModal.tsx#L95) | &lt;button | Yes | UNVERIFIED | UNVERIFIED | JOB-06 |
| [SaveSearchAlertModal.tsx:97](../../../apps/web/src/components/jobs/SaveSearchAlertModal.tsx#L97) | onClick={() => setIsOpen(false)} | Yes | UNVERIFIED | UNVERIFIED | JOB-06 |
| [SaveSearchAlertModal.tsx:123](../../../apps/web/src/components/jobs/SaveSearchAlertModal.tsx#L123) | &lt;form onSubmit={handleSave} className="space-y-4"> | Yes | UNVERIFIED | UNVERIFIED | JOB-06 |
| [SaveSearchAlertModal.tsx:172](../../../apps/web/src/components/jobs/SaveSearchAlertModal.tsx#L172) | &lt;Button | Yes | UNVERIFIED | UNVERIFIED | JOB-06 |
| [SaveSearchAlertModal.tsx:176](../../../apps/web/src/components/jobs/SaveSearchAlertModal.tsx#L176) | onClick={() => setIsOpen(false)} | Yes | UNVERIFIED | UNVERIFIED | JOB-06 |
| [SaveSearchAlertModal.tsx:181](../../../apps/web/src/components/jobs/SaveSearchAlertModal.tsx#L181) | &lt;Button | Yes | UNVERIFIED | UNVERIFIED | JOB-06 |
| [language-switcher.tsx:41](../../../apps/web/src/components/language-switcher.tsx#L41) | &lt;button | Yes | UNVERIFIED | UNVERIFIED | AUTH-07 |
| [language-switcher.tsx:44](../../../apps/web/src/components/language-switcher.tsx#L44) | onClick={() => handleLanguageChange('en')} | Yes | UNVERIFIED | UNVERIFIED | AUTH-07 |
| [language-switcher.tsx:56](../../../apps/web/src/components/language-switcher.tsx#L56) | &lt;button | Yes | UNVERIFIED | UNVERIFIED | AUTH-07 |
| [language-switcher.tsx:59](../../../apps/web/src/components/language-switcher.tsx#L59) | onClick={() => handleLanguageChange('hi')} | Yes | UNVERIFIED | UNVERIFIED | AUTH-07 |
| [Footer.tsx:55](../../../apps/web/src/components/layout/Footer.tsx#L55) | &lt;Link href={prefix + path} className={linkStyle}> | Yes | UNVERIFIED | UNVERIFIED | — |
| [Footer.tsx:71](../../../apps/web/src/components/layout/Footer.tsx#L71) | &lt;Link href={prefix + '/jobs?category=' + category} className={linkStyle}> | Yes | UNVERIFIED | UNVERIFIED | JOB-01–04 |
| [Navbar.tsx:69](../../../apps/web/src/components/layout/Navbar.tsx#L69) | &lt;Link | Yes | UNVERIFIED | UNVERIFIED | — |
| [Navbar.tsx:70](../../../apps/web/src/components/layout/Navbar.tsx#L70) | href={localHref('/')} | Yes | UNVERIFIED | UNVERIFIED | — |
| [Navbar.tsx:82](../../../apps/web/src/components/layout/Navbar.tsx#L82) | &lt;Link | Yes | UNVERIFIED | UNVERIFIED | — |
| [Navbar.tsx:84](../../../apps/web/src/components/layout/Navbar.tsx#L84) | href={localHref(path)} | Yes | UNVERIFIED | UNVERIFIED | — |
| [Navbar.tsx:111](../../../apps/web/src/components/layout/Navbar.tsx#L111) | &lt;Link | Yes | UNVERIFIED | UNVERIFIED | — |
| [Navbar.tsx:112](../../../apps/web/src/components/layout/Navbar.tsx#L112) | href={localHref('/workspace')} | Yes | UNVERIFIED | UNVERIFIED | — |
| [Navbar.tsx:121](../../../apps/web/src/components/layout/Navbar.tsx#L121) | &lt;button | Yes | UNVERIFIED | UNVERIFIED | — |
| [Navbar.tsx:123](../../../apps/web/src/components/layout/Navbar.tsx#L123) | onClick={() => app.logout()} | Yes | UNVERIFIED | UNVERIFIED | — |
| [Navbar.tsx:136](../../../apps/web/src/components/layout/Navbar.tsx#L136) | &lt;button | Yes | UNVERIFIED | UNVERIFIED | — |
| [Navbar.tsx:138](../../../apps/web/src/components/layout/Navbar.tsx#L138) | onClick={() => handleOpenAuth('jobseeker')} | Yes | UNVERIFIED | UNVERIFIED | JS-01, JS-02 |
| [Navbar.tsx:147](../../../apps/web/src/components/layout/Navbar.tsx#L147) | &lt;Button | Yes | UNVERIFIED | UNVERIFIED | — |
| [Navbar.tsx:150](../../../apps/web/src/components/layout/Navbar.tsx#L150) | onClick={() => handleOpenAuth('employer')} | Yes | UNVERIFIED | UNVERIFIED | AUTH-01–06 |
| [Navbar.tsx:162](../../../apps/web/src/components/layout/Navbar.tsx#L162) | &lt;button | Yes | UNVERIFIED | UNVERIFIED | — |
| [Navbar.tsx:164](../../../apps/web/src/components/layout/Navbar.tsx#L164) | onClick={() => setMobileMenuOpen(!mobileMenuOpen)} | Yes | UNVERIFIED | UNVERIFIED | — |
| [Navbar.tsx:188](../../../apps/web/src/components/layout/Navbar.tsx#L188) | onClick={() => setMobileMenuOpen(false)} | Yes | UNVERIFIED | UNVERIFIED | — |
| [Navbar.tsx:198](../../../apps/web/src/components/layout/Navbar.tsx#L198) | &lt;Link | Yes | UNVERIFIED | UNVERIFIED | — |
| [Navbar.tsx:200](../../../apps/web/src/components/layout/Navbar.tsx#L200) | href={localHref(path)} | Yes | UNVERIFIED | UNVERIFIED | — |
| [Navbar.tsx:201](../../../apps/web/src/components/layout/Navbar.tsx#L201) | onClick={() => setMobileMenuOpen(false)} | Yes | UNVERIFIED | UNVERIFIED | — |
| [Navbar.tsx:222](../../../apps/web/src/components/layout/Navbar.tsx#L222) | &lt;Link | Yes | UNVERIFIED | UNVERIFIED | — |
| [Navbar.tsx:223](../../../apps/web/src/components/layout/Navbar.tsx#L223) | href={localHref('/workspace')} | Yes | UNVERIFIED | UNVERIFIED | — |
| [Navbar.tsx:224](../../../apps/web/src/components/layout/Navbar.tsx#L224) | onClick={() => setMobileMenuOpen(false)} | Yes | UNVERIFIED | UNVERIFIED | — |
| [Navbar.tsx:232](../../../apps/web/src/components/layout/Navbar.tsx#L232) | &lt;button | Yes | UNVERIFIED | UNVERIFIED | — |
| [Navbar.tsx:234](../../../apps/web/src/components/layout/Navbar.tsx#L234) | onClick={() => { | Yes | UNVERIFIED | UNVERIFIED | — |
| [Navbar.tsx:248](../../../apps/web/src/components/layout/Navbar.tsx#L248) | &lt;button | Yes | UNVERIFIED | UNVERIFIED | — |
| [Navbar.tsx:250](../../../apps/web/src/components/layout/Navbar.tsx#L250) | onClick={() => { | Yes | UNVERIFIED | UNVERIFIED | — |
| [Navbar.tsx:261](../../../apps/web/src/components/layout/Navbar.tsx#L261) | &lt;Button | Yes | UNVERIFIED | UNVERIFIED | — |
| [Navbar.tsx:264](../../../apps/web/src/components/layout/Navbar.tsx#L264) | onClick={() => { | Yes | UNVERIFIED | UNVERIFIED | — |
| [ErasureRequestSection.tsx:40](../../../apps/web/src/components/privacy/ErasureRequestSection.tsx#L40) | &lt;button | Yes | UNVERIFIED | UNVERIFIED | ADM-03 |
| [ErasureRequestSection.tsx:42](../../../apps/web/src/components/privacy/ErasureRequestSection.tsx#L42) | onClick={() => setPhase('confirm')} | Yes | UNVERIFIED | UNVERIFIED | ADM-03 |
| [ErasureRequestSection.tsx:59](../../../apps/web/src/components/privacy/ErasureRequestSection.tsx#L59) | &lt;button | Yes | UNVERIFIED | UNVERIFIED | ADM-03 |
| [ErasureRequestSection.tsx:61](../../../apps/web/src/components/privacy/ErasureRequestSection.tsx#L61) | onClick={submit} | Yes | UNVERIFIED | UNVERIFIED | ADM-03 |
| [ErasureRequestSection.tsx:67](../../../apps/web/src/components/privacy/ErasureRequestSection.tsx#L67) | &lt;button | Yes | UNVERIFIED | UNVERIFIED | ADM-03 |
| [ErasureRequestSection.tsx:69](../../../apps/web/src/components/privacy/ErasureRequestSection.tsx#L69) | onClick={() => setPhase('idle')} | Yes | UNVERIFIED | UNVERIFIED | ADM-03 |
| [ErasureRequestSection.tsx:84](../../../apps/web/src/components/privacy/ErasureRequestSection.tsx#L84) | &lt;button type="button" onClick={() => setPhase('idle')} className="underline text-gray-800"> | Yes | UNVERIFIED | UNVERIFIED | ADM-03 |
| [ToastContainer.tsx:63](../../../apps/web/src/components/ui/ToastContainer.tsx#L63) | &lt;button | Yes | UNVERIFIED | UNVERIFIED | — |
| [ToastContainer.tsx:65](../../../apps/web/src/components/ui/ToastContainer.tsx#L65) | onClick={() => removeToast(toast.id)} | Yes | UNVERIFIED | UNVERIFIED | — |
| [RechargeModal.tsx:183](../../../apps/web/src/components/wallet/RechargeModal.tsx#L183) | &lt;button | Yes | UNVERIFIED | UNVERIFIED | WAL-01–06 |
| [RechargeModal.tsx:185](../../../apps/web/src/components/wallet/RechargeModal.tsx#L185) | onClick={handleClose} | Yes | UNVERIFIED | UNVERIFIED | WAL-01–06 |
| [RechargeModal.tsx:244](../../../apps/web/src/components/wallet/RechargeModal.tsx#L244) | &lt;button | Yes | UNVERIFIED | UNVERIFIED | WAL-01–06 |
| [RechargeModal.tsx:246](../../../apps/web/src/components/wallet/RechargeModal.tsx#L246) | onClick={handleDownloadInvoice} | Yes | UNVERIFIED | UNVERIFIED | WAL-01–06 |
| [RechargeModal.tsx:252](../../../apps/web/src/components/wallet/RechargeModal.tsx#L252) | &lt;button | Yes | UNVERIFIED | UNVERIFIED | WAL-01–06 |
| [RechargeModal.tsx:254](../../../apps/web/src/components/wallet/RechargeModal.tsx#L254) | onClick={handleClose} | Yes | UNVERIFIED | UNVERIFIED | WAL-01–06 |
| [RechargeModal.tsx:278](../../../apps/web/src/components/wallet/RechargeModal.tsx#L278) | &lt;button | Yes | UNVERIFIED | UNVERIFIED | WAL-01–06 |
| [RechargeModal.tsx:280](../../../apps/web/src/components/wallet/RechargeModal.tsx#L280) | onClick={handleClose} | Yes | UNVERIFIED | UNVERIFIED | WAL-01–06 |
| [RechargeModal.tsx:316](../../../apps/web/src/components/wallet/RechargeModal.tsx#L316) | onClick={() => setSelectedPackId(pack.id)} | Yes | UNVERIFIED | UNVERIFIED | WAL-01–06 |
| [RechargeModal.tsx:511](../../../apps/web/src/components/wallet/RechargeModal.tsx#L511) | &lt;button | Yes | UNVERIFIED | UNVERIFIED | WAL-01–06 |
| [RechargeModal.tsx:513](../../../apps/web/src/components/wallet/RechargeModal.tsx#L513) | onClick={handleProceed} | Yes | UNVERIFIED | UNVERIFIED | WAL-01–06 |
| [AdminWorkspace.tsx:151](../../../apps/web/src/components/workspaces/AdminWorkspace.tsx#L151) | &lt;button | Yes | UNVERIFIED | UNVERIFIED | — |
| [AdminWorkspace.tsx:154](../../../apps/web/src/components/workspaces/AdminWorkspace.tsx#L154) | onClick={() => setActiveTab(tab.id)} | Yes | UNVERIFIED | UNVERIFIED | — |
| [EmployerWorkspace.tsx:58](../../../apps/web/src/components/workspaces/EmployerWorkspace.tsx#L58) | &lt;button | Yes | UNVERIFIED | UNVERIFIED | EMP-01–05 |
| [EmployerWorkspace.tsx:61](../../../apps/web/src/components/workspaces/EmployerWorkspace.tsx#L61) | onClick={() => setActiveTab(tab.id)} | Yes | UNVERIFIED | UNVERIFIED | EMP-01–05 |
| [EmployerWorkspace.tsx:96](../../../apps/web/src/components/workspaces/EmployerWorkspace.tsx#L96) | onSubmit={handleSaveProfile} | Yes | UNVERIFIED | UNVERIFIED | EMP-01–05 |
| [EmployerWorkspace.tsx:118](../../../apps/web/src/components/workspaces/EmployerWorkspace.tsx#L118) | onSubmit={handlePostJob} | Yes | UNVERIFIED | UNVERIFIED | EMP-01–05 |
| [InstitutionWorkspace.tsx:102](../../../apps/web/src/components/workspaces/InstitutionWorkspace.tsx#L102) | &lt;button | Yes | UNVERIFIED | UNVERIFIED | INT-01 |
| [InstitutionWorkspace.tsx:105](../../../apps/web/src/components/workspaces/InstitutionWorkspace.tsx#L105) | onClick={() => setActiveTab(tab.id)} | Yes | UNVERIFIED | UNVERIFIED | INT-01 |
| [InstitutionWorkspace.tsx:150](../../../apps/web/src/components/workspaces/InstitutionWorkspace.tsx#L150) | onSubmit={handleSaveProfile} | Yes | UNVERIFIED | UNVERIFIED | INT-01 |
| [InstitutionWorkspace.tsx:163](../../../apps/web/src/components/workspaces/InstitutionWorkspace.tsx#L163) | onSubmit={handleQuickAddStudent} | Yes | UNVERIFIED | UNVERIFIED | INT-01 |
| [SeekerWorkspace.tsx:59](../../../apps/web/src/components/workspaces/SeekerWorkspace.tsx#L59) | &lt;button | Yes | UNVERIFIED | UNVERIFIED | JS-01, JS-02 |
| [SeekerWorkspace.tsx:62](../../../apps/web/src/components/workspaces/SeekerWorkspace.tsx#L62) | onClick={() => setActiveTab(tab.id)} | Yes | UNVERIFIED | UNVERIFIED | JS-01, JS-02 |
| [SeekerWorkspace.tsx:106](../../../apps/web/src/components/workspaces/SeekerWorkspace.tsx#L106) | onSubmit={handleSaveProfile} | Yes | UNVERIFIED | UNVERIFIED | JS-01, JS-02 |
| [BulkEmployerOnboardPanel.tsx:229](../../../apps/web/src/components/workspaces/admin/BulkEmployerOnboardPanel.tsx#L229) | &lt;a | Yes | UNVERIFIED | UNVERIFIED | BULK-01–06 |
| [BulkEmployerOnboardPanel.tsx:230](../../../apps/web/src/components/workspaces/admin/BulkEmployerOnboardPanel.tsx#L230) | href="/templates/msme_business_onboarding_template.xlsx" | Yes | UNVERIFIED | UNVERIFIED | BULK-01–06 |
| [BulkEmployerOnboardPanel.tsx:237](../../../apps/web/src/components/workspaces/admin/BulkEmployerOnboardPanel.tsx#L237) | &lt;a | Yes | UNVERIFIED | UNVERIFIED | BULK-01–06 |
| [BulkEmployerOnboardPanel.tsx:238](../../../apps/web/src/components/workspaces/admin/BulkEmployerOnboardPanel.tsx#L238) | href="/templates/msme_business_onboarding_template.csv" | Yes | UNVERIFIED | UNVERIFIED | BULK-01–06 |
| [BulkEmployerOnboardPanel.tsx:325](../../../apps/web/src/components/workspaces/admin/BulkEmployerOnboardPanel.tsx#L325) | &lt;Button variant="outline" size="sm" onClick={() => setBatchResult(null)}> | Yes | UNVERIFIED | UNVERIFIED | BULK-01–06 |
| [BulkEmployerOnboardPanel.tsx:335](../../../apps/web/src/components/workspaces/admin/BulkEmployerOnboardPanel.tsx#L335) | &lt;form | Yes | UNVERIFIED | UNVERIFIED | BULK-01–06 |
| [BulkEmployerOnboardPanel.tsx:336](../../../apps/web/src/components/workspaces/admin/BulkEmployerOnboardPanel.tsx#L336) | onSubmit={handleSubmitBatch} | Yes | UNVERIFIED | UNVERIFIED | BULK-01–06 |
| [BulkEmployerOnboardPanel.tsx:382](../../../apps/web/src/components/workspaces/admin/BulkEmployerOnboardPanel.tsx#L382) | &lt;Button | Yes | UNVERIFIED | UNVERIFIED | BULK-01–06 |
| [DistrictReports.tsx:199](../../../apps/web/src/components/workspaces/admin/DistrictReports.tsx#L199) | onClick={() => toggleSort('district')} | Yes | UNVERIFIED | UNVERIFIED | MSME-04 |
| [DistrictReports.tsx:209](../../../apps/web/src/components/workspaces/admin/DistrictReports.tsx#L209) | onClick={() => toggleSort('msmes')} | Yes | UNVERIFIED | UNVERIFIED | MSME-04 |
| [DistrictReports.tsx:219](../../../apps/web/src/components/workspaces/admin/DistrictReports.tsx#L219) | onClick={() => toggleSort('jobs')} | Yes | UNVERIFIED | UNVERIFIED | MSME-04 |
| [DistrictReports.tsx:229](../../../apps/web/src/components/workspaces/admin/DistrictReports.tsx#L229) | onClick={() => toggleSort('hires')} | Yes | UNVERIFIED | UNVERIFIED | MSME-04 |
| [MsmeBroadcastConsole.tsx:491](../../../apps/web/src/components/workspaces/admin/MsmeBroadcastConsole.tsx#L491) | &lt;button | Yes | UNVERIFIED | UNVERIFIED | MSME-03 |
| [MsmeBroadcastConsole.tsx:493](../../../apps/web/src/components/workspaces/admin/MsmeBroadcastConsole.tsx#L493) | onClick={handleOpenConfirmModal} | Yes | UNVERIFIED | UNVERIFIED | MSME-03 |
| [MsmeBroadcastConsole.tsx:553](../../../apps/web/src/components/workspaces/admin/MsmeBroadcastConsole.tsx#L553) | &lt;button | Yes | UNVERIFIED | UNVERIFIED | MSME-03 |
| [MsmeBroadcastConsole.tsx:555](../../../apps/web/src/components/workspaces/admin/MsmeBroadcastConsole.tsx#L555) | onClick={() => setIsModalOpen(false)} | Yes | UNVERIFIED | UNVERIFIED | MSME-03 |
| [MsmeBroadcastConsole.tsx:560](../../../apps/web/src/components/workspaces/admin/MsmeBroadcastConsole.tsx#L560) | &lt;button | Yes | UNVERIFIED | UNVERIFIED | MSME-03 |
| [MsmeBroadcastConsole.tsx:563](../../../apps/web/src/components/workspaces/admin/MsmeBroadcastConsole.tsx#L563) | onClick={handleExecuteDispatch} | Yes | UNVERIFIED | UNVERIFIED | MSME-03 |
| [ApplicantDetailModal.tsx:47](../../../apps/web/src/components/workspaces/employer/ApplicantDetailModal.tsx#L47) | &lt;button | Yes | UNVERIFIED | UNVERIFIED | JOB-03 |
| [ApplicantDetailModal.tsx:49](../../../apps/web/src/components/workspaces/employer/ApplicantDetailModal.tsx#L49) | onClick={onClose} | Yes | UNVERIFIED | UNVERIFIED | JOB-03 |
| [ApplicantDetailModal.tsx:105](../../../apps/web/src/components/workspaces/employer/ApplicantDetailModal.tsx#L105) | &lt;Button type="button" variant="outline" size="sm" onClick={onClose}> | Yes | UNVERIFIED | UNVERIFIED | JOB-03 |
| [ApplicantDetailModal.tsx:109](../../../apps/web/src/components/workspaces/employer/ApplicantDetailModal.tsx#L109) | &lt;Button | Yes | UNVERIFIED | UNVERIFIED | JOB-03 |
| [ApplicantDetailModal.tsx:114](../../../apps/web/src/components/workspaces/employer/ApplicantDetailModal.tsx#L114) | onClick={() => onSendInterviewInvite(applicant.id)} | Yes | UNVERIFIED | UNVERIFIED | JOB-03 |
| [ApplicantDetailModal.tsx:121](../../../apps/web/src/components/workspaces/employer/ApplicantDetailModal.tsx#L121) | &lt;Button | Yes | UNVERIFIED | UNVERIFIED | JOB-03 |
| [ApplicantDetailModal.tsx:125](../../../apps/web/src/components/workspaces/employer/ApplicantDetailModal.tsx#L125) | onClick={() => { | Yes | UNVERIFIED | UNVERIFIED | JOB-03 |
| [ApplicantTable.tsx:102](../../../apps/web/src/components/workspaces/employer/ApplicantTable.tsx#L102) | &lt;Button | Yes | UNVERIFIED | UNVERIFIED | JOB-03 |
| [ApplicantTable.tsx:106](../../../apps/web/src/components/workspaces/employer/ApplicantTable.tsx#L106) | onClick={() => onViewApplicant(app)} | Yes | UNVERIFIED | UNVERIFIED | JOB-03 |
| [ApplicantTable.tsx:112](../../../apps/web/src/components/workspaces/employer/ApplicantTable.tsx#L112) | &lt;Button | Yes | UNVERIFIED | UNVERIFIED | JOB-03 |
| [ApplicantTable.tsx:116](../../../apps/web/src/components/workspaces/employer/ApplicantTable.tsx#L116) | onClick={() => onUpdateStatus(app.id, 'shortlisted')} | Yes | UNVERIFIED | UNVERIFIED | JOB-03 |
| [ApplicantTable.tsx:123](../../../apps/web/src/components/workspaces/employer/ApplicantTable.tsx#L123) | &lt;Button | Yes | UNVERIFIED | UNVERIFIED | JOB-03 |
| [ApplicantTable.tsx:127](../../../apps/web/src/components/workspaces/employer/ApplicantTable.tsx#L127) | onClick={() => onUpdateStatus(app.id, 'interview_scheduled')} | Yes | UNVERIFIED | UNVERIFIED | JOB-03 |
| [ApplicantTable.tsx:134](../../../apps/web/src/components/workspaces/employer/ApplicantTable.tsx#L134) | &lt;Button | Yes | UNVERIFIED | UNVERIFIED | JOB-03 |
| [ApplicantTable.tsx:138](../../../apps/web/src/components/workspaces/employer/ApplicantTable.tsx#L138) | onClick={() => onUpdateStatus(app.id, 'rejected')} | Yes | UNVERIFIED | UNVERIFIED | JOB-03 |
| [CompanyProfileCard.tsx:25](../../../apps/web/src/components/workspaces/employer/CompanyProfileCard.tsx#L25) | &lt;Button type="button" variant="primary" size="sm" onClick={onEdit} className="inline-flex items-center gap-1.5"> | Yes | UNVERIFIED | UNVERIFIED | EMP-01–05 |
| [CompanyProfileCard.tsx:49](../../../apps/web/src/components/workspaces/employer/CompanyProfileCard.tsx#L49) | &lt;a | Yes | UNVERIFIED | UNVERIFIED | EMP-01–05 |
| [CompanyProfileCard.tsx:50](../../../apps/web/src/components/workspaces/employer/CompanyProfileCard.tsx#L50) | href={safeHttpUrl(company.website)!} | Yes | UNVERIFIED | UNVERIFIED | EMP-01–05 |
| [CompanyProfileForm.tsx:84](../../../apps/web/src/components/workspaces/employer/CompanyProfileForm.tsx#L84) | &lt;form onSubmit={onSubmit} className="space-y-8 rounded-2xl border border-surface-border bg-white p-5 shadow-card sm:p-8"> | Yes | UNVERIFIED | UNVERIFIED | EMP-01–05 |
| [CompanyProfileForm.tsx:91](../../../apps/web/src/components/workspaces/employer/CompanyProfileForm.tsx#L91) | &lt;button | Yes | UNVERIFIED | UNVERIFIED | EMP-01–05 |
| [CompanyProfileForm.tsx:93](../../../apps/web/src/components/workspaces/employer/CompanyProfileForm.tsx#L93) | onClick={onCancel} | Yes | UNVERIFIED | UNVERIFIED | EMP-01–05 |
| [CompanyProfileForm.tsx:98](../../../apps/web/src/components/workspaces/employer/CompanyProfileForm.tsx#L98) | &lt;Button type="submit" variant="primary" size="sm" className="min-h-11 inline-flex items-center gap-1.5"> | Yes | UNVERIFIED | UNVERIFIED | EMP-01–05 |
| [CompanyProfileForm.tsx:113](../../../apps/web/src/components/workspaces/employer/CompanyProfileForm.tsx#L113) | &lt;button | Yes | UNVERIFIED | UNVERIFIED | EMP-01–05 |
| [CompanyProfileForm.tsx:115](../../../apps/web/src/components/workspaces/employer/CompanyProfileForm.tsx#L115) | onClick={onCancel} | Yes | UNVERIFIED | UNVERIFIED | EMP-01–05 |
| [CompanyProfileForm.tsx:120](../../../apps/web/src/components/workspaces/employer/CompanyProfileForm.tsx#L120) | &lt;Button type="submit" variant="primary" size="md" className="min-h-11 inline-flex items-center gap-1.5 font-semibold"> | Yes | UNVERIFIED | UNVERIFIED | EMP-01–05 |
| [EmployerHeader.tsx:57](../../../apps/web/src/components/workspaces/employer/EmployerHeader.tsx#L57) | &lt;Button | Yes | UNVERIFIED | UNVERIFIED | EMP-01–05 |
| [EmployerHeader.tsx:60](../../../apps/web/src/components/workspaces/employer/EmployerHeader.tsx#L60) | onClick={onOpenProfileEdit} | Yes | UNVERIFIED | UNVERIFIED | EMP-01–05 |
| [EmployerHeader.tsx:114](../../../apps/web/src/components/workspaces/employer/EmployerHeader.tsx#L114) | &lt;button | Yes | UNVERIFIED | UNVERIFIED | EMP-01–05 |
| [EmployerHeader.tsx:116](../../../apps/web/src/components/workspaces/employer/EmployerHeader.tsx#L116) | onClick={() => setIsRechargeOpen(true)} | Yes | UNVERIFIED | UNVERIFIED | EMP-01–05 |
| [EmployerHeader.tsx:123](../../../apps/web/src/components/workspaces/employer/EmployerHeader.tsx#L123) | &lt;Link | Yes | UNVERIFIED | UNVERIFIED | EMP-01–05 |
| [EmployerHeader.tsx:124](../../../apps/web/src/components/workspaces/employer/EmployerHeader.tsx#L124) | href={&#96;/company/${company.slug \|\| company.id}&#96;} | Yes | UNVERIFIED | UNVERIFIED | EMP-01–05 |
| [EmployerHeader.tsx:131](../../../apps/web/src/components/workspaces/employer/EmployerHeader.tsx#L131) | &lt;Button | Yes | UNVERIFIED | UNVERIFIED | EMP-01–05 |
| [EmployerHeader.tsx:135](../../../apps/web/src/components/workspaces/employer/EmployerHeader.tsx#L135) | onClick={onOpenProfileEdit} | Yes | UNVERIFIED | UNVERIFIED | EMP-01–05 |
| [EmployerHeader.tsx:141](../../../apps/web/src/components/workspaces/employer/EmployerHeader.tsx#L141) | &lt;Button | Yes | UNVERIFIED | UNVERIFIED | EMP-01–05 |
| [EmployerHeader.tsx:145](../../../apps/web/src/components/workspaces/employer/EmployerHeader.tsx#L145) | onClick={onOpenPostJob} | Yes | UNVERIFIED | UNVERIFIED | EMP-01–05 |
| [EmployerHeader.tsx:151](../../../apps/web/src/components/workspaces/employer/EmployerHeader.tsx#L151) | &lt;Button | Yes | UNVERIFIED | UNVERIFIED | EMP-01–05 |
| [EmployerHeader.tsx:155](../../../apps/web/src/components/workspaces/employer/EmployerHeader.tsx#L155) | onClick={onOpenQrPoster} | Yes | UNVERIFIED | UNVERIFIED | EMP-03 |
| [EmployerJobList.tsx:30](../../../apps/web/src/components/workspaces/employer/EmployerJobList.tsx#L30) | &lt;Button | Yes | UNVERIFIED | UNVERIFIED | EMP-01–05 |
| [EmployerJobList.tsx:34](../../../apps/web/src/components/workspaces/employer/EmployerJobList.tsx#L34) | onClick={onPostNewJob} | Yes | UNVERIFIED | UNVERIFIED | EMP-01–05 |
| [EmployerJobList.tsx:80](../../../apps/web/src/components/workspaces/employer/EmployerJobList.tsx#L80) | &lt;Link | Yes | UNVERIFIED | UNVERIFIED | EMP-01–05 |
| [EmployerJobList.tsx:81](../../../apps/web/src/components/workspaces/employer/EmployerJobList.tsx#L81) | href={&#96;/jobs/${job.slug \|\| job.id}&#96;} | Yes | UNVERIFIED | UNVERIFIED | EMP-01–05 |
| [EmployerJobList.tsx:88](../../../apps/web/src/components/workspaces/employer/EmployerJobList.tsx#L88) | &lt;Button | Yes | UNVERIFIED | UNVERIFIED | EMP-01–05 |
| [EmployerJobList.tsx:92](../../../apps/web/src/components/workspaces/employer/EmployerJobList.tsx#L92) | onClick={() => onReviewApplicants(job.id)} | Yes | UNVERIFIED | UNVERIFIED | JOB-03 |
| [EmployerOverviewTab.tsx:58](../../../apps/web/src/components/workspaces/employer/EmployerOverviewTab.tsx#L58) | &lt;button | Yes | UNVERIFIED | UNVERIFIED | EMP-01–05 |
| [EmployerOverviewTab.tsx:60](../../../apps/web/src/components/workspaces/employer/EmployerOverviewTab.tsx#L60) | onClick={onManageJobs} | Yes | UNVERIFIED | UNVERIFIED | EMP-01–05 |
| [JobPostForm.tsx:94](../../../apps/web/src/components/workspaces/employer/JobPostForm.tsx#L94) | &lt;form onSubmit={onSubmit} className="space-y-5"> | Yes | UNVERIFIED | UNVERIFIED | EMP-01–05 |
| [JobPostForm.tsx:97](../../../apps/web/src/components/workspaces/employer/JobPostForm.tsx#L97) | &lt;Button type="submit" variant="primary" size="md" className="w-full justify-center font-semibold"> | Yes | UNVERIFIED | UNVERIFIED | EMP-01–05 |
| [PromoteJobModal.tsx:82](../../../apps/web/src/components/workspaces/employer/PromoteJobModal.tsx#L82) | &lt;Button | Yes | UNVERIFIED | UNVERIFIED | EMP-01–05 |
| [PromoteJobModal.tsx:86](../../../apps/web/src/components/workspaces/employer/PromoteJobModal.tsx#L86) | onClick={() => setIsOpen(true)} | Yes | UNVERIFIED | UNVERIFIED | EMP-01–05 |
| [PromoteJobModal.tsx:102](../../../apps/web/src/components/workspaces/employer/PromoteJobModal.tsx#L102) | &lt;button | Yes | UNVERIFIED | UNVERIFIED | EMP-01–05 |
| [PromoteJobModal.tsx:104](../../../apps/web/src/components/workspaces/employer/PromoteJobModal.tsx#L104) | onClick={() => setIsOpen(false)} | Yes | UNVERIFIED | UNVERIFIED | EMP-01–05 |
| [PromoteJobModal.tsx:130](../../../apps/web/src/components/workspaces/employer/PromoteJobModal.tsx#L130) | &lt;form onSubmit={handlePromote} className="space-y-4"> | Yes | UNVERIFIED | UNVERIFIED | EMP-01–05 |
| [PromoteJobModal.tsx:138](../../../apps/web/src/components/workspaces/employer/PromoteJobModal.tsx#L138) | &lt;Button | Yes | UNVERIFIED | UNVERIFIED | EMP-01–05 |
| [PromoteJobModal.tsx:142](../../../apps/web/src/components/workspaces/employer/PromoteJobModal.tsx#L142) | onClick={() => setIsRechargeOpen(true)} | Yes | UNVERIFIED | UNVERIFIED | EMP-01–05 |
| [PromoteJobModal.tsx:195](../../../apps/web/src/components/workspaces/employer/PromoteJobModal.tsx#L195) | &lt;Button | Yes | UNVERIFIED | UNVERIFIED | EMP-01–05 |
| [PromoteJobModal.tsx:199](../../../apps/web/src/components/workspaces/employer/PromoteJobModal.tsx#L199) | onClick={() => setIsOpen(false)} | Yes | UNVERIFIED | UNVERIFIED | EMP-01–05 |
| [PromoteJobModal.tsx:204](../../../apps/web/src/components/workspaces/employer/PromoteJobModal.tsx#L204) | &lt;Button | Yes | UNVERIFIED | UNVERIFIED | EMP-01–05 |
| [BulkUploadModal.tsx:86](../../../apps/web/src/components/workspaces/institution/BulkUploadModal.tsx#L86) | &lt;button type="button" onClick={() => s.setImportStep(1)} className="px-3 py-1.5 text-xs font-semibold text-gray-600 hover:text-gray-900 border border-gray- | Yes | UNVERIFIED | UNVERIFIED | BULK-01–06 |
| [BulkUploadModal.tsx:89](../../../apps/web/src/components/workspaces/institution/BulkUploadModal.tsx#L89) | &lt;Button type="button" variant="primary" size="sm" onClick={onExecuteImport} disabled={s.isUploading}> | Yes | UNVERIFIED | UNVERIFIED | BULK-01–06 |
| [BulkUploadModal.tsx:158](../../../apps/web/src/components/workspaces/institution/BulkUploadModal.tsx#L158) | &lt;Button type="button" variant="primary" size="sm" onClick={onScheduleWave} | Yes | UNVERIFIED | UNVERIFIED | BULK-01–06 |
| [BulkUploadModal.tsx:174](../../../apps/web/src/components/workspaces/institution/BulkUploadModal.tsx#L174) | &lt;Button type="button" variant="outline" size="sm" onClick={onViewStudents}> | Yes | UNVERIFIED | UNVERIFIED | BULK-01–06 |
| [BulkUploadStep1.tsx:34](../../../apps/web/src/components/workspaces/institution/BulkUploadStep1.tsx#L34) | &lt;Button type="button" variant="outline" size="sm" onClick={onDownloadTemplate} className="inline-flex items-center gap-1.5"> | Yes | UNVERIFIED | UNVERIFIED | BULK-01–06 |
| [BulkUploadStep1.tsx:59](../../../apps/web/src/components/workspaces/institution/BulkUploadStep1.tsx#L59) | &lt;Button type="button" variant="outline" size="sm" onClick={onParseCsv} disabled={!s.rawCsvText.trim() \|\| s.isUploading} className="inline-flex items-center | Yes | UNVERIFIED | UNVERIFIED | BULK-01–06 |
| [InstitutionCmsEditor.tsx:313](../../../apps/web/src/components/workspaces/institution/InstitutionCmsEditor.tsx#L313) | &lt;button | Yes | UNVERIFIED | UNVERIFIED | INT-02 |
| [InstitutionCmsEditor.tsx:315](../../../apps/web/src/components/workspaces/institution/InstitutionCmsEditor.tsx#L315) | onClick={handleSaveCms} | Yes | UNVERIFIED | UNVERIFIED | INT-02 |
| [InstitutionCmsEditor.tsx:338](../../../apps/web/src/components/workspaces/institution/InstitutionCmsEditor.tsx#L338) | &lt;button | Yes | UNVERIFIED | UNVERIFIED | INT-02 |
| [InstitutionCmsEditor.tsx:341](../../../apps/web/src/components/workspaces/institution/InstitutionCmsEditor.tsx#L341) | onClick={() => setActiveSubTab(tab.id as typeof activeSubTab)} | Yes | UNVERIFIED | UNVERIFIED | INT-02 |
| [InstitutionCmsEditor.tsx:360](../../../apps/web/src/components/workspaces/institution/InstitutionCmsEditor.tsx#L360) | &lt;button | Yes | UNVERIFIED | UNVERIFIED | INT-02 |
| [InstitutionCmsEditor.tsx:362](../../../apps/web/src/components/workspaces/institution/InstitutionCmsEditor.tsx#L362) | onClick={() => { | Yes | UNVERIFIED | UNVERIFIED | INT-02 |
| [InstitutionCmsEditor.tsx:466](../../../apps/web/src/components/workspaces/institution/InstitutionCmsEditor.tsx#L466) | &lt;button | Yes | UNVERIFIED | UNVERIFIED | INT-02 |
| [InstitutionCmsEditor.tsx:468](../../../apps/web/src/components/workspaces/institution/InstitutionCmsEditor.tsx#L468) | onClick={() => setCourses(courses.filter((_, i) => i !== idx))} | Yes | UNVERIFIED | UNVERIFIED | INT-02 |
| [InstitutionCmsEditor.tsx:501](../../../apps/web/src/components/workspaces/institution/InstitutionCmsEditor.tsx#L501) | &lt;button | Yes | UNVERIFIED | UNVERIFIED | INT-02 |
| [InstitutionCmsEditor.tsx:503](../../../apps/web/src/components/workspaces/institution/InstitutionCmsEditor.tsx#L503) | onClick={() => { | Yes | UNVERIFIED | UNVERIFIED | INT-02 |
| [InstitutionCmsEditor.tsx:575](../../../apps/web/src/components/workspaces/institution/InstitutionCmsEditor.tsx#L575) | &lt;button | Yes | UNVERIFIED | UNVERIFIED | INT-02 |
| [InstitutionCmsEditor.tsx:577](../../../apps/web/src/components/workspaces/institution/InstitutionCmsEditor.tsx#L577) | onClick={() => setSubjects(subjects.filter((_, i) => i !== idx))} | Yes | UNVERIFIED | UNVERIFIED | INT-02 |
| [InstitutionCmsEditor.tsx:598](../../../apps/web/src/components/workspaces/institution/InstitutionCmsEditor.tsx#L598) | &lt;button | Yes | UNVERIFIED | UNVERIFIED | INT-02 |
| [InstitutionCmsEditor.tsx:600](../../../apps/web/src/components/workspaces/institution/InstitutionCmsEditor.tsx#L600) | onClick={() => { | Yes | UNVERIFIED | UNVERIFIED | INT-02 |
| [InstitutionCmsEditor.tsx:722](../../../apps/web/src/components/workspaces/institution/InstitutionCmsEditor.tsx#L722) | &lt;button | Yes | UNVERIFIED | UNVERIFIED | INT-02 |
| [InstitutionCmsEditor.tsx:724](../../../apps/web/src/components/workspaces/institution/InstitutionCmsEditor.tsx#L724) | onClick={() => setFeeStructure(feeStructure.filter((_, i) => i !== idx))} | Yes | UNVERIFIED | UNVERIFIED | INT-02 |
| [InstitutionCmsEditor.tsx:743](../../../apps/web/src/components/workspaces/institution/InstitutionCmsEditor.tsx#L743) | &lt;button | Yes | UNVERIFIED | UNVERIFIED | INT-02 |
| [InstitutionCmsEditor.tsx:745](../../../apps/web/src/components/workspaces/institution/InstitutionCmsEditor.tsx#L745) | onClick={() => { | Yes | UNVERIFIED | UNVERIFIED | INT-02 |
| [InstitutionCmsEditor.tsx:782](../../../apps/web/src/components/workspaces/institution/InstitutionCmsEditor.tsx#L782) | &lt;button | Yes | UNVERIFIED | UNVERIFIED | INT-02 |
| [InstitutionCmsEditor.tsx:784](../../../apps/web/src/components/workspaces/institution/InstitutionCmsEditor.tsx#L784) | onClick={() => setDepartments(departments.filter((_, i) => i !== idx))} | Yes | UNVERIFIED | UNVERIFIED | INT-02 |
| [InstitutionCmsEditor.tsx:851](../../../apps/web/src/components/workspaces/institution/InstitutionCmsEditor.tsx#L851) | &lt;button | Yes | UNVERIFIED | UNVERIFIED | INT-02 |
| [InstitutionCmsEditor.tsx:853](../../../apps/web/src/components/workspaces/institution/InstitutionCmsEditor.tsx#L853) | onClick={() => { | Yes | UNVERIFIED | UNVERIFIED | INT-02 |
| [InstitutionCmsEditor.tsx:904](../../../apps/web/src/components/workspaces/institution/InstitutionCmsEditor.tsx#L904) | &lt;button | Yes | UNVERIFIED | UNVERIFIED | INT-02 |
| [InstitutionCmsEditor.tsx:906](../../../apps/web/src/components/workspaces/institution/InstitutionCmsEditor.tsx#L906) | onClick={() => setFaculty(faculty.filter((_, i) => i !== idx))} | Yes | UNVERIFIED | UNVERIFIED | INT-02 |
| [InstitutionCmsEditor.tsx:996](../../../apps/web/src/components/workspaces/institution/InstitutionCmsEditor.tsx#L996) | &lt;button | Yes | UNVERIFIED | UNVERIFIED | INT-02 |
| [InstitutionCmsEditor.tsx:998](../../../apps/web/src/components/workspaces/institution/InstitutionCmsEditor.tsx#L998) | onClick={handleImportAiText} | Yes | UNVERIFIED | UNVERIFIED | INT-02 |
| [InstitutionCmsEditor.tsx:1091](../../../apps/web/src/components/workspaces/institution/InstitutionCmsEditor.tsx#L1091) | &lt;a | Yes | UNVERIFIED | UNVERIFIED | INT-02 |
| [InstitutionCmsEditor.tsx:1092](../../../apps/web/src/components/workspaces/institution/InstitutionCmsEditor.tsx#L1092) | href={&#96;https://wa.me/91${cleanPhone}?text=${waText}&#96;} | Yes | UNVERIFIED | UNVERIFIED | INT-02 |
| [InstitutionHeader.tsx:67](../../../apps/web/src/components/workspaces/institution/InstitutionHeader.tsx#L67) | &lt;Link | Yes | UNVERIFIED | UNVERIFIED | INT-01 |
| [InstitutionHeader.tsx:68](../../../apps/web/src/components/workspaces/institution/InstitutionHeader.tsx#L68) | href={&#96;/institution/${institution.slug \|\| institution.id}&#96;} | Yes | UNVERIFIED | UNVERIFIED | INT-01 |
| [InstitutionHeader.tsx:76](../../../apps/web/src/components/workspaces/institution/InstitutionHeader.tsx#L76) | &lt;Button | Yes | UNVERIFIED | UNVERIFIED | INT-01 |
| [InstitutionHeader.tsx:80](../../../apps/web/src/components/workspaces/institution/InstitutionHeader.tsx#L80) | onClick={onOpenQrCode} | Yes | UNVERIFIED | UNVERIFIED | EMP-03 |
| [InstitutionHeader.tsx:87](../../../apps/web/src/components/workspaces/institution/InstitutionHeader.tsx#L87) | &lt;Button | Yes | UNVERIFIED | UNVERIFIED | INT-01 |
| [InstitutionHeader.tsx:91](../../../apps/web/src/components/workspaces/institution/InstitutionHeader.tsx#L91) | onClick={onOpenProfileEdit} | Yes | UNVERIFIED | UNVERIFIED | INT-01 |
| [InstitutionHeader.tsx:98](../../../apps/web/src/components/workspaces/institution/InstitutionHeader.tsx#L98) | &lt;Button | Yes | UNVERIFIED | UNVERIFIED | INT-01 |
| [InstitutionHeader.tsx:102](../../../apps/web/src/components/workspaces/institution/InstitutionHeader.tsx#L102) | onClick={onOpenBulkImport} | Yes | UNVERIFIED | UNVERIFIED | BULK-01–06 |
| [InstitutionHeader.tsx:123](../../../apps/web/src/components/workspaces/institution/InstitutionHeader.tsx#L123) | &lt;Button | Yes | UNVERIFIED | UNVERIFIED | INT-01 |
| [InstitutionHeader.tsx:127](../../../apps/web/src/components/workspaces/institution/InstitutionHeader.tsx#L127) | onClick={onOpenProfileEdit} | Yes | UNVERIFIED | UNVERIFIED | INT-01 |
| [InstitutionOverviewTab.tsx:61](../../../apps/web/src/components/workspaces/institution/InstitutionOverviewTab.tsx#L61) | &lt;button | Yes | UNVERIFIED | UNVERIFIED | INT-01 |
| [InstitutionOverviewTab.tsx:63](../../../apps/web/src/components/workspaces/institution/InstitutionOverviewTab.tsx#L63) | onClick={onViewProfile} | Yes | UNVERIFIED | UNVERIFIED | INT-01 |
| [InstitutionOverviewTab.tsx:109](../../../apps/web/src/components/workspaces/institution/InstitutionOverviewTab.tsx#L109) | &lt;button | Yes | UNVERIFIED | UNVERIFIED | INT-01 |
| [InstitutionOverviewTab.tsx:111](../../../apps/web/src/components/workspaces/institution/InstitutionOverviewTab.tsx#L111) | onClick={onViewStudents} | Yes | UNVERIFIED | UNVERIFIED | INT-01 |
| [InstitutionProfileCard.tsx:33](../../../apps/web/src/components/workspaces/institution/InstitutionProfileCard.tsx#L33) | &lt;Button | Yes | UNVERIFIED | UNVERIFIED | INT-01 |
| [InstitutionProfileCard.tsx:37](../../../apps/web/src/components/workspaces/institution/InstitutionProfileCard.tsx#L37) | onClick={onEdit} | Yes | UNVERIFIED | UNVERIFIED | INT-01 |
| [InstitutionProfileCard.tsx:106](../../../apps/web/src/components/workspaces/institution/InstitutionProfileCard.tsx#L106) | &lt;a | Yes | UNVERIFIED | UNVERIFIED | INT-01 |
| [InstitutionProfileCard.tsx:107](../../../apps/web/src/components/workspaces/institution/InstitutionProfileCard.tsx#L107) | href={safeHttpUrl(institution.website)!} | Yes | UNVERIFIED | UNVERIFIED | INT-01 |
| [InstitutionProfileCard.tsx:126](../../../apps/web/src/components/workspaces/institution/InstitutionProfileCard.tsx#L126) | &lt;a | Yes | UNVERIFIED | UNVERIFIED | INT-01 |
| [InstitutionProfileCard.tsx:127](../../../apps/web/src/components/workspaces/institution/InstitutionProfileCard.tsx#L127) | href={safeHttpUrl(institution.placementBrochureUrl)!} | Yes | UNVERIFIED | UNVERIFIED | INT-04 |
| [InstitutionProfileForm.tsx:68](../../../apps/web/src/components/workspaces/institution/InstitutionProfileForm.tsx#L68) | &lt;form onSubmit={onSubmit} className="bg-white rounded-2xl p-5 sm:p-8 border border-surface-border shadow-card space-y-6"> | Yes | UNVERIFIED | UNVERIFIED | INT-01 |
| [InstitutionProfileForm.tsx:75](../../../apps/web/src/components/workspaces/institution/InstitutionProfileForm.tsx#L75) | &lt;button type="button" onClick={onCancel} className="px-3 py-1.5 text-xs font-semibold text-gray-600 hover:text-gray-900 rounded-lg border border-gray-300"> | Yes | UNVERIFIED | UNVERIFIED | INT-01 |
| [InstitutionProfileForm.tsx:78](../../../apps/web/src/components/workspaces/institution/InstitutionProfileForm.tsx#L78) | &lt;Button type="submit" variant="primary" size="sm" className="inline-flex items-center gap-1.5"> | Yes | UNVERIFIED | UNVERIFIED | INT-01 |
| [InstitutionProfileForm.tsx:169](../../../apps/web/src/components/workspaces/institution/InstitutionProfileForm.tsx#L169) | &lt;button type="button" onClick={onCancel} className="px-4 py-2.5 rounded-xl border border-gray-300 text-xs font-semibold text-gray-700 hover:bg-gray-50"> | Yes | UNVERIFIED | UNVERIFIED | INT-01 |
| [InstitutionProfileForm.tsx:172](../../../apps/web/src/components/workspaces/institution/InstitutionProfileForm.tsx#L172) | &lt;Button type="submit" variant="primary" size="md" className="inline-flex items-center gap-1.5 font-semibold"> | Yes | UNVERIFIED | UNVERIFIED | INT-01 |
| [PlacementDashboard.tsx:412](../../../apps/web/src/components/workspaces/institution/PlacementDashboard.tsx#L412) | &lt;Button | Yes | UNVERIFIED | UNVERIFIED | INT-04 |
| [PlacementDashboard.tsx:416](../../../apps/web/src/components/workspaces/institution/PlacementDashboard.tsx#L416) | onClick={() => { | Yes | UNVERIFIED | UNVERIFIED | INT-04 |
| [PlacementDashboard.tsx:472](../../../apps/web/src/components/workspaces/institution/PlacementDashboard.tsx#L472) | &lt;button | Yes | UNVERIFIED | UNVERIFIED | INT-04 |
| [PlacementDashboard.tsx:474](../../../apps/web/src/components/workspaces/institution/PlacementDashboard.tsx#L474) | onClick={() => setActiveSubTab('readiness')} | Yes | UNVERIFIED | UNVERIFIED | INT-04 |
| [PlacementDashboard.tsx:485](../../../apps/web/src/components/workspaces/institution/PlacementDashboard.tsx#L485) | &lt;button | Yes | UNVERIFIED | UNVERIFIED | INT-04 |
| [PlacementDashboard.tsx:487](../../../apps/web/src/components/workspaces/institution/PlacementDashboard.tsx#L487) | onClick={() => setActiveSubTab('tieups')} | Yes | UNVERIFIED | UNVERIFIED | INT-04 |
| [PlacementDashboard.tsx:498](../../../apps/web/src/components/workspaces/institution/PlacementDashboard.tsx#L498) | &lt;button | Yes | UNVERIFIED | UNVERIFIED | INT-04 |
| [PlacementDashboard.tsx:500](../../../apps/web/src/components/workspaces/institution/PlacementDashboard.tsx#L500) | onClick={() => setActiveSubTab('pipeline')} | Yes | UNVERIFIED | UNVERIFIED | INT-04 |
| [PlacementDashboard.tsx:525](../../../apps/web/src/components/workspaces/institution/PlacementDashboard.tsx#L525) | &lt;Button | Yes | UNVERIFIED | UNVERIFIED | INT-04 |
| [PlacementDashboard.tsx:529](../../../apps/web/src/components/workspaces/institution/PlacementDashboard.tsx#L529) | onClick={handleResetFilters} | Yes | UNVERIFIED | UNVERIFIED | INT-04 |
| [PlacementDashboard.tsx:575](../../../apps/web/src/components/workspaces/institution/PlacementDashboard.tsx#L575) | &lt;button | Yes | UNVERIFIED | UNVERIFIED | INT-04 |
| [PlacementDashboard.tsx:578](../../../apps/web/src/components/workspaces/institution/PlacementDashboard.tsx#L578) | onClick={() => toggleSelection(selectedTrades, setSelectedTrades, trade)} | Yes | UNVERIFIED | UNVERIFIED | INT-04 |
| [PlacementDashboard.tsx:602](../../../apps/web/src/components/workspaces/institution/PlacementDashboard.tsx#L602) | &lt;button | Yes | UNVERIFIED | UNVERIFIED | INT-04 |
| [PlacementDashboard.tsx:605](../../../apps/web/src/components/workspaces/institution/PlacementDashboard.tsx#L605) | onClick={() => toggleSelection(selectedYears, setSelectedYears, year)} | Yes | UNVERIFIED | UNVERIFIED | INT-04 |
| [PlacementDashboard.tsx:627](../../../apps/web/src/components/workspaces/institution/PlacementDashboard.tsx#L627) | &lt;button | Yes | UNVERIFIED | UNVERIFIED | INT-04 |
| [PlacementDashboard.tsx:630](../../../apps/web/src/components/workspaces/institution/PlacementDashboard.tsx#L630) | onClick={() => toggleSelection(selectedGrades, setSelectedGrades, grade)} | Yes | UNVERIFIED | UNVERIFIED | INT-04 |
| [PlacementDashboard.tsx:654](../../../apps/web/src/components/workspaces/institution/PlacementDashboard.tsx#L654) | &lt;button | Yes | UNVERIFIED | UNVERIFIED | INT-04 |
| [PlacementDashboard.tsx:657](../../../apps/web/src/components/workspaces/institution/PlacementDashboard.tsx#L657) | onClick={() => toggleSelection(selectedSkills, setSelectedSkills, skill)} | Yes | UNVERIFIED | UNVERIFIED | INT-04 |
| [PlacementDashboard.tsx:675](../../../apps/web/src/components/workspaces/institution/PlacementDashboard.tsx#L675) | &lt;button | Yes | UNVERIFIED | UNVERIFIED | INT-04 |
| [PlacementDashboard.tsx:677](../../../apps/web/src/components/workspaces/institution/PlacementDashboard.tsx#L677) | onClick={handleSelectAllFiltered} | Yes | UNVERIFIED | UNVERIFIED | INT-04 |
| [PlacementDashboard.tsx:697](../../../apps/web/src/components/workspaces/institution/PlacementDashboard.tsx#L697) | &lt;Button | Yes | UNVERIFIED | UNVERIFIED | INT-04 |
| [PlacementDashboard.tsx:701](../../../apps/web/src/components/workspaces/institution/PlacementDashboard.tsx#L701) | onClick={() => setIsShareBatchModalOpen(true)} | Yes | UNVERIFIED | UNVERIFIED | INT-04 |
| [PlacementDashboard.tsx:706](../../../apps/web/src/components/workspaces/institution/PlacementDashboard.tsx#L706) | &lt;Button | Yes | UNVERIFIED | UNVERIFIED | INT-04 |
| [PlacementDashboard.tsx:711](../../../apps/web/src/components/workspaces/institution/PlacementDashboard.tsx#L711) | onClick={() => setIsBrochureModalOpen(true)} | Yes | UNVERIFIED | UNVERIFIED | INT-04 |
| [PlacementDashboard.tsx:734](../../../apps/web/src/components/workspaces/institution/PlacementDashboard.tsx#L734) | &lt;button | Yes | UNVERIFIED | UNVERIFIED | INT-04 |
| [PlacementDashboard.tsx:736](../../../apps/web/src/components/workspaces/institution/PlacementDashboard.tsx#L736) | onClick={() => setBatchSuccessMessage(null)} | Yes | UNVERIFIED | UNVERIFIED | INT-04 |
| [PlacementDashboard.tsx:750](../../../apps/web/src/components/workspaces/institution/PlacementDashboard.tsx#L750) | &lt;button | Yes | UNVERIFIED | UNVERIFIED | INT-04 |
| [PlacementDashboard.tsx:752](../../../apps/web/src/components/workspaces/institution/PlacementDashboard.tsx#L752) | onClick={handleResetFilters} | Yes | UNVERIFIED | UNVERIFIED | INT-04 |
| [PlacementDashboard.tsx:783](../../../apps/web/src/components/workspaces/institution/PlacementDashboard.tsx#L783) | &lt;button | Yes | UNVERIFIED | UNVERIFIED | INT-04 |
| [PlacementDashboard.tsx:785](../../../apps/web/src/components/workspaces/institution/PlacementDashboard.tsx#L785) | onClick={() => handleToggleStudent(st.id)} | Yes | UNVERIFIED | UNVERIFIED | INT-04 |
| [PlacementDashboard.tsx:882](../../../apps/web/src/components/workspaces/institution/PlacementDashboard.tsx#L882) | &lt;Button | Yes | UNVERIFIED | UNVERIFIED | INT-04 |
| [PlacementDashboard.tsx:886](../../../apps/web/src/components/workspaces/institution/PlacementDashboard.tsx#L886) | onClick={() => setIsEmpanelModalOpen(true)} | Yes | UNVERIFIED | UNVERIFIED | INT-04 |
| [PlacementDashboard.tsx:989](../../../apps/web/src/components/workspaces/institution/PlacementDashboard.tsx#L989) | &lt;button | Yes | UNVERIFIED | UNVERIFIED | INT-04 |
| [PlacementDashboard.tsx:992](../../../apps/web/src/components/workspaces/institution/PlacementDashboard.tsx#L992) | onClick={() => setPipelineStageFilter(stage.id)} | Yes | UNVERIFIED | UNVERIFIED | INT-04 |
| [PlacementDashboard.tsx:1066](../../../apps/web/src/components/workspaces/institution/PlacementDashboard.tsx#L1066) | &lt;Button | Yes | UNVERIFIED | UNVERIFIED | INT-04 |
| [PlacementDashboard.tsx:1070](../../../apps/web/src/components/workspaces/institution/PlacementDashboard.tsx#L1070) | onClick={() => handleRejectStage(app.id)} | Yes | UNVERIFIED | UNVERIFIED | INT-04 |
| [PlacementDashboard.tsx:1075](../../../apps/web/src/components/workspaces/institution/PlacementDashboard.tsx#L1075) | &lt;Button | Yes | UNVERIFIED | UNVERIFIED | INT-04 |
| [PlacementDashboard.tsx:1079](../../../apps/web/src/components/workspaces/institution/PlacementDashboard.tsx#L1079) | onClick={() => handleAdvanceStage(app.id)} | Yes | UNVERIFIED | UNVERIFIED | INT-04 |
| [PlacementDashboard.tsx:1105](../../../apps/web/src/components/workspaces/institution/PlacementDashboard.tsx#L1105) | &lt;button | Yes | UNVERIFIED | UNVERIFIED | INT-04 |
| [PlacementDashboard.tsx:1107](../../../apps/web/src/components/workspaces/institution/PlacementDashboard.tsx#L1107) | onClick={() => setIsEmpanelModalOpen(false)} | Yes | UNVERIFIED | UNVERIFIED | INT-04 |
| [PlacementDashboard.tsx:1116](../../../apps/web/src/components/workspaces/institution/PlacementDashboard.tsx#L1116) | &lt;form onSubmit={handleEmpanelSubmit} className="space-y-4 text-xs"> | Yes | UNVERIFIED | UNVERIFIED | INT-04 |
| [PlacementDashboard.tsx:1163](../../../apps/web/src/components/workspaces/institution/PlacementDashboard.tsx#L1163) | &lt;Button | Yes | UNVERIFIED | UNVERIFIED | INT-04 |
| [PlacementDashboard.tsx:1167](../../../apps/web/src/components/workspaces/institution/PlacementDashboard.tsx#L1167) | onClick={() => setIsEmpanelModalOpen(false)} | Yes | UNVERIFIED | UNVERIFIED | INT-04 |
| [PlacementDashboard.tsx:1171](../../../apps/web/src/components/workspaces/institution/PlacementDashboard.tsx#L1171) | &lt;Button type="submit" variant="primary" size="sm"> | Yes | UNVERIFIED | UNVERIFIED | INT-04 |
| [PlacementDashboard.tsx:1193](../../../apps/web/src/components/workspaces/institution/PlacementDashboard.tsx#L1193) | &lt;button | Yes | UNVERIFIED | UNVERIFIED | INT-04 |
| [PlacementDashboard.tsx:1195](../../../apps/web/src/components/workspaces/institution/PlacementDashboard.tsx#L1195) | onClick={() => setIsShareBatchModalOpen(false)} | Yes | UNVERIFIED | UNVERIFIED | INT-04 |
| [PlacementDashboard.tsx:1204](../../../apps/web/src/components/workspaces/institution/PlacementDashboard.tsx#L1204) | &lt;form onSubmit={handleShareBatchSubmit} className="space-y-4 text-xs"> | Yes | UNVERIFIED | UNVERIFIED | INT-04 |
| [PlacementDashboard.tsx:1240](../../../apps/web/src/components/workspaces/institution/PlacementDashboard.tsx#L1240) | &lt;Button | Yes | UNVERIFIED | UNVERIFIED | INT-04 |
| [PlacementDashboard.tsx:1244](../../../apps/web/src/components/workspaces/institution/PlacementDashboard.tsx#L1244) | onClick={() => setIsShareBatchModalOpen(false)} | Yes | UNVERIFIED | UNVERIFIED | INT-04 |
| [PlacementDashboard.tsx:1248](../../../apps/web/src/components/workspaces/institution/PlacementDashboard.tsx#L1248) | &lt;Button | Yes | UNVERIFIED | UNVERIFIED | INT-04 |
| [PlacementDashboard.tsx:1305](../../../apps/web/src/components/workspaces/institution/PlacementDashboard.tsx#L1305) | &lt;button | Yes | UNVERIFIED | UNVERIFIED | INT-04 |
| [PlacementDashboard.tsx:1307](../../../apps/web/src/components/workspaces/institution/PlacementDashboard.tsx#L1307) | onClick={() => setIsBrochureModalOpen(false)} | Yes | UNVERIFIED | UNVERIFIED | INT-04 |
| [PlacementDashboard.tsx:1394](../../../apps/web/src/components/workspaces/institution/PlacementDashboard.tsx#L1394) | &lt;Button | Yes | UNVERIFIED | UNVERIFIED | INT-04 |
| [PlacementDashboard.tsx:1398](../../../apps/web/src/components/workspaces/institution/PlacementDashboard.tsx#L1398) | onClick={() => setIsBrochureModalOpen(false)} | Yes | UNVERIFIED | UNVERIFIED | INT-04 |
| [PlacementDashboard.tsx:1402](../../../apps/web/src/components/workspaces/institution/PlacementDashboard.tsx#L1402) | &lt;Button | Yes | UNVERIFIED | UNVERIFIED | INT-04 |
| [PlacementDashboard.tsx:1406](../../../apps/web/src/components/workspaces/institution/PlacementDashboard.tsx#L1406) | onClick={() => window.print()} | Yes | UNVERIFIED | UNVERIFIED | INT-04 |
| [PublicInstitutionTabs.tsx:124](../../../apps/web/src/components/workspaces/institution/PublicInstitutionTabs.tsx#L124) | &lt;button | Yes | UNVERIFIED | UNVERIFIED | INT-01 |
| [PublicInstitutionTabs.tsx:127](../../../apps/web/src/components/workspaces/institution/PublicInstitutionTabs.tsx#L127) | onClick={() => setActiveTab(tab.id as typeof activeTab)} | Yes | UNVERIFIED | UNVERIFIED | INT-01 |
| [PublicInstitutionTabs.tsx:195](../../../apps/web/src/components/workspaces/institution/PublicInstitutionTabs.tsx#L195) | &lt;button | Yes | UNVERIFIED | UNVERIFIED | INT-01 |
| [PublicInstitutionTabs.tsx:197](../../../apps/web/src/components/workspaces/institution/PublicInstitutionTabs.tsx#L197) | onClick={() => handleSelectCourseForInquiry(course.name)} | Yes | UNVERIFIED | UNVERIFIED | INT-03 |
| [PublicInstitutionTabs.tsx:310](../../../apps/web/src/components/workspaces/institution/PublicInstitutionTabs.tsx#L310) | &lt;button | Yes | UNVERIFIED | UNVERIFIED | INT-01 |
| [PublicInstitutionTabs.tsx:312](../../../apps/web/src/components/workspaces/institution/PublicInstitutionTabs.tsx#L312) | onClick={() => setActiveTab('inquiry')} | Yes | UNVERIFIED | UNVERIFIED | INT-03 |
| [PublicInstitutionTabs.tsx:342](../../../apps/web/src/components/workspaces/institution/PublicInstitutionTabs.tsx#L342) | &lt;button | Yes | UNVERIFIED | UNVERIFIED | INT-01 |
| [PublicInstitutionTabs.tsx:344](../../../apps/web/src/components/workspaces/institution/PublicInstitutionTabs.tsx#L344) | onClick={() => setInquirySuccess(false)} | Yes | UNVERIFIED | UNVERIFIED | INT-03 |
| [PublicInstitutionTabs.tsx:351](../../../apps/web/src/components/workspaces/institution/PublicInstitutionTabs.tsx#L351) | &lt;form onSubmit={handleInquirySubmit} className="space-y-4"> | Yes | UNVERIFIED | UNVERIFIED | INT-03 |
| [PublicInstitutionTabs.tsx:477](../../../apps/web/src/components/workspaces/institution/PublicInstitutionTabs.tsx#L477) | &lt;button | Yes | UNVERIFIED | UNVERIFIED | INT-01 |
| [QuickAddStudentForm.tsx:34](../../../apps/web/src/components/workspaces/institution/QuickAddStudentForm.tsx#L34) | &lt;form onSubmit={onSubmit} className="p-5 rounded-xl bg-teal-50/50 border border-teal-200 space-y-4 animate-in fade-in"> | Yes | UNVERIFIED | UNVERIFIED | INT-01 |
| [QuickAddStudentForm.tsx:104](../../../apps/web/src/components/workspaces/institution/QuickAddStudentForm.tsx#L104) | &lt;button | Yes | UNVERIFIED | UNVERIFIED | INT-01 |
| [QuickAddStudentForm.tsx:106](../../../apps/web/src/components/workspaces/institution/QuickAddStudentForm.tsx#L106) | onClick={onCancel} | Yes | UNVERIFIED | UNVERIFIED | INT-01 |
| [QuickAddStudentForm.tsx:111](../../../apps/web/src/components/workspaces/institution/QuickAddStudentForm.tsx#L111) | &lt;Button type="submit" variant="primary" size="sm"> | Yes | UNVERIFIED | UNVERIFIED | INT-01 |
| [SponsorshipCard.tsx:435](../../../apps/web/src/components/workspaces/institution/SponsorshipCard.tsx#L435) | &lt;button | Yes | UNVERIFIED | UNVERIFIED | INT-05, WAL-05 |
| [SponsorshipCard.tsx:439](../../../apps/web/src/components/workspaces/institution/SponsorshipCard.tsx#L439) | onClick={() => setStudentCount(preset)} | Yes | UNVERIFIED | UNVERIFIED | INT-05, WAL-05 |
| [SponsorshipCard.tsx:546](../../../apps/web/src/components/workspaces/institution/SponsorshipCard.tsx#L546) | &lt;button | Yes | UNVERIFIED | UNVERIFIED | INT-05, WAL-05 |
| [SponsorshipCard.tsx:548](../../../apps/web/src/components/workspaces/institution/SponsorshipCard.tsx#L548) | onClick={handleActivate} | Yes | UNVERIFIED | UNVERIFIED | INT-05, WAL-05 |
| [StudentDirectoryTable.tsx:48](../../../apps/web/src/components/workspaces/institution/StudentDirectoryTable.tsx#L48) | &lt;Button | Yes | UNVERIFIED | UNVERIFIED | INT-01 |
| [StudentDirectoryTable.tsx:52](../../../apps/web/src/components/workspaces/institution/StudentDirectoryTable.tsx#L52) | onClick={onToggleAddStudent} | Yes | UNVERIFIED | UNVERIFIED | INT-01 |
| [StudentDirectoryTable.tsx:58](../../../apps/web/src/components/workspaces/institution/StudentDirectoryTable.tsx#L58) | &lt;Button | Yes | UNVERIFIED | UNVERIFIED | INT-01 |
| [StudentDirectoryTable.tsx:62](../../../apps/web/src/components/workspaces/institution/StudentDirectoryTable.tsx#L62) | onClick={onOpenBulkImport} | Yes | UNVERIFIED | UNVERIFIED | BULK-01–06 |
| [StudentDirectoryTable.tsx:164](../../../apps/web/src/components/workspaces/institution/StudentDirectoryTable.tsx#L164) | &lt;button | Yes | UNVERIFIED | UNVERIFIED | INT-01 |
| [StudentDirectoryTable.tsx:166](../../../apps/web/src/components/workspaces/institution/StudentDirectoryTable.tsx#L166) | onClick={() => onShareCandidate(st)} | Yes | UNVERIFIED | UNVERIFIED | INT-01 |
| [SeekerApplicationsList.tsx:32](../../../apps/web/src/components/workspaces/seeker/SeekerApplicationsList.tsx#L32) | &lt;Link | Yes | UNVERIFIED | UNVERIFIED | JS-01, JS-02 |
| [SeekerApplicationsList.tsx:33](../../../apps/web/src/components/workspaces/seeker/SeekerApplicationsList.tsx#L33) | href="/jobs" | Yes | UNVERIFIED | UNVERIFIED | JS-01, JS-02 |
| [SeekerDigitalCvPreview.tsx:35](../../../apps/web/src/components/workspaces/seeker/SeekerDigitalCvPreview.tsx#L35) | &lt;Button | Yes | UNVERIFIED | UNVERIFIED | JS-03, JS-04 |
| [SeekerDigitalCvPreview.tsx:40](../../../apps/web/src/components/workspaces/seeker/SeekerDigitalCvPreview.tsx#L40) | onClick={onDownloadPdf} | Yes | UNVERIFIED | UNVERIFIED | JS-03, JS-04 |
| [SeekerDigitalCvPreview.tsx:47](../../../apps/web/src/components/workspaces/seeker/SeekerDigitalCvPreview.tsx#L47) | &lt;Button | Yes | UNVERIFIED | UNVERIFIED | JS-03, JS-04 |
| [SeekerDigitalCvPreview.tsx:51](../../../apps/web/src/components/workspaces/seeker/SeekerDigitalCvPreview.tsx#L51) | onClick={onPrint} | Yes | UNVERIFIED | UNVERIFIED | JS-03, JS-04 |
| [SeekerHeader.tsx:103](../../../apps/web/src/components/workspaces/seeker/SeekerHeader.tsx#L103) | &lt;Button | Yes | UNVERIFIED | UNVERIFIED | JS-01, JS-02 |
| [SeekerHeader.tsx:107](../../../apps/web/src/components/workspaces/seeker/SeekerHeader.tsx#L107) | onClick={onOpenCvPreview} | Yes | UNVERIFIED | UNVERIFIED | JS-03, JS-04 |
| [SeekerHeader.tsx:128](../../../apps/web/src/components/workspaces/seeker/SeekerHeader.tsx#L128) | &lt;Button | Yes | UNVERIFIED | UNVERIFIED | JS-01, JS-02 |
| [SeekerHeader.tsx:132](../../../apps/web/src/components/workspaces/seeker/SeekerHeader.tsx#L132) | onClick={onCompleteProfile} | Yes | UNVERIFIED | UNVERIFIED | JS-01, JS-02 |
| [SeekerOverviewTab.tsx:99](../../../apps/web/src/components/workspaces/seeker/SeekerOverviewTab.tsx#L99) | &lt;button | Yes | UNVERIFIED | UNVERIFIED | JS-01, JS-02 |
| [SeekerOverviewTab.tsx:101](../../../apps/web/src/components/workspaces/seeker/SeekerOverviewTab.tsx#L101) | onClick={() => setIsRechargeOpen(true)} | Yes | UNVERIFIED | UNVERIFIED | JS-01, JS-02 |
| [SeekerOverviewTab.tsx:145](../../../apps/web/src/components/workspaces/seeker/SeekerOverviewTab.tsx#L145) | &lt;button | Yes | UNVERIFIED | UNVERIFIED | JS-01, JS-02 |
| [SeekerOverviewTab.tsx:147](../../../apps/web/src/components/workspaces/seeker/SeekerOverviewTab.tsx#L147) | onClick={() => setIsRechargeOpen(true)} | Yes | UNVERIFIED | UNVERIFIED | JS-01, JS-02 |
| [SeekerOverviewTab.tsx:160](../../../apps/web/src/components/workspaces/seeker/SeekerOverviewTab.tsx#L160) | &lt;button | Yes | UNVERIFIED | UNVERIFIED | JS-01, JS-02 |
| [SeekerOverviewTab.tsx:162](../../../apps/web/src/components/workspaces/seeker/SeekerOverviewTab.tsx#L162) | onClick={onNavigateToApplications} | Yes | UNVERIFIED | UNVERIFIED | JS-01, JS-02 |
| [SeekerOverviewTab.tsx:211](../../../apps/web/src/components/workspaces/seeker/SeekerOverviewTab.tsx#L211) | &lt;Link | Yes | UNVERIFIED | UNVERIFIED | JS-01, JS-02 |
| [SeekerOverviewTab.tsx:212](../../../apps/web/src/components/workspaces/seeker/SeekerOverviewTab.tsx#L212) | href="/jobs" | Yes | UNVERIFIED | UNVERIFIED | JS-01, JS-02 |
| [SeekerOverviewTab.tsx:223](../../../apps/web/src/components/workspaces/seeker/SeekerOverviewTab.tsx#L223) | &lt;Link | Yes | UNVERIFIED | UNVERIFIED | JS-01, JS-02 |
| [SeekerOverviewTab.tsx:224](../../../apps/web/src/components/workspaces/seeker/SeekerOverviewTab.tsx#L224) | href="/jobs" | Yes | UNVERIFIED | UNVERIFIED | JS-01, JS-02 |
| [SeekerOverviewTab.tsx:254](../../../apps/web/src/components/workspaces/seeker/SeekerOverviewTab.tsx#L254) | &lt;Link | Yes | UNVERIFIED | UNVERIFIED | JS-01, JS-02 |
| [SeekerOverviewTab.tsx:255](../../../apps/web/src/components/workspaces/seeker/SeekerOverviewTab.tsx#L255) | href={&#96;/jobs/${job.slug \|\| job.id}&#96;} | Yes | UNVERIFIED | UNVERIFIED | JS-01, JS-02 |
| [SeekerProfileCard.tsx:24](../../../apps/web/src/components/workspaces/seeker/SeekerProfileCard.tsx#L24) | &lt;Button | Yes | UNVERIFIED | UNVERIFIED | JS-01, JS-02 |
| [SeekerProfileCard.tsx:28](../../../apps/web/src/components/workspaces/seeker/SeekerProfileCard.tsx#L28) | onClick={onEdit} | Yes | UNVERIFIED | UNVERIFIED | JS-01, JS-02 |
| [SeekerProfileForm.tsx:69](../../../apps/web/src/components/workspaces/seeker/SeekerProfileForm.tsx#L69) | &lt;form onSubmit={submitStep} className="space-y-6 rounded-2xl border border-surface-border bg-white p-5 shadow-card sm:p-8"> | Yes | UNVERIFIED | UNVERIFIED | JS-01, JS-02 |
| [SeekerProfileForm.tsx:117](../../../apps/web/src/components/workspaces/seeker/SeekerProfileForm.tsx#L117) | &lt;Button | Yes | UNVERIFIED | UNVERIFIED | JS-01, JS-02 |
| [SeekerProfileForm.tsx:120](../../../apps/web/src/components/workspaces/seeker/SeekerProfileForm.tsx#L120) | onClick={() => setConfirmingDiscard(false)} | Yes | UNVERIFIED | UNVERIFIED | JS-01, JS-02 |
| [SeekerProfileForm.tsx:124](../../../apps/web/src/components/workspaces/seeker/SeekerProfileForm.tsx#L124) | &lt;Button | Yes | UNVERIFIED | UNVERIFIED | JS-01, JS-02 |
| [SeekerProfileForm.tsx:127](../../../apps/web/src/components/workspaces/seeker/SeekerProfileForm.tsx#L127) | onClick={onCancel} | Yes | UNVERIFIED | UNVERIFIED | JS-01, JS-02 |
| [SeekerProfileForm.tsx:137](../../../apps/web/src/components/workspaces/seeker/SeekerProfileForm.tsx#L137) | &lt;Button | Yes | UNVERIFIED | UNVERIFIED | JS-01, JS-02 |
| [SeekerProfileForm.tsx:142](../../../apps/web/src/components/workspaces/seeker/SeekerProfileForm.tsx#L142) | onClick={onDownloadPdf} | Yes | UNVERIFIED | UNVERIFIED | JS-03, JS-04 |
| [SeekerProfileForm.tsx:148](../../../apps/web/src/components/workspaces/seeker/SeekerProfileForm.tsx#L148) | &lt;Button | Yes | UNVERIFIED | UNVERIFIED | JS-01, JS-02 |
| [SeekerProfileForm.tsx:151](../../../apps/web/src/components/workspaces/seeker/SeekerProfileForm.tsx#L151) | onClick={() => { | Yes | UNVERIFIED | UNVERIFIED | JS-01, JS-02 |
| [SeekerProfileForm.tsx:162](../../../apps/web/src/components/workspaces/seeker/SeekerProfileForm.tsx#L162) | &lt;Button type="button" variant="outline" onClick={() => goToStep(step - 1)}> | Yes | UNVERIFIED | UNVERIFIED | JS-01, JS-02 |
| [SeekerProfileForm.tsx:166](../../../apps/web/src/components/workspaces/seeker/SeekerProfileForm.tsx#L166) | &lt;Button type="submit" className="ml-auto"> | Yes | UNVERIFIED | UNVERIFIED | JS-01, JS-02 |
| [button.tsx:43](../../../packages/ui/src/button.tsx#L43) | &lt;button | Yes | UNVERIFIED | UNVERIFIED | — |

## Tracked source path coverage

This manifest lists tracked paths in scope. A listed path does not imply function-level review.

- apps/api/src/admin/admin.controller.ts
- apps/api/src/admin/admin.module.ts
- apps/api/src/admin/admin.service.ts
- apps/api/src/admin/broadcast.service.ts
- apps/api/src/admin/reports.service.ts
- apps/api/src/admin/sms-segment.util.ts
- apps/api/src/app.module.ts
- apps/api/src/auth/auth.controller.ts
- apps/api/src/auth/auth.module.ts
- apps/api/src/auth/auth.service.ts
- apps/api/src/auth/authorization-audit.service.ts
- apps/api/src/auth/authorization-context.ts
- apps/api/src/auth/decorators/current-user.decorator.ts
- apps/api/src/auth/decorators/public.decorator.ts
- apps/api/src/auth/email-otp.service.ts
- apps/api/src/auth/guards/feature-flag.guard.ts
- apps/api/src/auth/guards/jwt-auth.guard.ts
- apps/api/src/auth/guards/roles.guard.ts
- apps/api/src/auth/jwt.service.ts
- apps/api/src/auth/otp-generator.service.ts
- apps/api/src/auth/otp-redis.service.ts
- apps/api/src/auth/rate-limit.service.ts
- apps/api/src/auth/sms-templates.ts
- apps/api/src/auth/sms.service.ts
- apps/api/src/auth/turnstile.service.ts
- apps/api/src/bulk/bulk.controller.ts
- apps/api/src/bulk/bulk.module.ts
- apps/api/src/bulk/bulk.service.ts
- apps/api/src/bulk/saxen.d.ts
- apps/api/src/bulk/xlsx-roster.ts
- apps/api/src/cache/cache-invalidation.service.ts
- apps/api/src/cache/cache.keys.ts
- apps/api/src/cache/cache.module.ts
- apps/api/src/cache/cache.service.ts
- apps/api/src/common/http-exception.filter.ts
- apps/api/src/common/ip-normalizer.spec.ts
- apps/api/src/common/ip-normalizer.ts
- apps/api/src/common/mask.ts
- apps/api/src/common/rate-limit.exception.ts
- apps/api/src/config/alerts.ts
- apps/api/src/config/env.spec.ts
- apps/api/src/config/env.ts
- apps/api/src/config/payment-env.spec.ts
- apps/api/src/config/payment-env.ts
- apps/api/src/config/rollout.ts
- apps/api/src/config/security-headers.ts
- apps/api/src/config/sentry.ts
- apps/api/src/config/validate-env.ts
- apps/api/src/config/web-cors.ts
- apps/api/src/database/database.module.ts
- apps/api/src/database/repositories/application.repository.ts
- apps/api/src/database/repositories/audit-log.repository.ts
- apps/api/src/database/repositories/corporate-tie-up.repository.ts
- apps/api/src/database/repositories/credit-ledger.repository.ts
- apps/api/src/database/repositories/in-memory-user.repository.ts
- apps/api/src/database/repositories/inquiry.repository.ts
- apps/api/src/database/repositories/job.repository.ts
- apps/api/src/database/repositories/location.repository.ts
- apps/api/src/database/repositories/payment.repository.ts
- apps/api/src/database/repositories/placement-pipeline.repository.ts
- apps/api/src/database/repositories/privacy-erasure.repository.ts
- apps/api/src/database/repositories/profile.repository.ts
- apps/api/src/database/repositories/public-discovery.repository.ts
- apps/api/src/database/repositories/user.repository.ts
- apps/api/src/database/supabase.provider.ts
- apps/api/src/email/email.interface.ts
- apps/api/src/email/email.module.ts
- apps/api/src/email/email.service.ts
- apps/api/src/health/health.controller.ts
- apps/api/src/health/health.module.ts
- apps/api/src/instrument.ts
- apps/api/src/jobs/jobs.controller.ts
- apps/api/src/jobs/jobs.module.ts
- apps/api/src/jobs/jobs.service.ts
- apps/api/src/locations/locations.controller.ts
- apps/api/src/locations/locations.module.ts
- apps/api/src/locations/locations.service.ts
- apps/api/src/main.ts
- apps/api/src/placement/placement.controller.ts
- apps/api/src/placement/placement.module.ts
- apps/api/src/placement/placement.service.ts
- apps/api/src/profiles/institution-cms.service.ts
- apps/api/src/profiles/profiles.controller.ts
- apps/api/src/profiles/profiles.module.ts
- apps/api/src/profiles/profiles.service.ts
- apps/api/src/qstash/pdf-task.service.ts
- apps/api/src/qstash/qstash-idempotency.interceptor.ts
- apps/api/src/qstash/qstash-signature.guard.ts
- apps/api/src/qstash/qstash-webhook.controller.ts
- apps/api/src/qstash/qstash.module.ts
- apps/api/src/qstash/qstash.service.ts
- apps/api/src/queue/admin-queue-guard.ts
- apps/api/src/queue/queue.module.ts
- apps/api/src/queue/queue.service.ts
- apps/api/src/wallet/dto/wallet.dto.ts
- apps/api/src/wallet/institution-sponsorship.controller.ts
- apps/api/src/wallet/payment.service.ts
- apps/api/src/wallet/razorpay-signature.ts
- apps/api/src/wallet/razorpay.gateway.ts
- apps/api/src/wallet/razorpay.webhook.ts
- apps/api/src/wallet/sponsorship.service.ts
- apps/api/src/wallet/wallet.controller.ts
- apps/api/src/wallet/wallet.module.ts
- apps/api/src/wallet/wallet.service.ts
- apps/web/src/app/api/auth/link-phone/send/route.ts
- apps/web/src/app/api/auth/link-phone/verify/route.ts
- apps/web/src/app/api/auth/session/route.ts
- apps/web/src/app/api/bff/[...path]/route.ts
- apps/web/src/app/api/bulk/batches/[id]/route.ts
- apps/web/src/app/api/bulk/batches/file/route.ts
- apps/web/src/app/api/bulk/invites/[action]/route.ts
- apps/web/src/app/api/health/route.ts
- apps/web/src/app/api/institution/sponsorship/create-order/route.ts
- apps/web/src/app/api/institution/sponsorship/quote/route.ts
- apps/web/src/app/api/institution/sponsorship/status/route.ts
- apps/web/src/app/api/privacy/erasure/route.ts
- apps/web/src/app/api/profiles/seeker/me/pdf/route.ts
- apps/web/src/app/api/sentry-test/actions.ts
- apps/web/src/app/api/sentry-test/route.ts
- apps/web/src/app/api/wallet/balance/route.ts
- apps/web/src/app/api/wallet/create-order/route.ts
- apps/web/src/app/api/wallet/verify/route.ts
- apps/web/src/app/auth/callback/page.tsx
- apps/web/src/app/auth/verify-email/page.tsx
- apps/web/src/app/company/[id]/page.tsx
- apps/web/src/app/company/bulk-onboard/page.tsx
- apps/web/src/app/company/page.tsx
- apps/web/src/app/error.tsx
- apps/web/src/app/global-error.tsx
- apps/web/src/app/globals.css
- apps/web/src/app/how-it-works/page.tsx
- apps/web/src/app/institution/[id]/page.tsx
- apps/web/src/app/institutions/page.tsx
- apps/web/src/app/jobs/[id]/page.tsx
- apps/web/src/app/jobs/page.tsx
- apps/web/src/app/layout.tsx
- apps/web/src/app/page.tsx
- apps/web/src/app/privacy/page.tsx
- apps/web/src/app/robots.ts
- apps/web/src/app/sitemap.ts
- apps/web/src/app/workspace/page.tsx
- apps/web/src/app/workspace/workspace-role.ts
- apps/web/src/components/ClientProviders.tsx
- apps/web/src/components/auth/AuthModal.tsx
- apps/web/src/components/auth/LinkPhoneModal.tsx
- apps/web/src/components/common/ProfileQrShareCard.tsx
- apps/web/src/components/common/RoleSwitcherModal.tsx
- apps/web/src/components/common/StateDistrictPicker.tsx
- apps/web/src/components/home-marketing-actions.tsx
- apps/web/src/components/jobs/JobApplyButton.tsx
- apps/web/src/components/jobs/JobsFilterPanel.tsx
- apps/web/src/components/jobs/SaveSearchAlertModal.tsx
- apps/web/src/components/language-switcher.tsx
- apps/web/src/components/layout/Footer.tsx
- apps/web/src/components/layout/Navbar.tsx
- apps/web/src/components/privacy/ErasureRequestSection.tsx
- apps/web/src/components/social-embed.tsx
- apps/web/src/components/ui/ToastContainer.tsx
- apps/web/src/components/wallet/RechargeModal.tsx
- apps/web/src/components/wallet/useRazorpayCheckout.ts
- apps/web/src/components/wallet/useWalletBalance.ts
- apps/web/src/components/workspaces/AdminWorkspace.tsx
- apps/web/src/components/workspaces/EmployerWorkspace.tsx
- apps/web/src/components/workspaces/InstitutionWorkspace.tsx
- apps/web/src/components/workspaces/SeekerWorkspace.tsx
- apps/web/src/components/workspaces/admin/BulkEmployerOnboardPanel.tsx
- apps/web/src/components/workspaces/admin/DistrictReports.tsx
- apps/web/src/components/workspaces/admin/MsmeBroadcastConsole.tsx
- apps/web/src/components/workspaces/admin/index.ts
- apps/web/src/components/workspaces/employer/ApplicantDetailModal.tsx
- apps/web/src/components/workspaces/employer/ApplicantTable.tsx
- apps/web/src/components/workspaces/employer/CompanyBasicDetailsFields.tsx
- apps/web/src/components/workspaces/employer/CompanyGovAndSocialFields.tsx
- apps/web/src/components/workspaces/employer/CompanyProfileCard.tsx
- apps/web/src/components/workspaces/employer/CompanyProfileForm.tsx
- apps/web/src/components/workspaces/employer/EmployerHeader.tsx
- apps/web/src/components/workspaces/employer/EmployerJobList.tsx
- apps/web/src/components/workspaces/employer/EmployerOverviewTab.tsx
- apps/web/src/components/workspaces/employer/JobPostForm.tsx
- apps/web/src/components/workspaces/employer/JobPostFormFields.tsx
- apps/web/src/components/workspaces/employer/PromoteJobModal.tsx
- apps/web/src/components/workspaces/employer/WalkInQrCard.tsx
- apps/web/src/components/workspaces/employer/employerApi.ts
- apps/web/src/components/workspaces/employer/employerOnboarding.ts
- apps/web/src/components/workspaces/employer/index.ts
- apps/web/src/components/workspaces/employer/loadEmployerWorkspaceData.ts
- apps/web/src/components/workspaces/employer/useCompanyProfileState.ts
- apps/web/src/components/workspaces/employer/useEmployerWorkspace.ts
- apps/web/src/components/workspaces/employer/useJobPostFormState.ts
- apps/web/src/components/workspaces/institution/BulkUploadModal.tsx
- apps/web/src/components/workspaces/institution/BulkUploadStep1.tsx
- apps/web/src/components/workspaces/institution/BulkUploadStep1Types.ts
- apps/web/src/components/workspaces/institution/CampusQrCard.tsx
- apps/web/src/components/workspaces/institution/InstitutionCmsEditor.tsx
- apps/web/src/components/workspaces/institution/InstitutionGovernanceFields.tsx
- apps/web/src/components/workspaces/institution/InstitutionHeader.tsx
- apps/web/src/components/workspaces/institution/InstitutionOverviewTab.tsx
- apps/web/src/components/workspaces/institution/InstitutionProfileCard.tsx
- apps/web/src/components/workspaces/institution/InstitutionProfileForm.tsx
- apps/web/src/components/workspaces/institution/InviteWaveScheduler.tsx
- apps/web/src/components/workspaces/institution/PlacementDashboard.tsx
- apps/web/src/components/workspaces/institution/PublicInstitutionTabs.tsx
- apps/web/src/components/workspaces/institution/QuickAddStudentForm.tsx
- apps/web/src/components/workspaces/institution/SponsorshipCard.tsx
- apps/web/src/components/workspaces/institution/StudentDirectoryTable.tsx
- apps/web/src/components/workspaces/institution/csvParser.ts
- apps/web/src/components/workspaces/institution/index.ts
- apps/web/src/components/workspaces/institution/institutionApi.ts
- apps/web/src/components/workspaces/institution/studentUtils.ts
- apps/web/src/components/workspaces/institution/useBulkUploadState.ts
- apps/web/src/components/workspaces/institution/useInstitutionProfileState.ts
- apps/web/src/components/workspaces/institution/useInstitutionWorkspace.ts
- apps/web/src/components/workspaces/seeker/SeekerApplicationsList.tsx
- apps/web/src/components/workspaces/seeker/SeekerDemographicsFields.tsx
- apps/web/src/components/workspaces/seeker/SeekerDigitalCvPreview.tsx
- apps/web/src/components/workspaces/seeker/SeekerHeader.tsx
- apps/web/src/components/workspaces/seeker/SeekerKycAndEduFields.tsx
- apps/web/src/components/workspaces/seeker/SeekerOverviewTab.tsx
- apps/web/src/components/workspaces/seeker/SeekerProfileCard.tsx
- apps/web/src/components/workspaces/seeker/SeekerProfileForm.tsx
- apps/web/src/components/workspaces/seeker/SeekerSkillsAndPrefsFields.tsx
- apps/web/src/components/workspaces/seeker/index.ts
- apps/web/src/components/workspaces/seeker/seekerApi.ts
- apps/web/src/components/workspaces/seeker/seekerFormTypes.ts
- apps/web/src/components/workspaces/seeker/useSeekerProfileFormState.ts
- apps/web/src/components/workspaces/seeker/useSeekerWorkspace.ts
- apps/web/src/config/env.ts
- apps/web/src/context/AppContext.tsx
- apps/web/src/data/sampleCompanies.ts
- apps/web/src/data/sampleJobs.ts
- apps/web/src/data/sampleWorkspaces.ts
- apps/web/src/instrumentation.ts
- apps/web/src/lib/auth-session.ts
- apps/web/src/lib/bff.ts
- apps/web/src/lib/bulk-upload.ts
- apps/web/src/lib/client-env.ts
- apps/web/src/lib/job-mapper.ts
- apps/web/src/lib/safe-json-ld.ts
- apps/web/src/lib/safe-url.ts
- apps/web/src/lib/sentry-ai-telemetry.ts
- apps/web/src/lib/sentry-scrubber.ts
- apps/web/src/lib/supabaseClient.ts
- apps/web/src/middleware.ts
- apps/worker/src/config/env.ts
- apps/worker/src/config/lifecycle.ts
- apps/worker/src/config/observability.ts
- apps/worker/src/config/scheduler-matrix.ts
- apps/worker/src/config/sentry.ts
- apps/worker/src/config/worker-options.ts
- apps/worker/src/email/email.service.ts
- apps/worker/src/health.ts
- apps/worker/src/instrument.ts
- apps/worker/src/main.ts
- apps/worker/src/outbox/dispatch-outbox.processor.ts
- apps/worker/src/payments/expire-orders.processor.ts
- apps/worker/src/payments/gateway.ts
- apps/worker/src/payments/invoice-outbox.processor.ts
- apps/worker/src/payments/reconcile.processor.ts
- apps/worker/src/payments/refund.processor.ts
- apps/worker/src/pdf/invoice-pdf-generator.ts
- apps/worker/src/pdf/pdf-generator.ts
- apps/worker/src/pdf/templates/InvoicePdfTemplate.tsx
- apps/worker/src/pdf/templates/ProfilePdfTemplate.tsx
- apps/worker/src/processors/alerts.processor.ts
- apps/worker/src/processors/broadcast.processor.ts
- apps/worker/src/processors/import.processor.ts
- apps/worker/src/processors/invite.processor.ts
- apps/worker/src/processors/pdf.processor.ts
- apps/worker/src/processors/privacy-erasure.processor.ts
- apps/worker/src/sms/sms.service.ts
- packages/database/package.json
- packages/database/src/generated.types.ts
- packages/database/src/index.ts
- packages/database/src/rls-helper.ts
- packages/database/supabase/rollbacks/20261026300000_get_user_credit_balance.rollback.sql
- packages/database/test/credit-charge.local.test.ts
- packages/database/test/invitations-schema.test.ts
- packages/database/test/invoice.local.test.ts
- packages/database/test/locations-migration.test.ts
- packages/database/test/locations-rls.local.test.ts
- packages/database/test/money-security.local.test.ts
- packages/database/test/payment-settlement.local.test.ts
- packages/database/test/public-projections-migration.test.ts
- packages/database/test/refund.local.test.ts
- packages/database/test/rls.test.ts
- packages/database/test/sponsorship.local.test.ts
- packages/database/tsconfig.json
- packages/ui/package.json
- packages/ui/src/EmptyState.tsx
- packages/ui/src/JobsClickLogo.tsx
- packages/ui/src/SectionCard.tsx
- packages/ui/src/badge.tsx
- packages/ui/src/button.tsx
- packages/ui/src/index.ts
- packages/ui/tsconfig.json
- packages/validation/package.json
- packages/validation/src/admin.ts
- packages/validation/src/admin/broadcast.ts
- packages/validation/src/auth.ts
- packages/validation/src/bulk.ts
- packages/validation/src/contact-visibility.ts
- packages/validation/src/csv.ts
- packages/validation/src/index.ts
- packages/validation/src/institution-cms.ts
- packages/validation/src/jobs.ts
- packages/validation/src/locations.ts
- packages/validation/src/placement-fsm.ts
- packages/validation/src/placement.ts
- packages/validation/src/profiles.ts
- packages/validation/src/public-discovery.ts
- packages/validation/src/public-slug.ts
- packages/validation/src/queues.ts
- packages/validation/src/redis-config.ts
- packages/validation/src/resume.ts
- packages/validation/src/runtime-env.ts
- packages/validation/src/safe-url.ts
- packages/validation/src/scrubber.ts
- packages/validation/src/staging-tripwire.ts
- packages/validation/src/verhoeff.ts
- packages/validation/src/wallet.ts
- packages/validation/test/aadhaar-verhoeff.spec.ts
- packages/validation/test/admin.test.ts
- packages/validation/test/auth.test.ts
- packages/validation/test/bulk.test.ts
- packages/validation/test/contact-visibility.spec.ts
- packages/validation/test/csv.test.ts
- packages/validation/test/institution-cms.test.ts
- packages/validation/test/jobs.test.ts
- packages/validation/test/profiles.test.ts
- packages/validation/test/queue-retention.spec.ts
- packages/validation/test/redis-config.spec.ts
- packages/validation/test/resume.test.ts
- packages/validation/test/runtime-env.test.ts
- packages/validation/test/staging-tripwire.spec.ts
- packages/validation/test/staging-tripwire.test.ts
- packages/validation/test/wallet.test.ts
- packages/validation/tsconfig.json
- supabase/migrations/20261008000000_init_schema.sql
- supabase/migrations/20261008000001_db_schema_v1_rls.sql
- supabase/migrations/20261013000000_bulk_tasks_and_waves.sql
- supabase/migrations/20261015000000_public_profiles_and_applications_rls.sql
- supabase/migrations/20261015000001_harden_security_linter_remediations.sql
- supabase/migrations/20261016000000_audit_log_immutability.sql
- supabase/migrations/20261016000001_remediate_rls_enabled_no_policy.sql
- supabase/migrations/20261017000000_credit_ledgers_and_rls.sql
- supabase/migrations/20261017100000_payments_and_invoicing.sql
- supabase/migrations/20261017200000_institution_sponsorship_tiers.sql
- supabase/migrations/20261017300000_institution_cms_and_inquiries.sql
- supabase/migrations/20261017400000_institution_sponsorship_guards_and_rls.sql
- supabase/migrations/20261018100000_payments_hardening.sql
- supabase/migrations/20261018100001_expand_payments.sql
- supabase/migrations/20261018100002_contract_payments.sql
- supabase/migrations/20261023000000_corporate_tieups_and_placement_pipeline.sql
- supabase/migrations/20261024000000_msme_broadcast_and_district_reports.sql
- supabase/migrations/20261025000000_featured_jobs_and_search_alerts.sql
- supabase/migrations/20261025100000_atomic_job_promotion_procedure.sql
- supabase/migrations/20261025200000_jobs_full_text_search_and_ranking.sql
- supabase/migrations/20261025300000_alert_deliveries_and_job_alerts_rls.sql
- supabase/migrations/20261026000000_audit_remediation_indexes.sql
- supabase/migrations/20261026100000_atomic_application_deduction_procedure.sql
- supabase/migrations/20261026200000_atomic_contact_unlock_procedure.sql
- supabase/migrations/20261026300000_get_user_credit_balance.sql
- supabase/migrations/20261102000000_users_token_version.sql
- supabase/migrations/20261102100000_user_mutations_and_starter_credits.sql
- supabase/migrations/20261110000000_private_storage_bucket.sql
- supabase/migrations/20261110000001_lockdown_definer_functions.sql
- supabase/migrations/20261110000002_rls_pii_and_policy_fixes.sql
- supabase/migrations/20261110000003_dpdp_erasure_model.sql
- supabase/migrations/20261110000004_prohibit_truncate.sql
- supabase/migrations/20261110000005_prohibit_truncate_invoker.sql
- supabase/migrations/20261110000006_index_foreign_keys.sql
- supabase/migrations/20261110000007_reset_views_security_invoker.sql
- supabase/migrations/20261115000000_public_slugs.sql
- supabase/migrations/20261115100000_public_views_and_rpc_slugs.sql
- supabase/migrations/20261118080000_add_institution_is_published.sql
- supabase/migrations/20261118085644_public_api_projection_reads.sql
- supabase/migrations/20261119000000_allow_email_first_users.sql
- supabase/migrations/20261119100000_bulk_invitations_email_support.sql
- supabase/migrations/20261121000100_money_schema.sql
- supabase/migrations/20261121000200_money_security.sql
- supabase/migrations/20261121000300_wallet_settlement.sql
- supabase/migrations/20261121000400_sponsorship.sql
- supabase/migrations/20261121000500_refunds_invoices.sql
- supabase/migrations/20261122130000_search_jobs_invoker_hardening.sql
- supabase/migrations/20261126000100_harden_public_views.sql
- supabase/migrations/20261126000200_least_privilege_db_roles.sql
- supabase/migrations/20261127000100_invite_claim_and_language.sql
- supabase/migrations/20261127100000_locations_reference_tables.sql
- supabase/migrations/20261127100100_profiles_jobs_location_refs.sql
- supabase/migrations/20261128000000_private_bucket_allow_pdf.sql
- supabase/migrations/20261128100000_dpdp_erasure_requests.sql
- supabase/migrations/20261129000000_qstash_deliveries.sql
- supabase/migrations/20261129100000_dispatch_outbox.sql
- supabase/migrations/20261130000000_jobs_performance_indexes.sql
