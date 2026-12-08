BEGIN;

-- Persist the existing editor's acquisition-price confirmation flag. Previously
-- it disappeared after a save/reload and could turn an unknown cost into zero.
ALTER TABLE public.budget_items ADD COLUMN price_pending boolean NOT NULL DEFAULT false;
DO $$ DECLARE original text;patched text;BEGIN
 original:=pg_get_functiondef('public.save_budget_atomic(jsonb,jsonb)'::regprocedure);
 patched:=replace(original,'notes,cost_source,unit_sale,sort_order','notes,cost_source,unit_sale,price_pending,sort_order');
 patched:=replace(patched,'(line.item->>''unit_sale'')::numeric,(line.position-1)::integer','(line.item->>''unit_sale'')::numeric,coalesce((line.item->>''price_pending'')::boolean,false),(line.position-1)::integer');
 IF patched=original OR position('unit_sale,price_pending,sort_order' IN patched)=0 OR position('''price_pending'')::boolean' IN patched)=0 THEN RAISE EXCEPTION 'Unexpected atomic save definition; cannot preserve confirmation safely';END IF;
 EXECUTE patched;
END $$;
CREATE FUNCTION public.save_quotation_cost_confirmation(p_budget jsonb,p_items jsonb) RETURNS TABLE(id uuid,version integer,ref text) LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
BEGIN
 IF EXISTS(SELECT 1 FROM jsonb_array_elements(p_items) i WHERE i?'price_pending' AND jsonb_typeof(i->'price_pending')<>'boolean') THEN RAISE EXCEPTION 'Invalid cost confirmation' USING ERRCODE='22023';END IF;
 RETURN QUERY SELECT * FROM public.save_quotation_industrial(p_budget,p_items);
END $$;
REVOKE ALL ON FUNCTION public.save_quotation_cost_confirmation(jsonb,jsonb) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.save_quotation_cost_confirmation(jsonb,jsonb) TO authenticated;
CREATE FUNCTION public.tercis_guard_pending_quote_costs() RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
BEGIN
 IF NEW.status IS DISTINCT FROM OLD.status AND NEW.status IN ('pendente_aprovacao','aprovado','enviado') AND EXISTS(SELECT 1 FROM public.budget_items i WHERE i.budget_id=OLD.id AND i.commercial_included AND i.price_pending) THEN RAISE EXCEPTION 'Confirme os custos de aquisição antes de submeter, aprovar ou enviar.' USING ERRCODE='22023';END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.tercis_guard_pending_quote_costs() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER z_pending_quote_costs BEFORE UPDATE ON public.budgets FOR EACH ROW EXECUTE FUNCTION public.tercis_guard_pending_quote_costs();

-- Shared, RLS-preserving commercial cohort. Private financial values are
-- calculated/returned only for the current database profile's report permission.
CREATE FUNCTION public.tercis_commercial_scope(
 p_query text DEFAULT '',p_status text DEFAULT '',p_archived boolean DEFAULT false,
 p_company text DEFAULT '',p_assignee text DEFAULT '',p_date_from date DEFAULT NULL,
 p_date_to date DEFAULT NULL,p_validity text DEFAULT 'all',p_today date DEFAULT CURRENT_DATE
) RETURNS TABLE(id uuid,ref text,name text,status text,version integer,date date,valid_until date,
 sent_at timestamptz,company_name text,assignee_name text,amount numeric,net numeric,cost numeric,
 margin numeric,won boolean,expired boolean,cost_confirmed boolean)
LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path='' AS $$
DECLARE financial boolean;
BEGIN
 IF NOT public.tercis_studio_assurance() THEN RAISE EXCEPTION 'Commercial access denied' USING ERRCODE='42501';END IF;
 financial:=public.tercis_is_org_admin() OR EXISTS(SELECT 1 FROM public.profiles p WHERE p.id=auth.uid() AND p.active AND 'view_reports'=ANY(p.permissions));
 RETURN QUERY SELECT b.id,b.ref,b.name,b.status,b.version,b.date,b.valid_until,b.sent_at,r.company_name,coalesce(p.full_name,''),r.amount,
  CASE WHEN financial THEN money.net ELSE NULL END,CASE WHEN financial THEN money.cost ELSE NULL END,
  CASE WHEN financial AND money.net>0 THEN round((money.net-money.cost)/money.net*100,2) ELSE NULL END,
  b.status='aceite' OR b.status IN ('em_execucao','concluido') AND b.accepted_at IS NOT NULL,
  coalesce(b.status='expirado' OR b.valid_until<p_today AND b.status IN ('rascunho','pendente_aprovacao','em_analise_tecnica','aprovado','enviado','pedido_alteracoes'),false),
  financial AND NOT EXISTS(SELECT 1 FROM public.budget_items pending WHERE pending.budget_id=b.id AND pending.commercial_included AND pending.price_pending)
 FROM public.tercis_budget_workspace_rows(p_query,p_status,p_archived,p_company,p_assignee,p_date_from,p_date_to,p_validity,p_today) r
 JOIN public.budgets b ON b.id=r.id LEFT JOIN public.profiles p ON p.id=b.assigned_to AND p.organization_id=b.organization_id
 LEFT JOIN LATERAL (SELECT coalesce(sum(round(i.commercial_price*i.quantity,2)),0) AS net,coalesce(sum(round(i.unit_cost*i.quantity,2)),0) AS cost FROM public.budget_items i WHERE i.budget_id=b.id AND i.commercial_included AND financial) money ON financial
 WHERE NOT b.is_example;
END $$;
REVOKE ALL ON FUNCTION public.tercis_commercial_scope(text,text,boolean,text,text,date,date,text,date) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.tercis_commercial_scope(text,text,boolean,text,text,date,date,text,date) TO authenticated;

-- One row per quotation, with each reason at most once. Historical failed jobs
-- from older published versions cannot override the current document. Each
-- current recipient must recover: delivery to B never hides a failure to A.
CREATE FUNCTION public.tercis_commercial_alert_rows(
 p_query text DEFAULT '',p_status text DEFAULT '',p_archived boolean DEFAULT false,
 p_company text DEFAULT '',p_assignee text DEFAULT '',p_date_from date DEFAULT NULL,
 p_date_to date DEFAULT NULL,p_validity text DEFAULT 'all',p_today date DEFAULT CURRENT_DATE,
 p_margin_threshold numeric DEFAULT 20,p_stale_days integer DEFAULT 14
) RETURNS TABLE(id uuid,ref text,name text,status text,version integer,valid_until date,reasons jsonb,priority integer)
LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path='' AS $$
BEGIN
 IF p_margin_threshold IS NULL OR p_margin_threshold::text IN ('NaN','Infinity','-Infinity') OR p_margin_threshold<0 OR p_margin_threshold>100 OR p_margin_threshold<>round(p_margin_threshold,4) OR p_stale_days IS NULL OR p_stale_days NOT BETWEEN 1 AND 365 THEN RAISE EXCEPTION 'Invalid commercial alert criteria' USING ERRCODE='22023';END IF;
 RETURN QUERY WITH scoped AS MATERIALIZED(SELECT * FROM public.tercis_commercial_scope(p_query,p_status,p_archived,p_company,p_assignee,p_date_from,p_date_to,p_validity,p_today)), classified AS (
 SELECT s.*,CASE WHEN s.status='enviado' AND delivery.state IN ('failed','bounced') THEN 0 WHEN s.cost_confirmed AND s.cost>s.net THEN 1 ELSE 2 END AS severity,
  CASE WHEN s.valid_until BETWEEN p_today AND p_today+7 THEN jsonb_build_array(jsonb_build_object('kind','expiring')) ELSE '[]' END
  ||CASE WHEN s.status='enviado' AND s.sent_at IS NOT NULL AND s.sent_at::date<=p_today-p_stale_days THEN jsonb_build_array(jsonb_build_object('kind','no_response')) ELSE '[]' END
  ||CASE WHEN s.status IN ('pendente_aprovacao','em_analise_tecnica') THEN jsonb_build_array(jsonb_build_object('kind','pending_approval')) ELSE '[]' END
  ||CASE WHEN s.status='pedido_alteracoes' THEN jsonb_build_array(jsonb_build_object('kind','changes_requested')) ELSE '[]' END
  ||CASE WHEN s.status='enviado' AND delivery.state IN ('failed','bounced') THEN jsonb_build_array(jsonb_build_object('kind','delivery_failed')) ELSE '[]' END
  ||CASE WHEN s.cost_confirmed AND s.net IS NOT NULL AND (s.cost>s.net OR s.margin<p_margin_threshold) THEN jsonb_build_array(jsonb_build_object('kind','low_margin','margin',s.margin,'threshold',p_margin_threshold)) ELSE '[]' END AS flags
 FROM scoped s LEFT JOIN LATERAL (SELECT o.state FROM public.quote_email_outbox o WHERE o.budget_id=s.id AND o.published_version=s.version AND o.state IN ('failed','bounced') ORDER BY o.created_at DESC,o.id DESC LIMIT 1) delivery ON s.status='enviado'
 WHERE NOT p_archived AND s.status IN ('pendente_aprovacao','em_analise_tecnica','aprovado','enviado','pedido_alteracoes')
 ) SELECT c.id,c.ref,c.name,c.status,c.version,c.valid_until,c.flags,c.severity FROM classified c WHERE jsonb_array_length(c.flags)>0;
END $$;
REVOKE ALL ON FUNCTION public.tercis_commercial_alert_rows(text,text,boolean,text,text,date,date,text,date,numeric,integer) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.tercis_commercial_alert_rows(text,text,boolean,text,text,date,date,text,date,numeric,integer) TO authenticated;

CREATE FUNCTION public.tercis_commercial_alert_feed(p_today date DEFAULT CURRENT_DATE,p_limit integer DEFAULT 10) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path='' AS $$
DECLARE result jsonb;
BEGIN
 IF p_limit IS NULL OR p_limit NOT BETWEEN 1 AND 100 THEN RAISE EXCEPTION 'Invalid alert page' USING ERRCODE='22023';END IF;
 WITH alerts AS MATERIALIZED(SELECT * FROM public.tercis_commercial_alert_rows(p_today=>p_today)) SELECT jsonb_build_object('total',(SELECT count(*) FROM alerts),'items',coalesce((SELECT jsonb_agg(to_jsonb(a) ORDER BY a.priority,a.valid_until NULLS LAST,a.id) FROM (SELECT * FROM alerts ORDER BY priority,valid_until NULLS LAST,id LIMIT p_limit) a),'[]'),'has_more',(SELECT count(*)>p_limit FROM alerts)) INTO result;
 RETURN result;
END $$;
REVOKE ALL ON FUNCTION public.tercis_commercial_alert_feed(date,integer) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.tercis_commercial_alert_feed(date,integer) TO authenticated;

CREATE FUNCTION public.tercis_commercial_operations(
 p_query text DEFAULT '',p_status text DEFAULT '',p_archived boolean DEFAULT false,
 p_company text DEFAULT '',p_assignee text DEFAULT '',p_date_from date DEFAULT NULL,
 p_date_to date DEFAULT NULL,p_validity text DEFAULT 'all',p_today date DEFAULT CURRENT_DATE,
 p_ids uuid[] DEFAULT '{}',p_margin_threshold numeric DEFAULT 20,p_stale_days integer DEFAULT 14
) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path='' AS $$
DECLARE financial boolean;result jsonb;n jsonb;
BEGIN
 IF p_ids IS NULL OR cardinality(p_ids)>5000 THEN RAISE EXCEPTION 'Invalid financial row selection' USING ERRCODE='22023';END IF;
 financial:=public.tercis_is_org_admin() OR EXISTS(SELECT 1 FROM public.profiles p WHERE p.id=auth.uid() AND p.active AND 'view_reports'=ANY(p.permissions));
 WITH scoped AS MATERIALIZED(SELECT * FROM public.tercis_commercial_scope(p_query,p_status,p_archived,p_company,p_assignee,p_date_from,p_date_to,p_validity,p_today)),
 totals AS (SELECT count(*) AS count,coalesce(sum(amount),0) AS total,
  coalesce(sum(amount) FILTER(WHERE status IN ('enviado','pedido_alteracoes') AND NOT expired),0) AS negotiation,
  coalesce(sum(amount) FILTER(WHERE status='aprovado' OR status IN ('em_execucao','concluido') AND NOT won),0) AS approved,
  coalesce(sum(amount) FILTER(WHERE won),0) AS accepted,coalesce(sum(amount) FILTER(WHERE status='rejeitado'),0) AS rejected,
  count(*) FILTER(WHERE status IN ('pendente_aprovacao','em_analise_tecnica')) AS pending,count(*) FILTER(WHERE expired) AS expired,
  count(*) FILTER(WHERE won) AS won_count,count(*) FILTER(WHERE status='rejeitado') AS rejected_count,count(*) FILTER(WHERE date IS NULL) AS undated,
  min(date) AS first_date,max(date) AS last_date FROM scoped),
 bounds AS (SELECT greatest(date_trunc('month',first_date),date_trunc('month',last_date)-interval '23 months')::date AS first_month,date_trunc('month',last_date)::date AS last_month FROM totals),
 months AS (SELECT m::date AS month FROM bounds,LATERAL generate_series(first_month,last_month,interval '1 month') m),
 trend AS (SELECT m.month,count(s.id) AS count,coalesce(sum(s.amount),0) AS total,coalesce(sum(s.amount) FILTER(WHERE s.won),0) AS accepted,coalesce(sum(s.amount) FILTER(WHERE s.status='rejeitado'),0) AS rejected FROM months m LEFT JOIN scoped s ON date_trunc('month',s.date)=m.month GROUP BY m.month),
 finance AS (SELECT coalesce(sum(net) FILTER(WHERE cost_confirmed),0) AS net,coalesce(sum(cost) FILTER(WHERE cost_confirmed),0) AS cost,count(*) FILTER(WHERE cost_confirmed) AS count,count(*) FILTER(WHERE NOT cost_confirmed) AS incomplete FROM scoped WHERE NOT expired AND status<>'rejeitado'),
 alerts AS MATERIALIZED(SELECT * FROM public.tercis_commercial_alert_rows(p_query,p_status,p_archived,p_company,p_assignee,p_date_from,p_date_to,p_validity,p_today,p_margin_threshold,p_stale_days))
 SELECT jsonb_build_object('schema',1,'as_of',p_today,'can_financial',financial,
  'metrics',jsonb_build_object('count',t.count,'total',t.total,'negotiation',t.negotiation,'approved',t.approved,'accepted',t.accepted,'rejected',t.rejected,'pending',t.pending,'expired',t.expired,'won_count',t.won_count,'rejected_count',t.rejected_count,'conversion',CASE WHEN t.won_count+t.rejected_count=0 THEN NULL ELSE round(100.0*t.won_count/(t.won_count+t.rejected_count),2) END),
  'financial',CASE WHEN financial THEN (SELECT jsonb_build_object('net',f.net,'cost',f.cost,'profit',f.net-f.cost,'count',f.count,'incomplete',f.incomplete,'margin',CASE WHEN f.net=0 THEN NULL ELSE round((f.net-f.cost)*100/f.net,2) END) FROM finance f) ELSE NULL END,
  'rows',CASE WHEN financial THEN coalesce((SELECT jsonb_object_agg(s.id::text,jsonb_build_object('net',s.net,'cost',s.cost,'profit',s.net-s.cost,'margin',s.margin)) FROM scoped s WHERE s.id=ANY(p_ids) AND s.cost_confirmed),'{}') ELSE '{}' END,
  'trend',jsonb_build_object('from',b.first_month,'to',b.last_month,'undated',t.undated,'limited',coalesce(t.first_date<b.first_month,false),'months',coalesce((SELECT jsonb_agg(jsonb_build_object('month',to_char(tr.month,'YYYY-MM'),'count',tr.count,'total',tr.total,'accepted',tr.accepted,'rejected',tr.rejected) ORDER BY tr.month) FROM trend tr),'[]')),
  'alerts',jsonb_build_object('total',(SELECT count(*) FROM alerts),'has_more',(SELECT count(*)>20 FROM alerts),'items',coalesce((SELECT jsonb_agg(to_jsonb(a) ORDER BY a.priority,a.valid_until NULLS LAST,a.id) FROM (SELECT * FROM alerts ORDER BY priority,valid_until NULLS LAST,id LIMIT 20) a),'[]')))
 INTO result FROM totals t CROSS JOIN bounds b;
 -- JSON numeric -> JS Number must preserve the decimal values. Never return
 -- plausible rounded money when the aggregate exceeds the transport precision.
 FOR n IN SELECT * FROM jsonb_path_query(result,'strict $.** ? (@.type() == "number")') LOOP
  IF (to_jsonb((n#>>'{}')::double precision)#>>'{}')::numeric IS DISTINCT FROM (n#>>'{}')::numeric THEN RAISE EXCEPTION 'Commercial aggregate exceeds exact JSON precision' USING ERRCODE='22023';END IF;
 END LOOP;
 RETURN result;
END $$;
REVOKE ALL ON FUNCTION public.tercis_commercial_operations(text,text,boolean,text,text,date,date,text,date,uuid[],numeric,integer) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.tercis_commercial_operations(text,text,boolean,text,text,date,date,text,date,uuid[],numeric,integer) TO authenticated;

NOTIFY pgrst,'reload schema';
COMMIT;
