-- DRAFT FOR HUMAN REVIEW (AGENTS.md)
-- Migration 1/4: Seeker profile visibility & public handle settings.
-- Hard Invariant #1/#3/#5/#7:
--   - Default visibility is strictly 'private'.
--   - Default indexable is strictly false.
--   - Zero anon/authenticated read grants on job_seeker_profiles; public /p/{handle}
--     data is served exclusively via strict server-side allow-list DTO in the API.

BEGIN;

ALTER TABLE public.job_seeker_profiles
  ADD COLUMN IF NOT EXISTS handle text,
  ADD COLUMN IF NOT EXISTS visibility text NOT NULL DEFAULT 'private',
  ADD COLUMN IF NOT EXISTS indexable boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS public_sections jsonb NOT NULL DEFAULT jsonb_build_object(
    'showcase', true,
    'skills', true,
    'experience', true,
    'education', true,
    'certifications', true,
    'social', true,
    'institutionBadge', false
  ),
  ADD COLUMN IF NOT EXISTS availability text NOT NULL DEFAULT 'open',
  ADD COLUMN IF NOT EXISTS published_at timestamptz;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'job_seeker_profiles_handle_format'
      AND conrelid = 'public.job_seeker_profiles'::regclass
  ) THEN
    ALTER TABLE public.job_seeker_profiles
      ADD CONSTRAINT job_seeker_profiles_handle_format
      CHECK (
        handle IS NULL
        OR handle ~ '^[a-z0-9][a-z0-9-]{2,38}[a-z0-9]$'
      );
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'job_seeker_profiles_visibility_check'
      AND conrelid = 'public.job_seeker_profiles'::regclass
  ) THEN
    ALTER TABLE public.job_seeker_profiles
      ADD CONSTRAINT job_seeker_profiles_visibility_check
      CHECK (visibility IN ('private', 'public'));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'job_seeker_profiles_availability_check'
      AND conrelid = 'public.job_seeker_profiles'::regclass
  ) THEN
    ALTER TABLE public.job_seeker_profiles
      ADD CONSTRAINT job_seeker_profiles_availability_check
      CHECK (availability IN ('open', 'freelance', 'not_looking'));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'job_seeker_profiles_public_sections_is_object'
      AND conrelid = 'public.job_seeker_profiles'::regclass
  ) THEN
    ALTER TABLE public.job_seeker_profiles
      ADD CONSTRAINT job_seeker_profiles_public_sections_is_object
      CHECK (jsonb_typeof(public_sections) = 'object');
  END IF;
END $$;

CREATE UNIQUE INDEX IF NOT EXISTS job_seeker_profiles_handle_unique_idx
  ON public.job_seeker_profiles (handle)
  WHERE handle IS NOT NULL;

CREATE INDEX IF NOT EXISTS job_seeker_profiles_public_lookup_idx
  ON public.job_seeker_profiles (handle, visibility)
  WHERE visibility = 'public' AND handle IS NOT NULL;

COMMIT;
