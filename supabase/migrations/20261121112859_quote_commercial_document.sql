-- Public document fields are captured with each sent snapshot, independently of internal notes.
ALTER TABLE public.budgets ADD COLUMN commercial_document jsonb NOT NULL DEFAULT '{}'::jsonb;
-- A versioned endpoint prevents old databases silently ignoring the new fields.
CREATE FUNCTION public.save_budget_commercial(p_budget jsonb,p_items jsonb)
RETURNS TABLE(id uuid,version integer,ref text)
LANGUAGE sql SECURITY INVOKER SET search_path='' AS $$
 SELECT * FROM public.save_budget_atomic_with_ref(p_budget,p_items);
$$;
REVOKE ALL ON FUNCTION public.save_budget_commercial(jsonb,jsonb) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.save_budget_commercial(jsonb,jsonb) TO authenticated;
CREATE FUNCTION public.tercis_validate_commercial_document() RETURNS trigger
LANGUAGE plpgsql SET search_path='' AS $$
DECLARE entry record;
BEGIN
 IF jsonb_typeof(NEW.commercial_document)<>'object' OR octet_length(NEW.commercial_document::text)>20000 THEN
  RAISE EXCEPTION 'Invalid commercial document' USING ERRCODE='22023';
 END IF;
 FOR entry IN SELECT * FROM jsonb_each(NEW.commercial_document) LOOP
  IF entry.key NOT IN ('issuer_name','issuer_tax_id','issuer_address','issuer_email','payment_terms','public_notes')
   OR jsonb_typeof(entry.value)<>'string' OR length(entry.value #>> '{}')>4000 THEN
   RAISE EXCEPTION 'Invalid commercial document field' USING ERRCODE='22023';
  END IF;
 END LOOP;
 IF TG_OP='UPDATE' AND NEW.commercial_document IS DISTINCT FROM OLD.commercial_document
  AND (OLD.archived_at IS NOT NULL OR OLD.status<>'rascunho' AND OLD.sent_at IS NOT NULL) THEN
  RAISE EXCEPTION 'Reopen the quote as draft before changing its commercial document' USING ERRCODE='42501';
 END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.tercis_validate_commercial_document() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER tercis_validate_commercial_document BEFORE INSERT OR UPDATE ON public.budgets
 FOR EACH ROW EXECUTE FUNCTION public.tercis_validate_commercial_document();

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

REVOKE ALL ON FUNCTION public.save_budget_atomic(jsonb,jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.save_budget_atomic(jsonb,jsonb) TO authenticated;

CREATE OR REPLACE FUNCTION public.tercis_client_quote_feed()
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path=public,pg_temp AS $$
DECLARE v_company uuid; v_data jsonb;
BEGIN
  v_company:=public.tercis_current_client_company();
  IF v_company IS NULL THEN
    RAISE EXCEPTION 'Esta operação é exclusiva de clientes ativos associados a uma empresa.'
      USING ERRCODE='42501';
  END IF;

  SELECT coalesce(jsonb_agg(entry ORDER BY sort_time DESC),'[]'::jsonb) INTO v_data
  FROM (
    SELECT b.created_at AS sort_time,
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
        'created_at',pub.header->>'created_at',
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
            'unit_price',round(
              coalesce((line->>'unit_cost')::numeric,0) *
              (1+coalesce((line->>'margin')::numeric,0)/100) *
              (1-coalesce((line->>'discount')::numeric,0)/100),4
            ),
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
      AND (pub.header->>'company_id')::uuid=v_company
    ORDER BY b.created_at DESC LIMIT 500
  ) q;
  RETURN coalesce(v_data,'[]'::jsonb);
END;
$$;
REVOKE ALL ON FUNCTION public.tercis_client_quote_feed() FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.tercis_client_quote_feed() TO authenticated;
