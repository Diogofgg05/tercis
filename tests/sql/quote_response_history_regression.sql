BEGIN;
SET LOCAL ROLE authenticated;
SET LOCAL request.jwt.claim.sub='00000000-0000-4000-8000-000000000001';
SET LOCAL request.jwt.claims='{"aal":"aal2"}';
DO $$ DECLARE q uuid; v integer; BEGIN
 FOR n IN 1..3 LOOP
  q:=('00000000-0000-4000-8000-'||lpad((9800+n)::text,12,'0'))::uuid;
  SELECT version INTO v FROM public.save_budget_commercial(jsonb_build_object('id',q,'name','Response test','status','rascunho','version',1,'date',CURRENT_DATE,'valid_until',CURRENT_DATE+30,'company_id','00000000-0000-4000-8000-000000000100','notes','SECRET_INTERNAL_NOTE','commercial_document',jsonb_build_object('issuer_name','Issuer','issuer_tax_id','PT123456789','issuer_address','Street','payment_terms','30 days')),
   jsonb_build_array(jsonb_build_object('id',gen_random_uuid(),'description','Product','quantity',1,'unit_cost',10,'margin',20,'discount',0)));
  SELECT version INTO v FROM public.tercis_transition_quote(q,'pendente_aprovacao',v);
  SELECT version INTO v FROM public.tercis_transition_quote(q,'aprovado',v);
  PERFORM public.tercis_transition_quote(q,'enviado',v);
 END LOOP;
END $$;
SET LOCAL request.jwt.claim.sub='00000000-0000-4000-8000-000000000004';
SET LOCAL request.jwt.claims='{"aal":"aal1"}';
DO $$ DECLARE q uuid; feed jsonb; h jsonb; v integer; outcome text; response record; BEGIN
 FOR n IN 1..3 LOOP
  q:=('00000000-0000-4000-8000-'||lpad((9800+n)::text,12,'0'))::uuid;
  outcome:=(ARRAY['aceite','rejeitado','pedido_alteracoes'])[n];
  SELECT value INTO feed FROM jsonb_array_elements(public.tercis_client_quote_feed()) WHERE value->>'id'=q::text;
  v:=(feed->>'version')::integer;
  IF feed IS NULL OR (feed->>'can_respond')::boolean IS DISTINCT FROM true THEN RAISE EXCEPTION 'Published proposal unavailable'; END IF;
  h:=public.tercis_quote_history(q);
  IF jsonb_array_length(h->'events')<>1 OR h::text LIKE '%SECRET_INTERNAL_NOTE%' OR h::text LIKE '%unit_cost%' OR h::text LIKE '%pendente_aprovacao%' OR h::text LIKE '%aprovado%' THEN RAISE EXCEPTION 'Private history leaked: %',h; END IF;
  IF n>1 THEN
   BEGIN PERFORM public.tercis_transition_quote(q,outcome,v,'');RAISE EXCEPTION 'Empty reason accepted';EXCEPTION WHEN SQLSTATE '22023' THEN NULL;END;
   BEGIN PERFORM public.tercis_transition_quote(q,outcome,v,repeat('x',2001));RAISE EXCEPTION 'Long reason accepted';EXCEPTION WHEN SQLSTATE '22023' THEN NULL;END;
  END IF;
  SELECT * INTO response FROM public.tercis_transition_quote(q,outcome,v,CASE WHEN n=1 THEN '' ELSE 'Please revise the delivery date' END);
  IF response.version<>v+1 OR response.status<>outcome THEN RAISE EXCEPTION 'Wrong confirmation'; END IF;
  h:=public.tercis_quote_history(q);
  IF jsonb_array_length(h->'events')<>2 OR n>1 AND h::text NOT LIKE '%Please revise the delivery date%' THEN RAISE EXCEPTION 'Response/reason absent from history'; END IF;
  BEGIN PERFORM public.tercis_transition_quote(q,outcome,v,'Retry');RAISE EXCEPTION 'Stale reply accepted';EXCEPTION WHEN SQLSTATE '40001' THEN NULL;END;
 END LOOP;
 BEGIN PERFORM public.tercis_quote_history('00000000-0000-4000-8000-000000000280');RAISE EXCEPTION 'Foreign history accessible';EXCEPTION WHEN insufficient_privilege THEN NULL;END;
END $$;
SET LOCAL request.jwt.claim.sub='00000000-0000-4000-8000-000000000011';
DO $$ BEGIN
 BEGIN PERFORM public.tercis_quote_history('00000000-0000-4000-8000-000000009801');RAISE EXCEPTION 'Other customer history accessible';EXCEPTION WHEN insufficient_privilege THEN NULL;END;
END $$;
SET LOCAL request.jwt.claim.sub='00000000-0000-4000-8000-000000000001';
DO $$ BEGIN
 BEGIN PERFORM public.tercis_quote_history('00000000-0000-4000-8000-000000009801');RAISE EXCEPTION 'AAL1 admin read history';EXCEPTION WHEN insufficient_privilege THEN NULL;END;
END $$;
RESET ROLE;
DO $$ BEGIN
 IF has_function_privilege('anon','public.tercis_transition_quote(uuid,text,integer,text)','EXECUTE') OR has_function_privilege('anon','public.tercis_quote_history(uuid,timestamptz,text)','EXECUTE') THEN RAISE EXCEPTION 'Anonymous RPC access'; END IF;
END $$;
ROLLBACK;
SELECT 'Published quote responses, reasons and redacted history PASSED' AS result;
