-- ==============================================================================
-- Migration: 20261225150000_feature_job_tier_costs_and_api_grants.sql
-- Purpose:
--   1. Store duration-tiered featured job promotion prices in public.credit_action_costs:
--        feature_job_7d  = 50
--        feature_job_14d = 90
--        feature_job_30d = 160
--      Admins can update these at runtime via PUT /wallet/costs.
--   2. Re-grant EXECUTE on wallet/promotion RPCs to jobsclick_api (Option 3 target role),
--      keeping PUBLIC, anon, and authenticated revoked.
-- ==============================================================================

INSERT INTO public.credit_action_costs (action, cost)
VALUES
  ('feature_job_7d', 50),
  ('feature_job_14d', 90),
  ('feature_job_30d', 160)
ON CONFLICT (action) DO NOTHING;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'jobsclick_api') THEN
    GRANT EXECUTE ON FUNCTION
      public.promote_job_with_ledger(uuid, uuid, integer, integer),
      public.unlock_contact_with_ledger(uuid, uuid, integer),
      public.rpc_deduct_credits(uuid, integer, text, uuid, text)
    TO jobsclick_api;
  END IF;
EXCEPTION
  WHEN insufficient_privilege THEN
    RAISE NOTICE 'Skipping jobsclick_api grants in restricted DB context: %', SQLERRM;
END $$;
