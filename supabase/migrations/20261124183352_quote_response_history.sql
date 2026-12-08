-- The wrapper delegates authorization, locking, current-publication checks,
-- expiry checks and versioning to the existing transition function/triggers.
-- Definer is necessary solely to attach the reason to that transaction's audit
-- row; clients have no direct write access to audit_logs.
CREATE FUNCTION public.tercis_transition_quote(p_budget_id uuid,p_to text,p_expected_version integer,p_reason text DEFAULT '')
RETURNS TABLE(id uuid,version integer,status text)
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE changed record; reason text:=btrim(coalesce(p_reason,'')); actor public.profiles%ROWTYPE; b public.budgets%ROWTYPE; is_client boolean; audit_count integer;
BEGIN
 SELECT * INTO actor FROM public.profiles WHERE profiles.id=auth.uid() AND active;
 IF actor.id IS NULL OR NOT public.tercis_commercial_session_allowed() THEN RAISE EXCEPTION 'Sessão não autorizada.' USING ERRCODE='42501'; END IF;
 is_client:=coalesce(actor.role='client' OR actor.role='collaborator' AND actor.collaborator_type='client',false);
 IF length(reason)>2000 OR p_to IN ('rejeitado','pedido_alteracoes') AND reason='' THEN
  RAISE EXCEPTION 'Indique um motivo com até 2000 caracteres.' USING ERRCODE='22023';
 END IF;
 -- Validate completeness only after verifying ownership; no commercial values
 -- are returned or exposed in errors to a foreign actor.
 SELECT * INTO b FROM public.budgets WHERE budgets.id=p_budget_id FOR UPDATE;
 IF b.id IS NULL OR b.organization_id IS DISTINCT FROM actor.organization_id THEN RAISE EXCEPTION 'Sem acesso à proposta.' USING ERRCODE='42501'; END IF;
 IF NOT is_client AND actor.role='collaborator' AND b.created_by IS DISTINCT FROM actor.id AND b.assigned_to IS DISTINCT FROM actor.id THEN RAISE EXCEPTION 'Sem acesso à proposta.' USING ERRCODE='42501'; END IF;
 IF p_to IN ('pendente_aprovacao','aprovado','enviado') AND NOT is_client THEN
  IF b.company_id IS NULL OR NOT EXISTS(SELECT 1 FROM public.budget_items i WHERE i.budget_id=b.id)
   OR EXISTS(SELECT 1 FROM public.budget_items i WHERE i.budget_id=b.id AND (btrim(coalesce(i.description,''))='' OR i.quantity<=0 OR i.unit_cost IS NULL OR i.unit_cost<0))
   OR EXISTS(SELECT 1 FROM unnest(ARRAY['issuer_name','issuer_tax_id','issuer_address','payment_terms']) k WHERE btrim(coalesce(b.commercial_document->>k,''))='') THEN
   RAISE EXCEPTION 'Complete o cliente, os artigos, os custos e os dados comerciais antes de continuar.' USING ERRCODE='22023';
  END IF;
 END IF;
 SELECT * INTO changed FROM public.tercis_transition_budget(p_budget_id,p_to,p_expected_version);
 UPDATE public.audit_logs a SET metadata=a.metadata||jsonb_build_object('reason',reason,'client_response',is_client)
 WHERE a.entity_id=p_budget_id AND a.entity_type='budget' AND a.action='status_changed'
  AND a.actor_id=actor.id AND (a.metadata->>'version')::integer=changed.version;
 GET DIAGNOSTICS audit_count=ROW_COUNT;
 IF audit_count<>1 THEN RAISE EXCEPTION 'A resposta não foi registada. Nenhuma alteração foi confirmada.' USING ERRCODE='40001'; END IF;
 RETURN QUERY SELECT changed.id,changed.version,changed.status;
END $$;
REVOKE ALL ON FUNCTION public.tercis_transition_quote(uuid,text,integer,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.tercis_transition_quote(uuid,text,integer,text) TO authenticated;

-- Whitelisted public history only. No snapshots, item costs, private notes,
-- actor identities or unrelated companies can enter a customer response.
CREATE FUNCTION public.tercis_quote_history(p_budget_id uuid,p_before_time timestamptz DEFAULT NULL,p_before_key text DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE actor public.profiles%ROWTYPE; b public.budgets%ROWTYPE; is_client boolean; result jsonb;
BEGIN
 SELECT * INTO actor FROM public.profiles WHERE id=auth.uid() AND active;
 IF actor.id IS NULL OR NOT public.tercis_commercial_session_allowed() THEN RAISE EXCEPTION 'Sessão não autorizada.' USING ERRCODE='42501'; END IF;
 SELECT * INTO b FROM public.budgets WHERE id=p_budget_id;
 IF b.id IS NULL OR b.organization_id IS DISTINCT FROM actor.organization_id THEN RAISE EXCEPTION 'Sem acesso à proposta.' USING ERRCODE='42501'; END IF;
 is_client:=coalesce(actor.role='client' OR actor.role='collaborator' AND actor.collaborator_type='client',false);
 IF is_client THEN
  IF actor.company_id IS NULL OR NOT EXISTS(SELECT 1 FROM public.budget_versions v WHERE v.budget_id=b.id AND v.snapshot->>'snapshot_kind'='sent_quote' AND (v.snapshot->'budget'->>'company_id')::uuid=actor.company_id) THEN RAISE EXCEPTION 'Sem proposta publicada para este cliente.' USING ERRCODE='42501'; END IF;
 ELSIF NOT coalesce(actor.role IN ('admin','company_admin') OR (actor.role='collaborator' AND actor.collaborator_type='internal' AND (b.created_by IS NOT DISTINCT FROM actor.id OR b.assigned_to IS NOT DISTINCT FROM actor.id)),false) THEN
  RAISE EXCEPTION 'Sem acesso ao histórico.' USING ERRCODE='42501';
 END IF;
 IF (p_before_time IS NULL)<>(p_before_key IS NULL) THEN RAISE EXCEPTION 'Cursor inválido.' USING ERRCODE='22023'; END IF;
 WITH events AS (
  SELECT 'v:'||v.id::text AS key,v.created_at,'publication'::text AS kind,v.version,NULL::text AS from_status,'enviado'::text AS to_status,''::text AS reason
  FROM public.budget_versions v WHERE v.budget_id=b.id AND v.snapshot->>'snapshot_kind'='sent_quote'
   AND (NOT is_client OR (v.snapshot->'budget'->>'company_id')::uuid=actor.company_id)
  UNION ALL
  SELECT 'a:'||a.id::text,a.created_at,'transition',(a.metadata->>'version')::integer,a.metadata->>'from',a.metadata->>'to',coalesce(a.metadata->>'reason','')
  FROM public.audit_logs a WHERE a.entity_type='budget' AND a.entity_id=b.id AND a.action='status_changed'
   AND a.metadata->>'to'<>'enviado'
   AND (NOT is_client OR a.company_id=actor.company_id AND (
    a.metadata->>'from'='enviado' AND a.metadata->>'to' IN ('aceite','rejeitado','pedido_alteracoes','expirado')
    OR a.metadata->>'from' IN ('aceite','em_execucao') AND a.metadata->>'to' IN ('em_execucao','concluido'))
    AND EXISTS(SELECT 1 FROM public.budget_versions v WHERE v.budget_id=b.id AND v.snapshot->>'snapshot_kind'='sent_quote' AND (v.snapshot->'budget'->>'company_id')::uuid=actor.company_id AND v.created_at<=a.created_at))
 ), remaining AS (
  SELECT * FROM events e WHERE p_before_time IS NULL OR (e.created_at,e.key)<(p_before_time,p_before_key)
 ), page AS (SELECT * FROM remaining ORDER BY created_at DESC,key DESC LIMIT 30)
 SELECT jsonb_build_object('events',coalesce((SELECT jsonb_agg(to_jsonb(p) ORDER BY p.created_at DESC,p.key DESC) FROM page p),'[]'::jsonb),'has_more',(SELECT count(*) FROM remaining)>30) INTO result;
 RETURN result;
END $$;
REVOKE ALL ON FUNCTION public.tercis_quote_history(uuid,timestamptz,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.tercis_quote_history(uuid,timestamptz,text) TO authenticated;
