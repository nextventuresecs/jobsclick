-- Rollback: 20261231000100_resume_pro_entitlements.down.sql
-- Reverts Resume Pro entitlement table, single-open-order index, payments_purpose_chk,
-- and restores prior private_payments.settle_payment and apply_refund definitions.

BEGIN;

DROP INDEX IF EXISTS public.idx_payments_one_open_resume_pro;
DROP TABLE IF EXISTS public.resume_entitlements;

ALTER TABLE public.payments DROP CONSTRAINT IF EXISTS payments_purpose_chk;
ALTER TABLE public.payments
  ADD CONSTRAINT payments_purpose_chk
  CHECK (purpose IN ('wallet', 'sponsorship')) NOT VALID;

ALTER TABLE private_payments.payment_grants DROP CONSTRAINT IF EXISTS payment_grants_grant_type_check;
ALTER TABLE private_payments.payment_grants
  ADD CONSTRAINT payment_grants_grant_type_check
  CHECK (grant_type IN ('wallet_credit', 'sponsorship'));

-- Restore prior private_payments.settle_payment (from 20261226140000_wallet_hardening_followup.sql)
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

-- Restore prior private_payments.apply_refund (from 20261121000500_refunds_invoices.sql)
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
