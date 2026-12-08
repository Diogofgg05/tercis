-- Personal, tenant-scoped templates: snapshots are always read on the server.
CREATE TABLE public.quote_document_templates (
 id uuid PRIMARY KEY,
 organization_id uuid NOT NULL REFERENCES public.organizations(id),
 owner_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
 source_budget_id uuid REFERENCES public.budgets(id) ON DELETE SET NULL,
 source_version integer NOT NULL CHECK(source_version>0),
 name text NOT NULL CHECK(length(btrim(name)) BETWEEN 1 AND 120),
 snapshot jsonb NOT NULL DEFAULT '{}'::jsonb,
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX quote_document_templates_owner ON public.quote_document_templates(organization_id,owner_id,created_at,id);
ALTER TABLE public.quote_document_templates ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.quote_document_templates FROM PUBLIC,anon,authenticated;
GRANT SELECT,INSERT,DELETE ON public.quote_document_templates TO authenticated;
CREATE POLICY document_templates_read ON public.quote_document_templates FOR SELECT TO authenticated
 USING(public.tercis_studio_assurance() AND owner_id=(SELECT auth.uid()) AND organization_id=public.tercis_current_organization_id());
CREATE POLICY document_templates_insert ON public.quote_document_templates FOR INSERT TO authenticated
 WITH CHECK(public.tercis_studio_assurance() AND owner_id=(SELECT auth.uid()) AND organization_id=public.tercis_current_organization_id());
CREATE POLICY document_templates_delete ON public.quote_document_templates FOR DELETE TO authenticated
 USING(public.tercis_studio_assurance() AND owner_id=(SELECT auth.uid()) AND organization_id=public.tercis_current_organization_id());
CREATE FUNCTION public.tercis_capture_document_template() RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE b public.budgets; metadata jsonb;
BEGIN
 IF NOT public.tercis_studio_assurance() THEN RAISE EXCEPTION 'Template write denied' USING ERRCODE='42501';END IF;
 SELECT * INTO b FROM public.budgets WHERE id=NEW.source_budget_id FOR SHARE;
 IF b.id IS NULL OR b.organization_id<>public.tercis_current_organization_id() OR b.organization_id<>NEW.organization_id OR NEW.owner_id<>auth.uid() THEN RAISE EXCEPTION 'Template source denied' USING ERRCODE='42501';END IF;
 IF b.version<>NEW.source_version THEN RAISE EXCEPTION 'Template source changed; reload the document' USING ERRCODE='40001';END IF;
 SELECT data INTO metadata FROM public.quote_studio_documents WHERE budget_id=b.id;
 NEW.snapshot:=jsonb_build_object('budget',to_jsonb(b),'items',coalesce((SELECT jsonb_agg(to_jsonb(i) ORDER BY i.sort_order,i.id) FROM public.budget_items i WHERE budget_id=b.id),'[]'::jsonb),'studio',metadata);
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.tercis_capture_document_template() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER capture_document_template BEFORE INSERT ON public.quote_document_templates FOR EACH ROW EXECUTE FUNCTION public.tercis_capture_document_template();
