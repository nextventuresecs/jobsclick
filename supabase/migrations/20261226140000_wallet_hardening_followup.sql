-- ==============================================================================
-- Migration: 20261226140000_wallet_hardening_followup.sql
-- Purpose:
--   1. Allow least-privilege role jobsclick_api to execute rpc_get_balance,
--      rpc_charge_application, and rpc_deduct_credits WITHOUT granting
--      USAGE on private_payments and WITHOUT making public.rpc_* wrappers
--      SECURITY DEFINER (follows ADR 0002 / 20261205113258 pattern using
--      SQL-standard definition-time RETURN binding + direct private EXECUTE grant).
--   2. Fix NULL bypass in private_payments.settle_payment by using
--      IS DISTINCT FROM for amount and currency validation.
--   3. Make public.promote_job_with_ledger read authoritative duration cost
--      from public.credit_action_costs (rejecting missing cost or caller
--      p_cost mismatch with zero debit) and reject promotions whose
--      featured_until would exceed jobs.expiry_date (PROMOTION_EXCEEDS_EXPIRY).
--   4. Remove unused legacy flat 'feature_job' row from public.credit_action_costs
--      (superseded by feature_job_7d / feature_job_14d / feature_job_30d).
-- ==============================================================================

BEGIN;

-- ------------------------------------------------------------------------------
-- 1. Definition-time RETURN bindings for public wallet RPC wrappers
--    (keeps every public.rpc_* wrapper SECURITY INVOKER with search_path = '')
-- ------------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.rpc_get_balance(p_user_id uuid)
RETURNS bigint
LANGUAGE sql
SECURITY INVOKER
SET search_path = ''
RETURN private_payments.get_balance(p_user_id);

CREATE OR REPLACE FUNCTION public.rpc_charge_application(
  p_applicant_id uuid,
  p_job_id uuid
)
RETURNS jsonb
LANGUAGE sql
SECURITY INVOKER
SET search_path = ''
RETURN private_payments.charge_application(p_applicant_id, p_job_id);

CREATE OR REPLACE FUNCTION public.rpc_deduct_credits(
  p_user_id uuid,
  p_amount integer,
  p_reason text,
  p_actor_id uuid DEFAULT NULL,
  p_idempotency_key text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE sql
SECURITY INVOKER
SET search_path = ''
RETURN private_payments.deduct_credits(p_user_id, p_amount, p_reason, p_actor_id, p_idempotency_key);

REVOKE ALL ON FUNCTION private_payments.get_balance(uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION private_payments.charge_application(uuid, uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION private_payments.deduct_credits(uuid, integer, text, uuid, text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.rpc_get_balance(uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.rpc_charge_application(uuid, uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.rpc_deduct_credits(uuid, integer, text, uuid, text) FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION
  private_payments.get_balance(uuid),
  private_payments.charge_application(uuid, uuid),
  private_payments.deduct_credits(uuid, integer, text, uuid, text),
  public.rpc_get_balance(uuid),
  public.rpc_charge_application(uuid, uuid),
  public.rpc_deduct_credits(uuid, integer, text, uuid, text)
TO service_role;

-- ------------------------------------------------------------------------------
-- 2. NULL-safe amount & currency checks in private_payments.settle_payment
-- ------------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION private_payments.settle_payment(
  p_gateway_order_id text,
  p_gateway_payment_id text,
  p_amount_paise bigint,
  p_currency text,
  p_method text,
  p_event_id text,
  p_source text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $fn$
declare
  v_pay public.payments%rowtype;
  v_ref uuid;
begin
  if p_event_id is not null then
    insert into private_payments.webhook_events(event_id, event_type)
    values (p_event_id, 'payment.captured')
    on conflict do nothing;

    if not found then
      return jsonb_build_object('status', 'duplicate_event');
    end if;
  end if;

  select * into v_pay
  from public.payments
  where gateway_order_id = p_gateway_order_id
  for update;

  if not found then
    insert into private_payments.payment_anomalies(kind, gateway_order_id, gateway_payment_id, details)
    values ('UNKNOWN_ORDER', p_gateway_order_id, p_gateway_payment_id, jsonb_build_object('source', p_source));
    return jsonb_build_object('status', 'unknown_order');
  end if;

  if v_pay.status in ('captured', 'partially_refunded', 'refunded') then
    if v_pay.gateway_payment_id is distinct from p_gateway_payment_id then
      insert into private_payments.payment_anomalies(kind, gateway_order_id, gateway_payment_id, details)
      values ('DUPLICATE_CAPTURE', p_gateway_order_id, p_gateway_payment_id,
              jsonb_build_object('settled_with', v_pay.gateway_payment_id));
      return jsonb_build_object('status', 'duplicate_capture', 'payment_id', v_pay.id);
    end if;
    return jsonb_build_object('status', 'already_settled', 'payment_id', v_pay.id, 'purpose', v_pay.purpose);
  end if;

  -- Use IS DISTINCT FROM so NULL amount or NULL currency cannot bypass the check
  if p_amount_paise is distinct from v_pay.amount_paise or p_currency is distinct from 'INR' then
    insert into private_payments.payment_anomalies(kind, gateway_order_id, gateway_payment_id, details)
    values ('AMOUNT_MISMATCH', p_gateway_order_id, p_gateway_payment_id,
            jsonb_build_object('expected', v_pay.amount_paise, 'got', p_amount_paise, 'currency', p_currency));
    return jsonb_build_object('status', 'amount_mismatch', 'payment_id', v_pay.id);
  end if;

  update public.payments
  set status = 'captured',
      gateway_payment_id = p_gateway_payment_id,
      payment_method = p_method,
      settled_at = now()
  where id = v_pay.id;

  if v_pay.purpose = 'wallet' then
    -- Lock order: payments row FOR UPDATE -> canonical user wallet advisory lock
    perform pg_advisory_xact_lock(hashtextextended(v_pay.user_id::text, 0));

    insert into public.credit_ledgers(user_id, amount, reason, payment_id, source)
    values (v_pay.user_id, v_pay.credits_to_grant, 'wallet_recharge', v_pay.id, 'razorpay')
    returning id into v_ref;

    insert into private_payments.payment_grants(payment_id, grant_type, grant_ref)
    values (v_pay.id, 'wallet_credit', v_ref);

    perform private_payments.audit('CREDIT_WALLET_GRANTED', v_pay.user_id, 'payment', v_pay.id,
                                   jsonb_build_object('credits', v_pay.credits_to_grant));
  elsif v_pay.purpose = 'sponsorship' then
    v_ref := private_payments.create_sponsorship_grant(v_pay);
    if v_ref is null then
      update public.payments
      set status = 'created',
          gateway_payment_id = null,
          payment_method = null,
          settled_at = null
      where id = v_pay.id;

      insert into private_payments.payment_anomalies(kind, gateway_order_id, gateway_payment_id, details)
      values ('SPONSORSHIP_PRECONDITION_FAILED', p_gateway_order_id, p_gateway_payment_id,
              jsonb_build_object('user_id', v_pay.user_id, 'order_snapshot', v_pay.order_snapshot));

      return jsonb_build_object('status', 'precondition_failed', 'payment_id', v_pay.id);
    end if;

    insert into private_payments.payment_grants(payment_id, grant_type, grant_ref)
    values (v_pay.id, 'sponsorship', v_ref);

    perform private_payments.audit('INSTITUTION_SPONSORSHIP_ACTIVATED', v_pay.user_id, 'sponsorship', v_ref,
              jsonb_build_object('cap', v_pay.order_snapshot->'studentCap',
                                 'tier', v_pay.order_snapshot->'tier'));
  else
    raise exception 'PURPOSE_NOT_ENABLED';
  end if;

  perform private_payments.audit('PAYMENT_CAPTURED', v_pay.user_id, 'payment', v_pay.id,
                                 jsonb_build_object('amount_paise', v_pay.amount_paise, 'source', p_source));
  insert into private_payments.outbox(kind, payment_id)
  values ('issue_invoice', v_pay.id);

  return jsonb_build_object('status', 'settled', 'payment_id', v_pay.id, 'purpose', v_pay.purpose);
end $fn$;

REVOKE ALL ON FUNCTION private_payments.settle_payment(text, text, bigint, text, text, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION private_payments.settle_payment(text, text, bigint, text, text, text, text) TO service_role;

-- ------------------------------------------------------------------------------
-- 3. DB-authoritative pricing & expiry cap inside public.promote_job_with_ledger
--    (keeps 4-arg signature with p_cost DEFAULT NULL for N/N-1 compatibility)
-- ------------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.promote_job_with_ledger(
  p_user_id uuid,
  p_job_id uuid,
  p_duration_days integer,
  p_cost integer DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_current_balance bigint;
  v_is_active boolean;
  v_expiry_date timestamptz;
  v_is_featured boolean;
  v_current_expiry timestamptz;
  v_new_expiry timestamptz;
  v_ledger_id uuid;
  v_job_employer_id uuid;
  v_user_role text;
  v_cost_action text;
  v_db_cost integer;
BEGIN
  IF p_user_id IS NULL THEN
    RAISE EXCEPTION 'USER_ID_REQUIRED' USING ERRCODE = 'P0004';
  END IF;

  IF p_job_id IS NULL THEN
    RAISE EXCEPTION 'JOB_ID_REQUIRED' USING ERRCODE = 'P0004';
  END IF;

  IF p_duration_days IS NULL OR p_duration_days NOT IN (7, 14, 30) THEN
    RAISE EXCEPTION 'INVALID_DURATION' USING ERRCODE = 'P0004';
  END IF;

  IF p_cost IS NOT NULL AND p_cost <= 0 THEN
    RAISE EXCEPTION 'INVALID_COST' USING ERRCODE = 'P0004';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM public.users WHERE id = p_user_id) THEN
    RAISE EXCEPTION 'USER_NOT_FOUND' USING ERRCODE = 'P0002';
  END IF;

  -- Lock order: wallet advisory lock FIRST, then job row FOR UPDATE
  PERFORM pg_advisory_xact_lock(hashtextextended(p_user_id::text, 0));

  SELECT employer_id, is_active, expiry_date, is_featured, featured_until
    INTO v_job_employer_id, v_is_active, v_expiry_date, v_is_featured, v_current_expiry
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

  IF v_is_active IS NOT TRUE THEN
    RAISE EXCEPTION 'JOB_NOT_ACTIVE' USING ERRCODE = 'P0005';
  END IF;

  IF v_expiry_date IS NOT NULL AND v_expiry_date <= now() THEN
    RAISE EXCEPTION 'JOB_EXPIRED' USING ERRCODE = 'P0005';
  END IF;

  -- Never charge again for an already-featured job
  IF COALESCE(v_is_featured, false) AND v_current_expiry IS NOT NULL AND v_current_expiry > now() THEN
    RAISE EXCEPTION 'JOB_ALREADY_FEATURED' USING ERRCODE = 'P0009';
  END IF;

  -- Never charge for a promotion window extending past the job's expiry date
  v_new_expiry := now() + (p_duration_days || ' days')::interval;
  IF v_expiry_date IS NOT NULL AND v_new_expiry > v_expiry_date THEN
    RAISE EXCEPTION 'PROMOTION_EXCEEDS_EXPIRY' USING ERRCODE = 'P0005';
  END IF;

  -- Authoritative price lookup from public.credit_action_costs (never trust client cost)
  v_cost_action := 'feature_job_' || p_duration_days::text || 'd';
  SELECT cost INTO v_db_cost
  FROM public.credit_action_costs
  WHERE action = v_cost_action;

  IF v_db_cost IS NULL OR v_db_cost <= 0 THEN
    RAISE EXCEPTION 'ACTION_COST_NOT_CONFIGURED' USING ERRCODE = 'P0004';
  END IF;

  -- Reject stale or tampered caller-supplied p_cost instead of silently overriding
  IF p_cost IS NOT NULL AND p_cost <> v_db_cost THEN
    RAISE EXCEPTION 'PRICE_MISMATCH' USING ERRCODE = 'P0004';
  END IF;

  v_current_balance := private_payments.get_balance(p_user_id);
  IF v_current_balance < v_db_cost THEN
    RAISE EXCEPTION 'INSUFFICIENT_CREDITS' USING ERRCODE = 'P0001';
  END IF;

  UPDATE public.jobs
  SET is_featured = true,
      featured_until = v_new_expiry,
      updated_at = now()
  WHERE id = p_job_id;

  v_ledger_id := gen_random_uuid();
  INSERT INTO public.credit_ledgers (id, user_id, amount, reason, actor_id, created_at)
  VALUES (v_ledger_id, p_user_id, -v_db_cost, 'job_promotion', p_user_id::text, now());

  INSERT INTO public.audit_logs (id, actor_id, action, meta, created_at)
  VALUES (
    gen_random_uuid(),
    p_user_id,
    'JOB_PROMOTED_FEATURED',
    jsonb_build_object(
      'job_id', p_job_id,
      'duration_days', p_duration_days,
      'cost', v_db_cost,
      'featured_until', v_new_expiry,
      'ledger_id', v_ledger_id
    ),
    now()
  );

  RETURN jsonb_build_object(
    'success', true,
    'cost', v_db_cost,
    'remaining_balance', v_current_balance - v_db_cost,
    'featured_until', v_new_expiry
  );
END;
$$;

REVOKE ALL ON FUNCTION public.promote_job_with_ledger(uuid, uuid, integer, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.promote_job_with_ledger(uuid, uuid, integer, integer) TO service_role;

-- Re-grant least-privilege API execution (no USAGE on private_payments schema)
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_catalog.pg_roles WHERE rolname = 'jobsclick_api') THEN
    GRANT EXECUTE ON FUNCTION
      private_payments.get_balance(uuid),
      private_payments.charge_application(uuid, uuid),
      private_payments.deduct_credits(uuid, integer, text, uuid, text),
      public.rpc_get_balance(uuid),
      public.rpc_charge_application(uuid, uuid),
      public.rpc_deduct_credits(uuid, integer, text, uuid, text),
      public.promote_job_with_ledger(uuid, uuid, integer, integer)
    TO jobsclick_api;
  END IF;
EXCEPTION
  WHEN insufficient_privilege THEN
    RAISE NOTICE 'Skipping jobsclick_api grants in restricted DB context: %', SQLERRM;
END $$;

-- ------------------------------------------------------------------------------
-- 4. Remove unused legacy flat 'feature_job' row (tiered keys are authoritative)
-- ------------------------------------------------------------------------------

DELETE FROM public.credit_action_costs WHERE action = 'feature_job';

NOTIFY pgrst, 'reload schema';

COMMIT;
