-- Migration: 20261227000200_institution_staff.sql
-- INT-01, AUTH-01 (#178). Institution staff invites & basic roster memberships (email-first).
-- HUMAN REVIEW REQUIRED (per AGENTS.md: new schema/tables, RLS, SECURITY DEFINER RPCs, grants).
-- Keeps PUBLIC, anon, authenticated strictly deny-all (ADR 0002).

BEGIN;

CREATE SCHEMA IF NOT EXISTS private_institution;
REVOKE ALL ON SCHEMA private_institution FROM PUBLIC, anon, authenticated;

CREATE TABLE private_institution.staff_invites (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  institution_id uuid NOT NULL REFERENCES public.institution_profiles(id) ON DELETE CASCADE,
  invited_by uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  invited_email text NOT NULL,
  token_hash text NOT NULL UNIQUE CHECK (token_hash ~ '^[a-f0-9]{64}$'),
  expires_at timestamptz NOT NULL DEFAULT now() + interval '7 days',
  revoked_at timestamptz,
  accepted_by uuid REFERENCES public.users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE private_institution.staff_memberships (
  institution_id uuid NOT NULL REFERENCES public.institution_profiles(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  invite_id uuid NOT NULL UNIQUE REFERENCES private_institution.staff_invites(id) ON DELETE CASCADE,
  expires_at timestamptz,
  revoked_at timestamptz,
  PRIMARY KEY (institution_id, user_id)
);

CREATE INDEX staff_invites_institution_idx
  ON private_institution.staff_invites (institution_id, created_at DESC);
CREATE INDEX staff_memberships_user_idx
  ON private_institution.staff_memberships (user_id);

ALTER TABLE private_institution.staff_invites ENABLE ROW LEVEL SECURITY;
ALTER TABLE private_institution.staff_memberships ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE private_institution.staff_invites, private_institution.staff_memberships
  FROM PUBLIC, anon, authenticated, jobsclick_api, jobsclick_worker, service_role;

CREATE OR REPLACE FUNCTION private_institution.admin_institution(p_actor uuid)
RETURNS uuid
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = ''
AS $$
  SELECT i.id
  FROM public.institution_profiles i
  JOIN public.users u ON u.id = i.user_id
  WHERE u.id = p_actor
    AND u.role = 'intermediary'
    AND u.status = 'active'
  LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.issue_institution_staff_invite(
  p_actor uuid,
  p_email text,
  p_token_hash text
)
RETURNS TABLE (id uuid, expires_at timestamptz)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  tenant uuid := private_institution.admin_institution(p_actor);
  issued private_institution.staff_invites%rowtype;
BEGIN
  IF tenant IS NULL THEN
    RETURN;
  END IF;
  IF p_email IS NULL
     OR p_email <> lower(btrim(p_email))
     OR length(p_email) > 254
     OR position('@' IN p_email) < 2
     OR p_token_hash IS NULL
     OR p_token_hash !~ '^[a-f0-9]{64}$' THEN
    RAISE EXCEPTION USING ERRCODE = '22023', MESSAGE = 'INSTITUTION_STAFF_INVITE_INVALID';
  END IF;
  INSERT INTO private_institution.staff_invites (institution_id, invited_by, invited_email, token_hash)
  VALUES (tenant, p_actor, p_email, p_token_hash)
  RETURNING * INTO issued;

  INSERT INTO public.audit_logs (actor_id, action, meta)
  VALUES (
    p_actor,
    'INSTITUTION_STAFF_INVITED',
    jsonb_build_object('institutionId', tenant, 'inviteId', issued.id)
  );
  RETURN QUERY SELECT issued.id, issued.expires_at;
END;
$$;

CREATE OR REPLACE FUNCTION public.list_institution_staff_invites(p_actor uuid)
RETURNS TABLE (id uuid, email text, status text, expires_at timestamptz)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT
    s.id,
    s.invited_email,
    CASE
      WHEN s.revoked_at IS NOT NULL THEN 'revoked'
      WHEN s.accepted_by IS NOT NULL THEN
        CASE
          WHEN EXISTS (
            SELECT 1
            FROM private_institution.staff_memberships m
            WHERE m.invite_id = s.id
              AND m.revoked_at IS NULL
              AND (m.expires_at IS NULL OR m.expires_at > now())
          ) THEN 'active'
          ELSE 'expired'
        END
      WHEN s.expires_at <= now() THEN 'expired'
      ELSE 'invited'
    END,
    s.expires_at
  FROM private_institution.staff_invites s
  WHERE s.institution_id = private_institution.admin_institution(p_actor)
  ORDER BY s.created_at DESC, s.id DESC
  LIMIT 100;
$$;

CREATE OR REPLACE FUNCTION public.revoke_institution_staff_invite(p_actor uuid, p_invite uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  tenant uuid := private_institution.admin_institution(p_actor);
BEGIN
  IF tenant IS NULL THEN
    RETURN false;
  END IF;
  UPDATE private_institution.staff_invites s
  SET revoked_at = now()
  WHERE s.id = p_invite
    AND s.institution_id = tenant
    AND s.revoked_at IS NULL;
  IF NOT FOUND THEN
    RETURN false;
  END IF;
  UPDATE private_institution.staff_memberships m
  SET revoked_at = now()
  WHERE m.invite_id = p_invite
    AND m.institution_id = tenant;

  INSERT INTO public.audit_logs (actor_id, action, meta)
  VALUES (
    p_actor,
    'INSTITUTION_STAFF_REVOKED',
    jsonb_build_object('institutionId', tenant, 'inviteId', p_invite)
  );
  RETURN true;
END;
$$;

CREATE OR REPLACE FUNCTION public.resolve_institution_staff_invite(p_token_hash text)
RETURNS TABLE (institution_name text, invited_email text)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT i.institution_name::text, s.invited_email
  FROM private_institution.staff_invites s
  JOIN public.institution_profiles i ON i.id = s.institution_id
  WHERE s.token_hash = p_token_hash
    AND s.revoked_at IS NULL
    AND s.accepted_by IS NULL
    AND s.expires_at > now()
    AND private_institution.admin_institution(s.invited_by) = s.institution_id;
$$;

CREATE OR REPLACE FUNCTION public.accept_institution_staff_invite(
  p_token_hash text,
  p_verified_email text
)
RETURNS TABLE (user_id uuid, institution_id uuid)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  invitation private_institution.staff_invites%rowtype;
  account public.users%rowtype;
BEGIN
  IF p_token_hash IS NULL OR p_token_hash !~ '^[a-f0-9]{64}$'
     OR p_verified_email IS NULL OR p_verified_email <> lower(btrim(p_verified_email)) THEN
    RETURN;
  END IF;

  SELECT s.* INTO invitation
  FROM private_institution.staff_invites s
  WHERE s.token_hash = p_token_hash
  FOR UPDATE;

  IF NOT FOUND
     OR invitation.revoked_at IS NOT NULL
     OR invitation.accepted_by IS NOT NULL
     OR invitation.expires_at <= now()
     OR invitation.invited_email <> p_verified_email
     OR private_institution.admin_institution(invitation.invited_by) IS DISTINCT FROM invitation.institution_id THEN
    RETURN;
  END IF;

  -- Reuse active account matched by verified lowercase email, or create an email-only non-privileged user.
  BEGIN
    SELECT u.* INTO STRICT account
    FROM public.users u
    WHERE lower(u.email) = p_verified_email
    FOR UPDATE;
  EXCEPTION
    WHEN NO_DATA_FOUND THEN
      account := NULL;
    WHEN TOO_MANY_ROWS THEN
      RETURN;
  END;

  IF account.id IS NULL THEN
    INSERT INTO public.users (email, email_verified_at, role, status, source)
    VALUES (p_verified_email, now(), 'job_seeker', 'active', 'institution_staff_invite')
    RETURNING * INTO account;
  ELSIF account.status <> 'active' THEN
    RETURN;
  ELSIF account.email_verified_at IS NULL THEN
    UPDATE public.users SET email_verified_at = now() WHERE id = account.id RETURNING * INTO account;
  END IF;

  INSERT INTO private_institution.staff_memberships (institution_id, user_id, invite_id)
  VALUES (invitation.institution_id, account.id, invitation.id)
  ON CONFLICT (institution_id, user_id)
  DO UPDATE SET invite_id = EXCLUDED.invite_id, revoked_at = NULL, expires_at = NULL;

  UPDATE private_institution.staff_invites
  SET accepted_by = account.id
  WHERE id = invitation.id;

  INSERT INTO public.audit_logs (actor_id, action, meta)
  VALUES (
    account.id,
    'INSTITUTION_STAFF_ACCEPTED',
    jsonb_build_object('institutionId', invitation.institution_id, 'inviteId', invitation.id)
  );

  RETURN QUERY SELECT account.id, invitation.institution_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.read_institution_member_rosters(p_actor uuid)
RETURNS TABLE (institution_id uuid, institution_name text, students jsonb)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT
    i.id,
    i.institution_name::text,
    coalesce((
      SELECT jsonb_agg(
        jsonb_build_object('id', roster.id, 'name', roster.full_name, 'status', roster.status)
        ORDER BY roster.full_name, roster.id
      )
      FROM (
        SELECT s.id, s.full_name, student.status
        FROM public.job_seeker_profiles s
        JOIN public.users student ON student.id = s.user_id AND student.role = 'job_seeker'
        WHERE s.institution_id = i.id
          AND s.seeker_type = 'student'
          AND (
            student.status = 'invited'
            OR (
              student.status = 'active'
              AND EXISTS (
                SELECT 1
                FROM public.institution_sponsorships g
                WHERE g.id = s.sponsorship_id
                  AND g.institution_id = i.id
                  AND g.status = 'active'
                  AND g.expires_at > now()
              )
            )
          )
        ORDER BY s.full_name, s.id
        LIMIT 500
      ) roster
    ), '[]'::jsonb)
  FROM private_institution.staff_memberships m
  JOIN public.users u ON u.id = m.user_id AND u.status = 'active'
  JOIN public.institution_profiles i ON i.id = m.institution_id
  WHERE m.user_id = p_actor
    AND m.revoked_at IS NULL
    AND (m.expires_at IS NULL OR m.expires_at > now());
$$;

REVOKE ALL ON FUNCTION private_institution.admin_institution(uuid)
  FROM PUBLIC, anon, authenticated, jobsclick_api, jobsclick_worker, service_role;

REVOKE ALL ON FUNCTION
  public.issue_institution_staff_invite(uuid, text, text),
  public.list_institution_staff_invites(uuid),
  public.revoke_institution_staff_invite(uuid, uuid),
  public.resolve_institution_staff_invite(text),
  public.accept_institution_staff_invite(text, text),
  public.read_institution_member_rosters(uuid)
FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION
  public.issue_institution_staff_invite(uuid, text, text),
  public.list_institution_staff_invites(uuid),
  public.revoke_institution_staff_invite(uuid, uuid),
  public.resolve_institution_staff_invite(text),
  public.accept_institution_staff_invite(text, text),
  public.read_institution_member_rosters(uuid)
TO service_role, jobsclick_api;

NOTIFY pgrst, 'reload schema';

COMMIT;
