-- WAL-03: preserve the canonical partial unique index and all payment rows.
DO $$
BEGIN
  PERFORM set_config('lock_timeout', '3s', true);
  IF NOT EXISTS (
    SELECT 1 FROM pg_catalog.pg_index i
    WHERE i.indrelid = 'public.payments'::regclass
      AND i.indexrelid = 'public.payments_gateway_payment_uq'::regclass
      AND i.indisvalid AND i.indisready AND i.indisunique
      AND i.indnkeyatts = 1
      AND pg_get_indexdef(i.indexrelid, 1, true) = 'gateway_payment_id'
      AND pg_get_expr(i.indpred, i.indrelid) = '(gateway_payment_id IS NOT NULL)'
  ) THEN
    RAISE EXCEPTION 'Missing canonical gateway payment uniqueness protection';
  END IF;

  IF to_regclass('public.payments_gateway_payment_id_idx') IS NOT NULL THEN
    IF NOT EXISTS (
      SELECT 1 FROM pg_catalog.pg_index i
      WHERE i.indrelid = 'public.payments'::regclass
        AND i.indexrelid = 'public.payments_gateway_payment_id_idx'::regclass
        AND NOT i.indisreplident
        AND replace(pg_get_indexdef(i.indexrelid), 'payments_gateway_payment_id_idx', 'payments_gateway_payment_uq')
            = pg_get_indexdef('public.payments_gateway_payment_uq'::regclass)
    ) THEN
      RAISE EXCEPTION 'Gateway payment indexes differ';
    END IF;
    DROP INDEX public.payments_gateway_payment_id_idx;
  END IF;
END $$;
