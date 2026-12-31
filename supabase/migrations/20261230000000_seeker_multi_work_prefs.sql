-- Migration: Multi-select work preferences for job seeker profiles
-- Adds employment_types[] and work_modes[] while keeping legacy single columns
-- (employment_type, work_mode) in sync for backwards compatibility.
-- HUMAN REVIEW REQUIRED per AGENTS.md (migration touching existing table).

BEGIN;

ALTER TABLE public.job_seeker_profiles
  ADD COLUMN IF NOT EXISTS employment_types text[] NOT NULL DEFAULT '{}'::text[],
  ADD COLUMN IF NOT EXISTS work_modes text[] NOT NULL DEFAULT '{}'::text[];

-- Backfill existing single-value preferences into the new array columns
UPDATE public.job_seeker_profiles
SET employment_types = ARRAY[employment_type]
WHERE employment_type IS NOT NULL
  AND cardinality(employment_types) = 0;

UPDATE public.job_seeker_profiles
SET work_modes = ARRAY[work_mode]
WHERE work_mode IS NOT NULL
  AND cardinality(work_modes) = 0;

-- Guard allowed enum values
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'job_seeker_profiles_employment_types_check'
  ) THEN
    ALTER TABLE public.job_seeker_profiles
      ADD CONSTRAINT job_seeker_profiles_employment_types_check
      CHECK (
        employment_types <@ ARRAY[
          'full_time',
          'part_time',
          'contract',
          'internship',
          'apprenticeship',
          'freelance'
        ]::text[]
      );
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'job_seeker_profiles_work_modes_check'
  ) THEN
    ALTER TABLE public.job_seeker_profiles
      ADD CONSTRAINT job_seeker_profiles_work_modes_check
      CHECK (work_modes <@ ARRAY['onsite', 'hybrid', 'remote']::text[]);
  END IF;
END $$;

COMMIT;
