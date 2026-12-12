BEGIN;
-- Extend the existing tenant-scoped quotation contract; do not introduce a parallel save path.
DO $$ DECLARE original text;patched text;BEGIN
 original:=pg_get_functiondef('public.tercis_validate_studio()'::regprocedure);
 patched:=replace(original,'''layout'',''document_kinds'']','''layout'',''document_kinds'',''assembly'']');
 IF patched=original THEN RAISE EXCEPTION 'Unexpected studio contract; abort CAD migration';END IF;
 EXECUTE patched;
END $$;

CREATE FUNCTION public.tercis_validate_cad_assembly() RETURNS trigger
LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE b public.budgets;s jsonb;a jsonb;c jsonb;e jsonb;parent jsonb;pid text;k text;ids text[];gids text[];
BEGIN
 SELECT * INTO b FROM public.budgets WHERE id=NEW.budget_id;
 IF b.id IS NULL OR NOT public.tercis_studio_assurance() OR b.organization_id IS DISTINCT FROM public.tercis_current_organization_id() THEN RAISE EXCEPTION 'CAD configuration denied' USING ERRCODE='42501';END IF;
 FOR pid,s IN SELECT * FROM jsonb_each(NEW.data->'panel_specs') LOOP
  IF NOT s?'assembly' THEN CONTINUE;END IF;
  a:=s->'assembly';c:=a->'cabinet';
  IF jsonb_typeof(a) IS DISTINCT FROM 'object' OR a->'schema' IS DISTINCT FROM '1'::jsonb OR (a-ARRAY['schema','cabinet','entities'])<>'{}'::jsonb OR jsonb_typeof(c) IS DISTINCT FROM 'object' OR jsonb_typeof(a->'entities') IS DISTINCT FROM 'array' OR jsonb_array_length(a->'entities')>5000 THEN RAISE EXCEPTION 'Invalid CAD document' USING ERRCODE='22023';END IF;
  IF (c-ARRAY['width','height','depth','doors','hinge','material','color','plate'])<>'{}'::jsonb OR NOT c?&ARRAY['width','height','depth','doors','hinge','material','color','plate'] OR coalesce(c->>'doors','') NOT IN ('single','double') OR coalesce(c->>'hinge','') NOT IN ('left','right') OR coalesce(c->>'material','') NOT IN ('steel','stainless') OR jsonb_typeof(c->'plate') IS DISTINCT FROM 'boolean' OR jsonb_typeof(c->'color') IS DISTINCT FROM 'string' OR (c->>'color')!~'^#[a-fA-F0-9]{6}$' THEN RAISE EXCEPTION 'Invalid CAD cabinet' USING ERRCODE='22023';END IF;
  FOREACH k IN ARRAY ARRAY['width','height','depth'] LOOP
   IF jsonb_typeof(c->k) IS DISTINCT FROM 'number' OR (c->>k)::numeric NOT BETWEEN 50 AND 10000 THEN RAISE EXCEPTION 'Invalid cabinet dimensions' USING ERRCODE='22023';END IF;
   IF s?k AND (s->>k)::numeric IS DISTINCT FROM (c->>k)::numeric THEN RAISE EXCEPTION 'CAD and panel dimensions disagree' USING ERRCODE='22023';END IF;
  END LOOP;
  SELECT coalesce(array_agg(DISTINCT value),'{}') INTO gids FROM (SELECT s->>'group_id' AS value WHERE s?'group_id' UNION ALL SELECT value FROM jsonb_array_elements_text(coalesce(s->'group_ids','[]'))) g;
  ids:='{}';
  FOR e IN SELECT value FROM jsonb_array_elements(a->'entities') LOOP
   IF jsonb_typeof(e) IS DISTINCT FROM 'object' OR (e-ARRAY['id','kind','label','surface','x','y','width','height','depth','rotation','locked','illustrative','railId','lineId','profile','cover'])<>'{}'::jsonb OR jsonb_typeof(e->'id') IS DISTINCT FROM 'string' OR (e->>'id')!~*'^[a-f0-9]{8}-([a-f0-9]{4}-){3}[a-f0-9]{12}$' OR e->>'id'=ANY(ids) OR coalesce(e->>'kind','') NOT IN ('rail','duct','breaker','contactor','relay','safety_relay','terminal','power_supply','plc','vfd','hmi','button','fan','other') OR jsonb_typeof(e->'label') IS DISTINCT FROM 'string' OR length(btrim(e->>'label')) NOT BETWEEN 1 AND 120 OR coalesce(e->>'surface','') NOT IN ('plate','door') OR jsonb_typeof(e->'rotation') IS DISTINCT FROM 'number' OR (e->>'rotation')::numeric NOT IN (0,90) OR jsonb_typeof(e->'locked') IS DISTINCT FROM 'boolean' OR jsonb_typeof(e->'illustrative') IS DISTINCT FROM 'boolean' THEN RAISE EXCEPTION 'Invalid CAD instance' USING ERRCODE='22023';END IF;
   FOREACH k IN ARRAY ARRAY['x','y','width','height','depth'] LOOP
    IF jsonb_typeof(e->k) IS DISTINCT FROM 'number' OR (e->>k)::numeric<(CASE WHEN k IN ('x','y') THEN 0 ELSE .1 END) OR (e->>k)::numeric>(CASE WHEN k IN ('x','y') THEN 1000000 ELSE 10000 END) THEN RAISE EXCEPTION 'Invalid CAD geometry' USING ERRCODE='22023';END IF;
   END LOOP;
   IF e?'cover' AND jsonb_typeof(e->'cover') IS DISTINCT FROM 'boolean' OR e?'profile' AND coalesce(e->>'profile','') NOT IN ('TS35x7.5','TS35x15') THEN RAISE EXCEPTION 'Invalid CAD structure profile' USING ERRCODE='22023';END IF;
   IF e?'lineId' AND (jsonb_typeof(e->'lineId') IS DISTINCT FROM 'string' OR NOT coalesce(NEW.data->'assignments'->>(e->>'lineId')=ANY(gids),false) OR NOT EXISTS(SELECT 1 FROM public.budget_items i WHERE i.id::text=e->>'lineId' AND i.budget_id=b.id)) THEN RAISE EXCEPTION 'CAD instance references a foreign commercial line' USING ERRCODE='22023';END IF;
   ids:=array_append(ids,e->>'id');
  END LOOP;
  FOR e IN SELECT value FROM jsonb_array_elements(a->'entities') WHERE value?'railId' LOOP
   SELECT value INTO parent FROM jsonb_array_elements(a->'entities') WHERE value->>'id'=e->>'railId';
   IF parent IS NULL OR parent->>'kind'<>'rail' OR parent->>'surface'<>e->>'surface' OR e->>'kind' NOT IN ('breaker','contactor','relay','safety_relay','terminal','power_supply','plc') THEN RAISE EXCEPTION 'Invalid CAD rail association' USING ERRCODE='22023';END IF;
  END LOOP;
 END LOOP;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.tercis_validate_cad_assembly() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER validate_cad_assembly BEFORE INSERT OR UPDATE ON public.quote_studio_documents FOR EACH ROW EXECUTE FUNCTION public.tercis_validate_cad_assembly();
COMMIT;
