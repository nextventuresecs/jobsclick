-- Migration: 20261223190000_least_privilege_grants_catchup.sql
-- HUMAN REVIEW REQUIRED (per AGENTS.md: RLS/grants migrations require human approval before applying)
-- Description: ADR 0002 / AUTHZ-12 catch-up grants for tables added after
--              20261126000200_least_privilege_db_roles.sql.
--              Keeps PUBLIC, anon, and authenticated strictly deny-all on base tables.

BEGIN;

-- Reference location tables (read-only for runtime workloads)
GRANT SELECT ON public.states, public.districts, public.pincodes
  TO jobsclick_api, jobsclick_worker;

-- Workspace activity tables (API-owned)
GRANT SELECT, INSERT, UPDATE, DELETE ON
  public.workspace_saved_jobs,
  public.workspace_messages,
  public.workspace_reads
TO jobsclick_api;

-- DPDP privacy erasure tracking
GRANT SELECT, INSERT, UPDATE ON
  public.privacy_erasure_requests,
  public.resume_pdf_erasure
TO jobsclick_api, jobsclick_worker;

-- Outbox & webhook delivery tracking
GRANT SELECT, INSERT, UPDATE ON
  public.qstash_deliveries,
  public.dispatch_outbox
TO jobsclick_api, jobsclick_worker;

-- Institution registration drafts (email-first active; phone-first legacy read/write kept scoped)
GRANT SELECT, INSERT, UPDATE, DELETE ON
  public.institution_email_registration_drafts,
  public.institution_registration_drafts
TO jobsclick_api;

-- Note: RPC EXECUTE grants for post-Nov-26 functions (rpc_submit_free_application,
-- rpc_submit_paid_application, rpc_*_dispatch_outbox, register_institution_email_step,
-- claim/complete/release_qstash_delivery) should be verified against exact function
-- signatures in the target Postgres instance during human review before applying.

COMMIT;
