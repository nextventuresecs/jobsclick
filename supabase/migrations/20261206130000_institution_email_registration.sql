CREATE TABLE public.institution_email_registration_drafts (
  email text PRIMARY KEY,
  consent_version text NOT NULL CHECK (length(consent_version) BETWEEN 1 AND 32),
  email_verified_at timestamptz NOT NULL DEFAULT now(),
  onboarding jsonb
);
ALTER TABLE public.institution_email_registration_drafts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.institution_email_registration_drafts FROM PUBLIC, anon, authenticated, service_role;

CREATE FUNCTION public.register_institution_email_step(p_email text, p_action text, p_payload jsonb)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, extensions
AS $$
DECLARE
  draft public.institution_email_registration_drafts%ROWTYPE;
  owner_id uuid;
  institution_id uuid;
BEGIN
  IF p_email IS NULL OR length(p_email) > 254 OR p_email <> lower(trim(p_email))
     OR p_email !~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$' THEN
    RETURN jsonb_build_object('step', 'invalid');
  END IF;
  IF EXISTS (SELECT 1 FROM public.users WHERE lower(email) = p_email) THEN
    RETURN jsonb_build_object('step', 'conflict');
  END IF;

  IF p_action = 'verify' THEN
    INSERT INTO public.institution_email_registration_drafts (email, consent_version, onboarding)
    VALUES (p_email, p_payload->>'consentVersion', (
      SELECT onboarding FROM public.institution_registration_drafts
      WHERE verified_email = p_email AND email_verified_at IS NOT NULL AND onboarding IS NOT NULL
      ORDER BY email_verified_at DESC, phone
      LIMIT 1
    ))
    ON CONFLICT (email) DO UPDATE SET consent_version = EXCLUDED.consent_version,
      email_verified_at = now();
  END IF;
  SELECT * INTO draft FROM public.institution_email_registration_drafts WHERE email = p_email FOR UPDATE;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('step', 'invalid');
  END IF;

  IF p_action = 'onboarding' THEN
    IF draft.email_verified_at IS NULL
       OR length(trim(coalesce(p_payload->>'institutionName', ''))) NOT BETWEEN 2 AND 255
       OR coalesce(p_payload->>'institutionType', '') NOT IN ('iti', 'polytechnic', 'engineering', 'vocational_training', 'degree_college', 'other')
       OR length(trim(coalesce(p_payload->>'affiliation', ''))) NOT BETWEEN 2 AND 255
       OR length(trim(coalesce(p_payload->>'contactPerson', ''))) NOT BETWEEN 2 AND 255 THEN
      RETURN jsonb_build_object('step', 'invalid');
    END IF;
    UPDATE public.institution_email_registration_drafts SET onboarding = p_payload
    WHERE email = p_email RETURNING * INTO draft;
  ELSIF p_action = 'complete' THEN
    IF draft.onboarding IS NULL
       OR length(trim(coalesce(p_payload->>'address', ''))) NOT BETWEEN 5 AND 1000
       OR length(trim(coalesce(p_payload->>'city', ''))) NOT BETWEEN 1 AND 100
       OR length(trim(coalesce(p_payload->>'state', ''))) NOT BETWEEN 1 AND 100
       OR coalesce(p_payload->>'pincode', '') !~ '^[1-9][0-9]{5}$'
       OR (p_payload->>'logoUrl' IS NOT NULL AND (
         length(p_payload->>'logoUrl') > 1000 OR p_payload->>'logoUrl' !~ '^https://[^[:space:]]+$'
       )) THEN
      RETURN jsonb_build_object('step', 'invalid');
    END IF;

    INSERT INTO public.users (email, email_verified_at, role, status, source)
    VALUES (p_email, draft.email_verified_at, 'intermediary', 'active', 'institution_registration_email')
    ON CONFLICT DO NOTHING RETURNING id INTO owner_id;
    IF owner_id IS NULL THEN
      RETURN jsonb_build_object('step', 'conflict');
    END IF;

    INSERT INTO public.institution_profiles (
      user_id, institution_name, institution_type, affiliation, contact_person,
      address, city, state, pincode, logo_url, is_published, source, created_by, updated_by
    ) VALUES (
      owner_id, draft.onboarding->>'institutionName', draft.onboarding->>'institutionType',
      draft.onboarding->>'affiliation', draft.onboarding->>'contactPerson',
      p_payload->>'address', p_payload->>'city', p_payload->>'state', p_payload->>'pincode',
      p_payload->>'logoUrl', false, 'institution_registration', owner_id, owner_id
    ) RETURNING id INTO institution_id;
    INSERT INTO public.audit_logs (actor_id, action, entity_type, entity_id, meta)
    VALUES (owner_id, 'institution_registered', 'institution', institution_id,
      jsonb_build_object('consentVersion', draft.consent_version));

    DELETE FROM public.institution_email_registration_drafts WHERE email = p_email;
    RETURN jsonb_build_object('step', 'complete', 'userId', owner_id);
  ELSIF p_action IS NULL OR p_action <> 'verify' THEN
    RETURN jsonb_build_object('step', 'invalid');
  END IF;

  RETURN jsonb_build_object('step', CASE
    WHEN draft.onboarding IS NULL THEN 'onboarding'
    ELSE 'profile'
  END);
END;
$$;

REVOKE ALL ON FUNCTION public.register_institution_email_step(text, text, jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.register_institution_email_step(text, text, jsonb) TO service_role;

CREATE OR REPLACE VIEW public.public_institution_profiles WITH (security_invoker=true) AS
SELECT i.public_slug AS slug, i.id, i.institution_name, i.institution_type, i.affiliation, i.establishment_year,
       i.website, i.city, i.district, i.state, i.trades_offered, i.annual_capacity, i.placement_brochure_url, i.about, i.created_at
FROM public.institution_profiles i JOIN public.users u ON u.id = i.user_id
WHERE i.is_published AND u.role = 'intermediary' AND u.status = 'active'
  AND (u.phone ~ '^[6-9][0-9]{9}$'
    OR (u.source = 'institution_registration_email' AND u.email IS NOT NULL AND u.email_verified_at IS NOT NULL));
