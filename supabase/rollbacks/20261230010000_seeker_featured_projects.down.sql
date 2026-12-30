-- Rollback: 20261230010000_seeker_featured_projects.down.sql
-- Reverts Phase 1 Featured Projects extensions on public.seeker_portfolio_items.
-- Refuses to run if any row is soft-deleted or not public so hidden/deleted state is never silently lost.

BEGIN;

SET LOCAL lock_timeout = '5s';

LOCK TABLE public.seeker_portfolio_items IN ACCESS EXCLUSIVE MODE;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM public.seeker_portfolio_items
    WHERE deleted_at IS NOT NULL
  ) THEN
    RAISE EXCEPTION 'Rollback aborted: seeker_portfolio_items contains soft-deleted rows (deleted_at IS NOT NULL)';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM public.seeker_portfolio_items
    WHERE visibility <> 'public'
  ) THEN
    RAISE EXCEPTION 'Rollback aborted: seeker_portfolio_items contains non-public rows (visibility <> ''public'')';
  END IF;
END $$;

DROP TRIGGER IF EXISTS trg_enforce_max_featured_seeker_projects
  ON public.seeker_portfolio_items;
DROP FUNCTION IF EXISTS public.enforce_max_featured_seeker_projects();

DROP INDEX IF EXISTS public.seeker_portfolio_items_deleted_at_idx;
DROP INDEX IF EXISTS public.seeker_portfolio_items_active_visibility_idx;
DROP INDEX IF EXISTS public.seeker_portfolio_items_profile_slug_uq;

ALTER TABLE public.seeker_portfolio_items
  DROP CONSTRAINT IF EXISTS seeker_portfolio_items_dates_check,
  DROP CONSTRAINT IF EXISTS seeker_portfolio_items_summary_check,
  DROP CONSTRAINT IF EXISTS seeker_portfolio_items_video_url_check,
  DROP CONSTRAINT IF EXISTS seeker_portfolio_items_repo_url_check,
  DROP CONSTRAINT IF EXISTS seeker_portfolio_items_live_url_check,
  DROP CONSTRAINT IF EXISTS seeker_portfolio_items_cover_path_check,
  DROP COLUMN IF EXISTS deleted_at,
  DROP COLUMN IF EXISTS visibility,
  DROP COLUMN IF EXISTS is_ongoing,
  DROP COLUMN IF EXISTS end_date,
  DROP COLUMN IF EXISTS start_date,
  DROP COLUMN IF EXISTS video_url,
  DROP COLUMN IF EXISTS repo_url,
  DROP COLUMN IF EXISTS live_url,
  DROP COLUMN IF EXISTS team_mode,
  DROP COLUMN IF EXISTS role,
  DROP COLUMN IF EXISTS outcome,
  DROP COLUMN IF EXISTS contribution,
  DROP COLUMN IF EXISTS problem,
  DROP COLUMN IF EXISTS cover_path,
  DROP COLUMN IF EXISTS project_type,
  DROP COLUMN IF EXISTS summary,
  DROP COLUMN IF EXISTS slug;

ALTER TABLE public.seeker_portfolio_items
  DROP CONSTRAINT IF EXISTS seeker_portfolio_items_media_urls_check;

ALTER TABLE public.seeker_portfolio_items
  ADD CONSTRAINT seeker_portfolio_items_media_urls_check
  CHECK (coalesce(array_length(media_urls, 1), 0) <= 6);

UPDATE public.job_seeker_profiles
SET public_sections = public_sections - 'projects'
WHERE public_sections ? 'projects';

NOTIFY pgrst, 'reload schema';

COMMIT;
