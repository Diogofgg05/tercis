BEGIN;
INSERT INTO public.organizations(id,slug,name) VALUES ('31000000-0000-4000-8000-000000000001','cad-other-tenant','CAD other tenant');
INSERT INTO auth.users(id,email,raw_user_meta_data) VALUES ('31000000-0000-4000-8000-000000000002','cad-other@example.test','{}');
UPDATE public.profiles SET active=true,role='company_admin',organization_id='31000000-0000-4000-8000-000000000001' WHERE id='31000000-0000-4000-8000-000000000002';
SET LOCAL ROLE authenticated;
SET LOCAL request.jwt.claim.sub='00000000-0000-4000-8000-000000000001';
SET LOCAL request.jwt.claims='{"aal":"aal2"}';
DO $$
DECLARE q uuid=gen_random_uuid();p uuid=gen_random_uuid();g uuid=gen_random_uuid();i uuid=gen_random_uuid();rail uuid=gen_random_uuid();part uuid=gen_random_uuid();
 h jsonb;spec jsonb;lines jsonb;r record;v integer;bad jsonb;snapshot jsonb;doc jsonb;entity jsonb;
BEGIN
 entity:=jsonb_build_object('id',part,'kind','breaker','label','Generic illustrative breaker','surface','plate','x',100,'y',175,'width',18,'height',85,'depth',70,'rotation',0,'locked',false,'illustrative',true,'railId',rail,'lineId',i);
 doc:=jsonb_build_object('schema',1,'cabinet',jsonb_build_object('width',600,'height',800,'depth',300,'doors','single','hinge','left','material','steel','color','#c6cecf','plate',true),'entities',jsonb_build_array(jsonb_build_object('id',rail,'kind','rail','label','Generic TS35','surface','plate','x',50,'y',200,'width',300,'height',35,'depth',7.5,'rotation',0,'locked',false,'illustrative',true,'profile','TS35x7.5'),entity));
 spec:=jsonb_build_object('width',600,'height',800,'depth',300,'group_ids',jsonb_build_array(g),'assembly',doc);
 h:=jsonb_build_object('id',q,'name','CAD persistence QA','status','rascunho','company_id','00000000-0000-4000-8000-000000000100','assigned_to',auth.uid(),'date',current_date,'valid_until',current_date+30,'version',1,'panels',jsonb_build_array(jsonb_build_object('id',p,'name','CAD','serial_number','CAD-QA')),'commercial_document',jsonb_build_object('issuer_name','QA','issuer_address','QA','issuer_tax_id','PT500000001','payment_terms','30 days'),'studio',jsonb_build_object('schema',1,'groups',jsonb_build_array(jsonb_build_object('id',g,'name','Materials','kind','materials')),'assignments',jsonb_build_object(i::text,g),'panel_specs',jsonb_build_object(p::text,spec)));
 lines:=jsonb_build_array(jsonb_build_object('id',i,'description','20 commercial units','quantity',20,'unit_cost',10,'margin',20,'discount',0));
 SELECT * INTO r FROM public.save_quotation_industrial(h,lines);h:=h||jsonb_build_object('version',r.version,'ref',r.ref);
 snapshot:=public.tercis_quote_studio(q);
 IF snapshot#>ARRAY['studio','panel_specs',p::text,'assembly'] IS DISTINCT FROM doc THEN RAISE EXCEPTION 'CAD document did not round-trip';END IF;
 IF (SELECT quantity FROM public.budget_items WHERE id=i)<>20 OR (public.tercis_industrial_financials(q)->>'costs')::numeric<>200 THEN RAISE EXCEPTION 'Physical instances changed commercial quantities or costs';END IF;
 FOR bad IN SELECT value FROM jsonb_array_elements(jsonb_build_array(
  jsonb_set(doc,'{schema}','2'),jsonb_set(doc,'{cabinet,width}','-1'),jsonb_set(doc,'{entities,1,lineId}',to_jsonb(gen_random_uuid()::text)),
  jsonb_set(doc,'{entities,1,railId}',to_jsonb(part::text)),jsonb_set(doc,'{entities,1,id}',to_jsonb(rail::text)),
  jsonb_set(doc,'{entities,1,width}','0'),jsonb_set(doc,'{entities,1,cost}','100'),jsonb_set(doc,'{entities,1,rotation}','45')
  ,jsonb_set(doc,'{entities,1,kind}','"unrecognised_breaker"')
 )) LOOP
  BEGIN PERFORM public.save_quotation_industrial(jsonb_set(h,ARRAY['studio','panel_specs',p::text,'assembly'],bad),lines);RAISE EXCEPTION 'Invalid CAD accepted: %',bad;EXCEPTION WHEN SQLSTATE '22023' THEN NULL;END;
 END LOOP;
 -- The separate thermal motor-breaker family survives the real save contract.
 bad:=jsonb_set(h,ARRAY['studio','panel_specs',p::text,'assembly','entities','1','kind'],'"motor_breaker"');
 SELECT * INTO r FROM public.save_quotation_industrial(bad,lines);h:=bad||jsonb_build_object('version',r.version,'ref',r.ref);
 IF public.tercis_quote_studio(q)#>>ARRAY['studio','panel_specs',p::text,'assembly','entities','1','kind'] IS DISTINCT FROM 'motor_breaker' THEN RAISE EXCEPTION 'Motor breaker lost its physical type';END IF;
 -- An empty commercial BOM still supports a generic physical assembly.
 bad:=jsonb_set(h,ARRAY['studio','panel_specs',p::text,'assembly','entities','1'],entity-'lineId');
 bad:=jsonb_set(bad,'{studio,assignments}','{}');
 SELECT * INTO r FROM public.save_quotation_industrial(bad,'[]');h:=bad||jsonb_build_object('version',r.version);
 IF jsonb_array_length(public.tercis_quote_studio(q)#>ARRAY['studio','panel_specs',p::text,'assembly','entities'])<>2 THEN RAISE EXCEPTION 'Empty BOM lost generic assembly';END IF;
 -- Stale updates cannot overwrite a more recent physical assembly.
 BEGIN PERFORM public.save_quotation_industrial(bad,'[]');RAISE EXCEPTION 'Stale CAD version accepted';EXCEPTION WHEN SQLSTATE '40001' THEN NULL;END;
 PERFORM set_config('request.jwt.claim.sub','31000000-0000-4000-8000-000000000002',true);
 BEGIN snapshot:=public.tercis_quote_studio(q);IF snapshot IS NOT NULL AND snapshot<>'{}'::jsonb THEN RAISE EXCEPTION 'Foreign tenant read CAD';END IF;EXCEPTION WHEN insufficient_privilege THEN NULL;END;
 BEGIN PERFORM public.save_quotation_industrial(h,'[]');RAISE EXCEPTION 'Foreign tenant wrote CAD';EXCEPTION WHEN insufficient_privilege THEN NULL;END;
 PERFORM set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000001',true);PERFORM set_config('request.jwt.claims','{"aal":"aal1"}',true);
 BEGIN PERFORM public.save_quotation_industrial(h,'[]');RAISE EXCEPTION 'CAD bypassed MFA';EXCEPTION WHEN insufficient_privilege THEN NULL;END;
END $$;
ROLLBACK;
SELECT 'CAD assembly round-trip, foreign references, independent quantities, empty BOM, concurrency, tenant isolation and MFA PASSED' AS result;
