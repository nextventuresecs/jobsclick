-- Migration: 20261227000300_institution_email_waves.sql
-- BULK-02, BULK-03 (#178). Controlled zero-SMS-cost email-only student invite waves.
-- HUMAN REVIEW REQUIRED (per AGENTS.md: alters invite_waves, SECURITY DEFINER RPCs, grants).
-- Keeps PUBLIC, anon, authenticated strictly deny-all (ADR 0002).

BEGIN;

ALTER TABLE public.invite_waves
  ADD COLUMN channel text NOT NULL DEFAULT 'sms' CHECK (channel IN ('sms', 'email'));

CREATE INDEX invitations_email_only_pending_idx
  ON public.invitations (batch_id, created_at, id)
  WHERE phone IS NULL AND email IS NOT NULL AND status = 'pending';

CREATE OR REPLACE FUNCTION public.rpc_create_email_invite_wave_with_outbox(
  p_wave_id uuid,
  p_created_by uuid,
  p_batch_id uuid,
  p_wave_size integer
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  payload_id uuid;
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM public.bulk_import_batches b
    JOIN public.users actor ON actor.id = p_created_by AND actor.status = 'active'
    WHERE b.id = p_batch_id
      AND b.entity_type = 'student'
      AND b.status = 'completed'
      AND (
        actor.role = 'admin'
        OR (actor.role = 'intermediary' AND b.created_by = actor.id)
      )
  ) THEN
    RAISE EXCEPTION USING ERRCODE = '22023', MESSAGE = 'EMAIL_STUDENT_BATCH_REQUIRED';
  END IF;

  payload_id := public.rpc_create_invite_wave_with_outbox(
    p_wave_id,
    p_created_by,
    p_batch_id,
    p_wave_size,
    0,
    0
  );
  UPDATE public.invite_waves w
  SET channel = 'email'
  WHERE w.id = p_wave_id;

  RETURN payload_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.claim_pending_email_invitations(
  p_batch_id uuid,
  p_wave_id uuid,
  p_limit integer
)
RETURNS TABLE (id uuid, email text, language varchar(8))
LANGUAGE sql
SECURITY DEFINER
SET search_path = ''
AS $$
  WITH picked AS (
    SELECT i.id
    FROM public.invitations i
    JOIN public.invite_waves w
      ON w.id = p_wave_id
     AND w.batch_id = i.batch_id
     AND w.channel = 'email'
    JOIN public.bulk_import_batches b
      ON b.id = i.batch_id
     AND b.entity_type = 'student'
     AND b.status = 'completed'
    WHERE i.batch_id = p_batch_id
      AND i.status = 'pending'
      AND w.status = 'processing'
      AND i.phone IS NULL
      AND i.email IS NOT NULL
    ORDER BY i.created_at, i.id
    LIMIT greatest(0, least(coalesce(p_limit, 0), 5000))
    FOR UPDATE OF i SKIP LOCKED
  )
  UPDATE public.invitations i
  SET status = 'sending',
      claimed_at = now(),
      claimed_by_wave_id = p_wave_id
  FROM picked
  WHERE i.id = picked.id
  RETURNING i.id, i.email::text, i.language;
$$;

REVOKE ALL ON FUNCTION public.rpc_create_email_invite_wave_with_outbox(uuid, uuid, uuid, integer)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.rpc_create_email_invite_wave_with_outbox(uuid, uuid, uuid, integer)
  TO service_role, jobsclick_api;

REVOKE ALL ON FUNCTION public.claim_pending_email_invitations(uuid, uuid, integer)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.claim_pending_email_invitations(uuid, uuid, integer)
  TO service_role, jobsclick_worker;

NOTIFY pgrst, 'reload schema';

COMMIT;
