-- Migration: 20261129000000_qstash_deliveries.sql
-- INFRA-06(c) / INFRA-15: Durable, eviction-proof QStash webhook idempotency store.
-- NEEDS HUMAN REVIEW (applying to live staging/production Supabase DBs per docs/runbooks/database-deployment.md).

CREATE TABLE IF NOT EXISTS public.qstash_deliveries (
    message_id text PRIMARY KEY,
    status text NOT NULL CHECK (status IN ('processing', 'completed')),
    result jsonb,
    locked_until timestamptz,
    created_at timestamptz NOT NULL DEFAULT now(),
    completed_at timestamptz
);

CREATE INDEX IF NOT EXISTS qstash_deliveries_cleanup_idx
    ON public.qstash_deliveries (created_at)
    WHERE status = 'completed';

ALTER TABLE public.qstash_deliveries ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.qstash_deliveries FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.qstash_deliveries TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.qstash_deliveries TO jobsclick_api;

CREATE OR REPLACE FUNCTION public.claim_qstash_delivery(
    p_message_id text,
    p_lock_seconds int DEFAULT 30
)
RETURNS TABLE (claim_state text, cached_result jsonb)
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
    v_inserted_id text;
    v_status text;
    v_result jsonb;
    v_locked_until timestamptz;
BEGIN
    INSERT INTO public.qstash_deliveries (message_id, status, locked_until)
    VALUES (p_message_id, 'processing', now() + make_interval(secs => p_lock_seconds))
    ON CONFLICT (message_id) DO NOTHING
    RETURNING message_id INTO v_inserted_id;

    IF v_inserted_id IS NOT NULL THEN
        RETURN QUERY SELECT 'claimed'::text, NULL::jsonb;
        RETURN;
    END IF;

    SELECT d.status, d.result, d.locked_until
    INTO v_status, v_result, v_locked_until
    FROM public.qstash_deliveries d
    WHERE d.message_id = p_message_id
    FOR UPDATE;

    IF v_status = 'completed' THEN
        RETURN QUERY SELECT 'completed'::text, v_result;
        RETURN;
    END IF;

    IF v_status = 'processing' AND (v_locked_until IS NULL OR v_locked_until < now()) THEN
        UPDATE public.qstash_deliveries
        SET locked_until = now() + make_interval(secs => p_lock_seconds)
        WHERE message_id = p_message_id AND status = 'processing';
        RETURN QUERY SELECT 'claimed'::text, NULL::jsonb;
        RETURN;
    END IF;

    RETURN QUERY SELECT 'in_flight'::text, NULL::jsonb;
END;
$$;

CREATE OR REPLACE FUNCTION public.complete_qstash_delivery(
    p_message_id text,
    p_result jsonb
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
    v_updated int;
BEGIN
    UPDATE public.qstash_deliveries
    SET status = 'completed',
        result = COALESCE(p_result, '{}'::jsonb),
        locked_until = NULL,
        completed_at = now()
    WHERE message_id = p_message_id;

    GET DIAGNOSTICS v_updated = ROW_COUNT;
    RETURN v_updated > 0;
END;
$$;

CREATE OR REPLACE FUNCTION public.release_qstash_delivery(
    p_message_id text
)
RETURNS void
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
BEGIN
    DELETE FROM public.qstash_deliveries
    WHERE message_id = p_message_id AND status = 'processing';
END;
$$;

CREATE OR REPLACE FUNCTION public.cleanup_qstash_deliveries(
    p_older_than_hours int DEFAULT 48
)
RETURNS int
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
    v_deleted int;
BEGIN
    DELETE FROM public.qstash_deliveries
    WHERE status = 'completed'
      AND created_at < now() - make_interval(hours => p_older_than_hours);

    GET DIAGNOSTICS v_deleted = ROW_COUNT;
    RETURN v_deleted;
END;
$$;

REVOKE ALL ON FUNCTION public.claim_qstash_delivery(text, int) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.complete_qstash_delivery(text, jsonb) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.release_qstash_delivery(text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.cleanup_qstash_deliveries(int) FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.claim_qstash_delivery(text, int) TO service_role, jobsclick_api;
GRANT EXECUTE ON FUNCTION public.complete_qstash_delivery(text, jsonb) TO service_role, jobsclick_api;
GRANT EXECUTE ON FUNCTION public.release_qstash_delivery(text) TO service_role, jobsclick_api;
GRANT EXECUTE ON FUNCTION public.cleanup_qstash_deliveries(int) TO service_role, jobsclick_api, jobsclick_worker;
