BEGIN;
SET LOCAL ROLE authenticated;
SET LOCAL request.jwt.claim.sub='00000000-0000-4000-8000-000000000001';
DO $$
DECLARE h jsonb; lines jsonb; result record; q uuid=gen_random_uuid(); g uuid=gen_random_uuid();
BEGIN
 SELECT jsonb_agg(jsonb_build_object('id',gen_random_uuid(),'code','IND-'||n,'description','Industrial line '||n,'quantity',1,'unit_cost',12.3456,'margin',30,'discount',5)) INTO lines FROM generate_series(1,5000) n;
 h:=jsonb_build_object('id',q,'ref','INDUSTRIAL-QA','name','Industrial scale QA','status','rascunho','company_id','00000000-0000-4000-8000-000000000100','assigned_to',auth.uid(),'date',current_date,'valid_until',current_date+30,'version',1,'panels','[]'::jsonb,'studio',jsonb_build_object('schema',1,'groups',jsonb_build_array(jsonb_build_object('id',g,'name','Programação','kind','programming')),'assignments',jsonb_build_object(lines->0->>'id',g),'panel_specs','{}'::jsonb));
 SELECT * INTO result FROM public.save_quotation_studio(h,lines);
 IF (SELECT count(*) FROM public.budget_items WHERE budget_id=q)<>5000 THEN RAISE EXCEPTION 'Lost industrial lines';END IF;
 IF jsonb_array_length(public.tercis_quote_studio(q)->'items')<>5000 THEN RAISE EXCEPTION 'Truncated industrial read';END IF;
 h:=jsonb_set(h,'{version}',to_jsonb(result.version));
 BEGIN PERFORM public.save_quotation_studio(h,lines||jsonb_build_array(lines->0));RAISE EXCEPTION 'Over capacity accepted';EXCEPTION WHEN invalid_parameter_value THEN NULL;END;
 IF (SELECT count(*) FROM public.budget_items WHERE budget_id=q)<>5000 THEN RAISE EXCEPTION 'Failed save damaged lines';END IF;
 SELECT * INTO result FROM public.save_quotation_studio(h,lines);
 BEGIN PERFORM public.save_quotation_studio(h,lines);RAISE EXCEPTION 'Stale version accepted';EXCEPTION WHEN serialization_failure THEN NULL;END;
 h:=jsonb_set(h,'{version}',to_jsonb(result.version));
 h:=jsonb_set(h,'{studio,groups,0,kind}','"invalid-cost"');
 BEGIN PERFORM public.save_quotation_studio(h,lines);RAISE EXCEPTION 'Invalid cost kind accepted';EXCEPTION WHEN raise_exception THEN IF SQLERRM='Invalid cost kind accepted' THEN RAISE;END IF;END;
 IF (SELECT version FROM public.budgets WHERE id=q)<>result.version THEN RAISE EXCEPTION 'Rejected metadata changed version';END IF;
END $$;
ROLLBACK;
