-- DRAFT FOR HUMAN REVIEW (AGENTS.md)
-- Migration 2/4: Seeker portfolio items (proof of work).
-- RLS enabled, deny-all for anon/authenticated per ADR 0002; scoped access via jobsclick_api.

BEGIN;

CREATE TABLE IF NOT EXISTS public.seeker_portfolio_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  profile_id uuid NOT NULL REFERENCES public.job_seeker_profiles(id) ON DELETE CASCADE,
  title text NOT NULL CHECK (char_length(trim(title)) BETWEEN 2 AND 120),
  description text CHECK (description IS NULL OR char_length(description) <= 1500),
  media_urls text[] NOT NULL DEFAULT ARRAY[]::text[] CHECK (coalesce(array_length(media_urls, 1), 0) <= 6),
  external_url text CHECK (external_url IS NULL OR external_url ~ '^https?://'),
  skills text[] NOT NULL DEFAULT ARRAY[]::text[] CHECK (coalesce(array_length(skills, 1), 0) <= 12),
  completed_month smallint CHECK (completed_month IS NULL OR completed_month BETWEEN 1 AND 12),
  completed_year smallint CHECK (completed_year IS NULL OR completed_year BETWEEN 1990 AND 2100),
  client_name text CHECK (client_name IS NULL OR char_length(client_name) <= 120),
  client_display_confirmed boolean NOT NULL DEFAULT false,
  is_featured boolean NOT NULL DEFAULT false,
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT seeker_portfolio_items_client_consent
    CHECK (client_name IS NULL OR char_length(trim(client_name)) = 0 OR client_display_confirmed = true)
);

CREATE INDEX IF NOT EXISTS seeker_portfolio_items_profile_order_idx
  ON public.seeker_portfolio_items (profile_id, is_featured DESC, sort_order ASC, created_at DESC);

ALTER TABLE public.seeker_portfolio_items ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.seeker_portfolio_items FROM PUBLIC, anon, authenticated;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'jobsclick_api') THEN
    GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.seeker_portfolio_items TO jobsclick_api;
  END IF;
EXCEPTION
  WHEN insufficient_privilege THEN
    RAISE NOTICE 'Skipping jobsclick_api grant in restricted DB context: %', SQLERRM;
END $$;

COMMIT;
