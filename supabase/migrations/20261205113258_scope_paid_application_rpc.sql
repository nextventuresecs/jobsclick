-- JOB-03 / WAL-02 / AUTHZ-12: expose the atomic paid application to the scoped API role.
BEGIN;

-- Keep the privileged transaction in the unexposed payments schema.
ALTER FUNCTION public.rpc_submit_paid_application(uuid, uuid, uuid) SET SCHEMA private_payments;
ALTER FUNCTION private_payments.rpc_submit_paid_application(uuid, uuid, uuid) RENAME TO submit_paid_application;
ALTER FUNCTION private_payments.submit_paid_application(uuid, uuid, uuid) SECURITY DEFINER;

-- Bind the private operation at definition time so the API needs no private schema USAGE.
CREATE FUNCTION public.rpc_submit_paid_application(
  p_application_id uuid, p_applicant_id uuid, p_job_id uuid
)
RETURNS timestamptz
LANGUAGE sql
SECURITY INVOKER
SET search_path = ''
RETURN private_payments.submit_paid_application(p_application_id, p_applicant_id, p_job_id);

REVOKE ALL ON FUNCTION private_payments.submit_paid_application(uuid, uuid, uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.rpc_submit_paid_application(uuid, uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION private_payments.submit_paid_application(uuid, uuid, uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.rpc_submit_paid_application(uuid, uuid, uuid) TO service_role;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_catalog.pg_roles WHERE rolname = 'jobsclick_api') THEN
    GRANT EXECUTE ON FUNCTION private_payments.submit_paid_application(uuid, uuid, uuid) TO jobsclick_api;
    GRANT EXECUTE ON FUNCTION public.rpc_submit_paid_application(uuid, uuid, uuid) TO jobsclick_api;
  END IF;
EXCEPTION
  WHEN insufficient_privilege THEN
    RAISE NOTICE 'Skipping paid application grant in restricted DB context: %', SQLERRM;
END $$;

NOTIFY pgrst, 'reload schema';

COMMIT;
