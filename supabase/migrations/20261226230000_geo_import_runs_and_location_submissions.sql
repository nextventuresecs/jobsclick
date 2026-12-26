-- ==============================================================================
-- Migration: 20261226230000_geo_import_runs_and_location_submissions.sql
-- Description: Geo seed provenance ledger (geo_import_runs) and quarantined
--              "Not listed / Other" user location submissions
--              (location_submissions) with service_role-only RLS per ADR 0002.
--              Human-review-only prior to staging/prod apply.
-- ==============================================================================

CREATE TABLE IF NOT EXISTS public.geo_import_runs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  snapshot_date DATE NOT NULL,
  manifest_version TEXT NOT NULL,
  sources JSONB NOT NULL,
  states_count INT NOT NULL CHECK (states_count >= 0),
  districts_count INT NOT NULL CHECK (districts_count >= 0),
  manual_districts_count INT NOT NULL CHECK (manual_districts_count >= 0),
  pincodes_count INT NOT NULL CHECK (pincodes_count >= 0),
  ambiguous_pincodes_count INT NOT NULL CHECK (ambiguous_pincodes_count >= 0),
  hindi_labels_count INT NOT NULL DEFAULT 0 CHECK (hindi_labels_count >= 0),
  status TEXT NOT NULL CHECK (status IN ('running', 'succeeded', 'failed')),
  error_summary TEXT,
  triggered_by TEXT NOT NULL,
  started_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  finished_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS public.location_submissions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  normalized_key TEXT NOT NULL UNIQUE,
  state_code INT REFERENCES public.states(lgd_code),
  custom_state_name TEXT CHECK (
    custom_state_name IS NULL
    OR (length(btrim(custom_state_name)) BETWEEN 2 AND 80 AND custom_state_name !~ '[[:cntrl:]]')
  ),
  custom_district_name TEXT CHECK (
    custom_district_name IS NULL
    OR (length(btrim(custom_district_name)) BETWEEN 2 AND 80 AND custom_district_name !~ '[[:cntrl:]]')
  ),
  pincode CHAR(6) CHECK (pincode IS NULL OR pincode ~ '^[1-9][0-9]{5}$'),
  entity_type TEXT NOT NULL CHECK (
    entity_type IN ('job_seeker_profile', 'business_profile', 'institution_profile', 'job')
  ),
  occurrence_count INT NOT NULL DEFAULT 1 CHECK (occurrence_count >= 1),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (
    status IN ('pending', 'approved', 'merged', 'rejected')
  ),
  resolved_district_id UUID REFERENCES public.districts(id),
  submitted_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
  reviewed_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
  review_note TEXT CHECK (review_note IS NULL OR length(review_note) <= 500),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT chk_location_submission_has_value CHECK (
    custom_state_name IS NOT NULL OR custom_district_name IS NOT NULL
  ),
  CONSTRAINT chk_location_submission_resolution CHECK (
    (status IN ('approved', 'merged') AND resolved_district_id IS NOT NULL)
    OR status IN ('pending', 'rejected')
  )
);

CREATE INDEX IF NOT EXISTS idx_geo_import_runs_started_at
  ON public.geo_import_runs(started_at DESC);

CREATE INDEX IF NOT EXISTS idx_location_submissions_status_count
  ON public.location_submissions(status, occurrence_count DESC, updated_at DESC);

CREATE INDEX IF NOT EXISTS idx_location_submissions_submitted_by_created
  ON public.location_submissions(submitted_by, created_at DESC)
  WHERE submitted_by IS NOT NULL;

-- ADR 0002: Deny-all RLS for anon/authenticated; service_role only (accessed via API/seeder)
ALTER TABLE public.geo_import_runs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.location_submissions ENABLE ROW LEVEL SECURITY;

REVOKE ALL PRIVILEGES ON TABLE public.geo_import_runs, public.location_submissions FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT, INSERT, UPDATE ON TABLE public.geo_import_runs, public.location_submissions TO service_role;
