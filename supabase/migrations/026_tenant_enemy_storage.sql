BEGIN;

-- The app uses the tenant name as the bucket ID. Provision it when a tenant
-- is seeded, including tenants that do not yet have an enemy stat schema.
INSERT INTO storage.buckets (id, name, public)
SELECT tenant, tenant, true FROM public.rules_config
ON CONFLICT (id) DO NOTHING;

CREATE FUNCTION public.provision_tenant_storage_bucket()
RETURNS TRIGGER
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
AS $$
BEGIN
  INSERT INTO storage.buckets (id, name, public)
  VALUES (NEW.tenant, NEW.tenant, true)
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.provision_tenant_storage_bucket() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER rules_config_provision_storage_bucket
  AFTER INSERT OR UPDATE OF tenant ON public.rules_config
  FOR EACH ROW EXECUTE FUNCTION public.provision_tenant_storage_bucket();

-- Storage needs SELECT access when replacing or removing an object. Preserve
-- the existing public URL behavior and grant this policy only to GMs.
CREATE POLICY "GMs can read enemy files in tenant buckets"
ON storage.objects FOR SELECT TO authenticated
USING (
  (SELECT public.is_gm())
  AND split_part(name, '/', 1) = 'enemies'
  AND bucket_id IN (SELECT tenant FROM public.rules_config)
);

ALTER POLICY "GMs can upload enemy files" ON storage.objects
WITH CHECK (
  (SELECT public.is_gm())
  AND split_part(name, '/', 1) = 'enemies'
  AND bucket_id IN (SELECT tenant FROM public.rules_config)
  AND EXISTS (SELECT 1 FROM public.enemies WHERE id::text = split_part(objects.name, '/', 2))
);

ALTER POLICY "GMs can update enemy files" ON storage.objects
USING (
  (SELECT public.is_gm())
  AND split_part(name, '/', 1) = 'enemies'
  AND bucket_id IN (SELECT tenant FROM public.rules_config)
)
WITH CHECK (
  (SELECT public.is_gm())
  AND split_part(name, '/', 1) = 'enemies'
  AND bucket_id IN (SELECT tenant FROM public.rules_config)
  AND EXISTS (SELECT 1 FROM public.enemies WHERE id::text = split_part(objects.name, '/', 2))
);

ALTER POLICY "GMs can delete enemy files" ON storage.objects
USING (
  (SELECT public.is_gm())
  AND split_part(name, '/', 1) = 'enemies'
  AND bucket_id IN (SELECT tenant FROM public.rules_config)
);

COMMIT;
