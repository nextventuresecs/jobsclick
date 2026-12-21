# A3 Web, API, queue and DB linkage

Source reviewed at `f243207` from the cached `origin/integration/staging` ref. Findings below describe reachable code paths or missing links in that revision. Runtime verification, deployed flags, provider receipts, migration application and generated-type parity remain UNVERIFIED.

## Findings

| ID | Severity | Area | File:line | Evidence and impact | Smallest fix | Status |
| --- | --- | --- | --- | --- | --- | --- |
| A3-01 · BULK-03 / MSME-01 | P0 | MSME invitation waves | `apps/api/src/bulk/bulk.controller.ts:108`, `:114`; `apps/web/src/components/workspaces/admin/BulkEmployerOnboardPanel.tsx:140` | MSME can upload employer batches. Preview and schedule accept admin and intermediary only, and the MSME panel has no wave controls. J4 cannot proceed from import to MSME-managed invitations. | Reuse the institution wave controls and enforce MSME employer-batch ownership and scope in both controller and service. | OPEN |
| A3-02 · INT-04 | P0 | Placement stage persistence (P2 gated) | `apps/web/src/components/workspaces/institution/PlacementDashboard.tsx:296`, `:328`; `apps/web/src/components/workspaces/InstitutionWorkspace.tsx:202`; `apps/web/src/app/api/bff/[...path]/route.ts:43`; `apps/api/src/placement/placement.controller.ts:58` | Advance/reject updates React state only. The BFF would also reject the controller's `PATCH /placement/pipeline/:id/stage`. A refresh loses the apparent update. | Wire both controls to the existing mutation and update local state after server success. Correct the exact allowlist path and preserve the P2 gate. | OPEN |
| A3-03 · JOB-03 / INT-04 | P0 | Application-to-placement linkage (P2 gated) | `apps/api/src/jobs/jobs.service.ts:403`, `:440`; `apps/api/src/placement/placement.service.ts:399`, `:499` | Direct apply creates `applications`. Institution placement reads `placement_applications`, whose traced insert belongs to candidate sharing. No migration bridges the two. J2 cannot assert placement for a direct open-job application. | Decide how an open job without a tie-up maps to a placement row, then persist the association alongside the application once scope is approved. | OPEN |
| A3-04 · JOB-01 / JOB-02 / INT-04 | P0 | Institution-exclusive jobs (requested J2/J4, scope needs confirmation) | `packages/validation/src/jobs.ts:66`; `apps/api/src/jobs/jobs.service.ts:221`, `:260`, `:328`, `:403` | The posting schema carries no institution or tie-up target. Public list/detail and apply have no membership-aware eligibility step for this feature. The required exclusive listing cannot be expressed. | Resolve release scope and visibility policy before adding targeted posting and consistent list, detail and apply checks. | OPEN |
| A3-05 · NOT-03 / JOB-03 | P1 | Application status notifications | `apps/api/src/admin/admin.controller.ts:99`, `:108`; `apps/api/src/admin/admin.service.ts:57`, `:322`; `apps/api/src/jobs/jobs.service.ts:525` | Status is persisted for the seeker list. There is no status dispatch in the traced service. Notification endpoints read a process-local map, which creates a welcome item on first read. No web client for notifications was found. | Use durable actor-scoped notification storage and emit the actual event from the status mutation. Wire the list and read path through approved BFF routes with UI scope resolved. | OPEN |
| A3-06 · MSME-04 | P1 | District reports | `apps/web/src/app/api/bff/[...path]/route.ts:46`; `apps/api/src/admin/admin.controller.ts:170`; `apps/web/src/components/workspaces/AdminWorkspace.tsx:304`; `apps/web/src/components/workspaces/admin/DistrictReports.tsx:20`, `:33` | Reports tab displays hardcoded district totals because the parent supplies no data. BFF route uses `/districts` while API uses `/district-employment`. | Pass live API results through the correct BFF path, remove demo defaults and expose request errors using existing UI conventions. | OPEN |
| A3-07 · JOB-01 | P1 | Employer job maintenance | `apps/web/src/components/workspaces/employer/EmployerJobList.tsx:81`, `:92`; `apps/web/src/app/api/bff/[...path]/route.ts:26`; `apps/api/src/jobs/jobs.controller.ts:102`, `:113` | Job list has view and review actions. BFF does not route the API's update/delete methods. J4 cannot edit or close via the existing workspace. | Match exact API methods and wire job maintenance controls once UI-freeze interpretation is agreed. | OPEN |
| A3-08 · BULK-02 | P1 | Import error-report download | `apps/api/src/bulk/bulk.controller.ts:97`; `apps/web/src/app/api/bulk/batches/[id]/route.ts:11`; `apps/web/src/components/workspaces/institution/BulkUploadModal.tsx:158` | Authorized API route exists. No corresponding Next route or browser caller found. The institution journey cannot download row-level errors. | Add a narrow same-origin download route and bind report availability to the batch result. | OPEN |
| A3-09 · ADM-02 | P1 | Admin business data | `apps/web/src/components/workspaces/AdminWorkspace.tsx:145`, `:175`, `:274` | Businesses list and tab count always use sample companies. An unavailable analytics count also falls back to demo values. | Load authorized live rows and counts. Use explicit empty/error states with existing layout. | OPEN |
| A3-10 · JOB-06 / WAL-01 / WAL-03 / WAL-04 | P1 | Alert and wallet browser route gaps | `apps/web/src/app/api/bff/[...path]/route.ts:29`, `:49`; `apps/api/src/jobs/jobs.controller.ts:84`; `apps/api/src/wallet/wallet.controller.ts:67`, `:146`, `:218` | Alert creation is wired, but alert listing and wallet cost, invoice-list and transaction-list routes have no traced browser proxy. Invoice HTML, balance and checkout already have separate proxy routes. | Expose only routes needed by actual in-scope screens; preserve established payment-review and feature gates. | OPEN |
| A3-11 · BULK-01–05 | P1 | Queue acknowledgement with durable outbox | `apps/api/src/bulk/bulk.service.ts:268`, `:429`, `:641` | Immediate enqueue failure surfaces `QUEUE_UNAVAILABLE` on the ordinary persisted-import path. With `OUTBOX_DURABLE_DISPATCH` enabled, the import and invite branches can return acceptance after an immediate enqueue failure. The invite branch reports `dispatched` even though the record is awaiting outbox delivery. Applicable staging setting and delivery remain unknown. | Clarify whether the client contract allows durable acceptance, then align response state with actual queue acknowledgement. | UNVERIFIED |

## Source traceability

### Employer and seeker application

`JobApplyButton` → `POST /api/bff/jobs/:id/apply` → `JobsController` (job seeker/admin) → `JobsService.applyToJob` → active/expiry/duplicate checks → wallet application deduction → `ApplicationRepository.create` → `applications`.

`ApplicantTable` and `employerApi` → `GET /api/bff/jobs/:id/applications` / `PUT /api/bff/jobs/applications/:id/status` → employer/admin endpoint → actor-scoped application repository → `applications` → seeker `GET /api/bff/jobs/applications/my`. Applicant response projection in `jobs.service.ts` omits phone and email. Notification event is missing. Interview invite has a distinct `POST` BFF and matching employer/admin controller route. Actual provider and isolation checks are UNVERIFIED.

### Institution placement and sponsorship

`PlacementDashboard` → `GET /api/bff/placement/pipeline` → `PlacementController` → `PlacementService.getPipeline` → role/tenant-scoped repository queries → `placement_applications` from `20261023000000_corporate_tieups_and_placement_pipeline.sql`. Stage writes stop at browser state. Student application and candidate-sharing rows are independent. Client decisions line 26 explicitly gates placement as P2.

Payment capture → settlement/activation in `20261121000400_sponsorship.sql` → `private_payments.claim_seats` at line 206 for already-imported profiles. Later imports call `rpc_claim_sponsorship_seats` in `apps/worker/src/processors/import.processor.ts:327`. Quick-add uses the repository RPC at `apps/api/src/database/repositories/profile.repository.ts:575` and reads the updated profile afterward. The prior claim of no seat attachment caller is outdated at this ref. Actual payment and expiry behavior is UNVERIFIED.

### Bulk onboarding

`BulkUploadModal` or `BulkEmployerOnboardPanel` → `/api/bulk/batches/file` (explicit multipart BFF) → `BulkController` role guard → `BulkService` → private intake storage and `bulk_import_batches` → BullMQ import processor → invited users with `source` and tenant-linked profiles → batch-scoped invitations and private diagnostics.

Institution preview/schedule uses `/api/bulk/invites/{preview,schedule}` → `BulkService.previewInviteWave` (completed batch and scoped pending count) → `invite_waves` / BullMQ → per-recipient send in `invite.processor.ts:333`, `:464` → recipient status → auth service invited-to-active transition. The prior one-SMS-per-chunk claim is contradicted by the per-recipient send loop. Historic delivery, worker replay and provider acknowledgements are UNVERIFIED.

### Public and authenticated calls

| Caller | Source classification |
| --- | --- |
| `AuthModal`, `auth/callback`, `auth/verify-email` | Dedicated unauthenticated OTP/OAuth/email exchanges. Auth flow changes require human review. |
| `StateDistrictPicker` | Public location data. Browser API URL fallback needs staging validation. |
| `PublicInstitutionTabs` | Unauthenticated public inquiry submission. Read or write of private inquiry status uses separate authenticated routes. |
| `InstitutionCmsEditor` | Public CMS read accepts the API URL. Authenticated CMS write, inquiry list and status call same-origin BFF via `institutionApi.ts`. |
| `useSeekerWorkspace` | Recommendations use public jobs list; failure is swallowed at line 84. Private seeker reads and writes use BFF helper calls. |
| Privacy erasure | `ErasureRequestSection` → `/api/privacy/erasure` → `POST /privacy/request-deletion`. Catchall BFF omission is expected for this dedicated route. Durable erasure processing remains UNVERIFIED. |

## Verification remaining

- Fresh database bootstrap, migration order and generated DB type parity. CI declares bootstrap, catalog and PostgREST checks in `.github/workflows/ci.yml`; this report contains no fresh run result.
- Full row-by-row role, queue contract and cache audit. The traced jobs paths invalidate employer-job caches after application and status writes. Staging cache configuration and cross-process invalidation are UNVERIFIED.
- UI journeys J1–J5, DB records, first-login activation, private error-report download and provider receipts. Security findings and runtime verification belong to the corresponding reports.
