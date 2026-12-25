-- ==============================================================================
-- Migration: 20261225140000_wallet_locks_and_promotion_guards.sql
-- Purpose:
--   Claim 1: Unify wallet advisory lock key pg_advisory_xact_lock(hashtextextended(user_id::text, 0))
--            across grant_starter_credits and settle_payment (wallet branch).
--            Note: public.deduct_application_credit_with_ledger was dropped in
--            20261121000300_wallet_settlement.sql and replaced by
--            private_payments.charge_application, which already uses this lock key.
--   Claim 2: Reject promoting inactive (JOB_NOT_ACTIVE) or expired (JOB_EXPIRED) jobs
--            in public.promote_job_with_ledger (wallet lock acquired before job lock).
--   Claim 3: Restrict public.promote_job_with_ledger p_duration_days to (7, 14, 30).
--   Claim 5: Add optional idempotency_key support to public.credit_ledgers,
--            private_payments.deduct_credits, and public.rpc_deduct_credits.
-- ==============================================================================

-- 1. Idempotency key column + per-user partial unique index on public.credit_ledgers
ALTER TABLE public.credit_ledgers
  ADD COLUMN IF NOT EXISTS idempotency_key text;

CREATE UNIQUE INDEX IF NOT EXISTS uq_credit_ledgers_user_idempotency
  ON public.credit_ledgers (user_id, idempotency_key)
  WHERE idempotency_key IS NOT NULL;

-- 2. Harden public.grant_starter_credits with canonical wallet lock + empty search_path
CREATE OR REPLACE FUNCTION public.grant_starter_credits(p_user_id uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_inserted integer;
BEGIN
  IF p_user_id IS NULL THEN
    RAISE EXCEPTION 'USER_ID_REQUIRED' USING ERRCODE = 'P0004';
  END IF;

  PERFORM pg_advisory_xact_lock(hashtextextended(p_user_id::text, 0));

  INSERT INTO public.credit_ledgers (id, user_id, amount, reason, actor_id, created_at)
  VALUES (
    gen_random_uuid(),
    p_user_id,
    10,
    'starter',
    p_user_id::text,
    now()
  )
  ON CONFLICT (user_id) WHERE (reason = 'starter') DO NOTHING;

  GET DIAGNOSTICS v_inserted = ROW_COUNT;
  RETURN v_inserted > 0;
END;
$$;

REVOKE ALL ON FUNCTION public.grant_starter_credits(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.grant_starter_credits(uuid) TO service_role;

-- 3. Guard public.promote_job_with_ledger: wallet lock first -> job lock FOR UPDATE
--    -> active & non-expired guards -> duration IN (7, 14, 30)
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
  v_is_active boolean;
  v_expiry_date timestamptz;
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

  IF p_duration_days IS NULL OR p_duration_days NOT IN (7, 14, 30) THEN
    RAISE EXCEPTION 'INVALID_DURATION' USING ERRCODE = 'P0004';
  END IF;

  IF p_cost IS NULL OR p_cost <= 0 THEN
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
  VALUES (v_ledger_id, p_user_id, -p_cost, 'job_promotion', p_user_id::text, now());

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

-- 4. Take canonical wallet advisory lock in private_payments.settle_payment wallet branch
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

  if p_amount_paise <> v_pay.amount_paise or p_currency <> 'INR' then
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

-- 5. Add idempotency key support to private_payments.deduct_credits + public.rpc_deduct_credits
DROP FUNCTION IF EXISTS public.rpc_deduct_credits(uuid, integer, text, uuid);
DROP FUNCTION IF EXISTS private_payments.deduct_credits(uuid, integer, text, uuid);

CREATE OR REPLACE FUNCTION private_payments.deduct_credits(
  p_user_id uuid,
  p_amount integer,
  p_reason text,
  p_actor_id uuid DEFAULT NULL,
  p_idempotency_key text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_balance bigint;
  v_entry_id uuid;
  v_idem_key text;
BEGIN
  IF p_user_id IS NULL THEN
    RAISE EXCEPTION 'INVALID_USER_ID' USING ERRCODE = 'P0004';
  END IF;

  IF p_amount IS NULL OR p_amount <= 0 THEN
    RAISE EXCEPTION 'INVALID_AMOUNT' USING ERRCODE = 'P0004';
  END IF;

  v_idem_key := NULLIF(btrim(p_idempotency_key), '');

  -- Serialize all concurrent debits for this user within the transaction
  PERFORM pg_advisory_xact_lock(hashtextextended(p_user_id::text, 0));

  IF v_idem_key IS NOT NULL THEN
    SELECT id INTO v_entry_id
    FROM public.credit_ledgers
    WHERE user_id = p_user_id AND idempotency_key = v_idem_key
    LIMIT 1;

    IF v_entry_id IS NOT NULL THEN
      v_balance := private_payments.get_balance(p_user_id);
      RETURN jsonb_build_object(
        'success', true,
        'already_applied', true,
        'remaining_balance', v_balance,
        'entry_id', v_entry_id
      );
    END IF;
  END IF;

  v_balance := private_payments.get_balance(p_user_id);

  IF v_balance < p_amount THEN
    RAISE EXCEPTION 'INSUFFICIENT_CREDITS' USING ERRCODE = 'P0001';
  END IF;

  INSERT INTO public.credit_ledgers (user_id, amount, reason, actor_id, idempotency_key, created_at)
  VALUES (
    p_user_id,
    -p_amount,
    COALESCE(NULLIF(p_reason, ''), 'credit_deduction'),
    COALESCE(p_actor_id, p_user_id)::text,
    v_idem_key,
    now()
  )
  RETURNING id INTO v_entry_id;

  RETURN jsonb_build_object(
    'success', true,
    'already_applied', false,
    'remaining_balance', v_balance - p_amount,
    'entry_id', v_entry_id
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.rpc_deduct_credits(
  p_user_id uuid,
  p_amount integer,
  p_reason text,
  p_actor_id uuid DEFAULT NULL,
  p_idempotency_key text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
BEGIN
  RETURN private_payments.deduct_credits(p_user_id, p_amount, p_reason, p_actor_id, p_idempotency_key);
END;
$$;

REVOKE ALL ON FUNCTION private_payments.deduct_credits(uuid, integer, text, uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION private_payments.deduct_credits(uuid, integer, text, uuid, text) TO service_role;

REVOKE ALL ON FUNCTION public.rpc_deduct_credits(uuid, integer, text, uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.rpc_deduct_credits(uuid, integer, text, uuid, text) TO service_role;

NOTIFY pgrst, 'reload schema';
