-- Validate raw RPC numbers BEFORE numeric typmods can silently round them.
-- Existing rounding order, authorization, row lock and atomic replacement stay
-- in save_budget_atomic. This pure helper also rejects PostgreSQL numeric NaN.
CREATE FUNCTION public.tercis_validate_quote_numeric_input(p_budget jsonb,p_items jsonb)
RETURNS void LANGUAGE plpgsql IMMUTABLE SECURITY INVOKER SET search_path='' AS $$
DECLARE v_item jsonb;v_field text;v_number numeric;v_places integer;v_min numeric;v_max numeric;
BEGIN
 IF p_budget IS NULL OR jsonb_typeof(p_budget)<>'object'
  OR p_items IS NULL OR jsonb_typeof(p_items)<>'array' OR jsonb_array_length(p_items)>500 THEN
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
REVOKE ALL ON FUNCTION public.tercis_validate_quote_numeric_input(jsonb,jsonb) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.tercis_validate_quote_numeric_input(jsonb,jsonb) TO authenticated;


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
     OR jsonb_array_length(p_items) > 500 THEN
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

  FOR v_item IN SELECT value FROM jsonb_array_elements(p_items)
  LOOP
    IF jsonb_typeof(v_item) <> 'object'
       OR coalesce((v_item ->> 'quantity')::numeric,0) <= 0
       OR coalesce((v_item ->> 'unit_cost')::numeric,0) < 0
       OR coalesce((v_item ->> 'margin')::numeric,0) < -100
       OR coalesce((v_item ->> 'discount')::numeric,0) NOT BETWEEN 0 AND 100
    THEN
      RAISE EXCEPTION 'Foi encontrado um item inválido.' USING ERRCODE = '22023';
    END IF;

    INSERT INTO public.budget_items (
      id,budget_id,code,description,reference,brand,category,sector,
      unit,quantity,unit_cost,margin,discount,notes,sort_order
    ) VALUES (
      CASE WHEN (v_item ->> 'id') ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
        THEN (v_item ->> 'id')::uuid ELSE gen_random_uuid() END,
      v_id,coalesce(v_item ->> 'code',''),coalesce(v_item ->> 'description',''),
      coalesce(v_item ->> 'reference',''),coalesce(v_item ->> 'brand',''),
      coalesce(v_item ->> 'category',''),coalesce(v_item ->> 'sector',''),
      coalesce(v_item ->> 'unit','un'),
      (v_item ->> 'quantity')::numeric,
      coalesce((v_item ->> 'unit_cost')::numeric,0),
      coalesce((v_item ->> 'margin')::numeric,0),
      coalesce((v_item ->> 'discount')::numeric,0),
      coalesce(v_item ->> 'notes',''),v_count
    );
    v_count := v_count + 1;
  END LOOP;

  RETURN v_id;
END;
$$;

-- Defense for direct PostgREST writes too. Typmod rounding cannot be detected
-- by a row trigger, but non-finite stored values must always be rejected.
-- Existing corrupt NaN data makes installation fail instead of being rewritten.
ALTER TABLE public.budget_items ADD CONSTRAINT tercis_finite_quote_numbers CHECK (
 quantity::text NOT IN ('NaN','Infinity','-Infinity')
 AND unit_cost::text NOT IN ('NaN','Infinity','-Infinity')
 AND margin::text NOT IN ('NaN','Infinity','-Infinity')
 AND discount::text NOT IN ('NaN','Infinity','-Infinity')
);
