-- Internal quotation workspace data stays outside customer publication snapshots.
CREATE OR REPLACE FUNCTION public.tercis_studio_assurance() RETURNS boolean LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $$
 SELECT public.tercis_is_internal_staff() AND (public.tercis_verified_aal2() OR EXISTS(SELECT 1 FROM public.profiles p WHERE p.id=(SELECT auth.uid()) AND p.active AND p.role='collaborator' AND p.collaborator_type='internal'));
$$;
REVOKE ALL ON FUNCTION public.tercis_studio_assurance() FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.tercis_studio_assurance() TO authenticated;
CREATE TABLE public.quote_studio_documents (
 budget_id uuid PRIMARY KEY REFERENCES public.budgets(id) ON DELETE CASCADE,
 organization_id uuid NOT NULL REFERENCES public.organizations(id),
 version integer NOT NULL CHECK(version>0),
 data jsonb NOT NULL,
 updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX quote_studio_org_idx ON public.quote_studio_documents(organization_id);
CREATE TABLE public.quote_studio_revisions (
 budget_id uuid NOT NULL REFERENCES public.budgets(id) ON DELETE CASCADE,
 version integer NOT NULL,
 actor_id uuid NOT NULL,
 actor_name text NOT NULL DEFAULT '',
 created_at timestamptz NOT NULL DEFAULT now(),
 snapshot jsonb NOT NULL,
 PRIMARY KEY(budget_id,version)
);
CREATE TABLE public.quote_material_templates (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 organization_id uuid NOT NULL REFERENCES public.organizations(id),
 owner_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
 name text NOT NULL CHECK(length(btrim(name)) BETWEEN 1 AND 120),
 items jsonb NOT NULL CHECK(jsonb_typeof(items)='array' AND jsonb_array_length(items) BETWEEN 1 AND 500 AND octet_length(items::text)<1000000),
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX quote_templates_owner_idx ON public.quote_material_templates(organization_id,owner_id);
CREATE INDEX quote_templates_user_idx ON public.quote_material_templates(owner_id);
ALTER TABLE public.quote_studio_documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.quote_studio_revisions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.quote_material_templates ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.quote_studio_documents,public.quote_studio_revisions,public.quote_material_templates FROM PUBLIC,anon,authenticated;
GRANT SELECT,INSERT,UPDATE ON public.quote_studio_documents TO authenticated;
GRANT SELECT ON public.quote_studio_revisions TO authenticated;
GRANT SELECT,INSERT,DELETE ON public.quote_material_templates TO authenticated;
CREATE POLICY studio_read ON public.quote_studio_documents FOR SELECT TO authenticated
 USING(public.tercis_is_internal_staff() AND organization_id=public.tercis_current_organization_id() AND EXISTS(SELECT 1 FROM public.budgets b WHERE b.id=budget_id));
CREATE POLICY studio_insert ON public.quote_studio_documents FOR INSERT TO authenticated
 WITH CHECK(public.tercis_is_internal_staff() AND organization_id=public.tercis_current_organization_id() AND EXISTS(SELECT 1 FROM public.budgets b WHERE b.id=budget_id AND b.status='rascunho' AND b.archived_at IS NULL AND b.version=quote_studio_documents.version));
CREATE POLICY studio_update ON public.quote_studio_documents FOR UPDATE TO authenticated
 USING(public.tercis_is_internal_staff() AND organization_id=public.tercis_current_organization_id() AND EXISTS(SELECT 1 FROM public.budgets b WHERE b.id=budget_id AND b.status='rascunho' AND b.archived_at IS NULL))
 WITH CHECK(public.tercis_is_internal_staff() AND organization_id=public.tercis_current_organization_id() AND EXISTS(SELECT 1 FROM public.budgets b WHERE b.id=budget_id AND b.status='rascunho' AND b.archived_at IS NULL AND b.version=quote_studio_documents.version));
CREATE POLICY studio_history_read ON public.quote_studio_revisions FOR SELECT TO authenticated
 USING(public.tercis_is_internal_staff() AND EXISTS(SELECT 1 FROM public.budgets b WHERE b.id=budget_id AND b.organization_id=public.tercis_current_organization_id()));
-- Templates contain private commercial costs: personal, tenant-scoped sets.
CREATE POLICY material_sets_read ON public.quote_material_templates FOR SELECT TO authenticated
 USING(public.tercis_is_internal_staff() AND owner_id=(SELECT auth.uid()) AND organization_id=public.tercis_current_organization_id());
CREATE POLICY material_sets_insert ON public.quote_material_templates FOR INSERT TO authenticated
 WITH CHECK(public.tercis_is_internal_staff() AND owner_id=(SELECT auth.uid()) AND organization_id=public.tercis_current_organization_id());
CREATE POLICY material_sets_delete ON public.quote_material_templates FOR DELETE TO authenticated
 USING(public.tercis_is_internal_staff() AND owner_id=(SELECT auth.uid()) AND organization_id=public.tercis_current_organization_id());
CREATE POLICY studio_mfa ON public.quote_studio_documents AS RESTRICTIVE FOR ALL TO authenticated USING(public.tercis_studio_assurance()) WITH CHECK(public.tercis_studio_assurance());
CREATE POLICY studio_history_mfa ON public.quote_studio_revisions AS RESTRICTIVE FOR ALL TO authenticated USING(public.tercis_studio_assurance()) WITH CHECK(public.tercis_studio_assurance());
CREATE POLICY material_sets_mfa ON public.quote_material_templates AS RESTRICTIVE FOR ALL TO authenticated USING(public.tercis_studio_assurance()) WITH CHECK(public.tercis_studio_assurance());

CREATE OR REPLACE FUNCTION public.tercis_validate_studio() RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE b public.budgets; g jsonb; k text; v jsonb; seen uuid[]='{}'; gid uuid; pid uuid;
BEGIN
 SELECT * INTO b FROM public.budgets WHERE id=NEW.budget_id FOR UPDATE;
 IF b.id IS NULL OR NOT public.tercis_is_internal_staff() OR b.organization_id<>public.tercis_current_organization_id() OR b.organization_id<>NEW.organization_id OR b.status<>'rascunho' OR b.archived_at IS NOT NULL OR b.version<>NEW.version OR NOT (public.tercis_is_org_admin() OR b.created_by=auth.uid() OR b.assigned_to=auth.uid()) THEN RAISE EXCEPTION 'Workspace write denied' USING ERRCODE='42501'; END IF;
 IF TG_OP='UPDATE' AND (NEW.budget_id<>OLD.budget_id OR NEW.organization_id<>OLD.organization_id OR NEW.version<=OLD.version) THEN RAISE EXCEPTION 'Workspace version conflict' USING ERRCODE='40001'; END IF;
 IF octet_length(NEW.data::text)>1000000 OR jsonb_typeof(NEW.data)<>'object' OR NEW.data->>'schema'<>'1' OR jsonb_typeof(NEW.data->'groups') IS DISTINCT FROM 'array' OR jsonb_array_length(NEW.data->'groups')>100 OR jsonb_typeof(NEW.data->'assignments') IS DISTINCT FROM 'object' OR jsonb_typeof(NEW.data->'panel_specs') IS DISTINCT FROM 'object' OR (NEW.data-ARRAY['schema','groups','assignments','panel_specs'])<>'{}'::jsonb THEN RAISE EXCEPTION 'Invalid studio data'; END IF;
 FOR g IN SELECT value FROM jsonb_array_elements(NEW.data->'groups') LOOP
  gid:=(g->>'id')::uuid;
  IF gid IS NULL OR gid=ANY(seen) OR jsonb_typeof(g->'name') IS DISTINCT FROM 'string' OR length(btrim(g->>'name')) NOT BETWEEN 1 AND 120 OR coalesce(g->>'kind','') NOT IN ('materials','labour','overheads','services','unclassified') OR (g-ARRAY['id','name','kind'])<>'{}'::jsonb THEN RAISE EXCEPTION 'Invalid group'; END IF;
  seen:=array_append(seen,gid);
 END LOOP;
 FOR k,v IN SELECT * FROM jsonb_each(NEW.data->'assignments') LOOP
  IF jsonb_typeof(v)<>'string' OR NOT (v#>>'{}')::uuid=ANY(seen) OR NOT EXISTS(SELECT 1 FROM public.budget_items i WHERE i.id=k::uuid AND i.budget_id=b.id) THEN RAISE EXCEPTION 'Group item does not belong to this version'; END IF;
 END LOOP;
 FOR k,v IN SELECT * FROM jsonb_each(NEW.data->'panel_specs') LOOP
  pid:=k::uuid;
  IF NOT EXISTS(SELECT 1 FROM jsonb_array_elements(b.panels) p WHERE (p->>'id')::uuid=pid) OR jsonb_typeof(v)<>'object' OR (v-ARRAY['type','width','height','depth','hours','group_id'])<>'{}'::jsonb OR (v?'type' AND (jsonb_typeof(v->'type')<>'string' OR length(v->>'type')>120)) OR (v?'group_id' AND (jsonb_typeof(v->'group_id')<>'string' OR NOT (v->>'group_id')::uuid=ANY(seen))) THEN RAISE EXCEPTION 'Invalid panel configuration'; END IF;
  FOR k,g IN SELECT * FROM jsonb_each(v- ARRAY['type','group_id']) LOOP
   IF jsonb_typeof(g)<>'number' OR (g#>>'{}')::numeric<0 OR (g#>>'{}')::numeric>1000000 THEN RAISE EXCEPTION 'Invalid panel dimension or hours'; END IF;
  END LOOP;
 END LOOP;
 NEW.updated_at:=now(); RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.tercis_validate_studio() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER validate_studio BEFORE INSERT OR UPDATE ON public.quote_studio_documents FOR EACH ROW EXECUTE FUNCTION public.tercis_validate_studio();

CREATE SCHEMA IF NOT EXISTS tercis_private;
REVOKE ALL ON SCHEMA tercis_private FROM PUBLIC,anon,authenticated;
CREATE OR REPLACE FUNCTION tercis_private.capture_studio_revision() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE snap jsonb;
BEGIN
 IF auth.uid() IS NULL OR NOT public.tercis_is_internal_staff() OR NEW.organization_id<>public.tercis_current_organization_id() THEN RAISE EXCEPTION 'Revision write denied' USING ERRCODE='42501'; END IF;
 SELECT jsonb_build_object('budget',to_jsonb(b),'items',coalesce((SELECT jsonb_agg(to_jsonb(i) ORDER BY i.sort_order,i.id) FROM public.budget_items i WHERE i.budget_id=b.id),'[]'::jsonb),'studio',NEW.data)
 INTO snap FROM public.budgets b WHERE b.id=NEW.budget_id AND b.organization_id=NEW.organization_id AND b.version=NEW.version;
 IF snap IS NULL THEN RAISE EXCEPTION 'Revision source unavailable'; END IF;
 INSERT INTO public.quote_studio_revisions(budget_id,version,actor_id,actor_name,snapshot) VALUES(NEW.budget_id,NEW.version,auth.uid(),coalesce((SELECT p.full_name FROM public.profiles p WHERE p.id=auth.uid()),''),snap);
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION tercis_private.capture_studio_revision() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER capture_studio AFTER INSERT OR UPDATE ON public.quote_studio_documents FOR EACH ROW EXECUTE FUNCTION tercis_private.capture_studio_revision();
-- Preserve the pre-edit document even when the editor first adds studio metadata.
CREATE OR REPLACE FUNCTION tercis_private.capture_studio_baseline() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF auth.uid() IS NOT NULL AND public.tercis_is_internal_staff() AND OLD.organization_id=public.tercis_current_organization_id() AND NEW.version>OLD.version THEN
  INSERT INTO public.quote_studio_revisions(budget_id,version,actor_id,actor_name,snapshot)
  SELECT OLD.id,OLD.version,auth.uid(),coalesce((SELECT p.full_name FROM public.profiles p WHERE p.id=auth.uid()),''),jsonb_build_object('baseline',true,'budget',to_jsonb(OLD),'items',coalesce((SELECT jsonb_agg(to_jsonb(i) ORDER BY i.sort_order,i.id) FROM public.budget_items i WHERE i.budget_id=OLD.id),'[]'::jsonb),'studio',coalesce(public.tercis_quote_studio(OLD.id)->'studio','{"schema":1,"groups":[],"assignments":{},"panel_specs":{}}'::jsonb))
  ON CONFLICT(budget_id,version) DO NOTHING;
 END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION tercis_private.capture_studio_baseline() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER studio_preserve_before_edit BEFORE UPDATE ON public.budgets FOR EACH ROW EXECUTE FUNCTION tercis_private.capture_studio_baseline();

CREATE OR REPLACE FUNCTION public.tercis_validate_material_set() RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE i jsonb; k text; v numeric;
BEGIN
 FOR i IN SELECT value FROM jsonb_array_elements(NEW.items) LOOP
  IF jsonb_typeof(i)<>'object' OR (i-ARRAY['id','code','reference','description','brand','category','unit','unit_cost','quantity','margin','discount'])<>'{}'::jsonb OR jsonb_typeof(i->'description') IS DISTINCT FROM 'string' OR length(btrim(i->>'description')) NOT BETWEEN 1 AND 500 THEN RAISE EXCEPTION 'Invalid template line'; END IF;
  FOREACH k IN ARRAY ARRAY['unit_cost','quantity','margin','discount'] LOOP
   IF jsonb_typeof(i->k) IS DISTINCT FROM 'number' THEN RAISE EXCEPTION 'Invalid template amount'; END IF;
   v:=(i->>k)::numeric;
   IF v<0 OR v>999999999 OR (k='quantity' AND (v<=0 OR v>9999999.999 OR v<>round(v,3))) OR (k='discount' AND v>100) OR (k IN ('unit_cost','margin','discount') AND v<>round(v,4)) THEN RAISE EXCEPTION 'Invalid template precision or bounds'; END IF;
  END LOOP;
  FOREACH k IN ARRAY ARRAY['id','code','reference','brand','category','unit'] LOOP
   IF i?k AND (jsonb_typeof(i->k)<>'string' OR length(i->>k)>500) THEN RAISE EXCEPTION 'Invalid template text'; END IF;
  END LOOP;
 END LOOP;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.tercis_validate_material_set() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER validate_material_set BEFORE INSERT ON public.quote_material_templates FOR EACH ROW EXECUTE FUNCTION public.tercis_validate_material_set();

CREATE OR REPLACE FUNCTION public.save_quotation_studio(p_budget jsonb,p_items jsonb)
RETURNS TABLE(id uuid,version integer,ref text) LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE result record;
BEGIN
 IF NOT p_budget?'studio' THEN RAISE EXCEPTION 'Studio metadata required'; END IF;
 SELECT * INTO result FROM public.save_budget_with_panels(p_budget-'studio',p_items);
 INSERT INTO public.quote_studio_documents AS target(budget_id,organization_id,version,data)
 SELECT result.id,b.organization_id,result.version,p_budget->'studio' FROM public.budgets b WHERE b.id=result.id
 ON CONFLICT(budget_id) DO UPDATE SET version=EXCLUDED.version,data=EXCLUDED.data;
 RETURN QUERY SELECT result.id::uuid,result.version::integer,result.ref::text;
END $$;
REVOKE ALL ON FUNCTION public.save_quotation_studio(jsonb,jsonb) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.save_quotation_studio(jsonb,jsonb) TO authenticated;
CREATE OR REPLACE FUNCTION public.tercis_quote_studio(p_budget_id uuid) RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $$
 SELECT to_jsonb(b)||jsonb_build_object('company',(SELECT to_jsonb(c) FROM public.companies c WHERE c.id=b.company_id),'items',coalesce((SELECT jsonb_agg(to_jsonb(i) ORDER BY i.sort_order,i.id) FROM public.budget_items i WHERE i.budget_id=b.id),'[]'::jsonb))
 ||CASE WHEN s.data IS NULL THEN '{}'::jsonb ELSE jsonb_build_object('studio',s.data||jsonb_build_object('assignments',coalesce((SELECT jsonb_object_agg(a.key,a.value) FROM jsonb_each(s.data->'assignments') a WHERE EXISTS(SELECT 1 FROM public.budget_items i WHERE i.budget_id=b.id AND i.id::text=a.key)),'{}'::jsonb),'panel_specs',coalesce((SELECT jsonb_object_agg(p.key,p.value) FROM jsonb_each(s.data->'panel_specs') p WHERE EXISTS(SELECT 1 FROM jsonb_array_elements(b.panels) panel WHERE panel->>'id'=p.key)),'{}'::jsonb))) END
 FROM public.budgets b LEFT JOIN public.quote_studio_documents s ON s.budget_id=b.id
 WHERE b.id=p_budget_id AND public.tercis_is_internal_staff();
$$;
REVOKE ALL ON FUNCTION public.tercis_quote_studio(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.tercis_quote_studio(uuid) TO authenticated;
CREATE OR REPLACE FUNCTION public.tercis_studio_capabilities() RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $$ SELECT jsonb_build_object('available',public.tercis_studio_assurance(),'email_composer',public.tercis_studio_assurance()); $$;
REVOKE ALL ON FUNCTION public.tercis_studio_capabilities() FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.tercis_studio_capabilities() TO authenticated;
CREATE OR REPLACE FUNCTION public.tercis_quote_studio_metrics(
 p_query text DEFAULT '',p_status text DEFAULT '',p_archived boolean DEFAULT false,p_company text DEFAULT '',p_assignee text DEFAULT '',p_date_from date DEFAULT NULL,p_date_to date DEFAULT NULL,p_validity text DEFAULT 'all',p_today date DEFAULT CURRENT_DATE
) RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $$
 SELECT jsonb_build_object('count',count(*),'total',coalesce(sum(r.amount),0),'negotiation',coalesce(sum(r.amount) FILTER(WHERE b.status IN ('enviado','pedido_alteracoes')),0),'approved',coalesce(sum(r.amount) FILTER(WHERE b.status IN ('aprovado','aceite','em_execucao','concluido')),0),'pending',count(*) FILTER(WHERE b.status IN ('pendente_aprovacao','em_analise_tecnica')),'expired',count(*) FILTER(WHERE b.status='expirado' OR b.valid_until<p_today AND b.status IN ('rascunho','pendente_aprovacao','em_analise_tecnica','aprovado','enviado','pedido_alteracoes')),'conversion',CASE WHEN count(*)=0 THEN NULL ELSE round(100.0*count(*) FILTER(WHERE b.status IN ('aceite','em_execucao','concluido'))/count(*),2) END)
 FROM public.tercis_budget_workspace_rows(p_query,p_status,p_archived,p_company,p_assignee,p_date_from,p_date_to,p_validity,p_today) r JOIN public.budgets b ON b.id=r.id WHERE NOT b.is_example;
$$;
REVOKE ALL ON FUNCTION public.tercis_quote_studio_metrics(text,text,boolean,text,text,date,date,text,date) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.tercis_quote_studio_metrics(text,text,boolean,text,text,date,date,text,date) TO authenticated;
-- The verified company recipient and immutable published version remain mandatory.
ALTER TABLE public.quote_email_outbox ADD COLUMN email_options jsonb NOT NULL DEFAULT '{}'::jsonb;
CREATE OR REPLACE FUNCTION public.tercis_queue_studio_email(p_budget_id uuid,p_expected_version integer,p_confirmed_recipient text,p_subject text,p_message text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE job uuid; options jsonb; current_options jsonb; current_state text;
BEGIN
 IF auth.uid() IS NULL OR NOT public.tercis_is_org_admin() OR NOT public.tercis_verified_aal2() THEN RAISE EXCEPTION 'Email requires organization administrator and MFA' USING ERRCODE='42501'; END IF;
 IF length(btrim(coalesce(p_subject,''))) NOT BETWEEN 1 AND 200 OR p_subject~E'[\\r\\n]' OR length(coalesce(p_message,''))>5000 THEN RAISE EXCEPTION 'Invalid subject or message' USING ERRCODE='22023'; END IF;
 job:=public.tercis_queue_quote_email(p_budget_id,p_expected_version,p_confirmed_recipient);
 options:=jsonb_build_object('subject',btrim(p_subject),'message',coalesce(p_message,''));
 SELECT q.email_options,q.state INTO current_options,current_state FROM public.quote_email_outbox q WHERE q.id=job FOR UPDATE;
 IF current_options<>'{}'::jsonb AND current_options<>options OR current_state<>'queued' AND current_options<>options THEN RAISE EXCEPTION 'This version already has an immutable email request' USING ERRCODE='40001'; END IF;
 UPDATE public.quote_email_outbox SET email_options=options WHERE id=job AND state='queued';
 RETURN job;
END $$;
REVOKE ALL ON FUNCTION public.tercis_queue_studio_email(uuid,integer,text,text,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.tercis_queue_studio_email(uuid,integer,text,text,text) TO authenticated;
-- Same service-only claim contract, with reviewed commercial copy in its snapshot.
CREATE OR REPLACE FUNCTION public.tercis_claim_quote_email_jobs(p_limit integer DEFAULT 10)
RETURNS TABLE(id uuid,budget_id uuid,published_version integer,recipient_email text,snapshot jsonb,attempt_count integer)
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF auth.role() IS DISTINCT FROM 'service_role' THEN RAISE EXCEPTION 'Service only' USING ERRCODE='42501'; END IF;
 RETURN QUERY WITH picked AS (
 SELECT q.id FROM public.quote_email_outbox q WHERE ((q.state IN ('queued','failed') AND q.next_attempt_at<=now()) OR (q.state='processing' AND q.updated_at<now()-interval '20 minutes')) AND q.attempt_count<5 ORDER BY q.created_at ASC FOR UPDATE SKIP LOCKED LIMIT greatest(1,least(coalesce(p_limit,10),50))
 ),claimed AS (UPDATE public.quote_email_outbox q SET state='processing',attempt_count=q.attempt_count+1,updated_at=now() FROM picked p WHERE p.id=q.id RETURNING q.*)
 SELECT c.id,c.budget_id,c.published_version,c.recipient_email,v.snapshot||jsonb_build_object('email_options',c.email_options),c.attempt_count FROM claimed c JOIN public.budget_versions v ON v.budget_id=c.budget_id AND v.version=c.published_version AND v.snapshot->>'snapshot_kind'='sent_quote';
END $$;
REVOKE ALL ON FUNCTION public.tercis_claim_quote_email_jobs(integer) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.tercis_claim_quote_email_jobs(integer) TO service_role;
NOTIFY pgrst,'reload schema';
