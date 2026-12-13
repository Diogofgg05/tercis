BEGIN;

-- Customer intent is separate from internal quotations and financial records.
CREATE TABLE public.panel_visual_requests(
 id uuid PRIMARY KEY,organization_id uuid NOT NULL REFERENCES public.organizations(id),company_id uuid NOT NULL REFERENCES public.companies(id),owner_id uuid NOT NULL REFERENCES public.profiles(id),name text NOT NULL CHECK(length(btrim(name)) BETWEEN 1 AND 120),
 state text NOT NULL DEFAULT 'draft' CHECK(state IN ('draft','demo','submitted','review','proposal','visual_approved','technical_validated')),
 request_document jsonb NOT NULL,original_document jsonb,proposal_document jsonb,published_proposal jsonb,version integer NOT NULL DEFAULT 1 CHECK(version>0),
 budget_id uuid REFERENCES public.budgets(id),panel_id uuid,technical_note text,validated_by uuid REFERENCES public.profiles(id),validated_at timestamptz,
 created_at timestamptz NOT NULL DEFAULT now(),updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX panel_visual_requests_company ON public.panel_visual_requests(organization_id,created_at DESC,id DESC);
CREATE INDEX panel_visual_requests_owner ON public.panel_visual_requests(owner_id,created_at DESC,id DESC);
CREATE TABLE public.panel_visual_revisions(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),request_id uuid NOT NULL REFERENCES public.panel_visual_requests(id),revision integer NOT NULL,kind text NOT NULL CHECK(kind IN ('request','proposal','visual_approval','technical_record')),
 document jsonb NOT NULL,actor_id uuid NOT NULL REFERENCES public.profiles(id),note text NOT NULL DEFAULT '',created_at timestamptz NOT NULL DEFAULT now(),UNIQUE(request_id,revision)
);
CREATE TABLE public.panel_visual_assets(
 id uuid PRIMARY KEY,organization_id uuid NOT NULL REFERENCES public.organizations(id),created_by uuid NOT NULL REFERENCES public.profiles(id),request_id uuid REFERENCES public.panel_visual_requests(id),budget_id uuid REFERENCES public.budgets(id),panel_id uuid,
 kind text NOT NULL CHECK(kind IN ('photo','logo','cad','capture')),name text NOT NULL CHECK(length(name) BETWEEN 1 AND 180),mime text NOT NULL,size_bytes integer NOT NULL CHECK(size_bytes BETWEEN 1 AND 20971520),
 source text NOT NULL DEFAULT '',license text NOT NULL DEFAULT '',license_confirmed boolean NOT NULL DEFAULT false,ready boolean NOT NULL DEFAULT false,created_at timestamptz NOT NULL DEFAULT now(),
 CHECK((request_id IS NOT NULL)::integer+(budget_id IS NOT NULL)::integer=1)
);
CREATE TABLE public.panel_visual_comments(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),organization_id uuid NOT NULL REFERENCES public.organizations(id),request_id uuid REFERENCES public.panel_visual_requests(id),budget_id uuid REFERENCES public.budgets(id),panel_id uuid,
 parent_id uuid REFERENCES public.panel_visual_comments(id),entity_id uuid,surface text NOT NULL CHECK(surface IN ('plate','door')),x numeric NOT NULL CHECK(x BETWEEN 0 AND 1000000),y numeric NOT NULL CHECK(y BETWEEN 0 AND 1000000),
 body text NOT NULL CHECK(length(btrim(body)) BETWEEN 1 AND 4000),visibility text NOT NULL CHECK(visibility IN ('shared','internal')),author_id uuid NOT NULL REFERENCES public.profiles(id),resolved boolean NOT NULL DEFAULT false,resolved_by uuid REFERENCES public.profiles(id),created_at timestamptz NOT NULL DEFAULT now(),
 CHECK((request_id IS NOT NULL)::integer+(budget_id IS NOT NULL)::integer=1)
);
CREATE INDEX panel_visual_comments_scope ON public.panel_visual_comments(request_id,budget_id,panel_id,created_at,id);
CREATE TABLE public.panel_visual_events(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),request_id uuid NOT NULL REFERENCES public.panel_visual_requests(id),actor_id uuid NOT NULL REFERENCES public.profiles(id),audience text NOT NULL CHECK(audience IN ('owner','company')),title text NOT NULL,read_by uuid[] NOT NULL DEFAULT '{}',created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.panel_visual_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.panel_visual_revisions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.panel_visual_assets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.panel_visual_comments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.panel_visual_events ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.panel_visual_requests,public.panel_visual_revisions,public.panel_visual_assets,public.panel_visual_comments,public.panel_visual_events FROM PUBLIC,anon,authenticated;

CREATE FUNCTION public.tercis_visual_scope(p_request uuid,p_budget uuid DEFAULT NULL) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT EXISTS(SELECT 1 FROM public.profiles p WHERE p.id=(SELECT auth.uid()) AND p.active AND p.organization_id=public.tercis_current_organization_id() AND (
  p_request IS NOT NULL AND p_budget IS NULL AND EXISTS(SELECT 1 FROM public.panel_visual_requests r WHERE r.id=p_request AND r.organization_id=p.organization_id AND (
   r.owner_id=p.id AND (public.tercis_is_internal_staff() AND public.tercis_verified_aal2() OR NOT public.tercis_is_internal_staff() AND r.company_id=p.company_id) OR public.tercis_is_internal_staff() AND public.tercis_verified_aal2() AND r.state NOT IN ('draft','demo')))
  OR p_request IS NULL AND p_budget IS NOT NULL AND public.tercis_is_internal_staff() AND public.tercis_verified_aal2() AND EXISTS(SELECT 1 FROM public.budgets b WHERE b.id=p_budget AND b.organization_id=p.organization_id AND (public.tercis_is_org_admin() OR b.assigned_to=p.id OR b.created_by=p.id))
 ));
$$;
REVOKE ALL ON FUNCTION public.tercis_visual_scope(uuid,uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.tercis_visual_scope(uuid,uuid) TO authenticated;
CREATE POLICY visual_requests_staff_read ON public.panel_visual_requests FOR SELECT TO authenticated USING(public.tercis_is_internal_staff() AND public.tercis_verified_aal2() AND public.tercis_visual_scope(id,NULL));
-- No direct customer SELECT: unpublished company drafts must never leak as columns.
CREATE FUNCTION public.tercis_visual_asset_scope(p_id uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT EXISTS(SELECT 1 FROM public.panel_visual_assets a WHERE a.id=p_id AND a.organization_id=public.tercis_current_organization_id() AND public.tercis_visual_scope(a.request_id,a.budget_id) AND (
 public.tercis_is_internal_staff() OR a.created_by=auth.uid() OR EXISTS(SELECT 1 FROM public.panel_visual_requests r WHERE r.id=a.request_id AND r.owner_id=auth.uid() AND (
 r.original_document#>>'{cabinet,logoAssetId}'=a.id::text OR r.published_proposal#>>'{cabinet,logoAssetId}'=a.id::text OR coalesce(r.original_document,'{}') @> jsonb_build_object('brief',jsonb_build_object('referenceAssets',jsonb_build_array(a.id::text))) OR coalesce(r.published_proposal,'{}') @> jsonb_build_object('brief',jsonb_build_object('referenceAssets',jsonb_build_array(a.id::text))) OR
 EXISTS(SELECT 1 FROM jsonb_array_elements(coalesce(r.original_document->'entities','[]')||coalesce(r.published_proposal->'entities','[]')) e WHERE e->>'assetId'=a.id::text)
 ))));
$$;
REVOKE ALL ON FUNCTION public.tercis_visual_asset_scope(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.tercis_visual_asset_scope(uuid) TO authenticated;
CREATE POLICY visual_assets_read ON public.panel_visual_assets FOR SELECT TO authenticated USING(public.tercis_visual_asset_scope(id));
CREATE POLICY visual_comments_read ON public.panel_visual_comments FOR SELECT TO authenticated USING(organization_id=public.tercis_current_organization_id() AND public.tercis_visual_scope(request_id,budget_id) AND (visibility='shared' OR public.tercis_is_internal_staff()));
GRANT SELECT ON public.panel_visual_assets,public.panel_visual_comments TO authenticated;

CREATE FUNCTION public.tercis_assert_visual_document(a jsonb,p_budget uuid DEFAULT NULL,p_specific boolean DEFAULT false) RETURNS void LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE c jsonb;e jsonb;b jsonb;r jsonb;identity jsonb;parent jsonb;k text;ids text[]='{}';refs text[]='{}';
BEGIN
 IF a IS NULL OR jsonb_typeof(a)<>'object' OR a->'schema' IS DISTINCT FROM '1'::jsonb OR (a-ARRAY['schema','cabinet','entities','brief'])<>'{}'::jsonb OR octet_length(a::text)>8388608 THEN RAISE EXCEPTION 'Invalid visual document' USING ERRCODE='22023';END IF;
 c:=a->'cabinet';IF jsonb_typeof(c) IS DISTINCT FROM 'object' OR NOT c?&ARRAY['width','height','depth','doors','hinge','material','color','plate'] OR (c-ARRAY['width','height','depth','doors','hinge','material','color','plate','installation','plinth','cablePlates','ventilation','liftingEyes','logoAssetId'])<>'{}'::jsonb THEN RAISE EXCEPTION 'Invalid visual cabinet' USING ERRCODE='22023';END IF;
 FOREACH k IN ARRAY ARRAY['width','height','depth'] LOOP IF jsonb_typeof(c->k) IS DISTINCT FROM 'number' OR (c->>k)::numeric NOT BETWEEN 50 AND 10000 THEN RAISE EXCEPTION 'Invalid visual cabinet dimensions' USING ERRCODE='22023';END IF;END LOOP;
 IF coalesce(c->>'doors','') NOT IN ('single','double') OR coalesce(c->>'hinge','') NOT IN ('left','right') OR coalesce(c->>'material','') NOT IN ('steel','stainless') OR jsonb_typeof(c->'plate') IS DISTINCT FROM 'boolean' OR jsonb_typeof(c->'color') IS DISTINCT FROM 'string' OR (c->>'color')!~'^#[a-fA-F0-9]{6}$' THEN RAISE EXCEPTION 'Invalid visual cabinet finish' USING ERRCODE='22023';END IF;
 FOREACH k IN ARRAY ARRAY['plinth','liftingEyes'] LOOP IF c?k AND jsonb_typeof(c->k) IS DISTINCT FROM 'boolean' THEN RAISE EXCEPTION 'Invalid cabinet option' USING ERRCODE='22023';END IF;END LOOP;
 IF c?'installation' AND coalesce(c->>'installation','') NOT IN ('wall','floor') OR c?'cablePlates' AND coalesce(c->>'cablePlates','') NOT IN ('none','top','bottom','both') OR c?'ventilation' AND coalesce(c->>'ventilation','') NOT IN ('none','left','right','both') THEN RAISE EXCEPTION 'Invalid cabinet option' USING ERRCODE='22023';END IF;
 IF c?'logoAssetId' AND (jsonb_typeof(c->'logoAssetId') IS DISTINCT FROM 'string' OR NOT EXISTS(SELECT 1 FROM public.panel_visual_assets v WHERE v.id::text=c->>'logoAssetId' AND v.ready AND v.kind='logo' AND public.tercis_visual_asset_scope(v.id))) THEN RAISE EXCEPTION 'Invalid private cabinet identity' USING ERRCODE='22023';END IF;
 IF a?'brief' THEN
  b:=a->'brief';IF jsonb_typeof(b) IS DISTINCT FROM 'object' OR NOT b?&ARRAY['dimensions','installation','supply','manufacturer','motors','expansion','notes','requirements','referenceAssets'] OR (b-ARRAY['dimensions','installation','supply','manufacturer','motors','expansion','notes','requirements','referenceAssets'])<>'{}'::jsonb OR coalesce(b->>'dimensions','') NOT IN ('company','approximate','exact') THEN RAISE EXCEPTION 'Invalid visual brief' USING ERRCODE='22023';END IF;
  FOREACH k IN ARRAY ARRAY['installation','supply','manufacturer','notes'] LOOP IF jsonb_typeof(b->k) IS DISTINCT FROM 'string' OR length(b->>k)>(CASE WHEN k='notes' THEN 8000 ELSE 160 END) THEN RAISE EXCEPTION 'Invalid visual brief text' USING ERRCODE='22023';END IF;END LOOP;
  IF jsonb_typeof(b->'motors') IS DISTINCT FROM 'number' OR (b->>'motors')::numeric NOT BETWEEN 0 AND 1000 OR trunc((b->>'motors')::numeric)<>(b->>'motors')::numeric OR jsonb_typeof(b->'expansion') IS DISTINCT FROM 'number' OR (b->>'expansion')::numeric NOT BETWEEN 0 AND 100 OR jsonb_typeof(b->'requirements') IS DISTINCT FROM 'array' OR jsonb_array_length(b->'requirements')>100 OR jsonb_typeof(b->'referenceAssets') IS DISTINCT FROM 'array' OR jsonb_array_length(b->'referenceAssets')>20 THEN RAISE EXCEPTION 'Invalid visual brief requirements' USING ERRCODE='22023';END IF;
  FOR r IN SELECT value FROM jsonb_array_elements(b->'requirements') LOOP IF jsonb_typeof(r) IS DISTINCT FROM 'object' OR (r-ARRAY['id','text','mandatory'])<>'{}'::jsonb OR jsonb_typeof(r->'id') IS DISTINCT FROM 'string' OR (r->>'id')!~*'^[a-f0-9]{8}-([a-f0-9]{4}-){3}[a-f0-9]{12}$' OR r->>'id'=ANY(refs) OR jsonb_typeof(r->'text') IS DISTINCT FROM 'string' OR length(btrim(r->>'text')) NOT BETWEEN 1 AND 1000 OR jsonb_typeof(r->'mandatory') IS DISTINCT FROM 'boolean' THEN RAISE EXCEPTION 'Invalid visual requirement' USING ERRCODE='22023';END IF;refs:=array_append(refs,r->>'id');END LOOP;
  FOR r IN SELECT value FROM jsonb_array_elements(b->'referenceAssets') LOOP IF jsonb_typeof(r) IS DISTINCT FROM 'string' OR (r#>>'{}')!~*'^[a-f0-9]{8}-([a-f0-9]{4}-){3}[a-f0-9]{12}$' OR NOT EXISTS(SELECT 1 FROM public.panel_visual_assets v WHERE v.id::text=r#>>'{}' AND v.ready AND v.kind IN ('photo','logo') AND v.organization_id=public.tercis_current_organization_id() AND public.tercis_visual_asset_scope(v.id)) THEN RAISE EXCEPTION 'Invalid private visual reference' USING ERRCODE='22023';END IF;END LOOP;
 END IF;
 IF jsonb_typeof(a->'entities') IS DISTINCT FROM 'array' OR jsonb_array_length(a->'entities')>5000 THEN RAISE EXCEPTION 'Invalid visual instances' USING ERRCODE='22023';END IF;
 FOR e IN SELECT value FROM jsonb_array_elements(a->'entities') LOOP
  IF jsonb_typeof(e) IS DISTINCT FROM 'object' OR (e-ARRAY['id','kind','label','surface','x','y','width','height','depth','rotation','locked','illustrative','railId','lineId','profile','cover','fidelity','identity','assetId','screen'])<>'{}'::jsonb OR jsonb_typeof(e->'id') IS DISTINCT FROM 'string' OR (e->>'id')!~*'^[a-f0-9]{8}-([a-f0-9]{4}-){3}[a-f0-9]{12}$' OR e->>'id'=ANY(ids) OR coalesce(e->>'kind','') NOT IN ('rail','duct','breaker','motor_breaker','contactor','relay','safety_relay','terminal','power_supply','plc','vfd','hmi','button','fan','other','fuse','fuse_holder','transformer','isolator','busbar','network_switch','soft_starter','timer','communication','io_module','emergency','selector','pilot_light','siren','socket','cable_gland','filter','heater','thermostat') OR jsonb_typeof(e->'label') IS DISTINCT FROM 'string' OR length(btrim(e->>'label')) NOT BETWEEN 1 AND 120 OR coalesce(e->>'surface','') NOT IN ('plate','door') OR jsonb_typeof(e->'rotation') IS DISTINCT FROM 'number' OR (e->>'rotation')::numeric NOT IN (0,90) OR jsonb_typeof(e->'locked') IS DISTINCT FROM 'boolean' OR jsonb_typeof(e->'illustrative') IS DISTINCT FROM 'boolean' THEN RAISE EXCEPTION 'Invalid visual instance' USING ERRCODE='22023';END IF;
  FOREACH k IN ARRAY ARRAY['x','y','width','height','depth'] LOOP IF jsonb_typeof(e->k) IS DISTINCT FROM 'number' OR (e->>k)::numeric<(CASE WHEN k IN ('x','y') THEN 0 ELSE .1 END) OR (e->>k)::numeric>(CASE WHEN k IN ('x','y') THEN 1000000 ELSE 10000 END) THEN RAISE EXCEPTION 'Invalid visual geometry' USING ERRCODE='22023';END IF;END LOOP;
  IF e?'cover' AND jsonb_typeof(e->'cover') IS DISTINCT FROM 'boolean' OR e?'profile' AND coalesce(e->>'profile','') NOT IN ('TS35x7.5','TS35x15') OR e?'screen' AND coalesce(e->>'screen','') NOT IN ('machine','motors','temperature','alarms','production','indicators','process','off') OR e?'fidelity' AND (jsonb_typeof(e->'fidelity') IS DISTINCT FROM 'number' OR (e->>'fidelity')::numeric NOT IN (1,2,3,4)) THEN RAISE EXCEPTION 'Invalid visual representation' USING ERRCODE='22023';END IF;
  IF e?'lineId' AND (p_budget IS NULL OR jsonb_typeof(e->'lineId') IS DISTINCT FROM 'string' OR NOT EXISTS(SELECT 1 FROM public.budget_items i WHERE i.id::text=e->>'lineId' AND i.budget_id=p_budget)) THEN RAISE EXCEPTION 'Invalid visual commercial association' USING ERRCODE='22023';END IF;
  IF e?'identity' THEN identity:=e->'identity';IF jsonb_typeof(identity) IS DISTINCT FROM 'object' OR NOT identity?&ARRAY['manufacturer','reference','source','license','verified'] OR (identity-ARRAY['manufacturer','reference','source','license','verified'])<>'{}'::jsonb OR jsonb_typeof(identity->'verified') IS DISTINCT FROM 'boolean' THEN RAISE EXCEPTION 'Invalid model identity' USING ERRCODE='22023';END IF;FOREACH k IN ARRAY ARRAY['manufacturer','reference','source','license'] LOOP IF jsonb_typeof(identity->k) IS DISTINCT FROM 'string' OR length(btrim(identity->>k)) NOT BETWEEN 1 AND (CASE WHEN k='source' THEN 1000 ELSE 240 END) THEN RAISE EXCEPTION 'Invalid model source' USING ERRCODE='22023';END IF;END LOOP;IF identity->>'source'!~'^https://' THEN RAISE EXCEPTION 'Model source must be HTTPS' USING ERRCODE='22023';END IF;END IF;
  IF e?'assetId' AND (jsonb_typeof(e->'assetId') IS DISTINCT FROM 'string' OR NOT EXISTS(SELECT 1 FROM public.panel_visual_assets v WHERE v.id::text=e->>'assetId' AND v.kind='cad' AND v.ready AND v.license_confirmed AND v.organization_id=public.tercis_current_organization_id() AND public.tercis_visual_asset_scope(v.id))) THEN RAISE EXCEPTION 'Invalid private CAD model' USING ERRCODE='22023';END IF;
  IF coalesce((e->>'fidelity')::numeric,2)>2 AND (NOT p_specific OR NOT e?'assetId' OR NOT e?'identity' OR e#>'{identity,verified}' IS DISTINCT FROM 'true'::jsonb) THEN RAISE EXCEPTION 'Specific models require verified company evidence' USING ERRCODE='22023';END IF;
  ids:=array_append(ids,e->>'id');
 END LOOP;
 FOR e IN SELECT value FROM jsonb_array_elements(a->'entities') WHERE value?'railId' LOOP SELECT value INTO parent FROM jsonb_array_elements(a->'entities') WHERE value->>'id'=e->>'railId';IF parent IS NULL OR parent->>'kind'<>'rail' OR parent->>'surface'<>e->>'surface' OR e->>'kind' NOT IN ('breaker','motor_breaker','contactor','relay','safety_relay','terminal','power_supply','plc','fuse_holder','isolator','timer','communication','io_module','network_switch','thermostat','heater','socket') THEN RAISE EXCEPTION 'Invalid visual DIN association' USING ERRCODE='22023';END IF;END LOOP;
END $$;
REVOKE ALL ON FUNCTION public.tercis_assert_visual_document(jsonb,uuid,boolean) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.tercis_assert_visual_document(jsonb,uuid,boolean) TO authenticated;

CREATE OR REPLACE FUNCTION public.tercis_validate_cad_assembly() RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE b public.budgets;s jsonb;e jsonb;pid text;k text;gids text[];
BEGIN
 SELECT * INTO b FROM public.budgets WHERE id=NEW.budget_id;
 IF b.id IS NULL OR NOT public.tercis_studio_assurance() OR b.organization_id IS DISTINCT FROM public.tercis_current_organization_id() THEN RAISE EXCEPTION 'CAD configuration denied' USING ERRCODE='42501';END IF;
 FOR pid,s IN SELECT * FROM jsonb_each(NEW.data->'panel_specs') LOOP
  IF NOT s?'assembly' THEN CONTINUE;END IF;PERFORM public.tercis_assert_visual_document(s->'assembly',b.id,true);
  FOREACH k IN ARRAY ARRAY['width','height','depth'] LOOP IF s?k AND (s->>k)::numeric IS DISTINCT FROM (s#>>ARRAY['assembly','cabinet',k])::numeric THEN RAISE EXCEPTION 'CAD and panel dimensions disagree' USING ERRCODE='22023';END IF;END LOOP;
  SELECT coalesce(array_agg(DISTINCT value),'{}') INTO gids FROM (SELECT s->>'group_id' AS value WHERE s?'group_id' UNION ALL SELECT value FROM jsonb_array_elements_text(coalesce(s->'group_ids','[]'))) g;
  FOR e IN SELECT value FROM jsonb_array_elements(s#>'{assembly,entities}') WHERE value?'lineId' LOOP IF NOT coalesce(NEW.data->'assignments'->>(e->>'lineId')=ANY(gids),false) THEN RAISE EXCEPTION 'CAD line is outside the panel groups' USING ERRCODE='22023';END IF;END LOOP;
 END LOOP;RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.tercis_validate_cad_assembly() FROM PUBLIC,anon,authenticated;

CREATE FUNCTION public.tercis_visual_request(p_id uuid) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE r public.panel_visual_requests;staff boolean=public.tercis_is_internal_staff();result jsonb;
BEGIN
 IF NOT public.tercis_visual_scope(p_id,NULL) THEN RAISE EXCEPTION 'Visual request access denied' USING ERRCODE='42501';END IF;SELECT * INTO r FROM public.panel_visual_requests WHERE id=p_id;
 result:=jsonb_build_object('id',r.id,'organization_id',r.organization_id,'company_id',r.company_id,'owner_id',r.owner_id,'name',r.name,'state',r.state,'version',r.version,'budget_id',r.budget_id,'panel_id',r.panel_id,'created_at',r.created_at,'updated_at',r.updated_at,'document',CASE WHEN staff THEN coalesce(r.proposal_document,r.request_document) WHEN r.state IN ('draft','demo') THEN r.request_document ELSE coalesce(r.published_proposal,r.original_document,r.request_document) END,'original',r.original_document,'published',r.published_proposal,'technical_note',CASE WHEN r.state='technical_validated' THEN r.technical_note END,'validated_by',r.validated_by,'validated_at',r.validated_at,'owner_name',(SELECT full_name FROM public.profiles WHERE id=r.owner_id));
 RETURN result;
END $$;
CREATE FUNCTION public.tercis_visual_requests(p_before timestamptz DEFAULT NULL,p_before_id uuid DEFAULT NULL,p_limit integer DEFAULT 40) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE result jsonb;more boolean;
BEGIN
 IF auth.uid() IS NULL OR public.tercis_current_organization_id() IS NULL OR p_limit NOT BETWEEN 1 AND 100 OR (p_before IS NULL)<>(p_before_id IS NULL) THEN RAISE EXCEPTION 'Invalid visual request list' USING ERRCODE='22023';END IF;
 WITH scoped AS(SELECT r.* FROM public.panel_visual_requests r WHERE public.tercis_visual_scope(r.id,NULL) AND (p_before IS NULL OR (r.created_at,r.id)<(p_before,p_before_id)) ORDER BY r.created_at DESC,r.id DESC LIMIT p_limit+1),page AS(SELECT * FROM scoped ORDER BY created_at DESC,id DESC LIMIT p_limit)
 SELECT coalesce((SELECT jsonb_agg(jsonb_build_object('id',p.id,'company_id',p.company_id,'owner_id',p.owner_id,'name',p.name,'state',p.state,'version',p.version,'created_at',p.created_at,'updated_at',p.updated_at,'budget_id',p.budget_id,'has_proposal',p.published_proposal IS NOT NULL) ORDER BY p.created_at DESC,p.id DESC) FROM page p),'[]'),(SELECT count(*)>p_limit FROM scoped) INTO result,more;
 RETURN jsonb_build_object('items',result,'has_more',more);
END $$;
CREATE FUNCTION public.tercis_save_visual_request(p_id uuid,p_version integer,p_name text,p_document jsonb,p_action text DEFAULT 'save',p_company_id uuid DEFAULT NULL,p_reason text DEFAULT '') RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE p public.profiles;r public.panel_visual_requests;staff boolean=public.tercis_is_internal_staff();company uuid;revision_no integer;record_doc jsonb;revision_kind text;audience text;event_title text;
BEGIN
 SELECT * INTO p FROM public.profiles WHERE id=(SELECT auth.uid()) AND active;
 IF p.id IS NULL OR p.organization_id IS DISTINCT FROM public.tercis_current_organization_id() OR staff AND NOT public.tercis_verified_aal2() THEN RAISE EXCEPTION 'Visual request write denied' USING ERRCODE='42501';END IF;
 IF p_id IS NULL OR p_version IS NULL OR p_name IS NULL OR p_action IS NULL OR p_reason IS NULL OR p_version<0 OR length(btrim(p_name)) NOT BETWEEN 1 AND 120 OR p_action NOT IN ('save','demo','submit','review','publish','visual_approve','technical_validate') OR length(p_reason)>2400 THEN RAISE EXCEPTION 'Invalid visual request operation' USING ERRCODE='22023';END IF;
 SELECT * INTO r FROM public.panel_visual_requests WHERE id=p_id FOR UPDATE;
 -- Approval consumes the stored published document; customer input cannot change company evidence.
 PERFORM public.tercis_assert_visual_document(CASE WHEN p_action='visual_approve' THEN r.published_proposal ELSE p_document END,NULL,staff OR p_action='visual_approve');
 IF r.id IS NULL THEN
  IF p_version<>0 OR p_action NOT IN ('save','demo','submit') THEN RAISE EXCEPTION 'Visual request does not exist' USING ERRCODE='22023';END IF;company:=CASE WHEN staff THEN p_company_id ELSE p.company_id END;
  IF company IS NULL OR NOT EXISTS(SELECT 1 FROM public.companies c WHERE c.id=company AND c.organization_id=p.organization_id AND c.active AND NOT c.is_example) THEN RAISE EXCEPTION 'A real customer from the current company is required' USING ERRCODE='22023';END IF;
  INSERT INTO public.panel_visual_requests(id,organization_id,company_id,owner_id,name,request_document) VALUES(p_id,p.organization_id,company,p.id,btrim(p_name),p_document) RETURNING * INTO r;
 ELSE
  IF NOT public.tercis_visual_scope(p_id,NULL) THEN RAISE EXCEPTION 'Visual request write denied' USING ERRCODE='42501';END IF;
  IF r.version<>p_version THEN RAISE EXCEPTION 'Visual request changed; reload before saving' USING ERRCODE='40001';END IF;
  IF r.owner_id=p.id AND r.state IN ('draft','demo') AND p_action IN ('save','demo','submit') THEN r.request_document:=p_document;r.name:=btrim(p_name);
  ELSIF staff AND r.state NOT IN ('draft','demo') AND p_action IN ('save','review','publish') THEN r.proposal_document:=p_document;
  ELSIF p_action NOT IN ('visual_approve','technical_validate') THEN RAISE EXCEPTION 'Original customer request is immutable after submission' USING ERRCODE='42501';END IF;
  r.version:=r.version+1;
 END IF;
 CASE p_action
 WHEN 'save' THEN NULL;
 WHEN 'demo' THEN IF r.owner_id<>p.id OR r.state NOT IN ('draft','demo') THEN RAISE EXCEPTION 'Only the owner can edit a concept' USING ERRCODE='42501';END IF;r.state:='demo';
 WHEN 'submit' THEN IF r.owner_id<>p.id OR r.state NOT IN ('draft','demo') THEN RAISE EXCEPTION 'Only the owner can submit a draft' USING ERRCODE='42501';END IF;r.original_document:=r.request_document;r.state:='submitted';record_doc:=r.original_document;revision_kind:='request';audience:='company';event_title:='Novo pedido visual recebido';
 WHEN 'review' THEN IF NOT staff OR r.state IN ('draft','demo') THEN RAISE EXCEPTION 'Company review denied' USING ERRCODE='42501';END IF;r.proposal_document:=coalesce(r.proposal_document,r.original_document);r.state:='review';
 WHEN 'publish' THEN
  IF NOT staff OR r.state IN ('draft','demo') OR r.proposal_document IS NULL THEN RAISE EXCEPTION 'Company proposal publication denied' USING ERRCODE='42501';END IF;
  IF r.published_proposal IS NOT NULL AND length(btrim(p_reason))<3 THEN RAISE EXCEPTION 'Explain the changes in the new proposal revision' USING ERRCODE='22023';END IF;
  r.published_proposal:=r.proposal_document;r.state:='proposal';r.validated_by:=NULL;r.validated_at:=NULL;r.technical_note:=NULL;record_doc:=r.published_proposal;revision_kind:='proposal';audience:='owner';event_title:='Proposta visual disponível';
 WHEN 'visual_approve' THEN IF staff OR r.owner_id<>p.id OR r.state<>'proposal' OR r.published_proposal IS NULL THEN RAISE EXCEPTION 'Visual approval denied' USING ERRCODE='42501';END IF;r.state:='visual_approved';record_doc:=r.published_proposal;revision_kind:='visual_approval';audience:='company';event_title:='Configuração aprovada visualmente pelo cliente';
 WHEN 'technical_validate' THEN IF NOT staff OR NOT public.tercis_is_org_admin() OR r.state<>'visual_approved' OR r.proposal_document IS DISTINCT FROM r.published_proposal OR length(btrim(p_reason))<10 THEN RAISE EXCEPTION 'Technical record requires an authorized company reviewer and a written record' USING ERRCODE='42501';END IF;r.state:='technical_validated';r.validated_by:=p.id;r.validated_at:=now();r.technical_note:=p_reason;record_doc:=r.published_proposal;revision_kind:='technical_record';audience:='owner';event_title:='A empresa registou a validação técnica';
 END CASE;
 UPDATE public.panel_visual_requests SET name=r.name,request_document=r.request_document,original_document=r.original_document,proposal_document=r.proposal_document,published_proposal=r.published_proposal,state=r.state,version=r.version,validated_by=r.validated_by,validated_at=r.validated_at,technical_note=r.technical_note,updated_at=now() WHERE id=p_id;
 IF record_doc IS NOT NULL THEN SELECT coalesce(max(revision),0)+1 INTO revision_no FROM public.panel_visual_revisions WHERE request_id=p_id;INSERT INTO public.panel_visual_revisions(request_id,revision,kind,document,actor_id,note) VALUES(p_id,revision_no,revision_kind,record_doc,p.id,p_reason);END IF;
 IF audience IS NOT NULL THEN INSERT INTO public.panel_visual_events(request_id,actor_id,audience,title) VALUES(p_id,p.id,audience,event_title);END IF;
 RETURN public.tercis_visual_request(p_id);
END $$;
CREATE FUNCTION public.tercis_visual_revisions(p_id uuid) RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT CASE WHEN public.tercis_visual_scope(p_id,NULL) THEN coalesce((SELECT jsonb_agg(jsonb_build_object('id',v.id,'revision',v.revision,'kind',v.kind,'document',v.document,'actor_name',p.full_name,'note',v.note,'created_at',v.created_at) ORDER BY v.revision DESC) FROM public.panel_visual_revisions v JOIN public.profiles p ON p.id=v.actor_id WHERE v.request_id=p_id),'[]') ELSE NULL END;
$$;

CREATE FUNCTION public.tercis_visual_comments(p_request uuid DEFAULT NULL,p_budget uuid DEFAULT NULL,p_panel uuid DEFAULT NULL) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF NOT public.tercis_visual_scope(p_request,p_budget) THEN RAISE EXCEPTION 'Visual comments denied' USING ERRCODE='42501';END IF;
 RETURN coalesce((SELECT jsonb_agg(jsonb_build_object('id',c.id,'parent_id',c.parent_id,'entity_id',c.entity_id,'surface',c.surface,'x',c.x,'y',c.y,'body',c.body,'author_id',c.author_id,'author_name',p.full_name,'visibility',c.visibility,'resolved',c.resolved,'resolved_by',c.resolved_by,'created_at',c.created_at) ORDER BY c.created_at,c.id) FROM public.panel_visual_comments c JOIN public.profiles p ON p.id=c.author_id WHERE c.request_id IS NOT DISTINCT FROM p_request AND c.budget_id IS NOT DISTINCT FROM p_budget AND c.panel_id IS NOT DISTINCT FROM p_panel AND (c.visibility='shared' OR public.tercis_is_internal_staff())),'[]');
END $$;
CREATE FUNCTION public.tercis_add_visual_comment(p_request uuid,p_budget uuid,p_panel uuid,p_entity uuid,p_surface text,p_x numeric,p_y numeric,p_body text,p_parent uuid DEFAULT NULL,p_internal boolean DEFAULT false) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE p public.profiles;parent public.panel_visual_comments;document jsonb;comment_id uuid;
BEGIN
 SELECT * INTO p FROM public.profiles WHERE id=(SELECT auth.uid()) AND active;
 IF NOT public.tercis_visual_scope(p_request,p_budget) OR public.tercis_is_internal_staff() AND NOT public.tercis_verified_aal2() OR p_internal AND NOT public.tercis_is_internal_staff() THEN RAISE EXCEPTION 'Visual comment write denied' USING ERRCODE='42501';END IF;
 IF p_surface NOT IN ('plate','door') OR p_x NOT BETWEEN 0 AND 1000000 OR p_y NOT BETWEEN 0 AND 1000000 OR length(btrim(p_body)) NOT BETWEEN 1 AND 4000 OR p_x IS NULL OR p_y IS NULL OR p_surface IS NULL OR p_body IS NULL THEN RAISE EXCEPTION 'Invalid visual comment' USING ERRCODE='22023';END IF;
 IF p_request IS NOT NULL THEN SELECT coalesce(CASE WHEN public.tercis_is_internal_staff() THEN proposal_document ELSE published_proposal END,original_document,request_document) INTO document FROM public.panel_visual_requests WHERE id=p_request;ELSE SELECT data#>ARRAY['panel_specs',p_panel::text,'assembly'] INTO document FROM public.quote_studio_documents WHERE budget_id=p_budget;END IF;
 IF p_parent IS NULL AND (document IS NULL OR p_entity IS NOT NULL AND NOT EXISTS(SELECT 1 FROM jsonb_array_elements(document->'entities') e WHERE e->>'id'=p_entity::text) OR p_x>(document#>>'{cabinet,width}')::numeric OR p_y>(document#>>'{cabinet,height}')::numeric) THEN RAISE EXCEPTION 'Comment anchor is outside the visual document' USING ERRCODE='22023';END IF;
 IF p_parent IS NOT NULL THEN SELECT * INTO parent FROM public.panel_visual_comments WHERE panel_visual_comments.id=p_parent;IF parent.id IS NULL OR parent.request_id IS DISTINCT FROM p_request OR parent.budget_id IS DISTINCT FROM p_budget OR parent.panel_id IS DISTINCT FROM p_panel OR parent.parent_id IS NOT NULL OR parent.visibility='internal' AND NOT public.tercis_is_internal_staff() THEN RAISE EXCEPTION 'Invalid visual comment thread' USING ERRCODE='22023';END IF;p_internal:=parent.visibility='internal';p_entity:=parent.entity_id;p_surface:=parent.surface;p_x:=parent.x;p_y:=parent.y;END IF;
 IF (SELECT count(*) FROM public.panel_visual_comments c WHERE c.request_id IS NOT DISTINCT FROM p_request AND c.budget_id IS NOT DISTINCT FROM p_budget AND c.panel_id IS NOT DISTINCT FROM p_panel)>1000 THEN RAISE EXCEPTION 'Visual comment limit exceeded' USING ERRCODE='22023';END IF;
 INSERT INTO public.panel_visual_comments(organization_id,request_id,budget_id,panel_id,parent_id,entity_id,surface,x,y,body,visibility,author_id) VALUES(p.organization_id,p_request,p_budget,p_panel,p_parent,p_entity,p_surface,p_x,p_y,btrim(p_body),CASE WHEN p_internal THEN 'internal' ELSE 'shared' END,p.id) RETURNING panel_visual_comments.id INTO comment_id;
 IF p_request IS NOT NULL AND NOT p_internal THEN INSERT INTO public.panel_visual_events(request_id,actor_id,audience,title) VALUES(p_request,p.id,CASE WHEN public.tercis_is_internal_staff() THEN 'owner' ELSE 'company' END,'Nova anotação no quadro');END IF;
 RETURN jsonb_build_object('id',comment_id,'confirmed',true);
END $$;
CREATE FUNCTION public.tercis_resolve_visual_comment(p_id uuid,p_resolved boolean) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE c public.panel_visual_comments;
BEGIN
 SELECT * INTO c FROM public.panel_visual_comments WHERE id=p_id FOR UPDATE;
 IF c.id IS NULL OR NOT public.tercis_visual_scope(c.request_id,c.budget_id) OR NOT public.tercis_is_internal_staff() OR NOT public.tercis_verified_aal2() OR p_resolved IS NULL THEN RAISE EXCEPTION 'Visual resolution denied' USING ERRCODE='42501';END IF;
 UPDATE public.panel_visual_comments SET resolved=p_resolved,resolved_by=auth.uid() WHERE id=p_id;RETURN jsonb_build_object('id',p_id,'resolved',p_resolved,'confirmed',true);
END $$;

CREATE FUNCTION public.tercis_visual_notification_feed() RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 WITH events AS(SELECT e.* FROM public.panel_visual_events e WHERE public.tercis_visual_scope(e.request_id,NULL) AND e.actor_id<>(SELECT auth.uid()) AND NOT (SELECT auth.uid())=ANY(e.read_by) AND (e.audience='company' AND public.tercis_is_internal_staff() OR e.audience='owner' AND EXISTS(SELECT 1 FROM public.panel_visual_requests r WHERE r.id=e.request_id AND r.owner_id=(SELECT auth.uid()))))
 SELECT jsonb_build_object('items',coalesce((SELECT jsonb_agg(jsonb_build_object('id',v.id,'request_id',v.request_id,'title',v.title,'created_at',v.created_at) ORDER BY v.created_at DESC) FROM (SELECT * FROM events ORDER BY created_at DESC LIMIT 10) v),'[]'),'total',(SELECT count(*) FROM events));
$$;
CREATE FUNCTION public.tercis_read_visual_events(p_request uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN IF NOT public.tercis_visual_scope(p_request,NULL) THEN RAISE EXCEPTION 'Visual events denied' USING ERRCODE='42501';END IF;UPDATE public.panel_visual_events SET read_by=array_append(read_by,auth.uid()) WHERE request_id=p_request AND NOT auth.uid()=ANY(read_by) AND (audience='company' AND public.tercis_is_internal_staff() OR audience='owner' AND EXISTS(SELECT 1 FROM public.panel_visual_requests r WHERE r.id=p_request AND r.owner_id=auth.uid()));END $$;

DO $$ DECLARE f record;BEGIN FOR f IN SELECT p.oid::regprocedure AS signature FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND p.proname IN ('tercis_visual_request','tercis_visual_requests','tercis_save_visual_request','tercis_visual_revisions','tercis_visual_comments','tercis_add_visual_comment','tercis_resolve_visual_comment','tercis_visual_notification_feed','tercis_read_visual_events') LOOP EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC,anon',f.signature);EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO authenticated',f.signature);END LOOP;END $$;

INSERT INTO storage.buckets(id,name,public,file_size_limit,allowed_mime_types) VALUES('tercis-visual-private','tercis-visual-private',false,20971520,ARRAY['image/png','image/jpeg','image/webp','application/octet-stream','model/gltf-binary','model/gltf+json','model/stl','model/obj','application/step','model/step','text/plain']);
CREATE POLICY visual_storage_read ON storage.objects FOR SELECT TO authenticated USING(bucket_id='tercis-visual-private' AND EXISTS(SELECT 1 FROM public.panel_visual_assets a WHERE storage.objects.name=a.organization_id::text||'/'||a.id::text AND a.ready AND public.tercis_visual_asset_scope(a.id)));
CREATE POLICY visual_storage_create ON storage.objects FOR INSERT TO authenticated WITH CHECK(bucket_id='tercis-visual-private' AND EXISTS(SELECT 1 FROM public.panel_visual_assets a WHERE storage.objects.name=a.organization_id::text||'/'||a.id::text AND a.created_by=(SELECT auth.uid()) AND NOT a.ready AND a.organization_id=public.tercis_current_organization_id() AND public.tercis_visual_scope(a.request_id,a.budget_id)));
-- No overwrite policy. Asset IDs are immutable and uploads use upsert=false.
CREATE POLICY visual_storage_remove ON storage.objects FOR DELETE TO authenticated USING(bucket_id='tercis-visual-private' AND EXISTS(SELECT 1 FROM public.panel_visual_assets a WHERE storage.objects.name=a.organization_id::text||'/'||a.id::text AND a.created_by=(SELECT auth.uid()) AND NOT a.ready AND a.organization_id=public.tercis_current_organization_id() AND public.tercis_visual_scope(a.request_id,a.budget_id)));
CREATE FUNCTION public.tercis_prepare_visual_asset(p_id uuid,p_request uuid,p_budget uuid,p_panel uuid,p_kind text,p_name text,p_mime text,p_size integer,p_source text DEFAULT '',p_license text DEFAULT '',p_confirmed boolean DEFAULT false) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE p public.profiles;
BEGIN
 SELECT * INTO p FROM public.profiles WHERE id=(SELECT auth.uid()) AND active;
 IF NOT public.tercis_visual_scope(p_request,p_budget) OR public.tercis_is_internal_staff() AND NOT public.tercis_verified_aal2() THEN RAISE EXCEPTION 'Private asset upload denied' USING ERRCODE='42501';END IF;
 IF p_request IS NOT NULL AND NOT public.tercis_is_internal_staff() AND NOT EXISTS(SELECT 1 FROM public.panel_visual_requests r WHERE r.id=p_request AND r.owner_id=p.id AND r.state IN ('draft','demo')) THEN RAISE EXCEPTION 'Original references are locked after submission' USING ERRCODE='42501';END IF;
 IF p_id IS NULL OR p_kind IS NULL OR p_name IS NULL OR p_mime IS NULL OR p_size IS NULL OR p_source IS NULL OR p_license IS NULL OR p_confirmed IS NULL OR p_kind NOT IN ('photo','logo','cad','capture') OR length(p_name) NOT BETWEEN 1 AND 180 OR p_size NOT BETWEEN 1 AND 20971520 OR length(p_source)>1000 OR length(p_license)>240 THEN RAISE EXCEPTION 'Invalid private asset' USING ERRCODE='22023';END IF;
 IF p_kind<>'cad' AND (p_mime NOT IN ('image/png','image/jpeg','image/webp') OR p_size>10485760) OR p_kind='cad' AND (NOT public.tercis_is_internal_staff() OR NOT p_confirmed OR length(btrim(p_license))=0 OR p_source!~'^https://' OR p_mime NOT IN ('application/octet-stream','model/gltf-binary','model/gltf+json','model/stl','model/obj','application/step','model/step','text/plain')) THEN RAISE EXCEPTION 'Asset format or licensing is not authorized' USING ERRCODE='22023';END IF;
 IF p_budget IS NOT NULL AND (p_panel IS NULL OR NOT EXISTS(SELECT 1 FROM public.budgets b,jsonb_array_elements(coalesce(b.panels,'[]')) panel WHERE b.id=p_budget AND panel->>'id'=p_panel::text)) THEN RAISE EXCEPTION 'Private asset panel is not saved' USING ERRCODE='22023';END IF;
 IF (SELECT count(*)>=60 OR coalesce(sum(size_bytes),0)+p_size>209715200 FROM public.panel_visual_assets a WHERE a.request_id IS NOT DISTINCT FROM p_request AND a.budget_id IS NOT DISTINCT FROM p_budget AND a.panel_id IS NOT DISTINCT FROM p_panel) THEN RAISE EXCEPTION 'Private visual asset allowance exceeded' USING ERRCODE='22023';END IF;
 INSERT INTO public.panel_visual_assets(id,organization_id,created_by,request_id,budget_id,panel_id,kind,name,mime,size_bytes,source,license,license_confirmed) VALUES(p_id,p.organization_id,p.id,p_request,p_budget,p_panel,p_kind,p_name,p_mime,p_size,p_source,p_license,p_confirmed);
 RETURN jsonb_build_object('id',p_id,'path',p.organization_id::text||'/'||p_id::text,'confirmed',true);
END $$;
CREATE FUNCTION public.tercis_finish_visual_asset(p_id uuid) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE a public.panel_visual_assets;metadata jsonb;
BEGIN
 SELECT * INTO a FROM public.panel_visual_assets WHERE id=p_id FOR UPDATE;
 IF a.id IS NULL OR a.created_by IS DISTINCT FROM auth.uid() OR NOT public.tercis_visual_scope(a.request_id,a.budget_id) THEN RAISE EXCEPTION 'Private asset finalization denied' USING ERRCODE='42501';END IF;
 SELECT o.metadata INTO metadata FROM storage.objects o WHERE o.bucket_id='tercis-visual-private' AND o.name=a.organization_id::text||'/'||a.id::text;
 IF metadata IS NULL OR coalesce((metadata->>'size')::bigint,-1)<>a.size_bytes OR coalesce(metadata->>'mimetype','')<>a.mime THEN RAISE EXCEPTION 'Storage did not confirm the expected private file' USING ERRCODE='22023';END IF;
 UPDATE public.panel_visual_assets SET ready=true WHERE id=p_id;RETURN jsonb_build_object('id',p_id,'ready',true,'confirmed',true);
END $$;
CREATE FUNCTION public.tercis_visual_asset(p_id uuid) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE a public.panel_visual_assets;
BEGIN SELECT * INTO a FROM public.panel_visual_assets WHERE id=p_id AND ready;IF a.id IS NULL OR NOT public.tercis_visual_asset_scope(a.id) THEN RAISE EXCEPTION 'Private visual asset denied' USING ERRCODE='42501';END IF;RETURN jsonb_build_object('id',a.id,'name',a.name,'kind',a.kind,'mime',a.mime,'size',a.size_bytes,'path',a.organization_id::text||'/'||a.id::text,'source',a.source,'license',a.license,'license_confirmed',a.license_confirmed);END $$;
DO $$ DECLARE f record;BEGIN FOR f IN SELECT p.oid::regprocedure AS signature FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND p.proname IN ('tercis_prepare_visual_asset','tercis_finish_visual_asset','tercis_visual_asset') LOOP EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC,anon',f.signature);EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO authenticated',f.signature);END LOOP;END $$;

DO $$ DECLARE original text;patched text;BEGIN
 original:=pg_get_functiondef('public.tercis_validate_studio()'::regprocedure);patched:=replace(original,'''document_kinds'',''assembly'']','''document_kinds'',''assembly'',''visual_request_id'']');
 IF patched=original THEN RAISE EXCEPTION 'Unexpected studio contract; abort visual-link migration';END IF;EXECUTE patched;
END $$;
CREATE FUNCTION public.tercis_link_visual_quotation() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE b public.budgets;pid text;s jsonb;r public.panel_visual_requests;
BEGIN
 SELECT * INTO b FROM public.budgets WHERE id=NEW.budget_id;
 FOR pid,s IN SELECT * FROM jsonb_each(NEW.data->'panel_specs') LOOP IF NOT s?'visual_request_id' THEN CONTINUE;END IF;
  IF jsonb_typeof(s->'visual_request_id') IS DISTINCT FROM 'string' OR (s->>'visual_request_id')!~*'^[a-f0-9]{8}-([a-f0-9]{4}-){3}[a-f0-9]{12}$' THEN RAISE EXCEPTION 'Invalid visual request link' USING ERRCODE='22023';END IF;
  SELECT * INTO r FROM public.panel_visual_requests WHERE id=(s->>'visual_request_id')::uuid FOR UPDATE;
  IF r.id IS NULL OR r.organization_id IS DISTINCT FROM b.organization_id OR r.company_id IS DISTINCT FROM b.company_id OR r.state IN ('draft','demo') OR r.budget_id IS NOT NULL AND (r.budget_id<>b.id OR r.panel_id IS DISTINCT FROM pid::uuid) OR NOT public.tercis_is_internal_staff() OR NOT public.tercis_verified_aal2() THEN RAISE EXCEPTION 'Visual request link denied' USING ERRCODE='42501';END IF;
  UPDATE public.panel_visual_requests SET budget_id=b.id,panel_id=pid::uuid WHERE id=r.id;
 END LOOP;RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.tercis_link_visual_quotation() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER link_visual_quotation AFTER INSERT OR UPDATE ON public.quote_studio_documents FOR EACH ROW EXECUTE FUNCTION public.tercis_link_visual_quotation();

-- Reusable templates never retain private project media or request ownership links.
CREATE FUNCTION public.tercis_visual_template_spec(s jsonb) RETURNS jsonb LANGUAGE plpgsql IMMUTABLE SET search_path='' AS $$
DECLARE a jsonb;e jsonb;entities jsonb='[]';
BEGIN
 s:=s-'visual_request_id';a:=s->'assembly';IF jsonb_typeof(a)='object' THEN
  FOR e IN SELECT value FROM jsonb_array_elements(coalesce(a->'entities','[]')) LOOP
   IF e?'assetId' THEN e:=e||'{"illustrative":true}'::jsonb;END IF;e:=e-ARRAY['assetId','identity'];IF e?'fidelity' THEN e:=jsonb_set(e,'{fidelity}',to_jsonb(least(2,(e->>'fidelity')::integer)));END IF;entities:=entities||jsonb_build_array(e);
  END LOOP;
  a:=jsonb_set(jsonb_set(a-'brief','{cabinet}',(a->'cabinet')-'logoAssetId'),'{entities}',entities);s:=jsonb_set(s,'{assembly}',a);
 END IF;RETURN s;
END $$;
CREATE FUNCTION public.tercis_sanitize_visual_template() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE specs jsonb='{}';entry record;
BEGIN
 IF TG_TABLE_NAME='quote_panel_templates' THEN NEW.snapshot:=jsonb_set(NEW.snapshot,'{spec}',public.tercis_visual_template_spec(NEW.snapshot->'spec'));
 ELSIF jsonb_typeof(NEW.snapshot#>'{studio,panel_specs}')='object' THEN
  FOR entry IN SELECT * FROM jsonb_each(NEW.snapshot#>'{studio,panel_specs}') LOOP specs:=specs||jsonb_build_object(entry.key,public.tercis_visual_template_spec(entry.value));END LOOP;
  NEW.snapshot:=jsonb_set(NEW.snapshot,'{studio,panel_specs}',specs);
 END IF;RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.tercis_visual_template_spec(jsonb),public.tercis_sanitize_visual_template() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER z_sanitize_visual_template BEFORE INSERT ON public.quote_panel_templates FOR EACH ROW EXECUTE FUNCTION public.tercis_sanitize_visual_template();
CREATE TRIGGER z_sanitize_visual_template BEFORE INSERT ON public.quote_document_templates FOR EACH ROW EXECUTE FUNCTION public.tercis_sanitize_visual_template();

COMMIT;
