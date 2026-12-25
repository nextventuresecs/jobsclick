-- ==============================================================================
-- Migration: 20261225100000_atomic_debit_and_action_costs.sql
-- Purpose:
--   1. Seed server-authoritative action costs for unlock_candidate_contact & feature_job.
--   2. Add atomic per-user locked debit RPC (private_payments.deduct_credits + public.rpc_deduct_credits).
--   3. Harden public.unlock_contact_with_ledger with empty search_path, advisory lock, and positive cost check.
-- ==============================================================================

INSERT INTO public.credit_action_costs (action, cost)
VALUES
  ('unlock_candidate_contact', 5),
  ('feature_job', 10)
ON CONFLICT (action) DO NOTHING;

CREATE OR REPLACE FUNCTION private_payments.deduct_credits(
  p_user_id uuid,
  p_amount integer,
  p_reason text,
  p_actor_id uuid DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_balance bigint;
  v_entry_id uuid;
BEGIN
  IF p_user_id IS NULL THEN
    RAISE EXCEPTION 'INVALID_USER_ID';
  END IF;

  IF p_amount IS NULL OR p_amount <= 0 THEN
    RAISE EXCEPTION 'INVALID_AMOUNT';
  END IF;

  -- Serialize all concurrent debits for this user within the transaction
  PERFORM pg_advisory_xact_lock(hashtextextended(p_user_id::text, 0));

  v_balance := private_payments.get_balance(p_user_id);

  IF v_balance < p_amount THEN
    RAISE EXCEPTION 'INSUFFICIENT_CREDITS';
  END IF;

  INSERT INTO public.credit_ledgers (user_id, amount, reason, actor_id, created_at)
  VALUES (p_user_id, -p_amount, COALESCE(NULLIF(p_reason, ''), 'credit_deduction'), COALESCE(p_actor_id, p_user_id), now())
  RETURNING id INTO v_entry_id;

  RETURN jsonb_build_object(
    'success', true,
    'remaining_balance', v_balance - p_amount,
    'entry_id', v_entry_id
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.rpc_deduct_credits(
  p_user_id uuid,
  p_amount integer,
  p_reason text,
  p_actor_id uuid DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
BEGIN
  RETURN private_payments.deduct_credits(p_user_id, p_amount, p_reason, p_actor_id);
END;
$$;

REVOKE ALL ON FUNCTION private_payments.deduct_credits(uuid, integer, text, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION private_payments.deduct_credits(uuid, integer, text, uuid) TO service_role;

REVOKE ALL ON FUNCTION public.rpc_deduct_credits(uuid, integer, text, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.rpc_deduct_credits(uuid, integer, text, uuid) TO service_role;

-- Harden unlock_contact_with_ledger: empty search_path, positive cost guard, per-user advisory lock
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
BEGIN
  IF p_employer_id IS NULL OR p_seeker_id IS NULL THEN
    RAISE EXCEPTION 'INVALID_ARGUMENT';
  END IF;

  IF p_cost IS NULL OR p_cost <= 0 THEN
    RAISE EXCEPTION 'INVALID_COST';
  END IF;

  PERFORM pg_advisory_xact_lock(hashtextextended(p_employer_id::text, 0));

  v_balance := private_payments.get_balance(p_employer_id);

  IF v_balance < p_cost THEN
    RAISE EXCEPTION 'INSUFFICIENT_CREDITS';
  END IF;

  INSERT INTO public.credit_ledgers (user_id, amount, reason, actor_id, created_at)
  VALUES (
    p_employer_id,
    -p_cost,
    'Contact unlock for seeker: ' || p_seeker_id::text,
    p_employer_id,
    now()
  );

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
