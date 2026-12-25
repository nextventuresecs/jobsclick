-- DRAFT FOR HUMAN REVIEW (AGENTS.md)
-- Migration 4/4: Seeker resume imports (status, private storage path, parsed JSON, expiry)
-- and private storage bucket 'resume-imports' (5 MB, PDF/DOCX only).
-- RLS enabled, deny-all for anon/authenticated per ADR 0002; scoped access via jobsclick_api/worker.

BEGIN;

CREATE TABLE IF NOT EXISTS public.seeker_resume_imports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  status text NOT NULL DEFAULT 'queued'
    CHECK (status IN ('queued', 'processing', 'ready', 'failed', 'cancelled', 'applied', 'expired')),
  storage_path text NOT NULL,
  file_mime text NOT NULL CHECK (file_mime IN (
    'application/pdf',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  )),
  file_size_bytes integer NOT NULL CHECK (file_size_bytes > 0 AND file_size_bytes <= 5242880),
  parsed_json jsonb,
  error_code text,
  consent_given_at timestamptz NOT NULL,
  keep_source boolean NOT NULL DEFAULT false,
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS seeker_resume_imports_user_idx
  ON public.seeker_resume_imports (user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS seeker_resume_imports_expiry_idx
  ON public.seeker_resume_imports (expires_at)
  WHERE status IN ('queued', 'processing', 'ready');

ALTER TABLE public.seeker_resume_imports ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.seeker_resume_imports FROM PUBLIC, anon, authenticated;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'jobsclick_api') THEN
    GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.seeker_resume_imports TO jobsclick_api;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'jobsclick_worker') THEN
    GRANT SELECT, UPDATE ON TABLE public.seeker_resume_imports TO jobsclick_worker;
  END IF;
EXCEPTION
  WHEN insufficient_privilege THEN
    RAISE NOTICE 'Skipping role grants in restricted DB context: %', SQLERRM;
END $$;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'storage' AND table_name = 'buckets'
  ) THEN
    INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
    VALUES (
      'resume-imports',
      'resume-imports',
      false,
      5242880,
      ARRAY[
        'application/pdf',
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
      ]
    )
    ON CONFLICT (id) DO NOTHING;
  END IF;
END $$;

COMMIT;
