-- INFRA-13: Worker acknowledgements must match the attempt that owns the claim.
BEGIN;

CREATE FUNCTION public.rpc_complete_claimed_dispatch_outbox(p_id uuid, p_attempt int)
RETURNS boolean
LANGUAGE sql
SECURITY INVOKER
SET search_path = ''
AS $$
  WITH completed AS (
    UPDATE public.dispatch_outbox
    SET status = 'dispatched', dispatched_at = now(), updated_at = now()
    WHERE id = p_id AND status = 'pending' AND attempts = p_attempt
    RETURNING id
  )
  SELECT EXISTS (SELECT 1 FROM completed);
$$;

CREATE FUNCTION public.rpc_fail_claimed_dispatch_outbox(p_id uuid, p_attempt int, p_error text)
RETURNS text
LANGUAGE sql
SECURITY INVOKER
SET search_path = ''
AS $$
  WITH failed AS (
    UPDATE public.dispatch_outbox
    SET status = CASE WHEN attempts >= max_attempts THEN 'dead' ELSE 'pending' END,
        next_attempt_at = now() + make_interval(secs => LEAST(300, (power(2, LEAST(attempts, 6))::int) * 5)),
        last_error = left(COALESCE(p_error, 'UNKNOWN_ERROR'), 200),
        updated_at = now()
    WHERE id = p_id AND status = 'pending' AND attempts = p_attempt
    RETURNING status
  )
  SELECT COALESCE((SELECT status FROM failed), 'stale');
$$;

-- Synchronous publishers acknowledge a confirmed enqueue without claiming it.
CREATE OR REPLACE FUNCTION public.rpc_complete_dispatch_outbox(p_id uuid)
RETURNS void
LANGUAGE sql
SECURITY INVOKER
SET search_path = ''
AS $$
  UPDATE public.dispatch_outbox
  SET status = 'dispatched', dispatched_at = now(), updated_at = now()
  WHERE id = p_id AND status = 'pending';
$$;

-- Old workers cannot identify a claim. Let claimed rows retry at lease expiry
-- until the workers using attempt-aware acknowledgements are deployed.
CREATE OR REPLACE FUNCTION public.rpc_fail_dispatch_outbox(p_id uuid, p_error text)
RETURNS text
LANGUAGE sql
SECURITY INVOKER
SET search_path = ''
AS $$
  SELECT 'stale'::text;
$$;

REVOKE ALL ON FUNCTION public.rpc_complete_claimed_dispatch_outbox(uuid, int) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.rpc_fail_claimed_dispatch_outbox(uuid, int, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.rpc_complete_claimed_dispatch_outbox(uuid, int) TO service_role, jobsclick_api;
GRANT EXECUTE ON FUNCTION public.rpc_fail_claimed_dispatch_outbox(uuid, int, text) TO service_role, jobsclick_api;

NOTIFY pgrst, 'reload schema';
COMMIT;
