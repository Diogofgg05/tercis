-- Private, versioned panel composition; no public electrical certification.
CREATE OR REPLACE FUNCTION public.tercis_validate_studio() RETURNS trigger
LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE b public.budgets; g jsonb; k text; v jsonb; a jsonb; key text;
 seen uuid[]='{}'; owned uuid[]='{}'; gids uuid[]; zones uuid[]; attachments uuid[];
 gid uuid; pid uuid; zid uuid; aid uuid;
BEGIN
 SELECT * INTO b FROM public.budgets WHERE id=NEW.budget_id FOR UPDATE;
 IF b.id IS NULL OR NOT public.tercis_is_internal_staff() OR b.organization_id<>public.tercis_current_organization_id() OR b.organization_id<>NEW.organization_id OR b.status<>'rascunho' OR b.archived_at IS NOT NULL OR b.version<>NEW.version OR NOT (public.tercis_is_org_admin() OR b.created_by=auth.uid() OR b.assigned_to=auth.uid()) THEN RAISE EXCEPTION 'Workspace write denied' USING ERRCODE='42501'; END IF;
 IF TG_OP='UPDATE' AND (NEW.budget_id<>OLD.budget_id OR NEW.organization_id<>OLD.organization_id OR NEW.version<=OLD.version) THEN RAISE EXCEPTION 'Workspace version conflict' USING ERRCODE='40001'; END IF;
 IF octet_length(NEW.data::text)>1000000 OR jsonb_typeof(NEW.data)<>'object' OR NEW.data->'schema' IS DISTINCT FROM '1'::jsonb OR jsonb_typeof(NEW.data->'groups') IS DISTINCT FROM 'array' OR jsonb_array_length(NEW.data->'groups')>100 OR jsonb_typeof(NEW.data->'assignments') IS DISTINCT FROM 'object' OR jsonb_typeof(NEW.data->'panel_specs') IS DISTINCT FROM 'object' OR (NEW.data-ARRAY['schema','groups','assignments','panel_specs'])<>'{}'::jsonb THEN RAISE EXCEPTION 'Invalid studio data'; END IF;
 FOR g IN SELECT value FROM jsonb_array_elements(NEW.data->'groups') LOOP
  gid:=(g->>'id')::uuid;
  IF gid IS NULL OR gid=ANY(seen) OR jsonb_typeof(g->'name') IS DISTINCT FROM 'string' OR length(btrim(g->>'name')) NOT BETWEEN 1 AND 120 OR coalesce(g->>'kind','') NOT IN ('materials','labour','programming','assembly','transport','travel','consumables','overheads','services','unclassified') OR (g-ARRAY['id','name','kind'])<>'{}'::jsonb THEN RAISE EXCEPTION 'Invalid group'; END IF;
  seen:=array_append(seen,gid);
 END LOOP;
 FOR k,v IN SELECT * FROM jsonb_each(NEW.data->'assignments') LOOP
  IF jsonb_typeof(v)<>'string' OR NOT (v#>>'{}')::uuid=ANY(seen) OR NOT EXISTS(SELECT 1 FROM public.budget_items i WHERE i.id=k::uuid AND i.budget_id=b.id) THEN RAISE EXCEPTION 'Group item does not belong to this version'; END IF;
 END LOOP;
 FOR k,v IN SELECT * FROM jsonb_each(NEW.data->'panel_specs') LOOP
  pid:=k::uuid;
  IF NOT EXISTS(SELECT 1 FROM jsonb_array_elements(b.panels) p WHERE (p->>'id')::uuid=pid) OR jsonb_typeof(v)<>'object' OR (v-ARRAY['reference','type','quantity','width','height','depth','hours','group_id','group_ids','zones','item_zones','attachment_ids'])<>'{}'::jsonb THEN RAISE EXCEPTION 'Invalid panel configuration'; END IF;
  FOREACH key IN ARRAY ARRAY['type','reference'] LOOP
   IF v?key AND (jsonb_typeof(v->key)<>'string' OR length(v->>key)>120) THEN RAISE EXCEPTION 'Invalid panel identity';END IF;
  END LOOP;
  FOREACH key IN ARRAY ARRAY['width','height','depth','hours','quantity'] LOOP
   IF v?key AND (jsonb_typeof(v->key)<>'number' OR (v->>key)::numeric<0 OR (v->>key)::numeric>1000000) THEN RAISE EXCEPTION 'Invalid panel dimension or quantity';END IF;
  END LOOP;
  IF v?'quantity' AND ((v->>'quantity')::numeric<1 OR (v->>'quantity')::numeric>1000 OR trunc((v->>'quantity')::numeric)<>(v->>'quantity')::numeric) THEN RAISE EXCEPTION 'Invalid panel quantity';END IF;
  gids:='{}';
  IF v?'group_id' THEN
   IF jsonb_typeof(v->'group_id')<>'string' THEN RAISE EXCEPTION 'Invalid panel group';END IF;
   gids:=array_append(gids,(v->>'group_id')::uuid);
  END IF;
  IF v?'group_ids' THEN
   IF jsonb_typeof(v->'group_ids')<>'array' OR jsonb_array_length(v->'group_ids')>100 THEN RAISE EXCEPTION 'Invalid panel groups';END IF;
   IF (SELECT count(*) FROM jsonb_array_elements(v->'group_ids'))<>(SELECT count(DISTINCT value) FROM jsonb_array_elements(v->'group_ids')) THEN RAISE EXCEPTION 'Duplicate panel group';END IF;
   FOR a IN SELECT value FROM jsonb_array_elements(v->'group_ids') LOOP
    IF jsonb_typeof(a)<>'string' THEN RAISE EXCEPTION 'Invalid panel group';END IF;
    gid:=(a#>>'{}')::uuid;IF NOT gid=ANY(gids) THEN gids:=array_append(gids,gid);END IF;
   END LOOP;
  END IF;
  FOREACH gid IN ARRAY gids LOOP
   IF NOT gid=ANY(seen) OR gid=ANY(owned) THEN RAISE EXCEPTION 'A material group belongs to one panel only';END IF;
   owned:=array_append(owned,gid);
  END LOOP;
  zones:='{}';
  IF v?'zones' THEN
   IF jsonb_typeof(v->'zones')<>'array' OR jsonb_array_length(v->'zones')>50 THEN RAISE EXCEPTION 'Invalid panel zones';END IF;
   FOR a IN SELECT value FROM jsonb_array_elements(v->'zones') LOOP
    zid:=(a->>'id')::uuid;
    IF jsonb_typeof(a)<>'object' OR (a-ARRAY['id','name'])<>'{}'::jsonb OR zid IS NULL OR zid=ANY(zones) OR jsonb_typeof(a->'name') IS DISTINCT FROM 'string' OR length(btrim(a->>'name')) NOT BETWEEN 1 AND 80 THEN RAISE EXCEPTION 'Invalid panel zone';END IF;
    zones:=array_append(zones,zid);
   END LOOP;
  END IF;
  IF v?'item_zones' THEN
   IF jsonb_typeof(v->'item_zones')<>'object' THEN RAISE EXCEPTION 'Invalid panel zone assignments';END IF;
   FOR key,a IN SELECT * FROM jsonb_each(v->'item_zones') LOOP
    IF jsonb_typeof(a)<>'string' OR NOT (a#>>'{}')::uuid=ANY(zones) OR NOT coalesce((NEW.data->'assignments'->>key)::uuid=ANY(gids),false) THEN RAISE EXCEPTION 'Zone item must belong to this panel';END IF;
   END LOOP;
  END IF;
  attachments:='{}';
  IF v?'attachment_ids' THEN
   IF jsonb_typeof(v->'attachment_ids')<>'array' OR jsonb_array_length(v->'attachment_ids')>1000 THEN RAISE EXCEPTION 'Invalid panel attachments';END IF;
   FOR a IN SELECT value FROM jsonb_array_elements(v->'attachment_ids') LOOP
    IF jsonb_typeof(a)<>'string' THEN RAISE EXCEPTION 'Invalid panel attachment';END IF;
    aid:=(a#>>'{}')::uuid;
    IF aid=ANY(attachments) OR NOT EXISTS(SELECT 1 FROM public.budget_attachments f WHERE f.id=aid AND f.budget_id=b.id AND f.visibility='internal') THEN RAISE EXCEPTION 'Attachment must be private and belong to this proposal' USING ERRCODE='42501';END IF;
    attachments:=array_append(attachments,aid);
   END LOOP;
  END IF;
 END LOOP;
 NEW.updated_at:=now();RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.tercis_validate_studio() FROM PUBLIC,anon,authenticated;

CREATE TABLE public.quote_panel_templates (
 id uuid PRIMARY KEY,
 organization_id uuid NOT NULL REFERENCES public.organizations(id),
 owner_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
 source_budget_id uuid REFERENCES public.budgets(id) ON DELETE SET NULL,
 source_panel_id uuid NOT NULL,
 source_version integer NOT NULL CHECK(source_version>0),
 name text NOT NULL CHECK(length(btrim(name)) BETWEEN 1 AND 120),
 snapshot jsonb NOT NULL DEFAULT '{}'::jsonb,
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX quote_panel_templates_owner ON public.quote_panel_templates(organization_id,owner_id,created_at,id);
ALTER TABLE public.quote_panel_templates ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.quote_panel_templates FROM PUBLIC,anon,authenticated;
GRANT SELECT,INSERT,DELETE ON public.quote_panel_templates TO authenticated;
CREATE POLICY panel_templates_read ON public.quote_panel_templates FOR SELECT TO authenticated USING(public.tercis_studio_assurance() AND owner_id=(SELECT auth.uid()) AND organization_id=public.tercis_current_organization_id());
CREATE POLICY panel_templates_insert ON public.quote_panel_templates FOR INSERT TO authenticated WITH CHECK(public.tercis_studio_assurance() AND owner_id=(SELECT auth.uid()) AND organization_id=public.tercis_current_organization_id());
CREATE POLICY panel_templates_delete ON public.quote_panel_templates FOR DELETE TO authenticated USING(public.tercis_studio_assurance() AND owner_id=(SELECT auth.uid()) AND organization_id=public.tercis_current_organization_id());
CREATE FUNCTION public.tercis_capture_panel_template() RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE b public.budgets; metadata jsonb; spec jsonb; panel jsonb; gids uuid[];
BEGIN
 IF NOT public.tercis_studio_assurance() THEN RAISE EXCEPTION 'Template write denied' USING ERRCODE='42501';END IF;
 SELECT * INTO b FROM public.budgets WHERE id=NEW.source_budget_id FOR SHARE;
 IF b.id IS NULL OR b.organization_id<>NEW.organization_id OR b.organization_id<>public.tercis_current_organization_id() OR NEW.owner_id<>auth.uid() THEN RAISE EXCEPTION 'Template source denied' USING ERRCODE='42501';END IF;
 IF b.version<>NEW.source_version THEN RAISE EXCEPTION 'Template source changed; reload' USING ERRCODE='40001';END IF;
 SELECT value INTO panel FROM jsonb_array_elements(b.panels) WHERE value->>'id'=NEW.source_panel_id::text;
 IF panel IS NULL THEN RAISE EXCEPTION 'Template panel does not belong to proposal';END IF;
 SELECT data INTO metadata FROM public.quote_studio_documents WHERE budget_id=b.id;
 spec:=coalesce(metadata->'panel_specs'->NEW.source_panel_id::text,'{}'::jsonb)-'attachment_ids';
 SELECT coalesce(array_agg(DISTINCT id),'{}') INTO gids FROM (
  SELECT (spec->>'group_id')::uuid AS id WHERE spec?'group_id'
  UNION ALL SELECT value::uuid FROM jsonb_array_elements_text(coalesce(spec->'group_ids','[]'::jsonb))
 ) x;
 NEW.snapshot:=jsonb_build_object('panel',panel||'{"serial_number":""}'::jsonb,'spec',spec,
  'groups',coalesce((SELECT jsonb_agg(g) FROM jsonb_array_elements(coalesce(metadata->'groups','[]'::jsonb)) g WHERE (g->>'id')::uuid=ANY(gids)),'[]'::jsonb),
  'assignments',coalesce((SELECT jsonb_object_agg(a.key,a.value) FROM jsonb_each(coalesce(metadata->'assignments','{}'::jsonb)) a WHERE (a.value#>>'{}')::uuid=ANY(gids)),'{}'::jsonb),
  'items',coalesce((SELECT jsonb_agg(to_jsonb(i)-ARRAY['commercial_price','global_markup','global_discount','commercial_included','commercial_section','commercial_kind','commercial_path'] ORDER BY i.sort_order,i.id) FROM public.budget_items i WHERE i.budget_id=b.id AND (metadata->'assignments'->>i.id::text)::uuid=ANY(gids)),'[]'::jsonb));
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.tercis_capture_panel_template() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER capture_panel_template BEFORE INSERT ON public.quote_panel_templates FOR EACH ROW EXECUTE FUNCTION public.tercis_capture_panel_template();
CREATE OR REPLACE FUNCTION public.tercis_studio_capabilities() RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $$ SELECT jsonb_build_object('available',public.tercis_studio_assurance(),'email_composer',public.tercis_studio_assurance(),'panel_workspace',public.tercis_studio_assurance()); $$;
REVOKE ALL ON FUNCTION public.tercis_studio_capabilities() FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.tercis_studio_capabilities() TO authenticated;
