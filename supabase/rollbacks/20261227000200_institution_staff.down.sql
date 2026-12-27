-- Rollback: 20261227000200_institution_staff.down.sql
-- Only run on disposable DBs or after confirming no active staff memberships depend on it.

BEGIN;

DROP FUNCTION IF EXISTS public.read_institution_member_rosters(uuid);
DROP FUNCTION IF EXISTS public.accept_institution_staff_invite(text, text);
DROP FUNCTION IF EXISTS public.resolve_institution_staff_invite(text);
DROP FUNCTION IF EXISTS public.revoke_institution_staff_invite(uuid, uuid);
DROP FUNCTION IF EXISTS public.list_institution_staff_invites(uuid);
DROP FUNCTION IF EXISTS public.issue_institution_staff_invite(uuid, text, text);
DROP FUNCTION IF EXISTS private_institution.admin_institution(uuid);
DROP TABLE IF EXISTS private_institution.staff_memberships;
DROP TABLE IF EXISTS private_institution.staff_invites;
DROP SCHEMA IF EXISTS private_institution;

NOTIFY pgrst, 'reload schema';

COMMIT;
