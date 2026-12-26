-- Rollback for 20261222160000_seeker_resume_imports.sql
-- Note: Supabase Storage blocks direct DELETE FROM storage.buckets via storage.protect_delete().
-- Remove the 'resume-imports' bucket via the Storage API after emptying any objects if needed.
BEGIN;

DROP TABLE IF EXISTS public.seeker_resume_imports;

COMMIT;
