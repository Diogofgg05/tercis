ALTER TABLE public.budgets ADD COLUMN panels jsonb NOT NULL DEFAULT '[]'::jsonb;
CREATE FUNCTION public.tercis_validate_quote_panels() RETURNS trigger
LANGUAGE plpgsql SET search_path=public,pg_temp AS $$
DECLARE panel jsonb; ids text[]:='{}'; serials text[]:='{}'; serial text;
BEGIN
 IF jsonb_typeof(NEW.panels)<>'array' OR jsonb_array_length(NEW.panels)>100 THEN RAISE EXCEPTION 'Lista de quadros inválida (máximo 100).' USING ERRCODE='22023'; END IF;
 IF TG_OP='UPDATE' AND NEW.panels IS DISTINCT FROM OLD.panels AND (OLD.archived_at IS NOT NULL OR OLD.status NOT IN ('rascunho','rejeitado','pedido_alteracoes','expirado') OR OLD.sent_at IS NOT NULL AND OLD.status<>'rascunho') THEN
  RAISE EXCEPTION 'Reabra a proposta como rascunho para alterar os quadros.' USING ERRCODE='42501';
 END IF;
 FOR panel IN SELECT value FROM jsonb_array_elements(NEW.panels) LOOP
  IF jsonb_typeof(panel)<>'object' OR NOT panel ?& ARRAY['id','name','serial_number']
   OR jsonb_typeof(panel->'id')<>'string' OR jsonb_typeof(panel->'name')<>'string' OR jsonb_typeof(panel->'serial_number')<>'string'
   OR coalesce(panel->>'id','') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
   OR length(btrim(panel->>'name'))=0 OR length(panel->>'name')>120 OR length(panel->>'serial_number')>120
   OR EXISTS(SELECT 1 FROM jsonb_object_keys(panel) k WHERE k NOT IN ('id','name','serial_number')) THEN
   RAISE EXCEPTION 'Preencha a designação e use até 120 caracteres por campo do quadro.' USING ERRCODE='22023';
  END IF;
  IF lower(panel->>'id')=ANY(ids) THEN RAISE EXCEPTION 'Identificador de quadro repetido.' USING ERRCODE='22023'; END IF;
  ids:=array_append(ids,lower(panel->>'id'));
  serial:=upper(btrim(panel->>'serial_number'));
  IF serial<>'' AND serial=ANY(serials) THEN RAISE EXCEPTION 'Número de série repetido no orçamento.' USING ERRCODE='22023'; END IF;
  IF serial<>'' THEN serials:=array_append(serials,serial); END IF;
  IF NEW.status NOT IN ('rascunho','rejeitado','pedido_alteracoes','expirado') AND serial='' THEN RAISE EXCEPTION 'Indique o número de série de cada quadro antes de submeter.' USING ERRCODE='22023'; END IF;
 END LOOP;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.tercis_validate_quote_panels() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER tercis_validate_quote_panels BEFORE INSERT OR UPDATE ON public.budgets FOR EACH ROW EXECUTE FUNCTION public.tercis_validate_quote_panels();

-- The existing atomic save owns authorization, versions and the parent/item
-- transaction. A failed panel update rolls back that entire save as well.
CREATE FUNCTION public.save_budget_with_panels(p_budget jsonb,p_items jsonb)
RETURNS TABLE(id uuid,version integer,ref text)
LANGUAGE plpgsql SECURITY INVOKER SET search_path=public,pg_temp AS $$
DECLARE receipt record; affected integer;
BEGIN
 SELECT * INTO receipt FROM public.save_budget_commercial(p_budget-'panels',p_items);
 IF p_budget ? 'panels' THEN
  UPDATE public.budgets b SET panels=p_budget->'panels' WHERE b.id=receipt.id;
  GET DIAGNOSTICS affected=ROW_COUNT;
  IF affected<>1 THEN RAISE EXCEPTION 'Os quadros não foram guardados. Nenhuma alteração foi confirmada.' USING ERRCODE='42501'; END IF;
 END IF;
 RETURN QUERY SELECT receipt.id,receipt.version,receipt.ref;
END $$;
REVOKE ALL ON FUNCTION public.save_budget_with_panels(jsonb,jsonb) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.save_budget_with_panels(jsonb,jsonb) TO authenticated;

-- Read panels from the published snapshot, never from an unpublished revision.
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
