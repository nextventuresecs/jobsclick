-- Rollback: 20261227000100_sponsored_student_workspace.down.sql
-- Only run on disposable DBs or after confirming no production data depends on institution_student_messages.

BEGIN;

DROP FUNCTION IF EXISTS public.send_institution_student_message(uuid, uuid, text);
DROP FUNCTION IF EXISTS public.read_institution_student_messages(uuid, uuid);
DROP FUNCTION IF EXISTS public.read_institution_student_resume(uuid, uuid);
DROP FUNCTION IF EXISTS public.read_institution_student_applications(uuid, uuid);
DROP FUNCTION IF EXISTS public.current_institution_student_scope();
DROP TABLE IF EXISTS public.institution_student_messages;

NOTIFY pgrst, 'reload schema';

COMMIT;
