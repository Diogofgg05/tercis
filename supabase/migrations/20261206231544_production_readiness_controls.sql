BEGIN;
-- Literal exact identification, with a stable cursor and content fingerprint.
-- INVOKER preserves the existing catalog RLS and the internal-role/AAL gate.
CREATE FUNCTION public.tercis_catalog_exact_page(p_identifier text,p_after uuid DEFAULT NULL,p_page_size integer DEFAULT 100)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path='' AS $$
DECLARE result jsonb;cap integer:=greatest(1,least(coalesce(p_page_size,100),100));
BEGIN
 IF NOT public.tercis_can_read_internal_catalog() THEN RAISE EXCEPTION 'Internal catalog access denied' USING ERRCODE='42501';END IF;
 IF p_identifier IS NULL OR length(btrim(p_identifier)) NOT BETWEEN 1 AND 120 THEN RAISE EXCEPTION 'Invalid exact identifier' USING ERRCODE='22023';END IF;
 WITH matched AS MATERIALIZED (
  SELECT i.* FROM public.custom_catalog_items i WHERE i.active IS TRUE
   AND (lower(btrim(i.reference))=lower(btrim(p_identifier)) OR lower(btrim(i.code))=lower(btrim(p_identifier)))
 ), page AS (SELECT * FROM matched WHERE p_after IS NULL OR id>p_after ORDER BY id LIMIT cap),
 stats AS (SELECT count(*) AS total,md5(coalesce(string_agg(to_jsonb(m)::text,',' ORDER BY id),'')) AS snapshot FROM matched m)
 SELECT jsonb_build_object('items',coalesce((SELECT jsonb_agg(to_jsonb(p) ORDER BY id) FROM page p),'[]'::jsonb),
  'total',stats.total,'snapshot',stats.snapshot,'next',CASE WHEN EXISTS(SELECT 1 FROM matched WHERE id>(SELECT id FROM page ORDER BY id DESC LIMIT 1)) THEN (SELECT id::text FROM page ORDER BY id DESC LIMIT 1) ELSE NULL END) INTO result FROM stats;
 RETURN result;
END $$;
REVOKE ALL ON FUNCTION public.tercis_catalog_exact_page(text,uuid,integer) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.tercis_catalog_exact_page(text,uuid,integer) TO authenticated;
CREATE INDEX catalog_exact_reference_idx ON public.custom_catalog_items(organization_id,lower(btrim(reference)),id) WHERE active IS TRUE;
CREATE INDEX catalog_exact_code_idx ON public.custom_catalog_items(organization_id,lower(btrim(code)),id) WHERE active IS TRUE;

-- Add optional private graphic metadata; all prior membership, version, tenant,
-- financial and dimensional checks remain installed and authoritative.
DO $$ DECLARE original text;patched text;BEGIN
 original:=pg_get_functiondef('public.tercis_validate_panel_configurator()'::regprocedure);
 patched:=replace(original,'ARRAY[''schema'',''plate'',''structures'',''placements'']','ARRAY[''schema'',''plate'',''structures'',''placements'',''copies'',''editor'']');
 IF original=patched THEN RAISE EXCEPTION 'Unexpected panel validator; abort readiness migration';END IF;EXECUTE patched;
END $$;
CREATE FUNCTION public.tercis_validate_panel_editor() RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE s jsonb;l jsonb;e jsonb;p jsonb;g jsonb;angle jsonb;k text;member text;group_id text;field text;all_ids text[];members text[];gids text[];n integer;
BEGIN
 FOR s IN SELECT value FROM jsonb_each(NEW.data->'panel_specs') LOOP
  IF NOT s?'layout' THEN CONTINUE;END IF;l:=s->'layout';
  SELECT coalesce(array_agg(id),'{}') INTO all_ids FROM (SELECT jsonb_object_keys(l->'placements') AS id UNION ALL SELECT value->>'id' FROM jsonb_array_elements(l->'structures')) ids;
  IF cardinality(all_ids)<>(SELECT count(DISTINCT id) FROM unnest(all_ids) id) THEN RAISE EXCEPTION 'Visual identities must be unique' USING ERRCODE='22023';END IF;
  IF l?'copies' THEN
   IF jsonb_typeof(l->'copies') IS DISTINCT FROM 'object' OR (SELECT count(*) FROM jsonb_object_keys(l->'copies'))>1000 THEN RAISE EXCEPTION 'Invalid graphic copies' USING ERRCODE='22023';END IF;
   SELECT coalesce(array_agg(DISTINCT value),'{}') INTO gids FROM (SELECT s->>'group_id' AS value WHERE s?'group_id' UNION ALL SELECT value FROM jsonb_array_elements_text(coalesce(s->'group_ids','[]'))) groups;
   FOR k,p IN SELECT * FROM jsonb_each(l->'copies') LOOP
    IF k!~*'^[a-f0-9]{8}-([a-f0-9]{4}-){3}[a-f0-9]{12}$' OR k=ANY(all_ids) OR jsonb_typeof(p) IS DISTINCT FROM 'object' OR (p-ARRAY['line_id','x','y','width','height','source','verified'])<>'{}'::jsonb OR jsonb_typeof(p->'line_id') IS DISTINCT FROM 'string' OR NOT coalesce(NEW.data->'assignments'->>(p->>'line_id')=ANY(gids),false) OR NOT EXISTS(SELECT 1 FROM public.budget_items i WHERE i.id::text=p->>'line_id' AND i.budget_id=NEW.budget_id) THEN RAISE EXCEPTION 'Copy must reference a BOM line in this panel' USING ERRCODE='22023';END IF;
    FOREACH field IN ARRAY ARRAY['x','y'] LOOP
     IF jsonb_typeof(p->field) IS DISTINCT FROM 'number' OR (p->>field)::numeric NOT BETWEEN 0 AND 1000000 THEN RAISE EXCEPTION 'Invalid copy position' USING ERRCODE='22023';END IF;
    END LOOP;
    IF p?'width' OR p?'height' OR p->'verified'='true'::jsonb THEN
     IF NOT public.tercis_valid_panel_rectangle(p) OR p->'verified' IS DISTINCT FROM 'true'::jsonb OR jsonb_typeof(p->'source') IS DISTINCT FROM 'string' OR length(btrim(p->>'source')) NOT BETWEEN 1 AND 240 THEN RAISE EXCEPTION 'Copy dimensions require verification and source' USING ERRCODE='22023';END IF;
    ELSIF p?'source' OR p?'verified' AND p->'verified'<>'false'::jsonb THEN RAISE EXCEPTION 'Unknown dimensions must remain symbolic' USING ERRCODE='22023';END IF;
    all_ids:=array_append(all_ids,k);
   END LOOP;
  END IF;
  IF NOT l?'editor' THEN CONTINUE;END IF;e:=l->'editor';
  IF jsonb_typeof(e) IS DISTINCT FROM 'object' OR (e-ARRAY['grid','snap','groups','locked','rotations'])<>'{}'::jsonb OR jsonb_typeof(e->'grid') IS DISTINCT FROM 'number' OR (e->>'grid')::numeric NOT BETWEEN 1 AND 100 OR jsonb_typeof(e->'snap') IS DISTINCT FROM 'boolean' OR jsonb_typeof(e->'locked') IS DISTINCT FROM 'array' OR jsonb_array_length(e->'locked')>6100 OR jsonb_typeof(e->'groups') IS DISTINCT FROM 'object' OR (SELECT count(*) FROM jsonb_object_keys(e->'groups'))>100 OR jsonb_typeof(e->'rotations') IS DISTINCT FROM 'object' THEN RAISE EXCEPTION 'Invalid visual editor settings' USING ERRCODE='22023';END IF;
  members:='{}';FOR g IN SELECT value FROM jsonb_array_elements(e->'locked') LOOP
   member:=g#>>'{}';IF jsonb_typeof(g)<>'string' OR NOT member=ANY(all_ids) OR member=ANY(members) THEN RAISE EXCEPTION 'Invalid locked element' USING ERRCODE='22023';END IF;members:=array_append(members,member);
  END LOOP;
  members:='{}';FOR group_id,g IN SELECT * FROM jsonb_each(e->'groups') LOOP
   IF group_id!~*'^[a-f0-9]{8}-([a-f0-9]{4}-){3}[a-f0-9]{12}$' OR jsonb_typeof(g) IS DISTINCT FROM 'array' OR jsonb_array_length(g) NOT BETWEEN 2 AND 6100 THEN RAISE EXCEPTION 'Invalid visual group' USING ERRCODE='22023';END IF;
   FOR angle IN SELECT value FROM jsonb_array_elements(g) LOOP
    member:=angle#>>'{}';IF jsonb_typeof(angle)<>'string' OR NOT member=ANY(all_ids) OR member=ANY(members) THEN RAISE EXCEPTION 'Visual groups cannot overlap or reference missing elements' USING ERRCODE='22023';END IF;members:=array_append(members,member);
   END LOOP;
  END LOOP;
  FOR k,angle IN SELECT * FROM jsonb_each(e->'rotations') LOOP
   IF NOT k=ANY(all_ids) OR jsonb_typeof(angle)<>'number' OR (angle#>>'{}')::numeric NOT IN (0,90,180,270) THEN RAISE EXCEPTION 'Invalid visual rotation' USING ERRCODE='22023';END IF;
   p:=coalesce(l->'placements'->k,l->'copies'->k,(SELECT value FROM jsonb_array_elements(l->'structures') WHERE value->>'id'=k));
   IF angle<>'0'::jsonb AND (coalesce((p->>'width')::numeric,0)<=0 OR coalesce((p->>'height')::numeric,0)<=0 OR p->'verified' IS DISTINCT FROM 'true'::jsonb) THEN RAISE EXCEPTION 'Rotation requires verified dimensions' USING ERRCODE='22023';END IF;
  END LOOP;
 END LOOP;RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.tercis_validate_panel_editor() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER ab_validate_panel_editor BEFORE INSERT OR UPDATE ON public.quote_studio_documents FOR EACH ROW EXECUTE FUNCTION public.tercis_validate_panel_editor();
NOTIFY pgrst,'reload schema';
COMMIT;
