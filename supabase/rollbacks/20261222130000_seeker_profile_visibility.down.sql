-- Rollback for 20261222130000_seeker_profile_visibility.sql
BEGIN;

DROP INDEX IF EXISTS public.job_seeker_profiles_public_lookup_idx;
DROP INDEX IF EXISTS public.job_seeker_profiles_handle_unique_idx;

ALTER TABLE public.job_seeker_profiles
  DROP CONSTRAINT IF EXISTS job_seeker_profiles_handle_format,
  DROP CONSTRAINT IF EXISTS job_seeker_profiles_visibility_check,
  DROP CONSTRAINT IF EXISTS job_seeker_profiles_availability_check,
  DROP CONSTRAINT IF EXISTS job_seeker_profiles_public_sections_is_object,
  DROP COLUMN IF EXISTS handle,
  DROP COLUMN IF EXISTS visibility,
  DROP COLUMN IF EXISTS indexable,
  DROP COLUMN IF EXISTS public_sections,
  DROP COLUMN IF EXISTS availability,
  DROP COLUMN IF EXISTS published_at;

COMMIT;
