BEGIN;
SET LOCAL ROLE authenticated;
SET LOCAL request.jwt.claim.sub='00000000-0000-4000-8000-000000000001';
DO $$
DECLARE q uuid=gen_random_uuid();r uuid=gen_random_uuid();g uuid=gen_random_uuid();h jsonb;items jsonb;receipt record;f jsonb;
BEGIN
 INSERT INTO public.industrial_cost_records(id,kind,reference,description,unit,category,unit_cost,sale_rate,valid_until)
 VALUES(r,'service','SCALE-H','Engineering scale rate','h','engineering',20,35,current_date+30);
 SELECT jsonb_agg(jsonb_build_object('id',gen_random_uuid(),'reference','SCALE-H','description','Engineering line '||n,'unit','h','quantity',1.25,'unit_cost',20,'unit_sale',35,'margin',0,'discount',0,'cost_source',jsonb_build_object('id',r,'kind','service'))) INTO items FROM generate_series(1,5000) n;
 h:=jsonb_build_object('id',q,'name','5000 source snapshots','status','rascunho','version',1,'company_id','00000000-0000-4000-8000-000000000100','assigned_to',auth.uid(),'date',current_date,'valid_until',current_date+30,'include_tax',true,'tax_rate',23,'studio',jsonb_build_object('schema',1,'groups',jsonb_build_array(jsonb_build_object('id',g,'name','Engineering','kind','engineering')),'assignments',(SELECT jsonb_object_agg(i->>'id',g) FROM jsonb_array_elements(items) i),'panel_specs','{}'::jsonb));
 SELECT * INTO receipt FROM public.save_quotation_industrial(h,items);
 IF (SELECT count(*) FROM public.budget_items WHERE budget_id=q AND cost_source->'snapshot'->>'id'=r::text AND unit_sale=35)<>5000 THEN RAISE EXCEPTION 'Source snapshots truncated at scale';END IF;
 f:=public.tercis_industrial_financials(q);
 IF (f->>'net')::numeric<>218750 OR (f->>'costs')::numeric<>125000 OR (f->>'gross')::numeric<>269062.5 THEN RAISE EXCEPTION 'Financial aggregate drift at scale %',f;END IF;
 IF jsonb_array_length(public.tercis_quote_studio(q)->'items')<>5000 THEN RAISE EXCEPTION 'Source-aware read truncated';END IF;
END $$;
ROLLBACK;
