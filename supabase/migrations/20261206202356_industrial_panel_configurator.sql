BEGIN;
-- Preserve the existing lock, tenant, attachment and item membership validator.
DO $$ DECLARE original text;patched text;BEGIN
 original:=pg_get_functiondef('public.tercis_validate_studio()'::regprocedure);
 patched:=replace(original,'''item_zones'',''attachment_ids'']','''item_zones'',''attachment_ids'',''identification'',''manufacturer'',''characteristics'',''observations'',''state'',''responsible_id'',''dimensions_verified'',''dimensions_source'',''layout'',''document_kinds'']');
 patched:=replace(patched,'(a-ARRAY[''id'',''name''])','(a-ARRAY[''id'',''name'',''kind'',''bounds''])');
 IF patched=original OR position('''document_kinds''' IN patched)=0 OR position('''kind'',''bounds''' IN patched)=0 THEN RAISE EXCEPTION 'Unexpected studio contract; abort panel migration';END IF;
 EXECUTE patched;
END $$;

CREATE FUNCTION public.tercis_valid_panel_rectangle(v jsonb) RETURNS boolean LANGUAGE plpgsql IMMUTABLE SECURITY INVOKER SET search_path='' AS $$
DECLARE k text;n numeric;BEGIN
 IF jsonb_typeof(v) IS DISTINCT FROM 'object' THEN RETURN false;END IF;
 FOREACH k IN ARRAY ARRAY['x','y','width','height'] LOOP
  IF jsonb_typeof(v->k) IS DISTINCT FROM 'number' THEN RETURN false;END IF;
  n:=(v->>k)::numeric;IF n<0 OR n>1000000 OR k IN ('width','height') AND n=0 THEN RETURN false;END IF;
 END LOOP;RETURN true;
END $$;
REVOKE ALL ON FUNCTION public.tercis_valid_panel_rectangle(jsonb) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.tercis_valid_panel_rectangle(jsonb) TO authenticated;

CREATE FUNCTION public.tercis_validate_panel_configurator() RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE team jsonb;b public.budgets;pid text;s jsonb;l jsonb;r jsonb;p jsonb;k text;v jsonb;zone jsonb;ids text[];identities text[]='{}';gids text[];key text;
BEGIN
 SELECT * INTO b FROM public.budgets WHERE id=NEW.budget_id;
 IF b.id IS NULL OR NOT public.tercis_studio_assurance() OR b.organization_id IS DISTINCT FROM public.tercis_current_organization_id() THEN RAISE EXCEPTION 'Panel configuration denied' USING ERRCODE='42501';END IF;
 FOR pid,s IN SELECT * FROM jsonb_each(NEW.data->'panel_specs') LOOP
  FOREACH k IN ARRAY ARRAY['identification','manufacturer','characteristics','observations'] LOOP
   IF s?k AND (jsonb_typeof(s->k) IS DISTINCT FROM 'string' OR length(s->>k)>CASE WHEN k IN ('characteristics','observations') THEN 2000 ELSE 120 END) THEN RAISE EXCEPTION 'Invalid panel operational identity' USING ERRCODE='22023';END IF;
  END LOOP;
  key:=upper(btrim(coalesce(s->>'identification','')));IF key<>'' THEN IF key=ANY(identities) THEN RAISE EXCEPTION 'Panel identification must be unique within the quote' USING ERRCODE='22023';END IF;identities:=array_append(identities,key);END IF;
  IF s?'state' AND (jsonb_typeof(s->'state')<>'string' OR s->>'state' NOT IN ('planning','estimating','review','released','archived')) THEN RAISE EXCEPTION 'Invalid panel state' USING ERRCODE='22023';END IF;
  IF s?'responsible_id' THEN team:=coalesce(team,public.tercis_company_team());END IF;
  IF s?'responsible_id' AND (jsonb_typeof(s->'responsible_id')<>'string' OR NOT EXISTS(SELECT 1 FROM jsonb_array_elements(team) u WHERE u->>'id'=s->>'responsible_id' AND u->'active'='true'::jsonb)) THEN RAISE EXCEPTION 'Panel responsible must be active internal staff in the same organization' USING ERRCODE='42501';END IF;
  IF s?'dimensions_source' AND (jsonb_typeof(s->'dimensions_source')<>'string' OR length(s->>'dimensions_source')>240) OR s?'dimensions_verified' AND jsonb_typeof(s->'dimensions_verified')<>'boolean' THEN RAISE EXCEPTION 'Invalid dimensional source' USING ERRCODE='22023';END IF;
  IF s->'dimensions_verified'='true'::jsonb AND (coalesce((s->>'width')::numeric,0)<=0 OR coalesce((s->>'height')::numeric,0)<=0 OR btrim(coalesce(s->>'dimensions_source',''))='') THEN RAISE EXCEPTION 'Verified dimensions need width, height and a source' USING ERRCODE='22023';END IF;
  FOR zone IN SELECT value FROM jsonb_array_elements(coalesce(s->'zones','[]')) LOOP
   IF zone?'kind' AND (jsonb_typeof(zone->'kind')<>'string' OR zone->>'kind' NOT IN ('supply','protection','control','automation','power','communication','terminals','door','custom')) OR zone?'bounds' AND (NOT public.tercis_valid_panel_rectangle(zone->'bounds') OR ((zone->'bounds')-ARRAY['x','y','width','height'])<>'{}'::jsonb) THEN RAISE EXCEPTION 'Invalid visual zone' USING ERRCODE='22023';END IF;
  END LOOP;
  IF s?'document_kinds' THEN
   IF jsonb_typeof(s->'document_kinds') IS DISTINCT FROM 'object' THEN RAISE EXCEPTION 'Invalid document classification' USING ERRCODE='22023';END IF;
   FOR k,v IN SELECT * FROM jsonb_each(s->'document_kinds') LOOP
    IF NOT coalesce(s->'attachment_ids' ? k,false) OR jsonb_typeof(v)<>'string' OR v#>>'{}' NOT IN ('photo','schematic','technical','bom','drawing','datasheet','test','delivery') THEN RAISE EXCEPTION 'Document classification requires an attached private document' USING ERRCODE='22023';END IF;
   END LOOP;
  END IF;
  IF NOT s?'layout' THEN CONTINUE;END IF;l:=s->'layout';
  IF jsonb_typeof(l) IS DISTINCT FROM 'object' OR l->'schema' IS DISTINCT FROM '1'::jsonb OR (l-ARRAY['schema','plate','structures','placements'])<>'{}'::jsonb OR jsonb_typeof(l->'structures') IS DISTINCT FROM 'array' OR jsonb_array_length(l->'structures')>100 OR jsonb_typeof(l->'placements') IS DISTINCT FROM 'object' OR (SELECT count(*) FROM jsonb_object_keys(l->'placements'))>5000 THEN RAISE EXCEPTION 'Invalid panel layout' USING ERRCODE='22023';END IF;
  IF l?'plate' THEN
   r:=l->'plate';IF NOT public.tercis_valid_panel_rectangle(r) OR (r-ARRAY['x','y','width','height','source','verified'])<>'{}'::jsonb OR r->'verified' IS DISTINCT FROM 'true'::jsonb OR jsonb_typeof(r->'source') IS DISTINCT FROM 'string' OR length(btrim(r->>'source')) NOT BETWEEN 1 AND 240 THEN RAISE EXCEPTION 'Mounting plate needs verified dimensions and source' USING ERRCODE='22023';END IF;
  END IF;
  ids:='{}';FOR r IN SELECT value FROM jsonb_array_elements(l->'structures') LOOP
   IF NOT public.tercis_valid_panel_rectangle(r) OR (r-ARRAY['id','kind','label','x','y','width','height','source','verified'])<>'{}'::jsonb OR jsonb_typeof(r->'id') IS DISTINCT FROM 'string' OR (r->>'id')!~*'^[a-f0-9]{8}-([a-f0-9]{4}-){3}[a-f0-9]{12}$' OR r->>'id'=ANY(ids) OR coalesce(r->>'kind','') NOT IN ('rail','duct') OR jsonb_typeof(r->'label') IS DISTINCT FROM 'string' OR length(btrim(r->>'label')) NOT BETWEEN 1 AND 120 OR r->'verified' IS DISTINCT FROM 'true'::jsonb OR jsonb_typeof(r->'source') IS DISTINCT FROM 'string' OR length(btrim(r->>'source')) NOT BETWEEN 1 AND 240 THEN RAISE EXCEPTION 'Invalid rail or duct' USING ERRCODE='22023';END IF;ids:=array_append(ids,r->>'id');
  END LOOP;
  SELECT coalesce(array_agg(DISTINCT value),'{}') INTO gids FROM (SELECT s->>'group_id' AS value WHERE s?'group_id' UNION ALL SELECT value FROM jsonb_array_elements_text(coalesce(s->'group_ids','[]'))) g;
  FOR k,p IN SELECT * FROM jsonb_each(l->'placements') LOOP
   IF NOT coalesce(NEW.data->'assignments'->>k=ANY(gids),false) OR NOT EXISTS(SELECT 1 FROM public.budget_items i WHERE i.id=k::uuid AND i.budget_id=b.id) OR jsonb_typeof(p) IS DISTINCT FROM 'object' OR (p-ARRAY['x','y','width','height','source','verified'])<>'{}'::jsonb THEN RAISE EXCEPTION 'Visual component must belong to this panel' USING ERRCODE='22023';END IF;
   FOREACH key IN ARRAY ARRAY['x','y'] LOOP IF jsonb_typeof(p->key) IS DISTINCT FROM 'number' OR (p->>key)::numeric<0 OR (p->>key)::numeric>1000000 THEN RAISE EXCEPTION 'Invalid component position' USING ERRCODE='22023';END IF;END LOOP;
   IF p?'width' OR p?'height' OR p->'verified'='true'::jsonb THEN
    IF NOT public.tercis_valid_panel_rectangle(p) OR p->'verified' IS DISTINCT FROM 'true'::jsonb OR jsonb_typeof(p->'source') IS DISTINCT FROM 'string' OR length(btrim(p->>'source')) NOT BETWEEN 1 AND 240 THEN RAISE EXCEPTION 'Component dimensions require verification and source' USING ERRCODE='22023';END IF;
   ELSIF p?'source' OR p?'verified' AND p->'verified'<>'false'::jsonb THEN RAISE EXCEPTION 'Unknown dimensions must remain symbolic' USING ERRCODE='22023';END IF;
  END LOOP;
 END LOOP;RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.tercis_validate_panel_configurator() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER aa_validate_panel_configurator BEFORE INSERT OR UPDATE ON public.quote_studio_documents FOR EACH ROW EXECUTE FUNCTION public.tercis_validate_panel_configurator();

-- Strip private file classifications together with file links in saved models.
DO $$ DECLARE original text;patched text;BEGIN
 original:=pg_get_functiondef('public.tercis_capture_panel_template()'::regprocedure);
 patched:=replace(original,'''{}''::jsonb)-''attachment_ids''','''{}''::jsonb)-ARRAY[''attachment_ids'',''document_kinds'']');
 IF original=patched THEN RAISE EXCEPTION 'Unexpected panel snapshot definition';END IF;EXECUTE patched;
END $$;
NOTIFY pgrst,'reload schema';
COMMIT;
