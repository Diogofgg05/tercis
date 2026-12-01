BEGIN;
SET LOCAL ROLE authenticated;
SET LOCAL request.jwt.claim.sub='00000000-0000-4000-8000-000000000001';
SET LOCAL request.jwt.claims='{"aal":"aal2"}';
DO $$
DECLARE q uuid;first_quote uuid;header jsonb;v integer;page jsonb;entry jsonb;ids uuid[]:='{}';before_time timestamptz;before_id uuid;n integer;found integer:=0;
BEGIN
 FOR n IN 1..507 LOOP
  q:=gen_random_uuid();IF n=1 THEN first_quote:=q;END IF;
  header:=jsonb_build_object('id',q,'name',CASE WHEN n=1 THEN 'Exact 10% A_B! test' ELSE 'Portal pagination '||n END,'status','rascunho','version',1,
   'date',CURRENT_DATE,'valid_until',CURRENT_DATE+30,'company_id','00000000-0000-4000-8000-000000000100',
   'commercial_document',jsonb_build_object('issuer_name','Issuer','issuer_tax_id','PT500000001','issuer_address','Street','payment_terms','30 days'));
  PERFORM public.save_budget_commercial(header,jsonb_build_array(jsonb_build_object('id',gen_random_uuid(),'description','Published line','quantity',1,'unit_cost',10,'margin',30,'discount',10)));
  SELECT version INTO v FROM public.tercis_transition_quote(q,'pendente_aprovacao',1);
  SELECT version INTO v FROM public.tercis_transition_quote(q,'aprovado',v);
  PERFORM public.tercis_transition_quote(q,'enviado',v);
 END LOOP;
 IF (SELECT count(*) FROM public.tercis_budget_workspace_rows(p_query=>'%'))<>1 THEN RAISE EXCEPTION 'Percent search is not literal';END IF;
 IF (SELECT count(*) FROM public.tercis_budget_workspace_rows(p_query=>'A_B!'))<>1 THEN RAISE EXCEPTION 'Underscore or escape search is not literal';END IF;
 PERFORM set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000004',true);
 LOOP
  page:=public.tercis_client_quote_page(before_time,before_id,37);
  IF jsonb_array_length(page->'items')>37 THEN RAISE EXCEPTION 'Page limit ignored';END IF;
  FOR entry IN SELECT value FROM jsonb_array_elements(page->'items') LOOP
   IF (entry->>'id')::uuid=ANY(ids) THEN RAISE EXCEPTION 'Repeated cursor record';END IF;
   ids:=array_append(ids,(entry->>'id')::uuid);
   IF entry->>'name'='Exact 10% A_B! test' OR entry->>'name' LIKE 'Portal pagination %' THEN found:=found+1;END IF;
   IF EXISTS(SELECT 1 FROM jsonb_array_elements(entry->'items') item WHERE item ?| ARRAY['unit_cost','margin','discount','notes']) THEN RAISE EXCEPTION 'Private pricing leaked';END IF;
  END LOOP;
  EXIT WHEN NOT (page->>'has_more')::boolean;
  before_time:=(page->'next'->>'created_at')::timestamptz;before_id:=(page->'next'->>'id')::uuid;
 END LOOP;
 IF found<>507 THEN RAISE EXCEPTION 'Portal history truncated: %',found;END IF;
 IF public.tercis_client_quote(first_quote)->>'id' IS DISTINCT FROM first_quote::text THEN RAISE EXCEPTION 'Direct published lookup failed';END IF;
 IF jsonb_array_length(public.tercis_client_quote_feed())<>cardinality(ids) THEN RAISE EXCEPTION 'Legacy feed still truncates';END IF;
 PERFORM set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000005',true);
 BEGIN
  IF public.tercis_client_quote(first_quote) IS NOT NULL THEN RAISE EXCEPTION 'Foreign customer read published quote';END IF;
 EXCEPTION WHEN insufficient_privilege THEN NULL;
 END;
END $$;
ROLLBACK;
SELECT '507 published records, stable pagination, direct reads, literal search and redaction PASSED' AS result;
