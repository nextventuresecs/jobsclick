-- ==============================================================================
-- Migration: 20261226220000_payment_idempotency_and_invoice_metadata.sql
-- Description: Follow-up payment hardening (idempotency & historical GST metadata)
--   1. public.payments.idempotency_key + length CHECK + unique partial index per
--      (user_id, idempotency_key) prevents duplicate Razorpay orders on retry.
--   2. public.invoices.gst_rate & public.invoices.hsn_code + CHECK constraints
--      persist historical tax metadata so rate/SAC changes never mutate history.
--   (Note: public.credit_ledgers.idempotency_key + credit_ledgers_user_idempotency_uq
--    already exist from 20261225140000_wallet_locks_and_promotion_guards.sql.)
--   (Note: private_payments.issue_invoice can be updated in a follow-up migration
--    to copy non-default rates from platform_settings / order_snapshot.)
-- ==============================================================================

ALTER TABLE public.payments
  ADD COLUMN IF NOT EXISTS idempotency_key text;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'payments_idempotency_key_chk'
  ) THEN
    ALTER TABLE public.payments
      ADD CONSTRAINT payments_idempotency_key_chk
      CHECK (idempotency_key IS NULL OR (length(btrim(idempotency_key)) BETWEEN 1 AND 128));
  END IF;
END $$;

CREATE UNIQUE INDEX IF NOT EXISTS payments_user_idempotency_uq
  ON public.payments (user_id, idempotency_key)
  WHERE idempotency_key IS NOT NULL;

ALTER TABLE public.invoices
  ADD COLUMN IF NOT EXISTS gst_rate numeric(5,4) NOT NULL DEFAULT 0.18;

ALTER TABLE public.invoices
  ADD COLUMN IF NOT EXISTS hsn_code text NOT NULL DEFAULT '998311';

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'invoices_gst_rate_chk'
  ) THEN
    ALTER TABLE public.invoices
      ADD CONSTRAINT invoices_gst_rate_chk
      CHECK (gst_rate >= 0 AND gst_rate <= 1);
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'invoices_hsn_code_chk'
  ) THEN
    ALTER TABLE public.invoices
      ADD CONSTRAINT invoices_hsn_code_chk
      CHECK (length(btrim(hsn_code)) > 0);
  END IF;
END $$;
