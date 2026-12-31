-- Migration: 20261230010000_seeker_featured_projects.sql
-- Phase 1: Featured Projects on seeker_portfolio_items.
-- HUMAN REVIEW REQUIRED (per AGENTS.md: extends seeker_portfolio_items, adds CHECKs, backfill, and ADR 0002 deny-all RLS re-assertion).
-- Scope: Featured Projects ONLY. Does NOT add Services, enquiries, or custom links.
-- DO NOT APPLY to shared or production databases until explicitly reviewed and approved.

BEGIN;

SET LOCAL lock_timeout = '5s';

-- 1. Guard existing rows before tightening media_urls from <= 6 to <= 5
DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM public.seeker_portfolio_items
    WHERE coalesce(array_length(media_urls, 1), 0) > 5
  ) THEN
    RAISE EXCEPTION 'Existing seeker_portfolio_items rows exceed 5 media items; clean up before applying CHECK';
  END IF;
END $$;

ALTER TABLE public.seeker_portfolio_items
  DROP CONSTRAINT IF EXISTS seeker_portfolio_items_media_urls_check;

ALTER TABLE public.seeker_portfolio_items
  ADD CONSTRAINT seeker_portfolio_items_media_urls_check
  CHECK (coalesce(array_length(media_urls, 1), 0) <= 5);

-- 2. Extend public.seeker_portfolio_items (existing skills text[] <= 12 stays intact)
--    Note: slug default is attached AFTER backfill (step 5) so legacy rows start NULL and backfill runs once.
ALTER TABLE public.seeker_portfolio_items
  ADD COLUMN IF NOT EXISTS slug text,
  ADD COLUMN IF NOT EXISTS summary text,
  ADD COLUMN IF NOT EXISTS project_type text NOT NULL DEFAULT 'personal'
    CHECK (project_type IN ('personal', 'work', 'college', 'freelance', 'open_source')),
  ADD COLUMN IF NOT EXISTS cover_path text,
  ADD COLUMN IF NOT EXISTS problem text
    CHECK (problem IS NULL OR char_length(problem) <= 1000),
  ADD COLUMN IF NOT EXISTS contribution text
    CHECK (contribution IS NULL OR char_length(contribution) <= 1500),
  ADD COLUMN IF NOT EXISTS outcome text
    CHECK (outcome IS NULL OR char_length(outcome) <= 500),
  ADD COLUMN IF NOT EXISTS role text
    CHECK (role IS NULL OR char_length(role) <= 100),
  ADD COLUMN IF NOT EXISTS team_mode text
    CHECK (team_mode IS NULL OR team_mode IN ('solo', 'team')),
  ADD COLUMN IF NOT EXISTS live_url text,
  ADD COLUMN IF NOT EXISTS repo_url text,
  ADD COLUMN IF NOT EXISTS video_url text,
  ADD COLUMN IF NOT EXISTS start_date date,
  ADD COLUMN IF NOT EXISTS end_date date,
  ADD COLUMN IF NOT EXISTS is_ongoing boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS visibility text NOT NULL DEFAULT 'only_me'
    CHECK (visibility IN ('public', 'employers_only', 'only_me')),
  ADD COLUMN IF NOT EXISTS deleted_at timestamptz;

ALTER TABLE public.seeker_portfolio_items
  DROP CONSTRAINT IF EXISTS seeker_portfolio_items_cover_path_check;
ALTER TABLE public.seeker_portfolio_items
  ADD CONSTRAINT seeker_portfolio_items_cover_path_check
  CHECK (
    cover_path IS NULL
    OR cover_path ~* '^https?://'
    OR (
      cover_path ~* '^seekers/[0-9a-f-]+/projects/[a-zA-Z0-9._-]+$'
      AND cover_path !~* '\.\.'
    )
  );

ALTER TABLE public.seeker_portfolio_items
  DROP CONSTRAINT IF EXISTS seeker_portfolio_items_live_url_check;
ALTER TABLE public.seeker_portfolio_items
  ADD CONSTRAINT seeker_portfolio_items_live_url_check
  CHECK (live_url IS NULL OR live_url ~* '^https?://');

ALTER TABLE public.seeker_portfolio_items
  DROP CONSTRAINT IF EXISTS seeker_portfolio_items_repo_url_check;
ALTER TABLE public.seeker_portfolio_items
  ADD CONSTRAINT seeker_portfolio_items_repo_url_check
  CHECK (repo_url IS NULL OR repo_url ~* '^https?://');

ALTER TABLE public.seeker_portfolio_items
  DROP CONSTRAINT IF EXISTS seeker_portfolio_items_video_url_check;
ALTER TABLE public.seeker_portfolio_items
  ADD CONSTRAINT seeker_portfolio_items_video_url_check
  CHECK (video_url IS NULL OR video_url ~* '^https?://');

ALTER TABLE public.seeker_portfolio_items
  DROP CONSTRAINT IF EXISTS seeker_portfolio_items_summary_check;
ALTER TABLE public.seeker_portfolio_items
  ADD CONSTRAINT seeker_portfolio_items_summary_check
  CHECK (summary IS NULL OR char_length(summary) <= 120);

-- Reject is_ongoing=true with any end_date, and reject end_date < start_date
ALTER TABLE public.seeker_portfolio_items
  DROP CONSTRAINT IF EXISTS seeker_portfolio_items_dates_check;
ALTER TABLE public.seeker_portfolio_items
  ADD CONSTRAINT seeker_portfolio_items_dates_check
  CHECK (
    (is_ongoing = true AND end_date IS NULL)
    OR (
      is_ongoing = false
      AND (start_date IS NULL OR end_date IS NULL OR end_date >= start_date)
    )
  );

-- 3. One-time safe backfill strictly WHERE pi.slug IS NULL so re-running never changes visibility
--    - visibility derived from job_seeker_profiles.visibility='public' AND showcase=true (else 'only_me')
--    - allowed job_seeker_profiles.visibility values today: ('private', 'public'); no employers_only read path exists today
--    - slug handles ASCII titles and falls back to 'project-<shortId>' for non-ASCII (e.g. Hindi) titles
UPDATE public.seeker_portfolio_items pi
SET
  visibility = CASE
    WHEN p.visibility = 'public'
      AND coalesce((p.public_sections ->> 'showcase')::boolean, false) = true
    THEN 'public'
    ELSE 'only_me'
  END,
  summary = coalesce(nullif(trim(pi.summary), ''), left(coalesce(pi.description, ''), 120)),
  slug = CASE
    WHEN regexp_replace(lower(trim(pi.title)), '[^a-z0-9]+', '-', 'g') ~ '[a-z0-9]'
    THEN trim(both '-' from left(regexp_replace(lower(trim(pi.title)), '[^a-z0-9]+', '-', 'g'), 64))
         || '-' || left(replace(pi.id::text, '-', ''), 6)
    ELSE 'project-' || left(replace(pi.id::text, '-', ''), 6)
  END
FROM public.job_seeker_profiles p
WHERE p.id = pi.profile_id
  AND pi.slug IS NULL;

-- 4. public_sections.projects = current showcase value (false if missing).
--    Profile visibility is enforced separately by the access rule.
UPDATE public.job_seeker_profiles
SET public_sections = jsonb_set(
  coalesce(public_sections, '{}'::jsonb),
  '{projects}',
  to_jsonb(coalesce((public_sections ->> 'showcase')::boolean, false)),
  true
)
WHERE public_sections IS NULL OR NOT (public_sections ? 'projects');

-- 5. Unique default slug (so old API inserts omitting slug keep working) + NOT NULL + unique index INCLUDING deleted rows
ALTER TABLE public.seeker_portfolio_items
  ALTER COLUMN slug SET DEFAULT ('project-' || replace(gen_random_uuid()::text, '-', '')),
  ALTER COLUMN slug SET NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS seeker_portfolio_items_profile_slug_uq
  ON public.seeker_portfolio_items (profile_id, slug);

-- 6. Active listing / visibility index (excludes soft-deleted rows)
CREATE INDEX IF NOT EXISTS seeker_portfolio_items_active_visibility_idx
  ON public.seeker_portfolio_items (profile_id, visibility, is_featured DESC, sort_order ASC, created_at DESC)
  WHERE deleted_at IS NULL;

-- 7. Partial index to help 30-day soft-delete purge worker
CREATE INDEX IF NOT EXISTS seeker_portfolio_items_deleted_at_idx
  ON public.seeker_portfolio_items (deleted_at)
  WHERE deleted_at IS NOT NULL;

-- 7b. Cross-replica atomic enforcement of max 3 featured, non-deleted projects per profile
CREATE OR REPLACE FUNCTION public.enforce_max_featured_seeker_projects()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
DECLARE
  v_active_featured integer;
BEGIN
  IF NEW.is_featured = true AND NEW.deleted_at IS NULL THEN
    PERFORM 1
    FROM public.job_seeker_profiles
    WHERE id = NEW.profile_id
    FOR UPDATE;

    SELECT count(*)::int
    INTO v_active_featured
    FROM public.seeker_portfolio_items
    WHERE profile_id = NEW.profile_id
      AND is_featured = true
      AND deleted_at IS NULL
      AND (NEW.id IS NULL OR id <> NEW.id);

    IF v_active_featured >= 3 THEN
      RAISE EXCEPTION 'MAX_FEATURED_PROJECTS'
        USING ERRCODE = 'check_violation',
              DETAIL = 'A profile may have at most 3 featured non-deleted projects.';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_enforce_max_featured_seeker_projects
  ON public.seeker_portfolio_items;

CREATE TRIGGER trg_enforce_max_featured_seeker_projects
  BEFORE INSERT OR UPDATE OF is_featured, deleted_at, profile_id
  ON public.seeker_portfolio_items
  FOR EACH ROW
  EXECUTE FUNCTION public.enforce_max_featured_seeker_projects();

-- 8. Defensive ADR 0002 deny-all RLS re-assertion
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

NOTIFY pgrst, 'reload schema';

COMMIT;
