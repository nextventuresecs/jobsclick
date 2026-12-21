-- JS-02: pin invoker paths without changing function bodies, owners or grants.
-- Supabase installs pgcrypto in extensions, the fresh bootstrap in public.
DO $crypto$
DECLARE
  crypto_schema name;
BEGIN
  SELECT n.nspname INTO STRICT crypto_schema
    FROM pg_catalog.pg_extension e
    JOIN pg_catalog.pg_namespace n ON n.oid = e.extnamespace
    WHERE e.extname = 'pgcrypto';
  EXECUTE format('ALTER FUNCTION public.generate_public_slug() SET search_path = pg_catalog, %I', crypto_schema);
END $crypto$;
ALTER FUNCTION public.ensure_public_slug() SET search_path = pg_catalog, public;
ALTER FUNCTION public.enforce_public_slug_immutable() SET search_path = pg_catalog;

DO $$
BEGIN
  IF public.generate_public_slug() !~ '^[0-9a-hjkmnp-tv-z]{12}$' THEN
    RAISE EXCEPTION 'Unexpected public slug format';
  END IF;
END $$;
