-- ==============================================================================
-- Migration: 20261225120000_atomic_feature_and_unlock_idempotency.sql
-- Purpose:
--   1. Unify promote_job_with_ledger onto the wallet advisory lock, empty search_path,
--      UUID actor_id, dynamic ledger balance via private_payments.get_balance,
--      and reject already-featured jobs (JOB_ALREADY_FEATURED).
--   2. Reject already-unlocked (employer, seeker) contacts in unlock_contact_with_ledger
--      (CONTACT_ALREADY_UNLOCKED).
-- ==============================================================================

DROP FUNCTION IF EXISTS public.promote_job_with_ledger(uuid, uuid, integer, integer);
CREATE OR REPLACE FUNCTION public.promote_job_with_ledger(
  p_user_id uuid,
  p_job_id uuid,
  p_duration_days integer,
  p_cost integer
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_current_balance bigint;
  v_is_featured boolean;
  v_current_expiry timestamptz;
  v_new_expiry timestamptz;
  v_ledger_id uuid;
  v_job_employer_id uuid;
  v_user_role text;
BEGIN
  IF p_user_id IS NULL THEN
    RAISE EXCEPTION 'USER_ID_REQUIRED' USING ERRCODE = 'P0004';
  END IF;

  IF p_job_id IS NULL THEN
    RAISE EXCEPTION 'JOB_ID_REQUIRED' USING ERRCODE = 'P0004';
  END IF;

  IF p_duration_days IS NULL OR p_duration_days <= 0 THEN
    RAISE EXCEPTION 'INVALID_DURATION' USING ERRCODE = 'P0004';
  END IF;

  IF p_cost IS NULL OR p_cost <= 0 THEN
    RAISE EXCEPTION 'INVALID_COST' USING ERRCODE = 'P0004';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM public.users WHERE id = p_user_id) THEN
    RAISE EXCEPTION 'USER_NOT_FOUND' USING ERRCODE = 'P0002';
  END IF;

  -- Serialize all wallet mutations for this user within the transaction
  PERFORM pg_advisory_xact_lock(hashtextextended(p_user_id::text, 0));

  -- Lock and retrieve the job record to serialize promotion requests
  SELECT employer_id, is_featured, featured_until
    INTO v_job_employer_id, v_is_featured, v_current_expiry
  FROM public.jobs
  WHERE id = p_job_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'JOB_NOT_FOUND' USING ERRCODE = 'P0002';
  END IF;

  SELECT role::text INTO v_user_role FROM public.users WHERE id = p_user_id;
  IF v_job_employer_id <> p_user_id AND (v_user_role IS NULL OR v_user_role NOT IN ('admin', 'msme_admin')) THEN
    RAISE EXCEPTION 'FORBIDDEN_PROMOTION' USING ERRCODE = 'P0003';
  END IF;

  -- Never charge again for an already-featured job
  IF COALESCE(v_is_featured, false) AND v_current_expiry IS NOT NULL AND v_current_expiry > now() THEN
    RAISE EXCEPTION 'JOB_ALREADY_FEATURED' USING ERRCODE = 'P0009';
  END IF;

  v_current_balance := private_payments.get_balance(p_user_id);
  IF v_current_balance < p_cost THEN
    RAISE EXCEPTION 'INSUFFICIENT_CREDITS' USING ERRCODE = 'P0001';
  END IF;

  v_new_expiry := now() + (p_duration_days || ' days')::interval;

  UPDATE public.jobs
  SET is_featured = true,
      featured_until = v_new_expiry,
      updated_at = now()
  WHERE id = p_job_id;

  v_ledger_id := gen_random_uuid();
  INSERT INTO public.credit_ledgers (id, user_id, amount, reason, actor_id, created_at)
  VALUES (v_ledger_id, p_user_id, -p_cost, 'job_promotion', p_user_id, now());

  INSERT INTO public.audit_logs (id, actor_id, action, meta, created_at)
  VALUES (
    gen_random_uuid(),
    p_user_id,
    'JOB_PROMOTED_FEATURED',
    jsonb_build_object(
      'job_id', p_job_id,
      'duration_days', p_duration_days,
      'cost', p_cost,
      'featured_until', v_new_expiry,
      'ledger_id', v_ledger_id
    ),
    now()
  );

  RETURN jsonb_build_object(
    'success', true,
    'cost', p_cost,
    'remaining_balance', v_current_balance - p_cost,
    'featured_until', v_new_expiry
  );
END;
$$;

REVOKE ALL ON FUNCTION public.promote_job_with_ledger(uuid, uuid, integer, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.promote_job_with_ledger(uuid, uuid, integer, integer) TO service_role;

DROP FUNCTION IF EXISTS public.unlock_contact_with_ledger(uuid, uuid, integer);
CREATE OR REPLACE FUNCTION public.unlock_contact_with_ledger(
  p_employer_id uuid,
  p_seeker_id uuid,
  p_cost integer
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_balance bigint;
  v_reason text;
BEGIN
  IF p_employer_id IS NULL OR p_seeker_id IS NULL THEN
    RAISE EXCEPTION 'INVALID_ARGUMENT' USING ERRCODE = 'P0004';
  END IF;

  IF p_cost IS NULL OR p_cost <= 0 THEN
    RAISE EXCEPTION 'INVALID_COST' USING ERRCODE = 'P0004';
  END IF;

  v_reason := 'Contact unlock for seeker: ' || p_seeker_id::text;

  PERFORM pg_advisory_xact_lock(hashtextextended(p_employer_id::text, 0));

  IF EXISTS (
    SELECT 1 FROM public.credit_ledgers
    WHERE user_id = p_employer_id AND reason = v_reason
  ) THEN
    RAISE EXCEPTION 'CONTACT_ALREADY_UNLOCKED' USING ERRCODE = 'P0009';
  END IF;

  v_balance := private_payments.get_balance(p_employer_id);

  IF v_balance < p_cost THEN
    RAISE EXCEPTION 'INSUFFICIENT_CREDITS' USING ERRCODE = 'P0001';
  END IF;

  INSERT INTO public.credit_ledgers (user_id, amount, reason, actor_id, created_at)
  VALUES (p_employer_id, -p_cost, v_reason, p_employer_id, now());

  RETURN jsonb_build_object(
    'success', true,
    'cost', p_cost,
    'remaining_balance', v_balance - p_cost,
    'seeker_id', p_seeker_id
  );
END;
$$;

REVOKE ALL ON FUNCTION public.unlock_contact_with_ledger(uuid, uuid, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.unlock_contact_with_ledger(uuid, uuid, integer) TO service_role;
