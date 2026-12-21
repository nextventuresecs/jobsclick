-- JS-02: pin invoker paths without changing function bodies, owners or grants.
-- gen_random_bytes is in extensions. The insert trigger calls public.generate_public_slug.
ALTER FUNCTION public.generate_public_slug() SET search_path = pg_catalog, extensions;
ALTER FUNCTION public.ensure_public_slug() SET search_path = pg_catalog, public;
ALTER FUNCTION public.enforce_public_slug_immutable() SET search_path = pg_catalog;

DO $$
BEGIN
  IF public.generate_public_slug() !~ '^[0-9a-hjkmnp-tv-z]{12}$' THEN
    RAISE EXCEPTION 'Unexpected public slug format';
  END IF;
END $$;
