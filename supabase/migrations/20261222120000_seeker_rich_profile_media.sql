-- DRAFT FOR HUMAN REVIEW (AGENTS.md)
-- Additive schema extension for job seeker rich profiles & media:
--   - cover_url: featured profile banner image URL
--   - experiences: JSONB array of work experience / role entries (max 20)
--   - educations: JSONB array of education entries (max 20)
--   - certifications: JSONB array of certification & training entries (max 20)
--   - profile-media: public-read storage bucket (2 MB, jpeg/png/webp); writes confined to service_role per ADR 0002

BEGIN;

ALTER TABLE public.job_seeker_profiles
  ADD COLUMN IF NOT EXISTS cover_url text,
  ADD COLUMN IF NOT EXISTS experiences jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS educations jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS certifications jsonb NOT NULL DEFAULT '[]'::jsonb;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'job_seeker_profiles_experiences_is_array'
      AND conrelid = 'public.job_seeker_profiles'::regclass
  ) THEN
    ALTER TABLE public.job_seeker_profiles
      ADD CONSTRAINT job_seeker_profiles_experiences_is_array
      CHECK (jsonb_typeof(experiences) = 'array' AND jsonb_array_length(experiences) <= 20);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'job_seeker_profiles_educations_is_array'
      AND conrelid = 'public.job_seeker_profiles'::regclass
  ) THEN
    ALTER TABLE public.job_seeker_profiles
      ADD CONSTRAINT job_seeker_profiles_educations_is_array
      CHECK (jsonb_typeof(educations) = 'array' AND jsonb_array_length(educations) <= 20);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'job_seeker_profiles_certifications_is_array'
      AND conrelid = 'public.job_seeker_profiles'::regclass
  ) THEN
    ALTER TABLE public.job_seeker_profiles
      ADD CONSTRAINT job_seeker_profiles_certifications_is_array
      CHECK (jsonb_typeof(certifications) = 'array' AND jsonb_array_length(certifications) <= 20);
  END IF;
END $$;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'storage' AND table_name = 'buckets'
  ) THEN
    INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
    VALUES (
      'profile-media',
      'profile-media',
      true,
      2097152,
      ARRAY['image/jpeg', 'image/png', 'image/webp']
    )
    ON CONFLICT (id) DO NOTHING;
  END IF;
END $$;

COMMIT;
