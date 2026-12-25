-- Rollback for 20261223000000_seeker_portfolio_schema_and_view.sql
-- HUMAN REVIEW REQUIRED before running against any shared or production database.

BEGIN;

DROP VIEW IF EXISTS public.public_seeker_portfolios_v;

DROP INDEX IF EXISTS public.job_seeker_profiles_handle_lower_unique_idx;

ALTER TABLE public.job_seeker_profiles
  DROP CONSTRAINT IF EXISTS job_seeker_profiles_handle_no_consecutive_hyphens,
  DROP CONSTRAINT IF EXISTS job_seeker_profiles_social_links_is_object,
  DROP CONSTRAINT IF EXISTS job_seeker_profiles_notice_period_check,
  DROP CONSTRAINT IF EXISTS job_seeker_profiles_work_mode_check,
  DROP CONSTRAINT IF EXISTS job_seeker_profiles_employment_type_check,
  DROP CONSTRAINT IF EXISTS job_seeker_profiles_headline_length;

ALTER TABLE public.job_seeker_profiles
  DROP COLUMN IF EXISTS social_links,
  DROP COLUMN IF EXISTS open_to_work,
  DROP COLUMN IF EXISTS notice_period,
  DROP COLUMN IF EXISTS work_mode,
  DROP COLUMN IF EXISTS employment_type,
  DROP COLUMN IF EXISTS headline;

NOTIFY pgrst, 'reload schema';

COMMIT;
