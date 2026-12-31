-- Migration: 20261231000100_resume_pro_entitlements.sql
-- Purpose: Add Resume Pro one-time payment support ('resume_pro' purpose),
--          resume_entitlements table with least-privilege grants, single open
--          order constraint, duplicate payment anomaly flagging, and safe
--          payment-id-scoped refund revocation.
--
-- HUMAN-REVIEW-ONLY: Draft migration — do NOT apply to any shared DB without approval.

BEGIN;

-- 1. Extend payments_purpose_chk to include 'resume_pro'
ALTER TABLE public.payments DROP CONSTRAINT IF EXISTS payments_purpose_chk;
ALTER TABLE public.payments
  ADD CONSTRAINT payments_purpose_chk
  CHECK (purpose IN ('wallet', 'sponsorship', 'resume_pro')) NOT VALID;
ALTER TABLE public.payments VALIDATE CONSTRAINT payments_purpose_chk;

-- 1b. Extend private_payments.payment_grants.grant_type check to include 'resume_pro'
ALTER TABLE private_payments.payment_grants DROP CONSTRAINT IF EXISTS payment_grants_grant_type_check;
ALTER TABLE private_payments.payment_grants
  ADD CONSTRAINT payment_grants_grant_type_check
  CHECK (grant_type IN ('wallet_credit', 'sponsorship', 'resume_pro'));

-- 2. Enforce at most one open resume_pro order per user (prevents silent double checkout)
CREATE UNIQUE INDEX IF NOT EXISTS idx_payments_one_open_resume_pro
  ON public.payments (user_id)
  WHERE purpose = 'resume_pro' AND status IN ('created', 'authorized');

-- 3. Authoritative Pro entitlement table (server-written via settlement/refund RPCs only)
CREATE TABLE IF NOT EXISTS public.resume_entitlements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL UNIQUE REFERENCES public.users(id) ON DELETE CASCADE,
  payment_id uuid NOT NULL REFERENCES public.payments(id),
  tier text NOT NULL DEFAULT 'pro' CHECK (tier IN ('pro')),
  status text NOT NULL CHECK (status IN ('active', 'revoked')),
  granted_at timestamptz NOT NULL DEFAULT now(),
  revoked_at timestamptz NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.resume_entitlements ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.resume_entitlements FROM PUBLIC, anon, authenticated;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'jobsclick_api') THEN
    GRANT SELECT ON TABLE public.resume_entitlements TO jobsclick_api;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'jobsclick_finance') THEN
    GRANT SELECT, INSERT, UPDATE ON TABLE public.resume_entitlements TO jobsclick_finance;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    GRANT SELECT, INSERT, UPDATE ON TABLE public.resume_entitlements TO service_role;
  END IF;
END $$;

-- 4. Extend private_payments.settle_payment with 'resume_pro' branch
--    Preserves wallet and sponsorship branches verbatim from 20261226140000_wallet_hardening_followup.sql.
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
DECLARE
  v_pay public.payments%rowtype;
  v_ref uuid;
  v_existing_entitlement public.resume_entitlements%rowtype;
BEGIN
  IF p_event_id IS NOT NULL THEN
    INSERT INTO private_payments.webhook_events(event_id, event_type)
    VALUES (p_event_id, 'payment.captured')
    ON CONFLICT DO NOTHING;

    IF NOT FOUND THEN
      RETURN jsonb_build_object('status', 'duplicate_event');
    END IF;
  END IF;

  SELECT * INTO v_pay
  FROM public.payments
  WHERE gateway_order_id = p_gateway_order_id
  FOR UPDATE;

  IF NOT FOUND THEN
    INSERT INTO private_payments.payment_anomalies(kind, gateway_order_id, gateway_payment_id, details)
    VALUES ('UNKNOWN_ORDER', p_gateway_order_id, p_gateway_payment_id, jsonb_build_object('source', p_source));
    RETURN jsonb_build_object('status', 'unknown_order');
  END IF;

  IF v_pay.status IN ('captured', 'partially_refunded', 'refunded') THEN
    IF v_pay.gateway_payment_id IS DISTINCT FROM p_gateway_payment_id THEN
      INSERT INTO private_payments.payment_anomalies(kind, gateway_order_id, gateway_payment_id, details)
      VALUES ('DUPLICATE_CAPTURE', p_gateway_order_id, p_gateway_payment_id,
              jsonb_build_object('settled_with', v_pay.gateway_payment_id));
      RETURN jsonb_build_object('status', 'duplicate_capture', 'payment_id', v_pay.id);
    END IF;
    RETURN jsonb_build_object('status', 'already_settled', 'payment_id', v_pay.id, 'purpose', v_pay.purpose);
  END IF;

  IF p_amount_paise IS DISTINCT FROM v_pay.amount_paise OR p_currency IS DISTINCT FROM 'INR' THEN
    INSERT INTO private_payments.payment_anomalies(kind, gateway_order_id, gateway_payment_id, details)
    VALUES ('AMOUNT_MISMATCH', p_gateway_order_id, p_gateway_payment_id,
            jsonb_build_object('expected', v_pay.amount_paise, 'got', p_amount_paise, 'currency', p_currency));
    RETURN jsonb_build_object('status', 'amount_mismatch', 'payment_id', v_pay.id);
  END IF;

  UPDATE public.payments
  SET status = 'captured',
      gateway_payment_id = p_gateway_payment_id,
      payment_method = p_method,
      settled_at = now()
  WHERE id = v_pay.id;

  IF v_pay.purpose = 'wallet' THEN
    PERFORM pg_advisory_xact_lock(hashtextextended(v_pay.user_id::text, 0));

    INSERT INTO public.credit_ledgers(user_id, amount, reason, payment_id, source)
    VALUES (v_pay.user_id, v_pay.credits_to_grant, 'wallet_recharge', v_pay.id, 'razorpay')
    RETURNING id INTO v_ref;

    INSERT INTO private_payments.payment_grants(payment_id, grant_type, grant_ref)
    VALUES (v_pay.id, 'wallet_credit', v_ref);

    PERFORM private_payments.audit('CREDIT_WALLET_GRANTED', v_pay.user_id, 'payment', v_pay.id,
                                   jsonb_build_object('credits', v_pay.credits_to_grant));

  ELSIF v_pay.purpose = 'sponsorship' THEN
    v_ref := private_payments.create_sponsorship_grant(v_pay);
    IF v_ref IS NULL THEN
      UPDATE public.payments
      SET status = 'created',
          gateway_payment_id = NULL,
          payment_method = NULL,
          settled_at = NULL
      WHERE id = v_pay.id;

      INSERT INTO private_payments.payment_anomalies(kind, gateway_order_id, gateway_payment_id, details)
      VALUES ('SPONSORSHIP_PRECONDITION_FAILED', p_gateway_order_id, p_gateway_payment_id,
              jsonb_build_object('user_id', v_pay.user_id, 'order_snapshot', v_pay.order_snapshot));

      RETURN jsonb_build_object('status', 'precondition_failed', 'payment_id', v_pay.id);
    END IF;

    INSERT INTO private_payments.payment_grants(payment_id, grant_type, grant_ref)
    VALUES (v_pay.id, 'sponsorship', v_ref);

    PERFORM private_payments.audit('INSTITUTION_SPONSORSHIP_ACTIVATED', v_pay.user_id, 'sponsorship', v_ref,
              jsonb_build_object('cap', v_pay.order_snapshot->'studentCap',
                                 'tier', v_pay.order_snapshot->'tier'));

  ELSIF v_pay.purpose = 'resume_pro' THEN
    SELECT * INTO v_existing_entitlement
    FROM public.resume_entitlements
    WHERE user_id = v_pay.user_id
    FOR UPDATE;

    IF FOUND AND v_existing_entitlement.status = 'active' AND v_existing_entitlement.payment_id IS DISTINCT FROM v_pay.id THEN
      -- Do NOT overwrite the active Pro grant; flag second payment for refund
      INSERT INTO private_payments.payment_anomalies(kind, gateway_order_id, gateway_payment_id, details)
      VALUES ('DUPLICATE_RESUME_PRO_PAYMENT', p_gateway_order_id, p_gateway_payment_id,
              jsonb_build_object(
                'user_id', v_pay.user_id,
                'existing_payment_id', v_existing_entitlement.payment_id,
                'duplicate_payment_id', v_pay.id,
                'refund_required', true
              ));

      PERFORM private_payments.audit('RESUME_PRO_DUPLICATE_FLAGGED_REFUND', v_pay.user_id, 'payment', v_pay.id,
                jsonb_build_object('existing_payment_id', v_existing_entitlement.payment_id));
    ELSE
      INSERT INTO public.resume_entitlements(user_id, payment_id, tier, status, granted_at, revoked_at, updated_at)
      VALUES (v_pay.user_id, v_pay.id, 'pro', 'active', now(), NULL, now())
      ON CONFLICT (user_id) DO UPDATE
      SET payment_id = EXCLUDED.payment_id,
          tier = 'pro',
          status = 'active',
          granted_at = now(),
          revoked_at = NULL,
          updated_at = now()
      RETURNING id INTO v_ref;

      INSERT INTO private_payments.payment_grants(payment_id, grant_type, grant_ref)
      VALUES (v_pay.id, 'resume_pro', v_ref);

      PERFORM private_payments.audit('RESUME_PRO_GRANTED', v_pay.user_id, 'resume_entitlement', v_ref,
                jsonb_build_object('payment_id', v_pay.id, 'amount_paise', v_pay.amount_paise));
    END IF;
  ELSE
    RAISE EXCEPTION 'PURPOSE_NOT_ENABLED';
  END IF;

  PERFORM private_payments.audit('PAYMENT_CAPTURED', v_pay.user_id, 'payment', v_pay.id,
                                 jsonb_build_object('amount_paise', v_pay.amount_paise, 'source', p_source));
  INSERT INTO private_payments.outbox(kind, payment_id)
  VALUES ('issue_invoice', v_pay.id);

  RETURN jsonb_build_object('status', 'settled', 'payment_id', v_pay.id, 'purpose', v_pay.purpose);
END $fn$;

REVOKE ALL ON FUNCTION private_payments.settle_payment(text, text, bigint, text, text, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION private_payments.settle_payment(text, text, bigint, text, text, text, text) TO service_role;

-- 5. Extend private_payments.apply_refund with 'resume_pro' branch
--    Revokes Pro ONLY when refunded payment_id matches resume_entitlements.payment_id.
CREATE OR REPLACE FUNCTION private_payments.apply_refund(
  p_gateway_payment_id text,
  p_gateway_refund_id text,
  p_refund_paise bigint,
  p_event_id text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $fn$
DECLARE
  v_pay public.payments%rowtype;
  v_existing_refund_id uuid;
  v_prev_refund_paise bigint;
  v_already_reversed_credits int;
  v_cumulative_refund bigint;
  v_refund_id uuid;
  v_target_reversal int := 0;
  v_bal bigint := 0;
  v_recoverable_balance int := 0;
  v_credits_to_reverse int := 0;
  v_unrecovered_credits int := 0;
  v_revoked_id uuid;
BEGIN
  IF p_event_id IS NOT NULL THEN
    INSERT INTO private_payments.webhook_events(event_id, event_type)
    VALUES (p_event_id, 'refund.processed')
    ON CONFLICT DO NOTHING;

    IF NOT FOUND THEN
      RETURN jsonb_build_object('status', 'duplicate_event');
    END IF;
  END IF;

  SELECT id INTO v_existing_refund_id
  FROM public.payment_refunds
  WHERE gateway_refund_id = p_gateway_refund_id;

  IF FOUND THEN
    RETURN jsonb_build_object('status', 'already_applied', 'refund_id', v_existing_refund_id);
  END IF;

  SELECT * INTO v_pay
  FROM public.payments
  WHERE gateway_payment_id = p_gateway_payment_id
  FOR UPDATE;

  IF NOT FOUND THEN
    INSERT INTO private_payments.payment_anomalies(kind, gateway_payment_id, details)
    VALUES ('UNKNOWN_PAYMENT', p_gateway_payment_id,
            jsonb_build_object('gateway_refund_id', p_gateway_refund_id, 'amount_paise', p_refund_paise));
    RETURN jsonb_build_object('status', 'unknown_payment');
  END IF;

  IF p_refund_paise <= 0 THEN
    RAISE EXCEPTION 'INVALID_REFUND_AMOUNT';
  END IF;

  SELECT coalesce(sum(amount_paise), 0), coalesce(sum(credits_reversed), 0)
  INTO v_prev_refund_paise, v_already_reversed_credits
  FROM public.payment_refunds
  WHERE payment_id = v_pay.id;

  v_cumulative_refund := v_prev_refund_paise + p_refund_paise;

  IF v_cumulative_refund > v_pay.amount_paise THEN
    INSERT INTO private_payments.payment_anomalies(kind, gateway_order_id, gateway_payment_id, details)
    VALUES ('REFUND_EXCEEDS_PAYMENT', v_pay.gateway_order_id, p_gateway_payment_id,
            jsonb_build_object('cumulative_refund', v_cumulative_refund, 'amount_paise', v_pay.amount_paise));
    RETURN jsonb_build_object('status', 'refund_exceeds_payment');
  END IF;

  v_refund_id := gen_random_uuid();

  IF v_pay.purpose = 'wallet' THEN
    PERFORM pg_advisory_xact_lock(hashtextextended(v_pay.user_id::text, 0));

    v_target_reversal := floor(v_pay.credits_to_grant::numeric * v_cumulative_refund::numeric / v_pay.amount_paise::numeric)::int - v_already_reversed_credits;
    IF v_target_reversal < 0 THEN
      v_target_reversal := 0;
    END IF;

    SELECT coalesce(sum(amount), 0) INTO v_bal
    FROM public.credit_ledgers
    WHERE user_id = v_pay.user_id;

    v_recoverable_balance := greatest(v_bal, 0)::int;
    v_credits_to_reverse := least(v_target_reversal, v_recoverable_balance);

    IF v_target_reversal > v_recoverable_balance THEN
      v_unrecovered_credits := v_target_reversal - v_recoverable_balance;
      INSERT INTO private_payments.payment_anomalies(kind, gateway_order_id, gateway_payment_id, details)
      VALUES ('REFUND_UNRECOVERED', v_pay.gateway_order_id, p_gateway_payment_id,
              jsonb_build_object(
                'user_id', v_pay.user_id,
                'target_reversal', v_target_reversal,
                'recoverable_balance', v_recoverable_balance,
                'unrecovered_credits', v_unrecovered_credits,
                'refund_id', v_refund_id
              ));
    ELSE
      v_unrecovered_credits := 0;
    END IF;

    IF v_credits_to_reverse > 0 THEN
      INSERT INTO public.credit_ledgers(user_id, amount, reason, payment_id, ref_id, source)
      VALUES (v_pay.user_id, -v_credits_to_reverse, 'refund', v_pay.id, v_refund_id, 'razorpay');
    END IF;

    INSERT INTO public.payment_refunds(id, payment_id, gateway_refund_id, amount_paise, credits_reversed, unrecovered_credits)
    VALUES (v_refund_id, v_pay.id, p_gateway_refund_id, p_refund_paise, v_credits_to_reverse, v_unrecovered_credits);

  ELSIF v_pay.purpose = 'sponsorship' THEN
    INSERT INTO public.payment_refunds(id, payment_id, gateway_refund_id, amount_paise, credits_reversed, unrecovered_credits)
    VALUES (v_refund_id, v_pay.id, p_gateway_refund_id, p_refund_paise, 0, 0);

    IF v_cumulative_refund >= v_pay.amount_paise THEN
      UPDATE public.institution_sponsorships
      SET status = 'revoked',
          updated_at = now()
      WHERE payment_id = v_pay.id;

      PERFORM private_payments.audit('INSTITUTION_SPONSORSHIP_REVOKED', v_pay.user_id, 'sponsorship', v_pay.id,
                                     jsonb_build_object('refund_id', v_refund_id, 'cumulative_refund', v_cumulative_refund));
    ELSE
      INSERT INTO private_payments.payment_anomalies(kind, gateway_order_id, gateway_payment_id, details)
      VALUES ('SPONSORSHIP_PARTIAL_REFUND', v_pay.gateway_order_id, p_gateway_payment_id,
              jsonb_build_object('refund_id', v_refund_id, 'amount_paise', p_refund_paise, 'cumulative_refund', v_cumulative_refund));
    END IF;

  ELSIF v_pay.purpose = 'resume_pro' THEN
    INSERT INTO public.payment_refunds(id, payment_id, gateway_refund_id, amount_paise, credits_reversed, unrecovered_credits)
    VALUES (v_refund_id, v_pay.id, p_gateway_refund_id, p_refund_paise, 0, 0);

    IF v_cumulative_refund >= v_pay.amount_paise THEN
      -- Revoke ONLY if the refunded payment is the one that granted active Pro
      UPDATE public.resume_entitlements
      SET status = 'revoked',
          revoked_at = now(),
          updated_at = now()
      WHERE user_id = v_pay.user_id
        AND payment_id = v_pay.id
        AND status = 'active'
      RETURNING id INTO v_revoked_id;

      IF v_revoked_id IS NOT NULL THEN
        PERFORM private_payments.audit('RESUME_PRO_REVOKED', v_pay.user_id, 'resume_entitlement', v_revoked_id,
                                       jsonb_build_object('payment_id', v_pay.id, 'refund_id', v_refund_id));
      END IF;
    ELSE
      INSERT INTO private_payments.payment_anomalies(kind, gateway_order_id, gateway_payment_id, details)
      VALUES ('PARTIAL_REFUND_RESUME_PRO', v_pay.gateway_order_id, p_gateway_payment_id,
              jsonb_build_object('refund_id', v_refund_id, 'amount_paise', p_refund_paise, 'cumulative_refund', v_cumulative_refund));
    END IF;
  ELSE
    RAISE EXCEPTION 'UNSUPPORTED_PURPOSE';
  END IF;

  UPDATE public.payments
  SET status = CASE WHEN v_cumulative_refund >= amount_paise THEN 'refunded' ELSE 'partially_refunded' END,
      refunded_at = now()
  WHERE id = v_pay.id;

  PERFORM private_payments.audit('PAYMENT_REFUNDED', v_pay.user_id, 'payment', v_pay.id,
                                 jsonb_build_object(
                                   'refund_id', v_refund_id,
                                   'gateway_refund_id', p_gateway_refund_id,
                                   'amount_paise', p_refund_paise,
                                   'cumulative_refund', v_cumulative_refund,
                                   'credits_reversed', v_credits_to_reverse,
                                   'unrecovered_credits', v_unrecovered_credits
                                 ));

  INSERT INTO private_payments.outbox(kind, payment_id)
  VALUES ('credit_note', v_pay.id);

  RETURN jsonb_build_object(
    'status', 'applied',
    'refund_id', v_refund_id,
    'payment_id', v_pay.id,
    'amount_paise', p_refund_paise,
    'cumulative_refund', v_cumulative_refund,
    'credits_reversed', v_credits_to_reverse,
    'unrecovered_credits', v_unrecovered_credits
  );
END $fn$;

REVOKE ALL ON FUNCTION private_payments.apply_refund(text, text, bigint, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION private_payments.apply_refund(text, text, bigint, text) TO service_role;

COMMIT;
