-- Cross-tenant administration is exclusively available through registered-owner
-- RPCs with AAL2. A legacy profile role is not platform authority.
BEGIN;
ALTER POLICY "Tercis read own organization" ON public.organizations
  USING (id = (SELECT public.tercis_current_organization_id()));
COMMIT;
