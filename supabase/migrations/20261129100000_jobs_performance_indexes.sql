-- Migration: 20261129100000_jobs_performance_indexes.sql
-- CACHE-07a Fix-First: Indexes for measured slow/Seq-Scan queries before caching

-- 1. Partial composite index for GET /jobs?employmentType=... fallback path
CREATE INDEX IF NOT EXISTS idx_jobs_active_employment_created
  ON public.jobs (employment_type, created_at DESC, id DESC)
  WHERE is_active = TRUE;

-- 2. Functional index matching LOWER(j.city) = LOWER(p_city) in search_jobs RPC
CREATE INDEX IF NOT EXISTS idx_jobs_lower_city_active
  ON public.jobs (lower(city))
  WHERE is_active = TRUE;

-- 3. Composite index for GET /jobs/employer/me sorted by created_at DESC
CREATE INDEX IF NOT EXISTS idx_jobs_employer_created
  ON public.jobs (employer_id, created_at DESC);

-- 4. Composite index for GET /jobs/:id/applications sorted by created_at DESC
CREATE INDEX IF NOT EXISTS idx_applications_job_created
  ON public.applications (job_id, created_at DESC);
