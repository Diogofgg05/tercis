-- All functions are invokers: existing tenant and collaborator RLS still applies.
-- Shared filter/price relation prevents list, export and shortcuts from drifting.
CREATE FUNCTION public.tercis_budget_workspace_rows(
 p_query text DEFAULT '', p_status text DEFAULT '', p_archived boolean DEFAULT false,
 p_company text DEFAULT '', p_assignee text DEFAULT '', p_date_from date DEFAULT NULL,
 p_date_to date DEFAULT NULL, p_validity text DEFAULT 'all', p_today date DEFAULT CURRENT_DATE
) RETURNS TABLE(id uuid, created_at timestamptz, date date, valid_until date,
 company_name text, amount numeric)
LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path=public,pg_temp AS $$
DECLARE v_org uuid; v_query text:=left(btrim(coalesce(p_query,'')),100);
BEGIN
 IF NOT public.tercis_is_internal_staff() THEN RAISE EXCEPTION 'Consulta reservada à equipa interna.' USING ERRCODE='42501'; END IF;
 v_org:=public.tercis_current_organization_id();
 IF v_org IS NULL THEN RAISE EXCEPTION 'Organização não confirmada.' USING ERRCODE='42501'; END IF;
 IF p_date_from>p_date_to OR p_validity IS NULL OR p_validity NOT IN ('all','soon','expired','valid','none') OR p_today IS NULL THEN
  RAISE EXCEPTION 'Filtros de pesquisa inválidos.' USING ERRCODE='22023';
 END IF;
 RETURN QUERY SELECT b.id,b.created_at,b.date,b.valid_until,c.name,
  round(net.value+CASE WHEN b.include_tax THEN round(net.value*coalesce(b.tax_rate,0)/100,2) ELSE 0 END,2)
 FROM public.budgets b
 LEFT JOIN public.companies c ON c.id=b.company_id AND c.organization_id=b.organization_id
 CROSS JOIN LATERAL (SELECT coalesce(sum(round(round(round(coalesce(i.unit_cost,0)*(1+coalesce(i.margin,0)/100),4)*(1-coalesce(i.discount,0)/100),4)*coalesce(i.quantity,0),2)),0)::numeric AS value
  FROM public.budget_items i WHERE i.budget_id=b.id) net
 WHERE b.organization_id=v_org AND (b.archived_at IS NOT NULL)=coalesce(p_archived,false)
  AND (coalesce(p_status,'')='' OR b.status=p_status)
  AND (coalesce(p_company,'')='' OR CASE WHEN p_company='none' THEN b.company_id IS NULL ELSE b.company_id=p_company::uuid END)
  AND (coalesce(p_assignee,'')='' OR CASE WHEN p_assignee='none' THEN b.assigned_to IS NULL ELSE b.assigned_to=p_assignee::uuid END)
  AND (p_date_from IS NULL OR b.date>=p_date_from) AND (p_date_to IS NULL OR b.date<=p_date_to)
  AND (v_query='' OR b.ref ILIKE '%'||v_query||'%' OR b.name ILIKE '%'||v_query||'%' OR b.sector ILIKE '%'||v_query||'%' OR c.name ILIKE '%'||v_query||'%')
  AND (p_validity='all' OR p_validity='none' AND b.valid_until IS NULL
   OR p_validity='expired' AND b.valid_until<p_today
   OR p_validity='valid' AND b.valid_until>=p_today
   OR p_validity='soon' AND NOT b.is_example AND b.valid_until BETWEEN p_today AND p_today+7
    AND b.status IN ('rascunho','pendente_aprovacao','em_analise_tecnica','aprovado','enviado','pedido_alteracoes'));
END $$;
REVOKE ALL ON FUNCTION public.tercis_budget_workspace_rows(text,text,boolean,text,text,date,date,text,date) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.tercis_budget_workspace_rows(text,text,boolean,text,text,date,date,text,date) TO authenticated;

CREATE FUNCTION public.tercis_budget_workspace_page(
 p_query text DEFAULT '', p_status text DEFAULT '', p_archived boolean DEFAULT false,
 p_company text DEFAULT '', p_assignee text DEFAULT '', p_date_from date DEFAULT NULL,
 p_date_to date DEFAULT NULL, p_validity text DEFAULT 'all', p_sort text DEFAULT 'date_desc',
 p_today date DEFAULT CURRENT_DATE, p_after jsonb DEFAULT NULL, p_page_size integer DEFAULT 100
) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path=public,pg_temp AS $$
DECLARE result jsonb; v_desc boolean:=right(p_sort,4)='desc'; v_numeric boolean:=p_sort LIKE 'value_%';
BEGIN
 IF p_sort IS NULL OR p_sort NOT IN ('date_desc','date_asc','value_desc','value_asc','client_asc','client_desc','validity_asc','validity_desc') THEN
  RAISE EXCEPTION 'Ordenação inválida.' USING ERRCODE='22023';
 END IF;
 IF p_after IS NOT NULL AND (jsonb_typeof(p_after)<>'object' OR NOT p_after ? 'id' OR NOT p_after ? 'value' OR p_after->>'id' IS NULL) THEN
  RAISE EXCEPTION 'Cursor inválido.' USING ERRCODE='22023';
 END IF;
 WITH filtered AS MATERIALIZED (
  SELECT r.*,CASE WHEN v_numeric THEN NULL WHEN p_sort LIKE 'client_%' THEN lower(r.company_name) WHEN p_sort LIKE 'validity_%' THEN r.valid_until::text ELSE r.date::text END AS text_key,
   CASE WHEN v_numeric THEN r.amount ELSE NULL END AS number_key
  FROM public.tercis_budget_workspace_rows(p_query,p_status,p_archived,p_company,p_assignee,p_date_from,p_date_to,p_validity,p_today) r
 ), remaining AS (
  SELECT f.* FROM filtered f WHERE p_after IS NULL OR
   (v_numeric AND (CASE WHEN v_desc THEN f.number_key<(p_after->>'value')::numeric ELSE f.number_key>(p_after->>'value')::numeric END OR f.number_key=(p_after->>'value')::numeric AND f.id>(p_after->>'id')::uuid)) OR
   (NOT v_numeric AND (
    p_after->>'value' IS NOT NULL AND (f.text_key IS NULL OR CASE WHEN v_desc THEN f.text_key<p_after->>'value' ELSE f.text_key>p_after->>'value' END)
    OR f.text_key IS NOT DISTINCT FROM p_after->>'value' AND f.id>(p_after->>'id')::uuid))
 ), page AS (
  SELECT * FROM remaining ORDER BY
   CASE WHEN v_desc THEN number_key END DESC NULLS LAST,CASE WHEN NOT v_desc THEN number_key END ASC NULLS LAST,
   CASE WHEN v_desc THEN text_key END DESC NULLS LAST,CASE WHEN NOT v_desc THEN text_key END ASC NULLS LAST,id ASC
  LIMIT greatest(1,least(coalesce(p_page_size,100),100))
 ), numbered AS (
  SELECT p.*,row_number() OVER(ORDER BY
   CASE WHEN v_desc THEN number_key END DESC NULLS LAST,CASE WHEN NOT v_desc THEN number_key END ASC NULLS LAST,
   CASE WHEN v_desc THEN text_key END DESC NULLS LAST,CASE WHEN NOT v_desc THEN text_key END ASC NULLS LAST,id ASC) AS position FROM page p
 ) SELECT jsonb_build_object('total',(SELECT count(*) FROM filtered),
  'items',coalesce((SELECT jsonb_agg(jsonb_build_object('id',n.id) ORDER BY n.position) FROM numbered n),'[]'::jsonb),
  'has_more',(SELECT count(*) FROM remaining)>(SELECT count(*) FROM page),
  'next',(SELECT jsonb_build_object('id',n.id,'value',CASE WHEN v_numeric THEN n.number_key::text ELSE n.text_key END) FROM numbered n ORDER BY position DESC LIMIT 1)) INTO result;
 RETURN result;
END $$;
REVOKE ALL ON FUNCTION public.tercis_budget_workspace_page(text,text,boolean,text,text,date,date,text,text,date,jsonb,integer) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.tercis_budget_workspace_page(text,text,boolean,text,text,date,date,text,text,date,jsonb,integer) TO authenticated;

CREATE FUNCTION public.tercis_budget_workspace_export(
 p_query text DEFAULT '', p_status text DEFAULT '', p_archived boolean DEFAULT false,
 p_company text DEFAULT '', p_assignee text DEFAULT '', p_date_from date DEFAULT NULL,
 p_date_to date DEFAULT NULL, p_validity text DEFAULT 'all', p_sort text DEFAULT 'date_desc',p_today date DEFAULT CURRENT_DATE
) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path=public,pg_temp AS $$
DECLARE result jsonb; v_count bigint;
BEGIN
 SELECT count(*) INTO v_count FROM public.tercis_budget_workspace_rows(p_query,p_status,p_archived,p_company,p_assignee,p_date_from,p_date_to,p_validity,p_today);
 IF v_count>5000 THEN RAISE EXCEPTION 'A exportação excede 5000 propostas. Aplique filtros mais específicos.' USING ERRCODE='22023'; END IF;
 IF p_sort IS NULL OR p_sort NOT IN ('date_desc','date_asc','value_desc','value_asc','client_asc','client_desc','validity_asc','validity_desc') THEN RAISE EXCEPTION 'Ordenação inválida.' USING ERRCODE='22023'; END IF;
 SELECT coalesce(jsonb_agg(jsonb_build_object('ref',b.ref,'name',b.name,'company',r.company_name,'status',b.status,'date',b.date,'valid_until',b.valid_until,'amount',r.amount) ORDER BY
  CASE WHEN p_sort='value_desc' THEN r.amount END DESC NULLS LAST,CASE WHEN p_sort='value_asc' THEN r.amount END ASC NULLS LAST,
  CASE WHEN p_sort='client_desc' THEN lower(r.company_name) WHEN p_sort='validity_desc' THEN r.valid_until::text WHEN p_sort='date_desc' THEN r.date::text END DESC NULLS LAST,
  CASE WHEN p_sort='client_asc' THEN lower(r.company_name) WHEN p_sort='validity_asc' THEN r.valid_until::text WHEN p_sort='date_asc' THEN r.date::text END ASC NULLS LAST,r.id ASC),'[]'::jsonb) INTO result
 FROM public.tercis_budget_workspace_rows(p_query,p_status,p_archived,p_company,p_assignee,p_date_from,p_date_to,p_validity,p_today) r JOIN public.budgets b ON b.id=r.id;
 RETURN result;
END $$;
REVOKE ALL ON FUNCTION public.tercis_budget_workspace_export(text,text,boolean,text,text,date,date,text,text,date) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.tercis_budget_workspace_export(text,text,boolean,text,text,date,date,text,text,date) TO authenticated;

CREATE FUNCTION public.tercis_dashboard_summary(p_today date DEFAULT CURRENT_DATE) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path=public,pg_temp AS $$
DECLARE result jsonb;
BEGIN
 IF p_today IS NULL THEN RAISE EXCEPTION 'Data do painel inválida.' USING ERRCODE='22023'; END IF;
 WITH visible AS MATERIALIZED (
  SELECT b.id,b.name,b.ref,b.status,b.company_id,b.created_at,r.amount,r.company_name,b.valid_until
  FROM public.tercis_budget_workspace_rows() r JOIN public.budgets b ON b.id=r.id WHERE NOT b.is_example
 ), recent AS (
  SELECT * FROM visible ORDER BY created_at DESC NULLS LAST,id DESC LIMIT 7
 ) SELECT jsonb_build_object(
  'quote_count',count(*),'pending_count',count(*) FILTER(WHERE status IN ('rascunho','pendente_aprovacao','em_analise_tecnica','pedido_alteracoes')),
  'approved_count',count(*) FILTER(WHERE status IN ('aprovado','aceite','concluido')),
  'client_count',count(DISTINCT company_id),'quote_volume',coalesce(sum(amount),0),
  'companies_count',(SELECT count(*) FROM public.companies c WHERE c.active AND NOT c.is_example AND c.organization_id=public.tercis_current_organization_id()),
  'approval_count',count(*) FILTER(WHERE status='pendente_aprovacao'),
  'expiring_count',count(*) FILTER(WHERE valid_until BETWEEN p_today AND p_today+7 AND status IN ('rascunho','pendente_aprovacao','em_analise_tecnica','aprovado','enviado','pedido_alteracoes')),
  'by_status',coalesce((SELECT jsonb_object_agg(s.status,s.n) FROM (SELECT v.status,count(*) AS n FROM visible v GROUP BY v.status) s),'{}'::jsonb),
  'recent',coalesce((SELECT jsonb_agg(jsonb_build_object('id',r.id,'name',r.name,'ref',r.ref,'status',r.status,'company',jsonb_build_object('name',r.company_name),'amount',r.amount) ORDER BY r.created_at DESC NULLS LAST,r.id DESC) FROM recent r),'[]'::jsonb)
 ) INTO result FROM visible;
 RETURN result;
END $$;
REVOKE ALL ON FUNCTION public.tercis_dashboard_summary(date) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.tercis_dashboard_summary(date) TO authenticated;

CREATE INDEX IF NOT EXISTS tercis_budgets_workspace_date ON public.budgets(organization_id,date,id) WHERE archived_at IS NULL;
CREATE INDEX IF NOT EXISTS tercis_budgets_workspace_validity ON public.budgets(organization_id,valid_until,id) WHERE archived_at IS NULL AND NOT is_example;
