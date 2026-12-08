BEGIN;
SET LOCAL ROLE authenticated;
SET LOCAL request.jwt.claim.sub='00000000-0000-4000-8000-000000000001';
SET LOCAL request.jwt.claims='{"aal":"aal2"}';
DO $$
DECLARE summary jsonb; page jsonb; exported jsonb; cursor jsonb; seen uuid[]; row jsonb;
DECLARE sort_key text; expected integer; actual integer; amount numeric; previous numeric; attempt integer;
DECLARE quote_id uuid; header jsonb;
BEGIN
 -- More than one page; tied values, names and dates exercise the UUID tie-break.
 FOR n IN 1..107 LOOP
  quote_id:=gen_random_uuid();
  header:=jsonb_build_object('id',quote_id,'name','Workspace regression '||n,'status','rascunho','version',1,
   'date',CURRENT_DATE-(n%3),'valid_until',CURRENT_DATE+(n%10),'include_tax',true,'tax_rate',23,
   'company_id','00000000-0000-4000-8000-000000000100');
  PERFORM public.save_budget_atomic_with_ref(header,jsonb_build_array(jsonb_build_object('id',gen_random_uuid(),
   'description','Line','quantity',2,'unit_cost',10+(n%5),'margin',20,'discount',5)));
 END LOOP;
 summary:=public.tercis_dashboard_summary();
 SELECT count(*) INTO expected FROM public.budgets WHERE archived_at IS NULL AND NOT is_example;
 IF (summary->>'quote_count')::integer<>expected THEN RAISE EXCEPTION 'Dashboard partial total'; END IF;
 SELECT sum(value::integer) INTO actual FROM jsonb_each_text(summary->'by_status');
 IF actual<>expected OR jsonb_array_length(summary->'recent')<>7 THEN RAISE EXCEPTION 'Dashboard inconsistent scope'; END IF;
 SELECT count(*) INTO expected FROM public.budgets WHERE archived_at IS NULL AND NOT is_example
  AND valid_until BETWEEN CURRENT_DATE AND CURRENT_DATE+7 AND status IN ('rascunho','pendente_aprovacao','em_analise_tecnica','aprovado','enviado','pedido_alteracoes');
 page:=public.tercis_budget_workspace_page(p_validity=>'soon');
 IF (page->>'total')::integer<>expected OR (summary->>'expiring_count')::integer<>expected THEN RAISE EXCEPTION 'Shortcut mismatch'; END IF;
 page:=public.tercis_budget_workspace_page(p_query=>'no-such-budget-workspace');
 IF (page->>'total')::integer<>0 OR jsonb_array_length(page->'items')<>0 OR (page->>'has_more')::boolean THEN RAISE EXCEPTION 'Invalid empty page'; END IF;
 FOREACH sort_key IN ARRAY ARRAY['date_desc','date_asc','value_desc','value_asc','client_asc','client_desc','validity_asc','validity_desc'] LOOP
  cursor:=NULL;seen:='{}';previous:=NULL;attempt:=0;
  LOOP
   page:=public.tercis_budget_workspace_page(p_query=>'Workspace regression',p_sort=>sort_key,p_after=>cursor,p_page_size=>13);
   IF (page->>'total')::integer<>107 THEN RAISE EXCEPTION 'Filtered total mismatch'; END IF;
   FOR row IN SELECT value FROM jsonb_array_elements(page->'items') LOOP
    IF (row->>'id')::uuid=ANY(seen) THEN RAISE EXCEPTION 'Duplicate cursor row %',sort_key; END IF;
    seen:=array_append(seen,(row->>'id')::uuid);
    IF sort_key LIKE 'value_%' THEN
     SELECT r.amount INTO amount FROM public.tercis_budget_workspace_rows(p_query=>'Workspace regression') r WHERE r.id=(row->>'id')::uuid;
     IF previous IS NOT NULL AND (sort_key='value_desc' AND amount>previous OR sort_key='value_asc' AND amount<previous) THEN RAISE EXCEPTION 'Wrong financial sort'; END IF;
     previous:=amount;
    END IF;
   END LOOP;
   EXIT WHEN NOT (page->>'has_more')::boolean;
   cursor:=page->'next';attempt:=attempt+1;
   IF attempt>20 THEN RAISE EXCEPTION 'Cursor did not advance'; END IF;
  END LOOP;
  IF cardinality(seen)<>107 THEN RAISE EXCEPTION 'Truncated traversal %',sort_key; END IF;
  exported:=public.tercis_budget_workspace_export(p_query=>'Workspace regression',p_sort=>sort_key);
  IF jsonb_array_length(exported)<>107 THEN RAISE EXCEPTION 'Export truncated'; END IF;
 END LOOP;
 page:=public.tercis_budget_workspace_page(p_query=>'Workspace regression',p_company=>'00000000-0000-4000-8000-000000000100',p_assignee=>'none',p_date_from=>CURRENT_DATE,p_date_to=>CURRENT_DATE,p_validity=>'soon');
 exported:=public.tercis_budget_workspace_export(p_query=>'Workspace regression',p_company=>'00000000-0000-4000-8000-000000000100',p_assignee=>'none',p_date_from=>CURRENT_DATE,p_date_to=>CURRENT_DATE,p_validity=>'soon');
 IF (page->>'total')::integer<>jsonb_array_length(exported) OR jsonb_array_length(exported)=0 THEN RAISE EXCEPTION 'Combined filters/export mismatch'; END IF;
 IF EXISTS(SELECT 1 FROM public.tercis_budget_workspace_rows() r JOIN public.budgets b ON b.id=r.id WHERE b.organization_id<>public.tercis_current_organization_id()) THEN RAISE EXCEPTION 'Tenant leak'; END IF;
 BEGIN
  PERFORM public.tercis_budget_workspace_page(p_date_from=>CURRENT_DATE,p_date_to=>CURRENT_DATE-1);
  RAISE EXCEPTION 'Invalid dates accepted';
 EXCEPTION WHEN SQLSTATE '22023' THEN NULL; END;
END $$;
ROLLBACK;

BEGIN;
SET LOCAL ROLE authenticated;
SET LOCAL request.jwt.claim.sub='00000000-0000-4000-8000-000000000004';
DO $$ BEGIN
 BEGIN PERFORM public.tercis_dashboard_summary();RAISE EXCEPTION 'Client read internal dashboard';EXCEPTION WHEN insufficient_privilege THEN NULL;END;
 BEGIN PERFORM public.tercis_budget_workspace_page();RAISE EXCEPTION 'Client read internal search';EXCEPTION WHEN insufficient_privilege THEN NULL;END;
 BEGIN PERFORM public.tercis_budget_workspace_export();RAISE EXCEPTION 'Client exported costs';EXCEPTION WHEN insufficient_privilege THEN NULL;END;
END $$;
ROLLBACK;
SELECT 'Dashboard and budget workspace regression PASSED' AS result;
