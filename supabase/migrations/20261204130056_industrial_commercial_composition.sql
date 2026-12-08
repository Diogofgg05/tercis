-- One persisted commercial contract. All security/optimistic-lock paths remain.
ALTER TABLE public.budgets ADD COLUMN commercial_config jsonb;
ALTER TABLE public.budget_items ADD COLUMN global_markup numeric NOT NULL DEFAULT 0,
 ADD COLUMN global_discount numeric NOT NULL DEFAULT 0,
 ADD COLUMN commercial_included boolean NOT NULL DEFAULT true,
 ADD COLUMN commercial_section text NOT NULL DEFAULT '',
 ADD COLUMN commercial_path jsonb NOT NULL DEFAULT '[]',
 ADD COLUMN commercial_kind text NOT NULL DEFAULT '',
 ADD COLUMN commercial_price numeric;

CREATE FUNCTION public.tercis_validate_commercial(c jsonb) RETURNS void LANGUAGE plpgsql IMMUTABLE SECURITY INVOKER SET search_path='' AS $$
DECLARE s jsonb; a jsonb; k text; v jsonb; current_id text; parent text; seen text[]; section_ids text[]='{}'; used text[]='{}'; alternative_ids text[]='{}'; n numeric;
BEGIN
 IF c IS NULL THEN RETURN;END IF;
 IF jsonb_typeof(c)<>'object' OR c->>'schema' IS DISTINCT FROM '1' OR (c-ARRAY['schema','markup','discount','sections','assignments','optionals','alternatives'])<>'{}'::jsonb OR octet_length(c::text)>1000000 THEN RAISE EXCEPTION 'Invalid commercial configuration' USING ERRCODE='22023';END IF;
 FOREACH k IN ARRAY ARRAY['markup','discount'] LOOP
  IF jsonb_typeof(c->k) IS DISTINCT FROM 'number' THEN RAISE EXCEPTION 'Invalid global percentage' USING ERRCODE='22023';END IF;
  n:=(c->>k)::numeric;
  IF n<0 OR n>(CASE WHEN k='discount' THEN 100 ELSE 999999.9999 END) OR n<>round(n,4) THEN RAISE EXCEPTION 'Invalid global percentage' USING ERRCODE='22023';END IF;
 END LOOP;
 IF jsonb_typeof(c->'sections') IS DISTINCT FROM 'array' OR jsonb_array_length(c->'sections')>100 OR jsonb_typeof(c->'alternatives') IS DISTINCT FROM 'array' OR jsonb_array_length(c->'alternatives')>50 THEN RAISE EXCEPTION 'Invalid commercial sections' USING ERRCODE='22023';END IF;
 FOR s IN SELECT value FROM jsonb_array_elements(c->'sections') LOOP
  current_id:=(s->>'id')::uuid::text;
  IF current_id IS NULL OR current_id=ANY(section_ids) OR jsonb_typeof(s->'name') IS DISTINCT FROM 'string' OR length(btrim(s->>'name')) NOT BETWEEN 1 AND 120 OR coalesce(s->>'kind','') NOT IN ('section','subquote') OR (s-ARRAY['id','name','parent_id','kind','optional','selected'])<>'{}'::jsonb OR s?'optional' AND jsonb_typeof(s->'optional')<>'boolean' OR s?'selected' AND jsonb_typeof(s->'selected')<>'boolean' THEN RAISE EXCEPTION 'Invalid commercial section' USING ERRCODE='22023';END IF;
  section_ids:=array_append(section_ids,current_id);
 END LOOP;
 FOR s IN SELECT value FROM jsonb_array_elements(c->'sections') LOOP
  current_id:=s->>'id';seen:='{}';
  WHILE current_id IS NOT NULL AND current_id<>'' LOOP
   IF current_id=ANY(seen) OR cardinality(seen)>=8 OR NOT current_id=ANY(section_ids) THEN RAISE EXCEPTION 'Invalid subquote hierarchy' USING ERRCODE='22023';END IF;
   seen:=array_append(seen,current_id);
   SELECT value->>'parent_id' INTO current_id FROM jsonb_array_elements(c->'sections') WHERE value->>'id'=current_id;
  END LOOP;
 END LOOP;
 FOREACH k IN ARRAY ARRAY['assignments','optionals'] LOOP
  IF jsonb_typeof(c->k) IS DISTINCT FROM 'object' OR (SELECT count(*) FROM jsonb_each(c->k))>5000 THEN RAISE EXCEPTION 'Invalid commercial assignments' USING ERRCODE='22023';END IF;
 END LOOP;
 FOR k,v IN SELECT * FROM jsonb_each(c->'assignments') LOOP
  PERFORM k::uuid;
  IF jsonb_typeof(v)<>'string' OR NOT (v#>>'{}')=ANY(section_ids) THEN RAISE EXCEPTION 'Unknown commercial section' USING ERRCODE='22023';END IF;
 END LOOP;
 FOR k,v IN SELECT * FROM jsonb_each(c->'optionals') LOOP PERFORM k::uuid;IF jsonb_typeof(v)<>'boolean' THEN RAISE EXCEPTION 'Invalid optional selection' USING ERRCODE='22023';END IF;END LOOP;
 FOR a IN SELECT value FROM jsonb_array_elements(c->'alternatives') LOOP
  current_id:=(a->>'id')::uuid::text;
  IF current_id IS NULL OR current_id=ANY(alternative_ids) OR jsonb_typeof(a->'name') IS DISTINCT FROM 'string' OR length(btrim(a->>'name')) NOT BETWEEN 1 AND 120 OR (a-ARRAY['id','name','choices','selected'])<>'{}'::jsonb OR jsonb_typeof(a->'choices') IS DISTINCT FROM 'array' OR jsonb_array_length(a->'choices') NOT BETWEEN 2 AND 20 OR NOT (a->'choices')?coalesce(a->>'selected','') THEN RAISE EXCEPTION 'Invalid commercial alternative' USING ERRCODE='22023';END IF;
  alternative_ids:=array_append(alternative_ids,current_id);
  FOR v IN SELECT value FROM jsonb_array_elements(a->'choices') LOOP
   current_id:=v#>>'{}';
   IF NOT current_id=ANY(section_ids) OR current_id=ANY(used) THEN RAISE EXCEPTION 'Duplicate alternative choice' USING ERRCODE='22023';END IF;used:=array_append(used,current_id);
   SELECT value->>'parent_id' INTO parent FROM jsonb_array_elements(c->'sections') WHERE value->>'id'=current_id;
   WHILE parent IS NOT NULL AND parent<>'' LOOP
    IF (a->'choices')?parent THEN RAISE EXCEPTION 'Nested alternative choices' USING ERRCODE='22023';END IF;
    SELECT value->>'parent_id' INTO parent FROM jsonb_array_elements(c->'sections') WHERE value->>'id'=parent;
   END LOOP;
  END LOOP;
 END LOOP;
EXCEPTION WHEN invalid_text_representation THEN RAISE EXCEPTION 'Invalid commercial identifier' USING ERRCODE='22023';
END $$;
REVOKE ALL ON FUNCTION public.tercis_validate_commercial(jsonb) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.tercis_validate_commercial(jsonb) TO authenticated,service_role;

CREATE FUNCTION public.tercis_commercial_line(c jsonb,item_id uuid) RETURNS jsonb LANGUAGE plpgsql IMMUTABLE SECURITY INVOKER SET search_path='' AS $$
DECLARE included boolean=true; section_id text; s jsonb; a jsonb; path text=''; nodes jsonb='[]'; kind text=''; depth integer=0;
BEGIN
 IF c IS NULL THEN RETURN jsonb_build_object('included',true,'section','','kind','','markup',0,'discount',0);END IF;
 IF (c->'optionals')?item_id::text THEN kind:='optional';included:=(c->'optionals'->>item_id::text)::boolean;END IF;
 section_id:=c->'assignments'->>item_id::text;
 WHILE section_id IS NOT NULL AND section_id<>'' LOOP
  depth:=depth+1;IF depth>8 THEN RAISE EXCEPTION 'Invalid hierarchy';END IF;
  SELECT value INTO s FROM jsonb_array_elements(c->'sections') WHERE value->>'id'=section_id;
  IF s IS NULL THEN RAISE EXCEPTION 'Missing section';END IF;
  path:=(s->>'name')||CASE WHEN path='' THEN '' ELSE ' / '||path END;
  nodes:=jsonb_build_array(jsonb_build_object('id',s->>'id','name',s->>'name','kind',s->>'kind'))||nodes;
  IF coalesce((s->>'optional')::boolean,false) THEN kind:='optional';included:=included AND coalesce((s->>'selected')::boolean,false);END IF;
  FOR a IN SELECT value FROM jsonb_array_elements(c->'alternatives') WHERE (value->'choices')?section_id LOOP kind:='alternative';included:=included AND (a->>'selected'=section_id);END LOOP;
  section_id:=s->>'parent_id';
 END LOOP;
 RETURN jsonb_build_object('included',included,'section',path,'path',nodes,'kind',kind,'markup',(c->>'markup')::numeric,'discount',(c->>'discount')::numeric);
END $$;
REVOKE ALL ON FUNCTION public.tercis_commercial_line(jsonb,uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.tercis_commercial_line(jsonb,uuid) TO authenticated,service_role;

CREATE FUNCTION public.tercis_commercial_unit(cost numeric,markup numeric,discount numeric,global_markup numeric,global_discount numeric) RETURNS numeric LANGUAGE sql IMMUTABLE SECURITY INVOKER SET search_path='' AS $$
 SELECT round(round(round(round(coalesce(cost,0)*(1+coalesce(markup,0)/100),4)*(1-coalesce(discount,0)/100),4)*(1+coalesce(global_markup,0)/100),4)*(1-coalesce(global_discount,0)/100),4);
$$;
REVOKE ALL ON FUNCTION public.tercis_commercial_unit(numeric,numeric,numeric,numeric,numeric) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.tercis_commercial_unit(numeric,numeric,numeric,numeric,numeric) TO authenticated,service_role;

CREATE FUNCTION public.tercis_stamp_commercial_item() RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE c jsonb;p jsonb;
BEGIN
 SELECT commercial_config INTO c FROM public.budgets WHERE id=NEW.budget_id;
 p:=public.tercis_commercial_line(c,NEW.id);
 NEW.global_markup:=(p->>'markup')::numeric;NEW.global_discount:=(p->>'discount')::numeric;
 NEW.commercial_included:=(p->>'included')::boolean;NEW.commercial_section:=p->>'section';NEW.commercial_kind:=p->>'kind';
 NEW.commercial_path:=coalesce(p->'path','[]'::jsonb);
 NEW.commercial_price:=public.tercis_commercial_unit(NEW.unit_cost,NEW.margin,NEW.discount,NEW.global_markup,NEW.global_discount);
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.tercis_stamp_commercial_item() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER stamp_commercial_item BEFORE INSERT OR UPDATE ON public.budget_items FOR EACH ROW EXECUTE FUNCTION public.tercis_stamp_commercial_item();
CREATE FUNCTION public.tercis_guard_commercial_config() RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
BEGIN
 IF TG_OP='UPDATE' AND NEW.commercial_config IS DISTINCT FROM OLD.commercial_config AND (OLD.status<>'rascunho' OR OLD.archived_at IS NOT NULL) THEN RAISE EXCEPTION 'Commercial configuration is locked' USING ERRCODE='42501';END IF;
 IF TG_OP='UPDATE' AND NEW.commercial_config IS DISTINCT FROM OLD.commercial_config AND NEW.version<>OLD.version+1 THEN RAISE EXCEPTION 'Commercial configuration version conflict' USING ERRCODE='40001';END IF;
 PERFORM public.tercis_validate_commercial(NEW.commercial_config);RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.tercis_guard_commercial_config() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER guard_commercial_config BEFORE INSERT OR UPDATE ON public.budgets FOR EACH ROW EXECUTE FUNCTION public.tercis_guard_commercial_config();
CREATE FUNCTION public.tercis_refresh_commercial_items() RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
BEGIN
 IF NEW.commercial_config IS DISTINCT FROM OLD.commercial_config THEN UPDATE public.budget_items SET global_markup=global_markup WHERE budget_id=NEW.id;END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.tercis_refresh_commercial_items() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER refresh_commercial_items AFTER UPDATE ON public.budgets FOR EACH ROW EXECUTE FUNCTION public.tercis_refresh_commercial_items();

CREATE OR REPLACE FUNCTION public.save_budget_atomic(
  p_budget jsonb,
  p_items jsonb
) RETURNS uuid
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_id uuid;
  v_existing boolean;
  v_item jsonb;
  v_count int := 0;
  v_role text;
  v_expected_version integer;
  v_current_version integer;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'É necessária autenticação.' USING ERRCODE = '28000';
  END IF;

  SELECT role INTO v_role FROM public.profiles
  WHERE id = v_uid AND active IS TRUE;

  IF v_role IS NULL OR v_role NOT IN ('admin', 'company_admin', 'collaborator') THEN
    RAISE EXCEPTION 'Sem permissão para guardar orçamentos.' USING ERRCODE = '42501';
  END IF;

  IF p_budget IS NULL OR jsonb_typeof(p_budget) <> 'object'
     OR p_items IS NULL OR jsonb_typeof(p_items) <> 'array'
     OR jsonb_array_length(p_items) > 5000 THEN
    RAISE EXCEPTION 'Orçamento ou lista de itens inválidos.' USING ERRCODE = '22023';
  END IF;

  IF nullif(trim(p_budget ->> 'name'), '') IS NULL THEN
    RAISE EXCEPTION 'A designação do orçamento é obrigatória.' USING ERRCODE = '22023';
  END IF;

  PERFORM public.tercis_validate_quote_numeric_input(p_budget,p_items);

  PERFORM public.tercis_validate_commercial(p_budget->'commercial_config');
  IF p_budget?'commercial_config' AND EXISTS(SELECT 1 FROM jsonb_object_keys(coalesce(p_budget->'commercial_config'->'assignments','{}')||coalesce(p_budget->'commercial_config'->'optionals','{}')) k WHERE NOT EXISTS(SELECT 1 FROM jsonb_array_elements(p_items) i WHERE i->>'id'=k)) THEN RAISE EXCEPTION 'Commercial assignment does not belong to this version' USING ERRCODE='22023';END IF;
  v_id := (p_budget ->> 'id')::uuid;
  IF v_id IS NULL THEN
    RAISE EXCEPTION 'Identificador do orçamento em falta.' USING ERRCODE = '22023';
  END IF;

  v_expected_version := coalesce((p_budget ->> 'version')::integer, 1);
  IF v_expected_version < 1 THEN
    RAISE EXCEPTION 'Versão do orçamento inválida.' USING ERRCODE = '22023';
  END IF;

  -- Only rows visible under RLS can be updated. Explicit lock prevents
  -- concurrent saves from interleaving modifications on the same budget.
  SELECT true, version INTO v_existing, v_current_version
  FROM public.budgets
  WHERE id = v_id
  FOR UPDATE;

  IF coalesce(v_existing, false) THEN
    IF v_expected_version <> v_current_version THEN
      RAISE EXCEPTION 'Este orçamento foi alterado noutra sessão. Reabra-o antes de guardar.' USING ERRCODE = '40001';
    END IF;
    IF NOT p_budget?'commercial_config' AND EXISTS(SELECT 1 FROM public.budgets WHERE id=v_id AND commercial_config IS NOT NULL) THEN RAISE EXCEPTION 'This quotation requires a composition-aware editor' USING ERRCODE='22023';END IF;
    UPDATE public.budgets SET
      commercial_config=p_budget->'commercial_config',
      ref = p_budget ->> 'ref',
      name = trim(p_budget ->> 'name'),
      company_id = nullif(p_budget ->> 'company_id','')::uuid,
      assigned_to = nullif(p_budget ->> 'assigned_to','')::uuid,
      status = coalesce(p_budget ->> 'status','rascunho'),
      sector = coalesce(p_budget ->> 'sector',''),
      date = (p_budget ->> 'date')::date,
      valid_until = (p_budget ->> 'valid_until')::date,
      notes = coalesce(p_budget ->> 'notes',''),
      commercial_document = CASE WHEN p_budget ? 'commercial_document' THEN p_budget->'commercial_document' ELSE commercial_document END,
      client_contact = coalesce(p_budget ->> 'client_contact',''),
      client_email = coalesce(p_budget ->> 'client_email',''),
      include_tax = coalesce((p_budget ->> 'include_tax')::boolean,false),
      tax_rate = coalesce((p_budget ->> 'tax_rate')::numeric,23),
      updated_at = now(),
      version = version + 1
    WHERE id = v_id;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'Não foi possível atualizar o orçamento.' USING ERRCODE = '42501';
    END IF;
  ELSE
    INSERT INTO public.budgets (
      id,ref,name,company_id,assigned_to,status,sector,date,valid_until,
      commercial_config,commercial_document,notes,client_contact,client_email,include_tax,tax_rate,created_by
    ) VALUES (
      v_id,p_budget ->> 'ref',trim(p_budget ->> 'name'),
      nullif(p_budget ->> 'company_id','')::uuid,
      nullif(p_budget ->> 'assigned_to','')::uuid,
      coalesce(p_budget ->> 'status','rascunho'),
      coalesce(p_budget ->> 'sector',''),
      (p_budget ->> 'date')::date,
      (p_budget ->> 'valid_until')::date,
      p_budget->'commercial_config',coalesce(p_budget->'commercial_document','{}'::jsonb),
      coalesce(p_budget ->> 'notes',''),
      coalesce(p_budget ->> 'client_contact',''),
      coalesce(p_budget ->> 'client_email',''),
      coalesce((p_budget ->> 'include_tax')::boolean,false),
      coalesce((p_budget ->> 'tax_rate')::numeric,23),v_uid
    );
  END IF;

  DELETE FROM public.budget_items WHERE budget_id = v_id;

  -- Numeric input was fully preflighted before mutation. One INSERT avoids
  -- starting an executor once per row; row RLS and triggers still apply.
    INSERT INTO public.budget_items (
      id,budget_id,code,description,reference,brand,category,sector,
      unit,quantity,unit_cost,margin,discount,notes,sort_order
    ) SELECT
      CASE WHEN (line.item ->> 'id') ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
        THEN (line.item ->> 'id')::uuid ELSE gen_random_uuid() END,
      v_id,coalesce(line.item ->> 'code',''),coalesce(line.item ->> 'description',''),
      coalesce(line.item ->> 'reference',''),coalesce(line.item ->> 'brand',''),
      coalesce(line.item ->> 'category',''),coalesce(line.item ->> 'sector',''),
      coalesce(line.item ->> 'unit','un'),
      (line.item ->> 'quantity')::numeric,
      coalesce((line.item ->> 'unit_cost')::numeric,0),
      coalesce((line.item ->> 'margin')::numeric,0),
      coalesce((line.item ->> 'discount')::numeric,0),
      coalesce(line.item ->> 'notes',''),(line.position-1)::integer
    FROM jsonb_array_elements(p_items) WITH ORDINALITY AS line(item,position);


  RETURN v_id;
END;
$$;



-- Upgrade every existing aggregate using the established per-line unit formula.
-- Function ACLs, security modes, filters and tenant predicates are unchanged.
DO $upgrade$
DECLARE r record; updated text; unit text='round(round(coalesce(i.unit_cost,0)*(1+coalesce(i.margin,0)/100),4)*(1-coalesce(i.discount,0)/100),4)'; matched integer=0;
BEGIN
 FOR r IN SELECT p.oid,pg_get_functiondef(p.oid) AS definition FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND p.prokind='f' AND p.prosrc ILIKE '%unit_cost%' LOOP
  updated:=regexp_replace(r.definition,'round\s*\(\s*round\s*\(\s*coalesce\s*\(\s*i\.unit_cost\s*,\s*0\s*\)\s*\*\s*\(\s*1\s*\+\s*coalesce\s*\(\s*i\.margin\s*,\s*0\s*\)\s*/\s*100\s*\)\s*,\s*4\s*\)\s*\*\s*\(\s*1\s*\-\s*coalesce\s*\(\s*i\.discount\s*,\s*0\s*\)\s*/\s*100\s*\)\s*,\s*4\s*\)','(CASE WHEN coalesce(i.commercial_included,true) THEN public.tercis_commercial_unit(i.unit_cost,i.margin,i.discount,i.global_markup,i.global_discount) ELSE 0 END)','gi');
  IF updated<>r.definition THEN EXECUTE updated;matched:=matched+1;END IF;
 END LOOP;
 IF matched<4 THEN RAISE EXCEPTION 'Commercial aggregate upgrade incomplete: %',matched;END IF;
END $upgrade$;

CREATE OR REPLACE FUNCTION tercis_portal.quote_records(p_before_created_at timestamptz,p_before_id uuid,p_limit integer,p_budget_id uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path=public,pg_temp AS $$
DECLARE v_company uuid; v_data jsonb;
BEGIN
  v_company:=public.tercis_current_client_company();
  IF v_company IS NULL THEN
    RAISE EXCEPTION 'Esta operação é exclusiva de clientes ativos associados a uma empresa.'
      USING ERRCODE='42501';
  END IF;

  SELECT coalesce(jsonb_agg(entry ORDER BY sort_time DESC NULLS LAST,sort_id DESC),'[]'::jsonb) INTO v_data
  FROM (
    SELECT b.created_at AS sort_time,b.id AS sort_id,
      jsonb_build_object(
        'id',b.id,
        'ref',pub.header->>'ref',
        'name',pub.header->>'name',
        'company_id',(pub.header->>'company_id')::uuid,
        'company',jsonb_build_object('id',c.id,'name',c.name),
        'assigned_to',NULL,
        -- Never show internal review status of an unpublished new revision.
        'status',CASE
          WHEN pub.version < (
            SELECT max(v_new.version) FROM public.budget_versions v_new
            WHERE v_new.budget_id=b.id
              AND v_new.snapshot->>'snapshot_kind'='sent_quote'
          ) THEN 'enviado'
          WHEN b.status IN ('aceite','em_execucao','concluido','expirado') THEN b.status
          WHEN b.status IN ('rejeitado','pedido_alteracoes')
             AND evt.from_status='enviado' THEN b.status
          ELSE 'enviado' END,
        'sector',pub.header->>'sector',
        'date',pub.header->>'date',
        'valid_until',pub.header->>'valid_until',
        'sent_at',pub.header->>'sent_at',
        'commercial_document',coalesce(pub.header->'commercial_document','{}'::jsonb),
        'panels',coalesce(pub.header->'panels','[]'::jsonb),
        'notes','','client_contact','','client_email','',
        'include_tax',(pub.header->>'include_tax')::boolean,
        'tax_rate',(pub.header->>'tax_rate')::numeric,
        'version',pub.version,
        'can_respond',
          b.status='enviado'
          AND b.version=pub.version
          AND b.company_id=(pub.header->>'company_id')::uuid
          AND b.sent_at=(pub.header->>'sent_at')::timestamptz
          AND (pub.header->>'valid_until')::date >= CURRENT_DATE,
        'created_at',b.created_at,
        'updated_at',pub.header->>'updated_at',
        'items',coalesce((
          SELECT jsonb_agg(jsonb_build_object(
            'id',line->>'id',
            'budget_id',b.id,
            'code',line->>'code',
            'description',line->>'description',
            'reference',line->>'reference',
            'unit',line->>'unit',
            'quantity',(line->>'quantity')::numeric,
            'commercial_included',coalesce((line->>'commercial_included')::boolean,true),
            'commercial_section',coalesce(line->>'commercial_section',''),
            'commercial_path',coalesce(line->'commercial_path','[]'::jsonb),
            'commercial_kind',coalesce(line->>'commercial_kind',''),
            'unit_price',coalesce((line->>'commercial_price')::numeric,public.tercis_commercial_unit((line->>'unit_cost')::numeric,(line->>'margin')::numeric,(line->>'discount')::numeric,0,0)),
            'sort_order',(line->>'sort_order')::integer
          ) ORDER BY (line->>'sort_order')::integer)
          FROM jsonb_array_elements(pub.snapshot->'items') AS lines(line)
        ),'[]'::jsonb)
      ) AS entry
    FROM public.budgets b
    JOIN LATERAL (
      SELECT v.version,v.snapshot,v.snapshot->'budget' AS header
      FROM public.budget_versions v
      WHERE v.budget_id=b.id
        AND v.snapshot->>'snapshot_kind'='sent_quote'
        AND (v.snapshot->'budget'->>'company_id')::uuid=v_company
      ORDER BY v.version DESC LIMIT 1
    ) pub ON true
    JOIN public.companies c
      ON c.id=(pub.header->>'company_id')::uuid
      AND c.organization_id=b.organization_id
    LEFT JOIN LATERAL (
      SELECT a.metadata->>'from' AS from_status
      FROM public.audit_logs a
      WHERE a.entity_type='budget' AND a.entity_id=b.id
        AND a.action='status_changed'
      ORDER BY (a.metadata->>'version')::integer DESC NULLS LAST, a.created_at DESC
      LIMIT 1
    ) evt ON true
    WHERE b.organization_id=public.tercis_current_organization_id()
      AND (p_budget_id IS NULL OR b.id=p_budget_id)
      AND (p_before_id IS NULL OR
        p_before_created_at IS NULL AND b.created_at IS NULL AND b.id<p_before_id OR
        p_before_created_at IS NOT NULL AND (b.created_at<p_before_created_at OR b.created_at IS NULL OR b.created_at=p_before_created_at AND b.id<p_before_id))
      AND (pub.header->>'company_id')::uuid=v_company
    ORDER BY b.created_at DESC NULLS LAST,b.id DESC LIMIT greatest(1,least(p_limit,101))
  ) q;
  RETURN coalesce(v_data,'[]'::jsonb);
END;
$$;


-- Existing unbounded legacy feed continues through the paginated redacted helper.

CREATE FUNCTION public.save_quotation_composition(p_budget jsonb,p_items jsonb) RETURNS TABLE(id uuid,version integer,ref text) LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
BEGIN
 IF NOT p_budget?'commercial_config' THEN RAISE EXCEPTION 'Commercial configuration required' USING ERRCODE='22023';END IF;
 PERFORM public.tercis_validate_commercial(p_budget->'commercial_config');
 RETURN QUERY SELECT * FROM public.save_quotation_studio(CASE WHEN p_budget?'studio' THEN p_budget ELSE p_budget||jsonb_build_object('studio',jsonb_build_object('schema',1,'groups','[]'::jsonb,'assignments','{}'::jsonb,'panel_specs','{}'::jsonb)) END,p_items);
END $$;
REVOKE ALL ON FUNCTION public.save_quotation_composition(jsonb,jsonb) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.save_quotation_composition(jsonb,jsonb) TO authenticated;
