-- INFRA-13: Consolidated transactional outbox for privacy erasure, bulk import, and invite waves.
-- Single pattern reusing private_payments.outbox FOR UPDATE SKIP LOCKED mechanics.

CREATE TABLE IF NOT EXISTS public.dispatch_outbox (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  topic text NOT NULL CHECK (topic IN ('privacy-erasure', 'bulk-import', 'invite-wave')),
  aggregate_id uuid NOT NULL,
  payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'dispatched', 'dead')),
  attempts int NOT NULL DEFAULT 0,
  max_attempts int NOT NULL DEFAULT 5,
  next_attempt_at timestamptz NOT NULL DEFAULT now(),
  last_error text,
  dispatched_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_dispatch_outbox_pending
  ON public.dispatch_outbox (next_attempt_at, created_at)
  WHERE status = 'pending';

CREATE UNIQUE INDEX IF NOT EXISTS uq_dispatch_outbox_active
  ON public.dispatch_outbox (topic, aggregate_id)
  WHERE status IN ('pending', 'dispatched');

ALTER TABLE public.dispatch_outbox ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.dispatch_outbox FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.dispatch_outbox TO service_role, jobsclick_api;

-- 1. Atomic privacy erasure + outbox creation
CREATE OR REPLACE FUNCTION public.rpc_create_privacy_erasure_with_outbox(
  p_user_id uuid,
  p_reason text DEFAULT NULL
)
RETURNS TABLE (
  request_id uuid,
  user_id uuid,
  status text,
  reason text,
  requested_at timestamptz,
  created boolean,
  outbox_id uuid
)
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  v_req public.privacy_erasure_requests%ROWTYPE;
  v_outbox_id uuid;
  v_created boolean := false;
BEGIN
  SELECT r.* INTO v_req
  FROM public.privacy_erasure_requests AS r
  WHERE r.user_id = p_user_id
    AND r.status IN ('pending', 'processing', 'done')
  LIMIT 1;

  IF NOT FOUND THEN
    BEGIN
      INSERT INTO public.privacy_erasure_requests (user_id, reason)
      VALUES (p_user_id, p_reason)
      RETURNING * INTO v_req;
      v_created := true;
    EXCEPTION WHEN unique_violation THEN
      SELECT r.* INTO v_req
      FROM public.privacy_erasure_requests AS r
      WHERE r.user_id = p_user_id
        AND r.status IN ('pending', 'processing', 'done')
      LIMIT 1;
      v_created := false;
    END;
  END IF;

  IF v_req.status = 'pending' THEN
    INSERT INTO public.dispatch_outbox (topic, aggregate_id, payload)
    VALUES (
      'privacy-erasure',
      v_req.id,
      jsonb_build_object('requestId', v_req.id, 'userId', v_req.user_id)
    )
    ON CONFLICT (topic, aggregate_id) WHERE status IN ('pending', 'dispatched')
    DO NOTHING
    RETURNING id INTO v_outbox_id;

    IF v_outbox_id IS NULL THEN
      SELECT o.id INTO v_outbox_id
      FROM public.dispatch_outbox AS o
      WHERE o.topic = 'privacy-erasure'
        AND o.aggregate_id = v_req.id
        AND o.status IN ('pending', 'dispatched')
      LIMIT 1;
    END IF;
  END IF;

  RETURN QUERY SELECT v_req.id, v_req.user_id, v_req.status, v_req.reason, v_req.requested_at, v_created, v_outbox_id;
END;
$$;

REVOKE ALL ON FUNCTION public.rpc_create_privacy_erasure_with_outbox(uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.rpc_create_privacy_erasure_with_outbox(uuid, text) TO service_role, jobsclick_api;

-- 2. Atomic bulk import batch + outbox creation (storagePath path)
CREATE OR REPLACE FUNCTION public.rpc_create_bulk_import_with_outbox(
  p_batch_id uuid,
  p_created_by uuid,
  p_source text,
  p_entity_type text,
  p_total_rows int,
  p_storage_path text,
  p_institution_id uuid DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  v_outbox_id uuid;
BEGIN
  INSERT INTO public.bulk_import_batches (
    id, created_by, source, entity_type, total_rows, status, csv_storage_path, institution_id
  )
  VALUES (
    p_batch_id,
    p_created_by,
    p_source,
    COALESCE(NULLIF(p_entity_type, ''), 'student'),
    p_total_rows,
    'queued',
    p_storage_path,
    p_institution_id
  );

  INSERT INTO public.dispatch_outbox (topic, aggregate_id, payload)
  VALUES (
    'bulk-import',
    p_batch_id,
    jsonb_strip_nulls(
      jsonb_build_object(
        'batchId', p_batch_id,
        'source', p_source,
        'entityType', COALESCE(NULLIF(p_entity_type, ''), 'student'),
        'storagePath', p_storage_path,
        'institutionId', p_institution_id
      )
    )
  )
  RETURNING id INTO v_outbox_id;

  RETURN v_outbox_id;
END;
$$;

REVOKE ALL ON FUNCTION public.rpc_create_bulk_import_with_outbox(uuid, uuid, text, text, int, text, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.rpc_create_bulk_import_with_outbox(uuid, uuid, text, text, int, text, uuid) TO service_role, jobsclick_api;

-- 3. Atomic invite wave + outbox creation
CREATE OR REPLACE FUNCTION public.rpc_create_invite_wave_with_outbox(
  p_wave_id uuid,
  p_created_by uuid,
  p_batch_id uuid,
  p_wave_size int,
  p_cost_per_sms_inr numeric,
  p_total_cost_inr numeric
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  v_outbox_id uuid;
BEGIN
  INSERT INTO public.invite_waves (
    id, created_by, batch_id, wave_size, cost_per_sms_inr, total_cost_inr, status
  )
  VALUES (
    p_wave_id, p_created_by, p_batch_id, p_wave_size, p_cost_per_sms_inr, p_total_cost_inr, 'dispatched'
  );

  INSERT INTO public.dispatch_outbox (topic, aggregate_id, payload)
  VALUES (
    'invite-wave',
    p_wave_id,
    jsonb_build_object(
      'waveId', p_wave_id,
      'batchId', p_batch_id,
      'waveSize', p_wave_size,
      'costPerSmsInr', p_cost_per_sms_inr
    )
  )
  RETURNING id INTO v_outbox_id;

  RETURN v_outbox_id;
END;
$$;

REVOKE ALL ON FUNCTION public.rpc_create_invite_wave_with_outbox(uuid, uuid, uuid, int, numeric, numeric) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.rpc_create_invite_wave_with_outbox(uuid, uuid, uuid, int, numeric, numeric) TO service_role, jobsclick_api;

-- 4. Claim pending outbox batch with FOR UPDATE SKIP LOCKED
CREATE OR REPLACE FUNCTION public.rpc_claim_dispatch_outbox(
  p_limit int DEFAULT 20
)
RETURNS TABLE (
  id uuid,
  topic text,
  aggregate_id uuid,
  payload jsonb,
  attempts int,
  max_attempts int,
  created_at timestamptz
)
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
BEGIN
  -- Sweep any rows that crashed on their final attempt so they do not remain pending forever.
  UPDATE public.dispatch_outbox AS o
  SET status = 'dead',
      last_error = COALESCE(o.last_error, 'EXHAUSTED_ATTEMPTS_AFTER_CRASH'),
      updated_at = now()
  WHERE o.status = 'pending'
    AND o.attempts >= o.max_attempts
    AND o.next_attempt_at <= now();

  RETURN QUERY
  WITH claimed AS (
    SELECT o.id
    FROM public.dispatch_outbox AS o
    WHERE o.status = 'pending'
      AND o.attempts < o.max_attempts
      AND o.next_attempt_at <= now()
    ORDER BY o.created_at ASC
    LIMIT GREATEST(1, LEAST(p_limit, 100))
    FOR UPDATE SKIP LOCKED
  )
  UPDATE public.dispatch_outbox AS o
  SET attempts = o.attempts + 1,
      next_attempt_at = now() + interval '60 seconds',
      updated_at = now()
  FROM claimed
  WHERE o.id = claimed.id
  RETURNING o.id, o.topic, o.aggregate_id, o.payload, o.attempts, o.max_attempts, o.created_at;
END;
$$;

REVOKE ALL ON FUNCTION public.rpc_claim_dispatch_outbox(int) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.rpc_claim_dispatch_outbox(int) TO service_role, jobsclick_api;

-- 5. Mark outbox row dispatched
CREATE OR REPLACE FUNCTION public.rpc_complete_dispatch_outbox(
  p_id uuid
)
RETURNS void
LANGUAGE sql
SECURITY INVOKER
SET search_path = ''
AS $$
  UPDATE public.dispatch_outbox
  SET status = 'dispatched',
      dispatched_at = now(),
      updated_at = now()
  WHERE id = p_id;
$$;

REVOKE ALL ON FUNCTION public.rpc_complete_dispatch_outbox(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.rpc_complete_dispatch_outbox(uuid) TO service_role, jobsclick_api;

-- 6. Record enqueue failure with bounded exponential backoff + dead state
CREATE OR REPLACE FUNCTION public.rpc_fail_dispatch_outbox(
  p_id uuid,
  p_error text
)
RETURNS text
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  v_status text;
BEGIN
  UPDATE public.dispatch_outbox
  SET status = CASE WHEN attempts >= max_attempts THEN 'dead' ELSE 'pending' END,
      next_attempt_at = now() + make_interval(secs => LEAST(300, (power(2, LEAST(attempts, 6))::int) * 5)),
      last_error = left(COALESCE(p_error, 'UNKNOWN_ERROR'), 200),
      updated_at = now()
  WHERE id = p_id
  RETURNING status INTO v_status;

  RETURN COALESCE(v_status, 'missing');
END;
$$;

REVOKE ALL ON FUNCTION public.rpc_fail_dispatch_outbox(uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.rpc_fail_dispatch_outbox(uuid, text) TO service_role, jobsclick_api;

-- 7. Outbox observability metrics (pending count, dead count, oldest pending age)
CREATE OR REPLACE FUNCTION public.rpc_dispatch_outbox_metrics()
RETURNS TABLE (
  pending_count int,
  dead_count int,
  oldest_pending_age_seconds numeric
)
LANGUAGE sql
SECURITY INVOKER
SET search_path = ''
AS $$
  SELECT
    count(*) FILTER (WHERE status = 'pending')::int AS pending_count,
    count(*) FILTER (WHERE status = 'dead')::int AS dead_count,
    COALESCE(
      EXTRACT(EPOCH FROM (now() - min(created_at) FILTER (WHERE status = 'pending'))),
      0
    )::numeric AS oldest_pending_age_seconds
  FROM public.dispatch_outbox;
$$;

REVOKE ALL ON FUNCTION public.rpc_dispatch_outbox_metrics() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.rpc_dispatch_outbox_metrics() TO service_role, jobsclick_api;
