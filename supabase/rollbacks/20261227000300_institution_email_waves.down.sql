-- Rollback: 20261227000300_institution_email_waves.down.sql
-- Only run on disposable DBs or after confirming no email-only waves are queued/processing.

BEGIN;

DROP FUNCTION IF EXISTS public.claim_pending_email_invitations(uuid, uuid, integer);
DROP FUNCTION IF EXISTS public.rpc_create_email_invite_wave_with_outbox(uuid, uuid, uuid, integer);
DROP INDEX IF EXISTS public.invitations_email_only_pending_idx;
ALTER TABLE public.invite_waves DROP COLUMN IF EXISTS channel;

NOTIFY pgrst, 'reload schema';

COMMIT;
