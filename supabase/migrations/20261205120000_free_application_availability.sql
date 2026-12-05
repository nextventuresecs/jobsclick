-- JOB-01 / JOB-03: Serialize free applications with vacancy closure.
BEGIN;

CREATE SCHEMA private_jobs;
REVOKE ALL ON SCHEMA private_jobs FROM PUBLIC, anon, authenticated;

CREATE FUNCTION private_jobs.submit_free_application(
  p_id uuid, p_applicant_id uuid, p_job_id uuid, p_created_at timestamptz
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_active boolean;
  v_expiry timestamptz;
BEGIN
  PERFORM 1 FROM public.users
    WHERE id = p_applicant_id AND status = 'active' AND role IN ('job_seeker', 'admin')
    FOR SHARE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'APPLICATION_FORBIDDEN' USING ERRCODE = '42501';
  END IF;

  SELECT is_active, expiry_date INTO v_active, v_expiry
    FROM public.jobs WHERE id = p_job_id FOR SHARE;
  IF NOT FOUND OR v_active IS NOT TRUE OR (v_expiry IS NOT NULL AND v_expiry <= clock_timestamp()) THEN
    RAISE EXCEPTION 'JOB_NOT_ACTIVE' USING ERRCODE = 'P0001';
  END IF;

  INSERT INTO public.applications
    (id, job_id, applicant_id, status, source, created_by, updated_by, created_at, updated_at)
  VALUES (p_id, p_job_id, p_applicant_id, 'applied', 'direct', p_applicant_id, p_applicant_id, p_created_at, p_created_at);
END;
$$;

CREATE FUNCTION public.rpc_submit_free_application(
  p_id uuid, p_applicant_id uuid, p_job_id uuid, p_created_at timestamptz
)
RETURNS void
LANGUAGE sql
SECURITY INVOKER
SET search_path = ''
RETURN private_jobs.submit_free_application(p_id, p_applicant_id, p_job_id, p_created_at);

REVOKE ALL ON FUNCTION private_jobs.submit_free_application(uuid, uuid, uuid, timestamptz)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION private_jobs.submit_free_application(uuid, uuid, uuid, timestamptz)
  TO service_role, jobsclick_api;
REVOKE ALL ON FUNCTION public.rpc_submit_free_application(uuid, uuid, uuid, timestamptz)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.rpc_submit_free_application(uuid, uuid, uuid, timestamptz)
  TO service_role, jobsclick_api;

NOTIFY pgrst, 'reload schema';
COMMIT;
