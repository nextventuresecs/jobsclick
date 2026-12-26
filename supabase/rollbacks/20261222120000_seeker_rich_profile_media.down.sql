-- Rollback for 20261222120000_seeker_rich_profile_media.sql
-- Note: Supabase Storage blocks direct DELETE FROM storage.buckets via storage.protect_delete().
-- Remove the 'profile-media' bucket via the Storage API after emptying any objects if needed.
BEGIN;

ALTER TABLE public.job_seeker_profiles
  DROP CONSTRAINT IF EXISTS job_seeker_profiles_experiences_is_array,
  DROP CONSTRAINT IF EXISTS job_seeker_profiles_educations_is_array,
  DROP CONSTRAINT IF EXISTS job_seeker_profiles_certifications_is_array,
  DROP COLUMN IF EXISTS cover_url,
  DROP COLUMN IF EXISTS experiences,
  DROP COLUMN IF EXISTS educations,
  DROP COLUMN IF EXISTS certifications;

COMMIT;
