-- Industrial line capacity. Preserve numeric preflight, invoker security, tenant checks and version locks.
CREATE OR REPLACE FUNCTION public.tercis_validate_quote_numeric_input(p_budget jsonb,p_items jsonb)
RETURNS void LANGUAGE plpgsql IMMUTABLE SECURITY INVOKER SET search_path='' AS $$
DECLARE v_item jsonb;v_field text;v_number numeric;v_places integer;v_min numeric;v_max numeric;
BEGIN
 IF p_budget IS NULL OR jsonb_typeof(p_budget)<>'object'
  OR p_items IS NULL OR jsonb_typeof(p_items)<>'array' OR jsonb_array_length(p_items)>5000 THEN
  RAISE EXCEPTION 'Orçamento ou lista de itens inválidos.' USING ERRCODE='22023';
 END IF;
 v_number:=coalesce((p_budget->>'tax_rate')::numeric,23);
 IF v_number::text IN ('NaN','Infinity','-Infinity') OR v_number NOT BETWEEN 0 AND 100 OR v_number<>round(v_number,2) THEN
  RAISE EXCEPTION 'A taxa de IVA deve estar entre 0 e 100 e ter até duas casas decimais.' USING ERRCODE='22023';
 END IF;
 FOR v_item IN SELECT value FROM jsonb_array_elements(p_items) LOOP
  IF jsonb_typeof(v_item)<>'object' THEN RAISE EXCEPTION 'Item inválido.' USING ERRCODE='22023';END IF;
  FOREACH v_field IN ARRAY ARRAY['quantity','unit_cost','margin','discount'] LOOP
   v_number:=coalesce((v_item->>v_field)::numeric,0);
   v_places:=CASE WHEN v_field='quantity' THEN 3 ELSE 4 END;
   v_min:=CASE WHEN v_field='quantity' THEN 0.001 ELSE 0 END;
   v_max:=CASE v_field WHEN 'quantity' THEN 9999999.999 WHEN 'unit_cost' THEN 9999999999.9999 WHEN 'margin' THEN 999999.9999 ELSE 100 END;
   IF v_number::text IN ('NaN','Infinity','-Infinity') OR v_number NOT BETWEEN v_min AND v_max OR v_number<>round(v_number,v_places) THEN
    RAISE EXCEPTION 'Valor de % inválido: respeite os limites e a precisão permitidos (% casas decimais).',v_field,v_places USING ERRCODE='22023';
   END IF;
  END LOOP;
 END LOOP;
EXCEPTION WHEN invalid_text_representation OR numeric_value_out_of_range THEN
 RAISE EXCEPTION 'Os valores financeiros devem ser números finitos válidos.' USING ERRCODE='22023';
END $$;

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
    UPDATE public.budgets SET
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
      commercial_document,notes,client_contact,client_email,include_tax,tax_rate,created_by
    ) VALUES (
      v_id,p_budget ->> 'ref',trim(p_budget ->> 'name'),
      nullif(p_budget ->> 'company_id','')::uuid,
      nullif(p_budget ->> 'assigned_to','')::uuid,
      coalesce(p_budget ->> 'status','rascunho'),
      coalesce(p_budget ->> 'sector',''),
      (p_budget ->> 'date')::date,
      (p_budget ->> 'valid_until')::date,
      coalesce(p_budget->'commercial_document','{}'::jsonb),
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


CREATE OR REPLACE FUNCTION public.tercis_validate_studio() RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE b public.budgets; g jsonb; k text; v jsonb; seen uuid[]='{}'; gid uuid; pid uuid;
BEGIN
 SELECT * INTO b FROM public.budgets WHERE id=NEW.budget_id FOR UPDATE;
 IF b.id IS NULL OR NOT public.tercis_is_internal_staff() OR b.organization_id<>public.tercis_current_organization_id() OR b.organization_id<>NEW.organization_id OR b.status<>'rascunho' OR b.archived_at IS NOT NULL OR b.version<>NEW.version OR NOT (public.tercis_is_org_admin() OR b.created_by=auth.uid() OR b.assigned_to=auth.uid()) THEN RAISE EXCEPTION 'Workspace write denied' USING ERRCODE='42501'; END IF;
 IF TG_OP='UPDATE' AND (NEW.budget_id<>OLD.budget_id OR NEW.organization_id<>OLD.organization_id OR NEW.version<=OLD.version) THEN RAISE EXCEPTION 'Workspace version conflict' USING ERRCODE='40001'; END IF;
 IF octet_length(NEW.data::text)>1000000 OR jsonb_typeof(NEW.data)<>'object' OR NEW.data->>'schema'<>'1' OR jsonb_typeof(NEW.data->'groups') IS DISTINCT FROM 'array' OR jsonb_array_length(NEW.data->'groups')>100 OR jsonb_typeof(NEW.data->'assignments') IS DISTINCT FROM 'object' OR jsonb_typeof(NEW.data->'panel_specs') IS DISTINCT FROM 'object' OR (NEW.data-ARRAY['schema','groups','assignments','panel_specs'])<>'{}'::jsonb THEN RAISE EXCEPTION 'Invalid studio data'; END IF;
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
  IF NOT EXISTS(SELECT 1 FROM jsonb_array_elements(b.panels) p WHERE (p->>'id')::uuid=pid) OR jsonb_typeof(v)<>'object' OR (v-ARRAY['type','width','height','depth','hours','group_id'])<>'{}'::jsonb OR (v?'type' AND (jsonb_typeof(v->'type')<>'string' OR length(v->>'type')>120)) OR (v?'group_id' AND (jsonb_typeof(v->'group_id')<>'string' OR NOT (v->>'group_id')::uuid=ANY(seen))) THEN RAISE EXCEPTION 'Invalid panel configuration'; END IF;
  FOR k,g IN SELECT * FROM jsonb_each(v- ARRAY['type','group_id']) LOOP
   IF jsonb_typeof(g)<>'number' OR (g#>>'{}')::numeric<0 OR (g#>>'{}')::numeric>1000000 THEN RAISE EXCEPTION 'Invalid panel dimension or hours'; END IF;
  END LOOP;
 END LOOP;
 NEW.updated_at:=now(); RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.tercis_validate_studio() FROM PUBLIC,anon,authenticated;
