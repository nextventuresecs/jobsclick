-- DRAFT FOR HUMAN REVIEW (AGENTS.md)
-- Migration 3/4: Seeker social posts & work links (max 6 per profile enforced in API).
-- RLS enabled, deny-all for anon/authenticated per ADR 0002; scoped access via jobsclick_api.

BEGIN;

CREATE TABLE IF NOT EXISTS public.seeker_social_posts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  profile_id uuid NOT NULL REFERENCES public.job_seeker_profiles(id) ON DELETE CASCADE,
  platform text NOT NULL CHECK (platform IN ('youtube', 'instagram', 'linkedin', 'x', 'facebook', 'behance', 'github')),
  url text NOT NULL CHECK (url ~ '^https://'),
  title text CHECK (title IS NULL OR char_length(title) <= 160),
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS seeker_social_posts_profile_order_idx
  ON public.seeker_social_posts (profile_id, sort_order ASC, created_at DESC);

ALTER TABLE public.seeker_social_posts ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.seeker_social_posts FROM PUBLIC, anon, authenticated;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'jobsclick_api') THEN
    GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.seeker_social_posts TO jobsclick_api;
  END IF;
EXCEPTION
  WHEN insufficient_privilege THEN
    RAISE NOTICE 'Skipping jobsclick_api grant in restricted DB context: %', SQLERRM;
END $$;

COMMIT;
