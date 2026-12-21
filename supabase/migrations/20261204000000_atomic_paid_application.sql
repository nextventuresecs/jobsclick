-- JOB-03 / WAL-02: Commit the application and its ledger entry together.
BEGIN;

CREATE FUNCTION public.rpc_submit_paid_application(
  p_application_id uuid, p_applicant_id uuid, p_job_id uuid
)
RETURNS timestamptz
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  v_created_at timestamptz;
BEGIN
  PERFORM 1 FROM public.users
  WHERE id = p_applicant_id AND status = 'active' AND role IN ('job_seeker', 'admin')
  FOR SHARE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'APPLICATION_FORBIDDEN' USING ERRCODE = '42501';
  END IF;

  PERFORM 1 FROM public.jobs
  WHERE id = p_job_id AND is_active AND (expiry_date IS NULL OR expiry_date > now())
  FOR SHARE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'JOB_NOT_ACTIVE' USING ERRCODE = 'P0001';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.credit_ledgers
    WHERE user_id = p_applicant_id AND reason IN ('starter', 'starter_credit')
  ) THEN
    PERFORM public.grant_starter_credits(p_applicant_id);
  END IF;

  PERFORM public.rpc_charge_application(p_applicant_id, p_job_id);

  INSERT INTO public.applications (id, job_id, applicant_id, status, source, created_by, updated_by)
  VALUES (p_application_id, p_job_id, p_applicant_id, 'applied', 'direct', p_applicant_id, p_applicant_id)
  RETURNING created_at INTO v_created_at;
  RETURN v_created_at;
END;
$$;

REVOKE ALL ON FUNCTION public.rpc_submit_paid_application(uuid, uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.rpc_submit_paid_application(uuid, uuid, uuid) TO service_role;

COMMIT;
