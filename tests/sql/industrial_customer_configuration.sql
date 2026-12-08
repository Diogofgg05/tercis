BEGIN;
SET LOCAL ROLE authenticated;
SET LOCAL request.jwt.claim.sub='00000000-0000-4000-8000-000000000001';
DO $$
DECLARE q uuid=gen_random_uuid();a uuid=gen_random_uuid();b uuid=gen_random_uuid();alternative uuid=gen_random_uuid();i1 uuid=gen_random_uuid();i2 uuid=gen_random_uuid();c jsonb;h jsonb;items jsonb;receipt record;v integer;sent_version integer;preview jsonb;accepted jsonb;choices jsonb;amount numeric;
BEGIN
 c:=jsonb_build_object('schema',1,'markup',0,'discount',0,'sections',jsonb_build_array(jsonb_build_object('id',a,'name','Control A','kind','section'),jsonb_build_object('id',b,'name','Control B','kind','section')),'assignments',jsonb_build_object(i1::text,a,i2::text,b),'optionals','{}'::jsonb,'alternatives',jsonb_build_array(jsonb_build_object('id',alternative,'name','Choose controller','choices',jsonb_build_array(a,b),'selected',a,'client_selectable',true)));
 h:=jsonb_build_object('id',q,'name','Customer configuration QA','ref','CHOICE-QA','company_id','00000000-0000-4000-8000-000000000100','assigned_to',auth.uid(),'status','rascunho','version',1,'date',current_date,'valid_until',current_date+30,'include_tax',true,'tax_rate',23,'panels','[]'::jsonb,'commercial_config',c,'commercial_document',jsonb_build_object('issuer_name','SQL QA','issuer_tax_id','PT500000001','issuer_address','Private lab','payment_terms','30 days'));
 items:=jsonb_build_array(jsonb_build_object('id',i1,'description','Control A','quantity',1,'unit_cost',30,'margin',50,'discount',0,'notes','PRIVATE-DATA'),jsonb_build_object('id',i2,'description','Control B','quantity',1,'unit_cost',40,'margin',100,'discount',0));
 SELECT * INTO receipt FROM public.save_quotation_composition(h,items);
 INSERT INTO public.industrial_commercial_rules(scope,scope_key,minimum_margin,required_stages) VALUES('project',q::text,20,ARRAY['technical']);
 SELECT version INTO v FROM public.tercis_transition_quote(q,'pendente_aprovacao',receipt.version);
 PERFORM public.tercis_review_industrial_quote(q,v,'technical','approve','Review covers both proposed controllers');
 SELECT version INTO v FROM public.tercis_transition_quote(q,'aprovado',v);
 SELECT version INTO sent_version FROM public.tercis_transition_quote(q,'enviado',v);
 BEGIN PERFORM public.tercis_client_configuration_options(q,sent_version);RAISE EXCEPTION 'Staff impersonates client';EXCEPTION WHEN insufficient_privilege THEN NULL;END;
 PERFORM set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000004',true);
 preview:=public.tercis_client_configuration_options(q,sent_version);
 IF jsonb_array_length(preview->'options')<>1 OR preview::text LIKE '%unit_cost%' OR preview::text LIKE '%PRIVATE-DATA%' THEN RAISE EXCEPTION 'Customer option projection invalid/private';END IF;
 choices:=jsonb_build_object(alternative::text,b);
 BEGIN PERFORM public.tercis_client_configuration_preview(q,sent_version,jsonb_build_object(alternative::text,gen_random_uuid()));RAISE EXCEPTION 'Foreign choice accepted';EXCEPTION WHEN insufficient_privilege THEN NULL;END;
 BEGIN PERFORM public.tercis_accept_client_configuration(q,sent_version,jsonb_build_object(gen_random_uuid()::text,b));RAISE EXCEPTION 'Foreign alternative accepted';EXCEPTION WHEN insufficient_privilege THEN NULL;END;
 preview:=public.tercis_client_configuration_preview(q,sent_version,choices);
 IF preview::text LIKE '%PRIVATE-DATA%' OR preview::text LIKE '%unit_cost%' OR preview::text LIKE '%cost_source%' OR preview::text LIKE '%margin%' THEN RAISE EXCEPTION 'Preview exposes protected information';END IF;
 SELECT sum(round((i->>'unit_price')::numeric*(i->>'quantity')::numeric,2)) INTO amount FROM jsonb_array_elements(preview->'items') i WHERE (i->>'commercial_included')::boolean;
 IF amount<>80 THEN RAISE EXCEPTION 'Selected alternative preview mismatch %',amount;END IF;
 SELECT version INTO v FROM public.tercis_accept_client_configuration(q,sent_version,choices);
 accepted:=public.tercis_client_quote(q);
 IF accepted->>'status'<>'aceite' OR (accepted->>'version')::integer<>v OR (accepted->>'can_respond')::boolean THEN RAISE EXCEPTION 'Acceptance projection/version mismatch';END IF;
 SELECT sum(round((i->>'unit_price')::numeric*(i->>'quantity')::numeric,2)) INTO amount FROM jsonb_array_elements(accepted->'items') i WHERE (i->>'commercial_included')::boolean;
 IF amount<>80 THEN RAISE EXCEPTION 'Accepted alternative not preserved';END IF;
 BEGIN PERFORM public.tercis_accept_client_configuration(q,sent_version,choices);RAISE EXCEPTION 'Repeated acceptance accepted';EXCEPTION WHEN serialization_failure THEN NULL;END;
 PERFORM set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000007',true);
 BEGIN PERFORM public.tercis_client_configuration_options(q,sent_version);RAISE EXCEPTION 'Foreign tenant reads choices';EXCEPTION WHEN insufficient_privilege THEN NULL;END;
 PERFORM set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000001',true);
 IF (SELECT commercial_config->'alternatives'->0->>'selected' FROM public.budgets WHERE id=q)<>b::text THEN RAISE EXCEPTION 'Accepted configuration not stored';END IF;
 IF NOT EXISTS(SELECT 1 FROM public.budget_versions WHERE budget_id=q AND version=sent_version AND snapshot->>'snapshot_kind'='sent_quote' AND snapshot->'budget'->'commercial_config'->'alternatives'->0->>'selected'=a::text) OR NOT EXISTS(SELECT 1 FROM public.budget_versions WHERE budget_id=q AND version=v AND snapshot->>'snapshot_kind'='accepted_quote' AND snapshot->'budget'->'commercial_config'->'alternatives'->0->>'selected'=b::text) THEN RAISE EXCEPTION 'Sent/accepted immutable versions not distinguished';END IF;
 accepted:=public.tercis_industrial_financials(q);
 IF (accepted->>'net')::numeric<>80 OR (accepted->>'costs')::numeric<>40 OR (accepted->>'gross')::numeric<>98.4 THEN RAISE EXCEPTION 'Accepted internal finance mismatch %',accepted;END IF;
 SELECT w.amount INTO amount FROM public.tercis_budget_workspace_rows(p_query=>'Customer configuration QA') w;
 IF amount<>98.4 THEN RAISE EXCEPTION 'Accepted workspace total mismatch %',amount;END IF;
END $$;
-- A reviewer authorized for the default option is not automatically authorized
-- for a more expensive customer alternative. Revalidate the actual total.
DO $$
DECLARE q uuid=gen_random_uuid();a uuid=gen_random_uuid();b uuid=gen_random_uuid();alt uuid=gen_random_uuid();ia uuid=gen_random_uuid();ib uuid=gen_random_uuid();c jsonb;h jsonb;v integer;
BEGIN
 c:=jsonb_build_object('schema',1,'markup',0,'discount',0,'sections',jsonb_build_array(jsonb_build_object('id',a,'name','A','kind','section'),jsonb_build_object('id',b,'name','B','kind','section')),'assignments',jsonb_build_object(ia::text,a,ib::text,b),'optionals','{}'::jsonb,'alternatives',jsonb_build_array(jsonb_build_object('id',alt,'name','Controller','choices',jsonb_build_array(a,b),'selected',a,'client_selectable',true)));
 h:=jsonb_build_object('id',q,'name','Authority choice QA','status','rascunho','version',1,'company_id','00000000-0000-4000-8000-000000000100','date',current_date,'valid_until',current_date+30,'commercial_config',c,'commercial_document',jsonb_build_object('issuer_name','SQL QA','issuer_tax_id','PT500000001','issuer_address','Private lab','payment_terms','30 days'));
 SELECT version INTO v FROM public.save_quotation_composition(h,jsonb_build_array(jsonb_build_object('id',ia,'description','A','quantity',1,'unit_cost',30,'margin',50,'discount',0),jsonb_build_object('id',ib,'description','B','quantity',1,'unit_cost',40,'margin',100,'discount',0)));
 INSERT INTO public.industrial_commercial_rules(scope,scope_key,required_stages) VALUES('project',q::text,ARRAY['technical']);
 INSERT INTO public.industrial_commercial_rules(scope,scope_key,maximum_net,required_stages) VALUES('authority',auth.uid()::text,50,ARRAY['technical']);
 SELECT version INTO v FROM public.tercis_transition_quote(q,'pendente_aprovacao',v);
 PERFORM public.tercis_review_industrial_quote(q,v,'technical','approve','Review within 50 EUR authority');
 SELECT version INTO v FROM public.tercis_transition_quote(q,'aprovado',v);
 SELECT version INTO v FROM public.tercis_transition_quote(q,'enviado',v);
 PERFORM set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000004',true);
 BEGIN PERFORM public.tercis_client_configuration_preview(q,v,jsonb_build_object(alt::text,b));RAISE EXCEPTION 'Alternative exceeded reviewer authority';EXCEPTION WHEN insufficient_privilege THEN NULL;END;
 BEGIN PERFORM public.tercis_accept_client_configuration(q,v,jsonb_build_object(alt::text,b));RAISE EXCEPTION 'Acceptance exceeded reviewer authority';EXCEPTION WHEN insufficient_privilege THEN NULL;END;
 PERFORM public.tercis_accept_client_configuration(q,v,jsonb_build_object(alt::text,a));
END $$;
ROLLBACK;
