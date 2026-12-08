-- Owning organization identity, separate from the customer directory.
ALTER TABLE public.organizations ADD COLUMN IF NOT EXISTS commercial_document jsonb NOT NULL DEFAULT '{}'::jsonb;
CREATE FUNCTION public.tercis_validate_organization_commercial() RETURNS trigger
LANGUAGE plpgsql SET search_path=public,pg_temp AS $$
DECLARE entry record;
BEGIN
  IF jsonb_typeof(NEW.commercial_document)<>'object' OR octet_length(NEW.commercial_document::text)>20000 THEN
    RAISE EXCEPTION 'Perfil comercial inválido.' USING ERRCODE='22023';
  END IF;
  FOR entry IN SELECT * FROM jsonb_each(NEW.commercial_document) LOOP
    IF entry.key NOT IN ('issuer_name','issuer_tax_id','issuer_address','issuer_email','payment_terms','public_notes')
      OR jsonb_typeof(entry.value)<>'string' OR length(entry.value#>>'{}')>4000 THEN
      RAISE EXCEPTION 'Campo comercial inválido.' USING ERRCODE='22023';
    END IF;
  END LOOP;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.tercis_validate_organization_commercial() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER tercis_validate_organization_commercial BEFORE INSERT OR UPDATE OF commercial_document
ON public.organizations FOR EACH ROW EXECUTE FUNCTION public.tercis_validate_organization_commercial();
REVOKE UPDATE ON public.organizations FROM authenticated;
GRANT UPDATE(commercial_document) ON public.organizations TO authenticated;
CREATE POLICY "Organization managers update commercial identity" ON public.organizations
FOR UPDATE TO authenticated
USING (
  public.tercis_verified_aal2() AND EXISTS (
    SELECT 1 FROM public.profiles p WHERE p.id=(SELECT auth.uid()) AND p.active IS TRUE
      AND p.role IN ('admin','company_admin') AND p.organization_id=organizations.id
  )
)
WITH CHECK (
  public.tercis_verified_aal2() AND EXISTS (
    SELECT 1 FROM public.profiles p WHERE p.id=(SELECT auth.uid()) AND p.active IS TRUE
      AND p.role IN ('admin','company_admin') AND p.organization_id=organizations.id
  )
);
