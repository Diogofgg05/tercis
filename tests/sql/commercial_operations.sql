BEGIN;
SET LOCAL ROLE authenticated;
SET LOCAL request.jwt.claim.sub='00000000-0000-4000-8000-000000000001';
SET LOCAL request.jwt.claims='{"aal":"aal2"}';
DO $$
DECLARE q uuid;h jsonb;v integer;n integer;op jsonb;page jsonb;row_ids uuid[];expected numeric;alert_id uuid;
BEGIN
 FOR n IN 0..269 LOOP
  q:=gen_random_uuid();
  h:=jsonb_build_object('id',q,'name','Operations QA '||n||' '||repeat('industrial ',15),'status','rascunho','version',1,
   'company_id','00000000-0000-4000-8000-000000000100','assigned_to','00000000-0000-4000-8000-000000000003',
   'date',current_date-(n%3)*31,'valid_until',current_date+20,'include_tax',true,'tax_rate',23,
   'commercial_document',jsonb_build_object('issuer_name','SQL QA','issuer_tax_id','PT500000001','issuer_address','Private lab','payment_terms','30 days'));
  PERFORM public.save_budget_commercial(h,jsonb_build_array(jsonb_build_object('id',gen_random_uuid(),'description','Industrial line','quantity',1,'unit_cost',CASE WHEN n=0 THEN 1000000000.01 ELSE 100 END,'margin',10,'discount',0)));
  IF n%9<>0 THEN
   SELECT version INTO v FROM public.tercis_transition_quote(q,'pendente_aprovacao',1);
   IF n%9=2 THEN PERFORM public.tercis_transition_quote(q,'em_analise_tecnica',v);
   ELSIF n%9=6 THEN PERFORM public.tercis_transition_quote(q,'rejeitado',v,'Commercial rejection');
   ELSIF n%9=7 THEN PERFORM public.tercis_transition_quote(q,'pedido_alteracoes',v,'Technical changes requested');
   ELSIF n%9 IN (3,4,5,8) THEN
    SELECT version INTO v FROM public.tercis_transition_quote(q,'aprovado',v);
    IF n%9 IN (4,5) THEN
     SELECT version INTO v FROM public.tercis_transition_quote(q,'enviado',v);
     IF n%9=5 THEN
      PERFORM set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000004',true);
      PERFORM public.tercis_transition_quote(q,'aceite',v);
      PERFORM set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000001',true);
     ELSIF alert_id IS NULL THEN alert_id:=q;END IF;
    ELSIF n%9=8 THEN PERFORM public.tercis_transition_quote(q,'em_execucao',v);END IF;
   END IF;
  END IF;
 END LOOP;
 page:=public.tercis_budget_workspace_page(p_query=>'Operations QA',p_page_size=>13);
 SELECT array_agg((value->>'id')::uuid) INTO row_ids FROM jsonb_array_elements(page->'items');
 op:=public.tercis_commercial_operations(p_query=>'Operations QA',p_today=>current_date+15,p_ids=>row_ids);
 SELECT sum(amount) INTO expected FROM public.tercis_budget_workspace_rows(p_query=>'Operations QA');
 IF (op#>>'{metrics,count}')::int<>270 OR (op#>>'{metrics,total}')::numeric<>expected OR (op#>>'{metrics,won_count}')::int<>30 OR (op#>>'{metrics,rejected_count}')::int<>30 OR (op#>>'{metrics,conversion}')::numeric<>50 THEN RAISE EXCEPTION 'Wrong complete metrics: %',op->'metrics';END IF;
 IF (op#>>'{metrics,pending}')::int<>60 OR (op#>>'{metrics,approved}')::numeric<>60*135.3 OR (op#>>'{metrics,accepted}')::numeric<>30*135.3 OR (op#>>'{metrics,rejected}')::numeric<>30*135.3 THEN RAISE EXCEPTION 'Approval confused with acceptance: %',op->'metrics';END IF;
 IF (SELECT count(*) FROM jsonb_object_keys(op->'rows'))<>13 THEN RAISE EXCEPTION 'Financial rows not bounded to loaded IDs';END IF;
 IF (op#>>'{financial,count}')::int<>240 OR (op#>>'{financial,incomplete}')::int<>0 OR (op->>'can_financial')::boolean IS NOT TRUE THEN RAISE EXCEPTION 'Financial cohort mismatch: %',op->'financial';END IF;
 IF (op#>>'{alerts,total}')::int<>150 OR jsonb_array_length(op#>'{alerts,items}')<>20 OR (op#>>'{alerts,has_more}')::boolean IS NOT TRUE THEN RAISE EXCEPTION 'Alerts partial or duplicated: %',op->'alerts';END IF;
 IF NOT EXISTS(SELECT 1 FROM public.tercis_commercial_alert_rows(p_query=>'Operations QA',p_today=>current_date+15) a WHERE a.id=alert_id AND a.reasons @> '[{"kind":"expiring"},{"kind":"no_response"},{"kind":"low_margin"}]') THEN RAISE EXCEPTION 'Combined alert reasons missing';END IF;
 op:=public.tercis_commercial_operations(p_query=>'Operations QA',p_status=>'aceite',p_company=>'00000000-0000-4000-8000-000000000100',p_assignee=>'00000000-0000-4000-8000-000000000003',p_date_from=>current_date,p_date_to=>current_date);
 IF (op#>>'{metrics,count}')::int<>0 THEN RAISE EXCEPTION 'Combined date filters ignored';END IF;
 op:=public.tercis_commercial_operations(p_query=>'Operations QA',p_status=>'aceite');
 IF (op#>>'{metrics,count}')::int<>30 OR (op#>>'{metrics,conversion}')::numeric<>100 THEN RAISE EXCEPTION 'Status filters ignored';END IF;
 IF (SELECT sum((value->>'count')::int) FROM jsonb_array_elements(op#>'{trend,months}'))<>30 THEN RAISE EXCEPTION 'Monthly cohort mismatch';END IF;
 op:=public.tercis_commercial_operations(p_query=>'impossible-operations-query');
 IF (op#>>'{metrics,count}')::int<>0 OR op#>'{metrics,conversion}'<>'null'::jsonb OR op#>'{trend,limited}'<>'false'::jsonb THEN RAISE EXCEPTION 'Invalid empty aggregate';END IF;
 -- An explicitly unconfirmed cost must survive persistence and never inflate
 -- estimated profitability or pass a workflow transition after reloading.
 q:=gen_random_uuid();h:=h||jsonb_build_object('id',q,'name','Unconfirmed operations cost','version',1);
 PERFORM public.save_quotation_cost_confirmation(h,jsonb_build_array(jsonb_build_object('id',gen_random_uuid(),'description','Unknown acquisition cost','quantity',1,'unit_cost',0,'unit_sale',500,'price_pending',true)));
 IF NOT EXISTS(SELECT 1 FROM public.budget_items WHERE budget_id=q AND price_pending) OR (public.tercis_quote_studio(q)#>>'{items,0,price_pending}')::boolean IS NOT TRUE THEN RAISE EXCEPTION 'Pending cost lost after reload';END IF;
 op:=public.tercis_commercial_operations(p_query=>'Unconfirmed operations cost',p_ids=>ARRAY[q]);
 IF (op#>>'{financial,incomplete}')::int<>1 OR (op#>>'{financial,count}')::int<>0 OR op->'rows'<>'{}'::jsonb OR (op#>>'{financial,profit}')::numeric<>0 THEN RAISE EXCEPTION 'Unknown cost invented profit: %',op;END IF;
 BEGIN PERFORM public.tercis_transition_quote(q,'pendente_aprovacao',1);RAISE EXCEPTION 'Pending cost submitted';EXCEPTION WHEN SQLSTATE '22023' THEN NULL;END;
 -- Privileged fixtures create provider outcomes, never fabricated UI delivery.
 PERFORM set_config('tercis.qa.alert_id',alert_id::text,true);
END $$;
RESET ROLE;
INSERT INTO public.quote_email_outbox(organization_id,budget_id,published_version,recipient_email,state,created_at)
 SELECT organization_id,id,version,'old-failure@example.test','failed',now()-interval '1 minute' FROM public.budgets WHERE id=current_setting('tercis.qa.alert_id')::uuid;
SET LOCAL ROLE authenticated;
DO $$ BEGIN
 IF NOT EXISTS(SELECT 1 FROM public.tercis_commercial_alert_rows(p_today=>current_date+15) WHERE id=current_setting('tercis.qa.alert_id')::uuid AND reasons @> '[{"kind":"delivery_failed"}]') THEN RAISE EXCEPTION 'Real delivery failure absent';END IF;
END $$;
RESET ROLE;
INSERT INTO public.quote_email_outbox(organization_id,budget_id,published_version,recipient_email,state,created_at)
 SELECT organization_id,id,version,'new-delivery@example.test','delivered',now() FROM public.budgets WHERE id=current_setting('tercis.qa.alert_id')::uuid;
SET LOCAL ROLE authenticated;
DO $$ BEGIN
 IF NOT EXISTS(SELECT 1 FROM public.tercis_commercial_alert_rows(p_today=>current_date+15) WHERE id=current_setting('tercis.qa.alert_id')::uuid AND reasons @> '[{"kind":"delivery_failed"}]') THEN RAISE EXCEPTION 'Delivery to B hides unresolved failure to A';END IF;
END $$;
RESET ROLE;
UPDATE public.quote_email_outbox SET state='delivered' WHERE budget_id=current_setting('tercis.qa.alert_id')::uuid;
SET LOCAL ROLE authenticated;
DO $$ BEGIN
 IF EXISTS(SELECT 1 FROM public.tercis_commercial_alert_rows(p_today=>current_date+15) WHERE id=current_setting('tercis.qa.alert_id')::uuid AND reasons @> '[{"kind":"delivery_failed"}]') THEN RAISE EXCEPTION 'Recovered delivery still raises failure';END IF;
END $$;
SET LOCAL request.jwt.claim.sub='00000000-0000-4000-8000-000000000003';
SET LOCAL request.jwt.claims='{"aal":"aal1"}';
DO $$ DECLARE op jsonb;BEGIN
 op:=public.tercis_commercial_operations(p_query=>'Operations QA');
 IF (op#>>'{metrics,count}')::int<>270 OR op->'financial'<>'null'::jsonb OR op->'rows'<>'{}'::jsonb OR (op->>'can_financial')::boolean THEN RAISE EXCEPTION 'Worker financial leakage: %',op;END IF;
 IF EXISTS(SELECT 1 FROM jsonb_array_elements(op#>'{alerts,items}') a WHERE a->'reasons' @> '[{"kind":"low_margin"}]') THEN RAISE EXCEPTION 'Private margin leaked through alert';END IF;
END $$;
SET LOCAL request.jwt.claim.sub='00000000-0000-4000-8000-000000000007';
SET LOCAL request.jwt.claims='{"aal":"aal2"}';
DO $$ DECLARE op jsonb;BEGIN
 op:=public.tercis_commercial_operations(p_query=>'Operations QA');
 IF (op#>>'{metrics,count}')::int<>0 THEN RAISE EXCEPTION 'Cross tenant metrics leaked';END IF;
END $$;
SET LOCAL request.jwt.claim.sub='00000000-0000-4000-8000-000000000004';
DO $$ BEGIN
 BEGIN PERFORM public.tercis_commercial_operations();RAISE EXCEPTION 'Customer saw operations';EXCEPTION WHEN insufficient_privilege THEN NULL;END;
 BEGIN PERFORM public.tercis_commercial_alert_feed();RAISE EXCEPTION 'Customer saw internal alerts';EXCEPTION WHEN insufficient_privilege THEN NULL;END;
END $$;
SET LOCAL request.jwt.claim.sub='00000000-0000-4000-8000-000000000002';
DO $$ BEGIN
 BEGIN PERFORM public.tercis_commercial_operations();RAISE EXCEPTION 'Inactive account saw operations';EXCEPTION WHEN insufficient_privilege THEN NULL;END;
END $$;
SET LOCAL request.jwt.claim.sub='00000000-0000-4000-8000-000000000001';
SET LOCAL request.jwt.claims='{"aal":"aal1"}';
DO $$ BEGIN
 BEGIN PERFORM public.tercis_commercial_operations();RAISE EXCEPTION 'Manager bypassed MFA';EXCEPTION WHEN insufficient_privilege THEN NULL;END;
END $$;
RESET ROLE;
SET LOCAL ROLE anon;
DO $$ BEGIN
 BEGIN PERFORM public.tercis_commercial_operations();RAISE EXCEPTION 'Anonymous operations exposed';EXCEPTION WHEN insufficient_privilege THEN NULL;END;
END $$;
ROLLBACK;
SELECT 'Commercial operations: full metrics, decisions, alerts, paging, role and tenant isolation PASSED' AS result;
