# Wave 1 A1 requirement coverage

Reviewed cached `origin/integration/staging` at `f243207`. This matrix covers 41 launch-scope PRD rows, additional staging journey requirements, and deferred requirements. `DONE` means implementation was identified in source for the stated scope. `PARTIAL` means a missing part, broken path, or source evidence too narrow to establish the full requirement. `MISSING` means the requested user-facing capability was not found. All runtime and deployment results remain `UNVERIFIED`.

## MVP, Full extras and Hindi

| ID | Scope | Status | Source evidence and verification gap |
| --- | --- | --- | --- |
| AUTH-01 | MVP | DONE | `apps/api/src/auth/auth.controller.ts` exposes phone OTP send and verify. `apps/web/src/components/auth/AuthModal.tsx:158,374–387` sends and verifies OTP, then sets the BFF session. Provider acknowledgements and staging phone sign-in remain unverified. |
| AUTH-02 | MVP | DONE | `packages/validation/src/auth.ts` defines role schemas. `apps/web/src/app/workspace/workspace-role.ts` separates employer, institution, admin and seeker routing. Account provisioning per role remains unverified. |
| AUTH-03 | MVP | PARTIAL | `apps/api/src/auth/otp-redis.service.ts` and `auth/turnstile.service.ts` contain throttles and bot checks. A complete journey confirming per-number, device and IP limits behind Railway proxy and showing budget alerts remains unverified. |
| AUTH-04 | MVP | DONE | `apps/api/src/auth/auth.controller.ts` and `apps/web/src/app/auth/verify-email/page.tsx` implement email verification. Mailbox binding and actual resend delivery remain unverified. |
| AUTH-05 | MVP | PARTIAL | `apps/api/src/auth/guards`, repository scoping, and the cases represented by `apps/api/test/authorization-audit.spec.ts` provide implementation evidence. Controller-by-controller tenant behavior and privileged DB boundaries remain unverified. |
| AUTH-06 | MVP | PARTIAL | `apps/api/src/auth/auth.controller.ts:151–153` exposes revocation. `apps/web/src/context/AppContext.tsx:159–160` ignores all-devices sign-out. |
| AUTH-07 | Hindi launch | PARTIAL | `apps/web/messages/{en,hi}.json` and `apps/web/test/ticket-t12-multilingual-routing.test.ts` provide bilingual and first-response evidence. Hardcoded accessible labels remain at `EmployerJobList.tsx:75–76`. Native speaker review, accessible flows and PDF rendering remain unverified. |
| JS-01 | MVP | DONE | `packages/validation/src/profiles.ts` and `apps/api/src/profiles/profiles.service.ts` support student and individual profiles. Imported student linkage remains unverified. |
| JS-02 | MVP | PARTIAL | `apps/web/src/components/workspaces/seeker/SeekerProfileForm.tsx` and `useSeekerProfileFormState.ts` implement profile steps. `apps/api/test/profiles.e2e-spec.ts` exists. Photo and location persistence across the complete form remain unverified. |
| JS-03 | MVP | DONE | `apps/web/src/app/api/profiles/seeker/me/pdf/route.ts`, `apps/worker/src/processors/pdf.processor.ts`, and `apps/api/test/resume-generate-authz.spec.ts` cover the download, worker and owner path in source. First generation, storage, locale glyphs and repeat retrieval remain unverified. |
| JS-04 | Full | MISSING | `apps/web/src/components/workspaces/seeker/SeekerDigitalCvPreview.tsx` and the profile editor exist. A complete user-facing builder with template selection was not found. |
| JS-05 | MVP | PARTIAL | `apps/api/src/jobs/jobs.service.ts` maps application records and dispatches interview invitations through the server at line 700. Complete platform-message handling and contact data isolation across exports, PDF and telemetry remain unverified. |
| JS-06 | MVP | DONE | `packages/validation/src/profiles.ts` and `apps/web/src/components/workspaces/seeker/SeekerKycAndEduFields.tsx` include optional APAAR input. Consent and persistence remain unverified. |
| JS-07 | D3 | PARTIAL | `packages/validation/src/profiles.ts` accepts Aadhaar last four digits and `apps/api/test/bulk.e2e-spec.ts` includes Aadhaar intake coverage. Consent, legacy input handling and redaction need complete verification. |
| JS-08 | MVP tags | DONE | `apps/web/src/components/workspaces/seeker/SeekerSkillsAndPrefsFields.tsx` and shared profile schemas provide skills input. Job Work matching stays P3. |
| EMP-01 | MVP | PARTIAL | `apps/web/src/components/workspaces/employer/CompanyProfileForm.tsx` and `packages/validation/src/profiles.ts` provide business editing and shared validation. The complete registration-location, logo and company photo journey remains unverified. |
| EMP-02 | MVP | DONE | `apps/web/src/app/company/[id]/page.tsx` and `apps/web/test/public-slugs-rendered-html.test.ts` provide public profile and SSR evidence. Anonymous live-data, metadata and crawler checks remain unverified. |
| EMP-03 | MVP | DONE | `apps/web/src/components/common/ProfileQrShareCard.tsx` and `EmployerWorkspace`'s `WalkInQrCard` provide sharing and QR components. Decode and anonymous visit remain unverified. |
| EMP-04 | Full | PARTIAL | `apps/web/src/components/social-embed.tsx` is not mounted by the public pages. `CompanyGovAndSocialFields.tsx:54–62` already collects employer social URLs. Institution fields and rendering are missing. |
| EMP-05 | MVP | PARTIAL | `EmployerWorkspace.tsx` offers profile, jobs and applicants. `EmployerJobList.tsx:71–96` lacks edit, close or delete, and `/api/bff` does not expose the existing lifecycle routes. |
| JOB-01 | MVP | DONE | `JobPostForm.tsx`, `jobs.controller.ts:45–49`, and `apps/web/test/employer-onboarding-jobs.test.ts` provide creation and role-gate evidence. All job categories and publication timing remain unverified. |
| JOB-02 | MVP | DONE | `apps/web/src/app/jobs/page.tsx`, `apps/web/src/app/jobs/[id]/page.tsx`, `apps/api/src/jobs/jobs.service.ts`, and `apps/api/test/public-job-discovery.e2e-spec.ts` provide discovery, search and structured-data evidence. Live FTS, indexing and latency remain unverified. |
| JOB-03 | MVP | PARTIAL | `JobApplyButton.tsx`, `SeekerApplicationsList.tsx`, and `jobs.controller.ts:131–156` expose the principal paths. The stage BFF mismatch blocks the requested placement route and durable user notifications are missing. |
| JOB-04 | MVP | PARTIAL | `apps/web/src/components/workspaces/AdminWorkspace.tsx` offers a moderation surface. The complete report submission and admin resolution flow was not established. |
| BULK-01 | MVP | DONE | `apps/web/src/components/workspaces/institution/BulkUploadModal.tsx`, `BulkEmployerOnboardPanel.tsx`, and `apps/api/test/fixtures/bulk-roster.xlsx` provide upload and spreadsheet coverage evidence. Real CSV/XLSX import remains unverified. |
| BULK-02 | MVP | DONE | `apps/api/src/bulk/bulk.controller.ts`, `apps/worker/src/processors/import.processor.ts`, and `apps/api/test/bulk-ownership.e2e-spec.ts` cover row validation and error-report handling in source. DB and private storage behavior remain unverified. |
| BULK-03 | MVP | DONE | `apps/api/src/bulk/bulk.service.ts` exposes separate import and invite operations. `apps/worker/src/processors/invite.processor.ts:464` sends inside recipient processing and worker coverage includes invite idempotency. SMS counts, cost preview and activation remain unverified. |
| BULK-04 | MVP | PARTIAL | The import processor and UI progress path exist. No current 50,000-row run with safe retry and measured public-site load was verified. |
| BULK-05 | MVP | DONE | `apps/worker/src/processors/import.processor.ts` and `apps/api/src/bulk/bulk.service.ts` carry source attribution. All import roles and retry retention remain unverified. |
| BULK-06 | MVP | PARTIAL | `apps/api/src/bulk/bulk.controller.ts` permits authorized import roles. A complete delegated, named-institution import path remains unverified. |
| INT-01 | MVP | PARTIAL | `InstitutionProfileForm.tsx` and `profiles.controller.ts` provide workspace editing. Public profile social fields are unavailable. `apps/web/src/app/institutions/page.tsx:79–92` requests a directory route without a matching API decorator and can display sample institutions. |
| MSME-01 | MVP | DONE | `apps/web/src/app/company/bulk-onboard/page.tsx`, `BulkEmployerOnboardPanel.tsx`, and `apps/web/test/msme-bulk-onboard-gate.test.ts` cover the web role gate. Live role and data isolation remain unverified. |
| MSME-02 | MVP | DONE | `packages/validation/src/profiles.ts` and `BulkEmployerOnboardPanel.tsx` carry ownership and size fields. Classification persistence and filters remain unverified. |
| ADM-01 | MVP | PARTIAL | `apps/api/src/admin/admin.controller.ts` exposes admin reads and mutations. `AdminWorkspace.tsx:145,175,274` shows sample business metrics and directory entries. |
| ADM-02 | Full | PARTIAL | `apps/api/src/admin/reports.service.ts` supplies analytics. `AdminWorkspace.tsx:175` substitutes sample business counts when analytics are absent. District reporting still has fallback totals. |
| ADM-03 | MVP | PARTIAL | `apps/api/src/admin/admin.service.ts:287` appends export audits. `apps/api/test/audit-log-persistence.e2e-spec.ts` and `apps/worker/test/audit-migrations.spec.ts` exist. Append-only enforcement for each required mutation and role remains unverified. |
| ADM-04 | MVP | DONE | `apps/api/src/admin/admin.controller.ts:87–95` and `apps/api/test/admin-export.e2e-spec.ts` cover admin export and audit paths. Staging role and data checks remain unverified. |
| ADM-05 | MVP | PARTIAL | `apps/api/src/auth/otp-redis.service.ts:690` tracks spend and `apps/api/src/config/alerts.ts:14` logs an alert. Operator view completeness, invite spend and staging alert delivery remain unverified. |
| NOT-01 | MVP | PARTIAL | `apps/api/src/auth/sms.service.ts`, `apps/worker/src/sms/sms.service.ts`, and `apps/api/test/dlt-sms-templates-safeguards.spec.ts` provide provider integration evidence. DLT registration and handset delivery remain unverified. |
| NOT-02 | MVP | PARTIAL | `apps/api/src/email/email.service.ts` and `apps/worker/test/email-sms.spec.ts` cover provider dispatch. Each required product event and its delivery acknowledgement need direct evidence. |
| NOT-03 | MVP | PARTIAL | `apps/api/src/admin/admin.controller.ts:99–108` exposes notification actions. `admin.service.ts:57,324–334` stores process-local records and the web centre is missing. |

## Additional staging journeys and scope decisions

The PRD phases are preserved below. The runbook requests verification of existing P2 surfaces and calls some of them launch blockers. The client decisions explicitly gate the placement dashboard and call wallet messaging P2. Confirm which gates the launch is supposed to enable before changing their defaults.

| ID | PRD scope | Status | Source evidence and release question |
| --- | --- | --- | --- |
| INT-02 | P2 | PARTIAL | Public institution tabs and CMS editor exist. Paid staging journey scope and end-to-end editor behavior remain unverified. |
| INT-03 | P2 | DONE | Public inquiry fetch and BFF-backed owner management exist, with `apps/api/test/inquiry-audit.spec.ts`. Runtime audit append and status updates remain unverified. |
| INT-04 | P2 and explicitly gated | PARTIAL | Public profile sharing, student views and placement pipeline code exist. `PlacementDashboard.tsx:295–347` only updates local state. The BFF stage route disagrees with `placement.controller.ts:58`. Launch expectations for opening the dashboard and WhatsApp sharing need confirmation. |
| INT-05 | P2 | PARTIAL | Staging branch includes sponsorship status and quick-add changes. Verify current-student attachment, payment/grant state and expiry before calling the paid path ready. |
| MSME-03 | P2 | PARTIAL | `MsmeBroadcastConsole.tsx` and admin broadcast routes exist. Recipient isolation, quoting and actual sends remain unverified. |
| MSME-04 | P2 | PARTIAL | `DistrictReports.tsx:20–33` includes fallback data and the district BFF route differs from `admin.controller.ts:170`. |
| JOB-05 | P2 | PARTIAL | `PromoteJobModal.tsx` and `jobs.controller.ts:119` cover source entry points. Payment and flag-gated ordering remain unverified. |
| JOB-06 | P2 | PARTIAL | `SaveSearchAlertModal.tsx:39` and `jobs.controller.ts:74,84` expose saving and retrieving. The BFF only permits POST, and dispatch remains unverified. |
| WAL-01 | P2 | PARTIAL | Ledger and balance paths exist in wallet and SQL. Atomicity and reconciliation remain under A5 review. |
| WAL-02 | P2 | PARTIAL | Wallet balance and application charging exist. Verify ten free applications, then the expected eleventh-attempt result with the wallet gate enabled. |
| WAL-03 | P2 | PARTIAL | `api/wallet/create-order/route.ts` and `api/wallet/verify/route.ts` forward checkout operations. Provider and invoice journeys remain under A5 review. |
| WAL-04 | P2 | PARTIAL | Wallet costs and sponsorship tier data exist. Operator configuration and propagation through charging remain unverified. |
| WAL-05 | P2 | PARTIAL | `api/institution/sponsorship` contains status, quote and order routes. The rate boundaries, attached student counts and receipt remain unverified. |
| WAL-06 | D6 | PARTIAL | Refund and expiry rules require payment review. Their persistence and financial adjustment remain unverified. |

## Deferred scope

These requirements stay deferred under the repository phase rule. The table records phase only. Existing schema coverage and feature availability were not audited against these requirements.

| ID | PRD phase | Requirement |
| --- | --- | --- |
| EMP-06 | P3 | Guided business email setup |
| EMP-07 | P3 | Audit and GST reminders |
| INT-06 | P2 | Agency candidate lists and employer submissions |
| INT-07 | P3 | Institution custom domain |
| MSME-05 | P3 | Scheme and incentive eligibility |
| MSME-06 | P3 | Hiring compliance for subsidized businesses |
| GEO-01 | P3 | Business location node |
| GEO-02 | P3 | Candidate location node |
| GEO-03 | P3 | Radius search and map |
| GEO-04 | P3 | Candidate intimations |
| GEO-05 | P3 | Nearby business search and pinning |
| GEO-06 | P3 | Geo interaction audit trail |
| JW-01 | P3 | Job Work task posting |
| JW-02 | P3 | Job Work matching and assignment |
| JW-03 | P3 | Job Work status flow |
| JW-04 | P3 | Job Work service fee and payment release |
| NOT-04 | P3 | Web push notifications |
