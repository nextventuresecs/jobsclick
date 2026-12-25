-- HUMAN REVIEW REQUIRED (AGENTS.md)
-- DRAFT FOR HUMAN REVIEW ONLY — DO NOT APPLY TO LIVE DB WITHOUT APPROVAL.
-- Review scope: RLS policies, role grants, view security attributes (security_invoker),
--              and PII column allow-list on public.public_seeker_portfolios_v.
--
-- Reconciles additive seeker portfolio schema with existing migrations:
--   - 20261222120000_seeker_rich_profile_media.sql (cover_url, experiences, educations, certifications)
--   - 20261222130000_seeker_profile_visibility.sql (handle, visibility, indexable, public_sections, availability)
--   - 20261222140000_seeker_portfolio_items.sql    (public.seeker_portfolio_items, profile_id FK)
--   - 20261222150000_seeker_social_posts.sql       (public.seeker_social_posts, profile_id FK)
--
-- Hard Invariant #5 (ADR 0002):
--   - Base tables (job_seeker_profiles, seeker_portfolio_items, seeker_social_posts) remain
--     RLS-enabled with deny-all for PUBLIC, anon, and authenticated.
--   - public.public_seeker_portfolios_v exposes strictly allow-listed non-PII columns only
--     (NEVER phone, email, dob, gender, aadhaar_last_four, apaar_id, pincode, address).
--   - View access is restricted to service_role and jobsclick_api (matches
--     20261118085644_public_api_projection_reads.sql and preserves db-catalog-check.ts).
--
-- Hard Invariant #7 (Credit Ledger):
--   - DO NOT add any mutable balance column (e.g. extra_social_slots) to job_seeker_profiles.
--   - Extra social embed slots beyond FREE_SOCIAL_POST_LIMIT (2, up to MAX_SOCIAL_POSTS = 6)
--     must be derived strictly from the existing append-only public.credit_ledgers table
--     using reason convention: 'social_embed_slot_unlock'.

BEGIN;

-- 1. Additive nullable / defaulted columns on public.job_seeker_profiles
--    Aligns 1:1 with packages/validation/src/{profiles,portfolio,social-posts}.ts
ALTER TABLE public.job_seeker_profiles
  ADD COLUMN IF NOT EXISTS headline text,
  ADD COLUMN IF NOT EXISTS employment_type text,
  ADD COLUMN IF NOT EXISTS work_mode text,
  ADD COLUMN IF NOT EXISTS notice_period text,
  ADD COLUMN IF NOT EXISTS open_to_work boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS social_links jsonb NOT NULL DEFAULT '{}'::jsonb,
  -- Defensive idempotent guards for columns added in 20261222130000:
  ADD COLUMN IF NOT EXISTS handle text,
  ADD COLUMN IF NOT EXISTS visibility text NOT NULL DEFAULT 'private',
  ADD COLUMN IF NOT EXISTS indexable boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS availability text NOT NULL DEFAULT 'open',
  ADD COLUMN IF NOT EXISTS public_sections jsonb NOT NULL DEFAULT jsonb_build_object(
    'showcase', true,
    'skills', true,
    'experience', true,
    'education', true,
    'certifications', true,
    'social', true,
    'institutionBadge', false
  );

-- 2. CHECK constraints aligned with zod schemas in packages/validation
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'job_seeker_profiles_headline_length'
      AND conrelid = 'public.job_seeker_profiles'::regclass
  ) THEN
    ALTER TABLE public.job_seeker_profiles
      ADD CONSTRAINT job_seeker_profiles_headline_length
      CHECK (headline IS NULL OR char_length(headline) <= 140);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'job_seeker_profiles_employment_type_check'
      AND conrelid = 'public.job_seeker_profiles'::regclass
  ) THEN
    ALTER TABLE public.job_seeker_profiles
      ADD CONSTRAINT job_seeker_profiles_employment_type_check
      CHECK (
        employment_type IS NULL
        OR employment_type IN (
          'full_time',
          'part_time',
          'contract',
          'internship',
          'apprenticeship',
          'freelance'
        )
      );
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'job_seeker_profiles_work_mode_check'
      AND conrelid = 'public.job_seeker_profiles'::regclass
  ) THEN
    ALTER TABLE public.job_seeker_profiles
      ADD CONSTRAINT job_seeker_profiles_work_mode_check
      CHECK (
        work_mode IS NULL
        OR work_mode IN ('onsite', 'hybrid', 'remote')
      );
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'job_seeker_profiles_notice_period_check'
      AND conrelid = 'public.job_seeker_profiles'::regclass
  ) THEN
    ALTER TABLE public.job_seeker_profiles
      ADD CONSTRAINT job_seeker_profiles_notice_period_check
      CHECK (
        notice_period IS NULL
        OR notice_period IN ('immediate', '15_days', '30_days', '60_days', 'serving')
      );
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'job_seeker_profiles_social_links_is_object'
      AND conrelid = 'public.job_seeker_profiles'::regclass
  ) THEN
    ALTER TABLE public.job_seeker_profiles
      ADD CONSTRAINT job_seeker_profiles_social_links_is_object
      CHECK (jsonb_typeof(social_links) = 'object');
  END IF;

  -- Closes gap in 20261222130000 handle format check: disallow consecutive hyphens ('--')
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'job_seeker_profiles_handle_no_consecutive_hyphens'
      AND conrelid = 'public.job_seeker_profiles'::regclass
  ) THEN
    ALTER TABLE public.job_seeker_profiles
      ADD CONSTRAINT job_seeker_profiles_handle_no_consecutive_hyphens
      CHECK (handle IS NULL OR handle NOT LIKE '%--%');
  END IF;
END $$;

-- 3. Case-insensitive unique index on lower(handle) where handle IS NOT NULL
CREATE UNIQUE INDEX IF NOT EXISTS job_seeker_profiles_handle_lower_unique_idx
  ON public.job_seeker_profiles (lower(handle))
  WHERE handle IS NOT NULL;

-- 4. Defensive RLS & deny-all re-assertion on existing portfolio/social child tables
--    (Created in 20261222140000 and 20261222150000 with profile_id FK to job_seeker_profiles(id))
--    No duplicate portfolio_items table is created.
ALTER TABLE public.seeker_portfolio_items ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.seeker_portfolio_items FROM PUBLIC, anon, authenticated;

ALTER TABLE public.seeker_social_posts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.seeker_social_posts FROM PUBLIC, anon, authenticated;

-- 5. Approved public read projection view: public.public_seeker_portfolios_v
--    EXPLICIT ALLOW-LIST ONLY. NEVER include:
--      phone, email, dob, gender, aadhaar_last_four, apaar_id, pincode, address.
--    Also excludes internal identifiers (id, user_id, source, roll_number, sponsorship_id).
CREATE OR REPLACE VIEW public.public_seeker_portfolios_v
  WITH (security_invoker = true) AS
SELECT
  jsp.handle,
  jsp.full_name,
  jsp.photo_url,
  jsp.cover_url,
  jsp.headline,
  jsp.city,
  jsp.state,
  jsp.availability,
  jsp.indexable,
  jsp.bio,
  jsp.skills,
  jsp.experiences,
  jsp.educations,
  jsp.certifications,
  jsp.employment_type,
  jsp.work_mode,
  jsp.notice_period,
  jsp.social_links,
  jsp.public_sections,
  COALESCE(jsp.aadhaar_verified, false) AS is_system_verified,
  CASE
    WHEN COALESCE((jsp.public_sections ->> 'institutionBadge')::boolean, false) = true
         AND jsp.institution_id IS NOT NULL
         AND ip.is_published = true
    THEN ip.institution_name
    ELSE NULL
  END AS institution_badge
FROM public.job_seeker_profiles jsp
JOIN public.users u ON u.id = jsp.user_id
LEFT JOIN public.institution_profiles ip ON ip.id = jsp.institution_id
WHERE jsp.visibility = 'public'
  AND jsp.handle IS NOT NULL
  AND u.status = 'active';

REVOKE ALL ON TABLE public.public_seeker_portfolios_v FROM PUBLIC, anon, authenticated;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    GRANT SELECT ON TABLE public.public_seeker_portfolios_v TO service_role;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'jobsclick_api') THEN
    GRANT SELECT ON TABLE public.public_seeker_portfolios_v TO jobsclick_api;
  END IF;
EXCEPTION
  WHEN insufficient_privilege THEN
    RAISE NOTICE 'Skipping view grants in restricted DB context: %', SQLERRM;
END $$;

COMMENT ON VIEW public.public_seeker_portfolios_v IS
  'Allow-listed public seeker portfolio projection (ADR 0002 / Hard Invariant #5). Service-role / jobsclick_api only; never exposes contact or government ID PII.';

NOTIFY pgrst, 'reload schema';

COMMIT;
