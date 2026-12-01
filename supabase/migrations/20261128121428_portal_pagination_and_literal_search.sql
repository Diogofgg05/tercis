-- Share the published, customer-redacted projection between paged and direct reads.
CREATE SCHEMA IF NOT EXISTS tercis_portal;
REVOKE ALL ON SCHEMA tercis_portal FROM PUBLIC,anon;
GRANT USAGE ON SCHEMA tercis_portal TO authenticated;
CREATE FUNCTION tercis_portal.quote_records(p_before_created_at timestamptz,p_before_id uuid,p_limit integer,p_budget_id uuid)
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
            'unit_price',round(
              round(coalesce((line->>'unit_cost')::numeric,0) *
              (1+coalesce((line->>'margin')::numeric,0)/100),4) *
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

REVOKE ALL ON FUNCTION tercis_portal.quote_records(timestamptz,uuid,integer,uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION tercis_portal.quote_records(timestamptz,uuid,integer,uuid) TO authenticated;

CREATE FUNCTION public.tercis_client_quote_page(p_before_created_at timestamptz DEFAULT NULL,p_before_id uuid DEFAULT NULL,p_page_size integer DEFAULT 100)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path='' AS $$
DECLARE records jsonb;items jsonb;last_item jsonb;size integer:=greatest(1,least(coalesce(p_page_size,100),100));more boolean;
BEGIN
 IF p_before_created_at IS NOT NULL AND p_before_id IS NULL THEN RAISE EXCEPTION 'Cursor incompleto.' USING ERRCODE='22023';END IF;
 records:=tercis_portal.quote_records(p_before_created_at,p_before_id,size+1,NULL);
 SELECT coalesce(jsonb_agg(value ORDER BY ord),'[]'::jsonb) INTO items FROM jsonb_array_elements(records) WITH ORDINALITY t(value,ord) WHERE ord<=size;
 more:=jsonb_array_length(records)>size;last_item:=items->(jsonb_array_length(items)-1);
 RETURN jsonb_build_object('items',items,'has_more',more,'next',CASE WHEN more THEN jsonb_build_object('created_at',last_item->'created_at','id',last_item->'id') ELSE NULL END);
END $$;
REVOKE ALL ON FUNCTION public.tercis_client_quote_page(timestamptz,uuid,integer) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.tercis_client_quote_page(timestamptz,uuid,integer) TO authenticated;

CREATE FUNCTION public.tercis_client_quote(p_budget_id uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path='' AS $$
BEGIN
 IF p_budget_id IS NULL THEN RAISE EXCEPTION 'Indique a proposta.' USING ERRCODE='22023';END IF;
 RETURN tercis_portal.quote_records(NULL,NULL,1,p_budget_id)->0;
END $$;
REVOKE ALL ON FUNCTION public.tercis_client_quote(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.tercis_client_quote(uuid) TO authenticated;

-- Retain compatibility for older clients without silently truncating history.
CREATE OR REPLACE FUNCTION public.tercis_client_quote_feed() RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path='' AS $$
DECLARE result jsonb:='[]';page jsonb;before_time timestamptz;before_id uuid;
BEGIN
 LOOP
  page:=public.tercis_client_quote_page(before_time,before_id,100);
  result:=result||(page->'items');
  EXIT WHEN NOT (page->>'has_more')::boolean;
  before_time:=(page->'next'->>'created_at')::timestamptz;before_id:=(page->'next'->>'id')::uuid;
 END LOOP;
 RETURN result;
END $$;
REVOKE ALL ON FUNCTION public.tercis_client_quote_feed() FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.tercis_client_quote_feed() TO authenticated;

-- Treat user search text literally, including percent, underscore and escape markers.
CREATE OR REPLACE FUNCTION public.tercis_budget_workspace_rows(
 p_query text DEFAULT '', p_status text DEFAULT '', p_archived boolean DEFAULT false,
 p_company text DEFAULT '', p_assignee text DEFAULT '', p_date_from date DEFAULT NULL,
 p_date_to date DEFAULT NULL, p_validity text DEFAULT 'all', p_today date DEFAULT CURRENT_DATE
) RETURNS TABLE(id uuid, created_at timestamptz, date date, valid_until date,
 company_name text, amount numeric)
LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path=public,pg_temp AS $$
DECLARE v_org uuid; v_query text:=replace(replace(replace(left(btrim(coalesce(p_query,'')),100),'!','!!'),'%','!%'),'_','!_');
BEGIN
 IF NOT public.tercis_is_internal_staff() THEN RAISE EXCEPTION 'Consulta reservada à equipa interna.' USING ERRCODE='42501'; END IF;
 v_org:=public.tercis_current_organization_id();
 IF v_org IS NULL THEN RAISE EXCEPTION 'Organização não confirmada.' USING ERRCODE='42501'; END IF;
 IF p_date_from>p_date_to OR p_validity IS NULL OR p_validity NOT IN ('all','soon','expired','valid','none') OR p_today IS NULL THEN
  RAISE EXCEPTION 'Filtros de pesquisa inválidos.' USING ERRCODE='22023';
 END IF;
 RETURN QUERY SELECT b.id,b.created_at,b.date,b.valid_until,coalesce(principal.name,c.name),
  round(net.value+CASE WHEN b.include_tax THEN round(net.value*coalesce(b.tax_rate,0)/100,2) ELSE 0 END,2)
 FROM public.budgets b
 LEFT JOIN public.companies c ON c.id=b.company_id AND c.organization_id=b.organization_id
 LEFT JOIN public.companies principal ON principal.id=c.merged_into_id AND principal.organization_id=b.organization_id
 CROSS JOIN LATERAL (SELECT coalesce(sum(round(round(round(coalesce(i.unit_cost,0)*(1+coalesce(i.margin,0)/100),4)*(1-coalesce(i.discount,0)/100),4)*coalesce(i.quantity,0),2)),0)::numeric AS value
  FROM public.budget_items i WHERE i.budget_id=b.id) net
 WHERE b.organization_id=v_org AND (b.archived_at IS NOT NULL)=coalesce(p_archived,false)
  AND (coalesce(p_status,'')='' OR b.status=p_status)
  AND (coalesce(p_company,'')='' OR CASE WHEN p_company='none' THEN b.company_id IS NULL ELSE coalesce(c.merged_into_id,b.company_id)=p_company::uuid END)
  AND (coalesce(p_assignee,'')='' OR CASE WHEN p_assignee='none' THEN b.assigned_to IS NULL ELSE b.assigned_to=p_assignee::uuid END)
  AND (p_date_from IS NULL OR b.date>=p_date_from) AND (p_date_to IS NULL OR b.date<=p_date_to)
  AND (v_query='' OR b.ref ILIKE '%'||v_query||'%' ESCAPE '!' OR b.name ILIKE '%'||v_query||'%' ESCAPE '!' OR b.sector ILIKE '%'||v_query||'%' ESCAPE '!' OR c.name ILIKE '%'||v_query||'%' ESCAPE '!' OR principal.name ILIKE '%'||v_query||'%' ESCAPE '!')
  AND (p_validity='all' OR p_validity='none' AND b.valid_until IS NULL
   OR p_validity='expired' AND b.valid_until<p_today
   OR p_validity='valid' AND b.valid_until>=p_today
   OR p_validity='soon' AND NOT b.is_example AND b.valid_until BETWEEN p_today AND p_today+7
    AND b.status IN ('rascunho','pendente_aprovacao','em_analise_tecnica','aprovado','enviado','pedido_alteracoes'));
END $$;
REVOKE ALL ON FUNCTION public.tercis_budget_workspace_rows(text,text,boolean,text,text,date,date,text,date) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.tercis_budget_workspace_rows(text,text,boolean,text,text,date,date,text,date) TO authenticated;



NOTIFY pgrst, 'reload schema';
