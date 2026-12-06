ALTER TABLE public.institution_profiles ADD COLUMN logo_url text;

CREATE TABLE public.institution_registration_drafts (
  phone text PRIMARY KEY CHECK (phone ~ '^[6-9][0-9]{9}$'),
  consent_version text NOT NULL CHECK (length(consent_version) BETWEEN 1 AND 32),
  verified_email text,
  email_verified_at timestamptz,
  onboarding jsonb
);
ALTER TABLE public.institution_registration_drafts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.institution_registration_drafts FROM PUBLIC, anon, authenticated, service_role;

CREATE FUNCTION public.register_institution_step(p_phone text, p_action text, p_payload jsonb)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, extensions
AS $$
DECLARE
  draft public.institution_registration_drafts%ROWTYPE;
  email_address text;
  owner_id uuid;
  institution_id uuid;
BEGIN
  IF p_phone IS NULL OR p_phone !~ '^[6-9][0-9]{9}$' THEN
    RETURN jsonb_build_object('step', 'invalid');
  END IF;
  IF EXISTS (SELECT 1 FROM public.users WHERE phone = p_phone) THEN
    RETURN jsonb_build_object('step', 'conflict');
  END IF;

  IF p_action = 'mobile' THEN
    INSERT INTO public.institution_registration_drafts (phone, consent_version)
    VALUES (p_phone, p_payload->>'consentVersion')
    ON CONFLICT (phone) DO UPDATE SET consent_version = EXCLUDED.consent_version;
  END IF;
  SELECT * INTO draft FROM public.institution_registration_drafts WHERE phone = p_phone FOR UPDATE;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('step', 'invalid');
  END IF;

  IF p_action = 'email' THEN
    email_address := p_payload->>'email';
    IF email_address IS NULL OR length(email_address) > 254
       OR email_address <> lower(trim(email_address)) OR email_address !~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$' THEN
      RETURN jsonb_build_object('step', 'invalid');
    END IF;
    IF draft.verified_email IS NOT NULL AND draft.verified_email <> email_address THEN
      RETURN jsonb_build_object('step', 'invalid');
    END IF;
    IF EXISTS (SELECT 1 FROM public.users WHERE lower(email) = email_address) THEN
      RETURN jsonb_build_object('step', 'conflict');
    END IF;
    UPDATE public.institution_registration_drafts
    SET verified_email = email_address, email_verified_at = coalesce(email_verified_at, now())
    WHERE phone = p_phone RETURNING * INTO draft;
  ELSIF p_action = 'onboarding' THEN
    IF draft.email_verified_at IS NULL
       OR length(trim(coalesce(p_payload->>'institutionName', ''))) NOT BETWEEN 2 AND 255
       OR coalesce(p_payload->>'institutionType', '') NOT IN ('iti', 'polytechnic', 'engineering', 'vocational_training', 'degree_college', 'other')
       OR length(trim(coalesce(p_payload->>'affiliation', ''))) NOT BETWEEN 2 AND 255
       OR length(trim(coalesce(p_payload->>'contactPerson', ''))) NOT BETWEEN 2 AND 255 THEN
      RETURN jsonb_build_object('step', 'invalid');
    END IF;
    UPDATE public.institution_registration_drafts SET onboarding = p_payload
    WHERE phone = p_phone RETURNING * INTO draft;
  ELSIF p_action = 'complete' THEN
    IF draft.email_verified_at IS NULL OR draft.onboarding IS NULL
       OR length(trim(coalesce(p_payload->>'address', ''))) NOT BETWEEN 5 AND 1000
       OR length(trim(coalesce(p_payload->>'city', ''))) NOT BETWEEN 1 AND 100
       OR length(trim(coalesce(p_payload->>'state', ''))) NOT BETWEEN 1 AND 100
       OR coalesce(p_payload->>'pincode', '') !~ '^[1-9][0-9]{5}$'
       OR (p_payload->>'logoUrl' IS NOT NULL AND (
         length(p_payload->>'logoUrl') > 1000 OR p_payload->>'logoUrl' !~ '^https://[^[:space:]]+$'
       )) THEN
      RETURN jsonb_build_object('step', 'invalid');
    END IF;

    INSERT INTO public.users (phone, email, email_verified_at, role, status, source)
    VALUES (p_phone, draft.verified_email, draft.email_verified_at, 'intermediary', 'active', 'institution_registration')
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

    DELETE FROM public.institution_registration_drafts WHERE phone = p_phone;
    RETURN jsonb_build_object('step', 'complete', 'userId', owner_id);
  ELSIF p_action IS NULL OR p_action NOT IN ('mobile', 'status') THEN
    RETURN jsonb_build_object('step', 'invalid');
  END IF;

  RETURN jsonb_build_object('step', CASE
    WHEN draft.email_verified_at IS NULL THEN 'email'
    WHEN draft.onboarding IS NULL THEN 'onboarding'
    ELSE 'profile'
  END);
END;
$$;

REVOKE ALL ON FUNCTION public.register_institution_step(text, text, jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.register_institution_step(text, text, jsonb) TO service_role;
