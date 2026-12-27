-- Migration: 20261227000100_sponsored_student_workspace.sql
-- INT-01, AUTH-05 (#178). Private sponsored-student workspace.
-- HUMAN REVIEW REQUIRED (per AGENTS.md: new table, RLS, SECURITY DEFINER RPCs, grants).
-- Keeps PUBLIC, anon, authenticated strictly deny-all (ADR 0002).

BEGIN;

CREATE TABLE public.institution_student_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  institution_id uuid NOT NULL REFERENCES public.institution_profiles(id) ON DELETE CASCADE,
  student_profile_id uuid NOT NULL REFERENCES public.job_seeker_profiles(id) ON DELETE CASCADE,
  sponsorship_id uuid NOT NULL REFERENCES public.institution_sponsorships(id) ON DELETE CASCADE,
  sender_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  body text NOT NULL CHECK (char_length(btrim(body)) BETWEEN 1 AND 1000),
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.institution_student_messages ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.institution_student_messages
  FROM PUBLIC, anon, authenticated, jobsclick_api, jobsclick_worker, service_role;

CREATE INDEX institution_student_messages_scope_idx
  ON public.institution_student_messages (student_profile_id, institution_id, sponsorship_id, created_at DESC, id DESC);

-- Internal scope helper: active student + active intermediary owner + active non-expired grant for same institution.
CREATE FUNCTION public.current_institution_student_scope()
RETURNS TABLE (
  institution_id uuid,
  owner_id uuid,
  profile_id uuid,
  student_id uuid,
  grant_id uuid
)
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = ''
AS $$
  SELECT i.id, owner.id, student.id, account.id, grant_row.id
  FROM public.job_seeker_profiles student
  JOIN public.users account
    ON account.id = student.user_id
   AND account.status = 'active'
   AND account.role = 'job_seeker'
  JOIN public.institution_profiles i
    ON i.id = student.institution_id
  JOIN public.users owner
    ON owner.id = i.user_id
   AND owner.status = 'active'
   AND owner.role = 'intermediary'
  JOIN public.institution_sponsorships grant_row
    ON grant_row.id = student.sponsorship_id
   AND grant_row.institution_id = i.id
   AND grant_row.status = 'active'
   AND grant_row.expires_at > now()
  WHERE student.seeker_type = 'student';
$$;

-- 1. Latest 50 job applications for an actively sponsored student (no employer/contact details).
CREATE FUNCTION public.read_institution_student_applications(p_actor_id uuid, p_profile_id uuid)
RETURNS TABLE (applications jsonb)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT coalesce((
    SELECT jsonb_agg(
      jsonb_build_object('id', recent.id, 'jobTitle', recent.title, 'status', recent.status)
      ORDER BY recent.created_at DESC, recent.id DESC
    )
    FROM (
      SELECT a.id, a.created_at, a.status, j.title
      FROM public.applications a
      LEFT JOIN public.jobs j ON j.id = a.job_id
      WHERE a.applicant_id = scope.student_id
      ORDER BY a.created_at DESC, a.id DESC
      LIMIT 50
    ) recent
  ), '[]'::jsonb)
  FROM public.current_institution_student_scope() scope
  WHERE scope.owner_id = p_actor_id
    AND scope.profile_id = p_profile_id;
$$;

-- 2. Allowlisted no-contact resume summary (never phone, email, Aadhaar, or CV PDF URL).
CREATE FUNCTION public.read_institution_student_resume(p_actor_id uuid, p_profile_id uuid)
RETURNS TABLE (
  name text,
  qualification text,
  city text,
  skills text[],
  experience_years integer
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT
    student.full_name::text,
    student.qualification::text,
    student.city::text,
    student.skills::text[],
    student.experience_years::integer
  FROM public.current_institution_student_scope() scope
  JOIN public.job_seeker_profiles student ON student.id = scope.profile_id
  WHERE scope.owner_id = p_actor_id
    AND scope.profile_id = p_profile_id;
$$;

-- 3. Latest 50 one-way notices scoped strictly to current active sponsorship grant.
-- Admin supplies p_profile_id; student inbox passes p_profile_id = NULL and uses authenticated actor id.
CREATE FUNCTION public.read_institution_student_messages(p_actor_id uuid, p_profile_id uuid DEFAULT NULL)
RETURNS TABLE (messages jsonb)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT coalesce((
    SELECT jsonb_agg(
      jsonb_build_object('id', recent.id, 'body', recent.body, 'createdAt', recent.created_at)
      ORDER BY recent.created_at DESC, recent.id DESC
    )
    FROM (
      SELECT m.id, m.body, m.created_at
      FROM public.institution_student_messages m
      WHERE m.student_profile_id = scope.profile_id
        AND m.institution_id = scope.institution_id
        AND m.sponsorship_id = scope.grant_id
        AND m.sender_id = scope.owner_id
      ORDER BY m.created_at DESC, m.id DESC
      LIMIT 50
    ) recent
  ), '[]'::jsonb)
  FROM public.current_institution_student_scope() scope
  WHERE (p_profile_id IS NOT NULL AND scope.owner_id = p_actor_id AND scope.profile_id = p_profile_id)
     OR (p_profile_id IS NULL AND scope.student_id = p_actor_id);
$$;

-- 4. Send one-way plain-text notice tied to the current active sponsorship grant.
CREATE FUNCTION public.send_institution_student_message(p_actor_id uuid, p_profile_id uuid, p_body text)
RETURNS TABLE (id uuid, body text, "createdAt" timestamptz)
LANGUAGE sql
VOLATILE
SECURITY DEFINER
SET search_path = ''
AS $$
  INSERT INTO public.institution_student_messages AS m
    (institution_id, student_profile_id, sponsorship_id, sender_id, body)
  SELECT scope.institution_id, scope.profile_id, scope.grant_id, scope.owner_id, btrim(p_body)
  FROM public.current_institution_student_scope() scope
  WHERE scope.owner_id = p_actor_id
    AND scope.profile_id = p_profile_id
  RETURNING m.id, m.body, m.created_at;
$$;

REVOKE ALL ON FUNCTION public.current_institution_student_scope()
  FROM PUBLIC, anon, authenticated, jobsclick_api, jobsclick_worker, service_role;

REVOKE ALL ON FUNCTION
  public.read_institution_student_applications(uuid, uuid),
  public.read_institution_student_resume(uuid, uuid),
  public.read_institution_student_messages(uuid, uuid),
  public.send_institution_student_message(uuid, uuid, text)
FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION
  public.read_institution_student_applications(uuid, uuid),
  public.read_institution_student_resume(uuid, uuid),
  public.read_institution_student_messages(uuid, uuid),
  public.send_institution_student_message(uuid, uuid, text)
TO service_role, jobsclick_api;

NOTIFY pgrst, 'reload schema';

COMMIT;
