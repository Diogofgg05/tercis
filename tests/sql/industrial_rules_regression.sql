BEGIN;
SET LOCAL ROLE authenticated;
SET LOCAL request.jwt.claim.sub='00000000-0000-4000-8000-000000000001';
DO $$
DECLARE q uuid=gen_random_uuid();a uuid=gen_random_uuid();b uuid=gen_random_uuid();h jsonb;items jsonb;receipt record;v integer=1;n integer;f jsonb;
BEGIN
 INSERT INTO public.industrial_commercial_rules(scope,scope_key,minimum_margin) VALUES('category','Cables',20);
 INSERT INTO public.industrial_commercial_rules(scope,scope_key,maximum_discount,required_stages) VALUES('product','BrandA|RULE-PART',5,ARRAY['commercial']);
 h:=jsonb_build_object('id',q,'name','Scoped policy QA','status','rascunho','version',1,'company_id','00000000-0000-4000-8000-000000000100','date',current_date,'valid_until',current_date+30,'commercial_document',jsonb_build_object('issuer_name','SQL QA','issuer_tax_id','PT500000001','issuer_address','Private lab','payment_terms','30 days'));
 FOR n IN 1..3 LOOP
  items:=jsonb_build_array(jsonb_build_object('id',a,'description','Ruled component','reference','RULE-PART','brand','BrandA','category','Cables','quantity',1,'unit_cost',100,'margin',CASE WHEN n=1 THEN 20 ELSE 100 END,'discount',CASE WHEN n=1 THEN 0 WHEN n=2 THEN 6 ELSE 5 END),jsonb_build_object('id',b,'description','Other brand, no applicable discount rule','reference','RULE-PART','brand','BrandB','category','Other','quantity',1,'unit_cost',1,'margin',0,'discount',50));
  SELECT * INTO receipt FROM public.save_budget_commercial(h||jsonb_build_object('version',v),items);h:=h||jsonb_build_object('ref',receipt.ref);
  SELECT version INTO v FROM public.tercis_transition_quote(q,'pendente_aprovacao',receipt.version);
  IF n<3 THEN
   BEGIN PERFORM public.tercis_transition_budget(q,'aprovado',v);RAISE EXCEPTION 'Scoped margin/discount policy bypassed on attempt %',n;EXCEPTION WHEN insufficient_privilege THEN NULL;END;
   SELECT version INTO v FROM public.tercis_transition_quote(q,'pedido_alteracoes',v,'Revise scoped commercial terms');
   SELECT version INTO v FROM public.tercis_transition_quote(q,'rascunho',v);
  END IF;
 END LOOP;
 PERFORM public.tercis_review_industrial_quote(q,v,'commercial','approve','First review round');
 -- An unchanged resubmission must not reuse approvals from an older round.
 SELECT version INTO v FROM public.tercis_transition_quote(q,'pedido_alteracoes',v,'Revalidate unchanged commercial content');
 SELECT version INTO v FROM public.tercis_transition_quote(q,'rascunho',v);
 SELECT * INTO receipt FROM public.save_budget_commercial(h||jsonb_build_object('version',v),items);
 SELECT version INTO v FROM public.tercis_transition_quote(q,'pendente_aprovacao',receipt.version);
 BEGIN PERFORM public.tercis_transition_quote(q,'aprovado',v);RAISE EXCEPTION 'Old-round approval reused';EXCEPTION WHEN insufficient_privilege THEN NULL;END;
 PERFORM public.tercis_review_industrial_quote(q,v,'commercial','approve','New independent review round');
 PERFORM public.tercis_transition_quote(q,'aprovado',v);
 f:=public.tercis_industrial_financials(q);
 IF (f->>'net')::numeric<>190.5 OR (f->>'costs')::numeric<>101 THEN RAISE EXCEPTION 'Scope leaked to unrelated brand/category: %',f;END IF;
END $$;
ROLLBACK;
