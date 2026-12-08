BEGIN;
INSERT INTO public.organizations(id,slug,name) VALUES
 ('31000000-0000-4000-8000-000000000001','manufacturer-batch-a','Batch A'),
 ('31000000-0000-4000-8000-000000000002','manufacturer-batch-b','Batch B');
INSERT INTO auth.users(id,email,raw_user_meta_data) VALUES
 ('32000000-0000-4000-8000-000000000001','batch-a@example.test','{}'),
 ('32000000-0000-4000-8000-000000000002','batch-b@example.test','{}');
UPDATE public.profiles SET active=true,role='company_admin',organization_id=CASE
 WHEN id='32000000-0000-4000-8000-000000000001' THEN '31000000-0000-4000-8000-000000000001'::uuid
 ELSE '31000000-0000-4000-8000-000000000002'::uuid END
WHERE id IN ('32000000-0000-4000-8000-000000000001','32000000-0000-4000-8000-000000000002');
INSERT INTO public.custom_catalog_items(code,description,unit_cost,price_pending,organization_id,created_by)
VALUES('EXISTING','Original purchase cost',79,false,'31000000-0000-4000-8000-000000000001','32000000-0000-4000-8000-000000000001');
SET LOCAL ROLE authenticated;
SET LOCAL request.jwt.claim.sub='32000000-0000-4000-8000-000000000001';
SET LOCAL request.jwt.claims='{"aal":"aal2","role":"authenticated","sub":"32000000-0000-4000-8000-000000000001"}';
DO $$ DECLARE total_before int; denied boolean:=false; summary jsonb; BEGIN
 INSERT INTO public.custom_catalog_items(code,description,unit_cost,price_pending,created_by,organization_id)
 SELECT 'BATCH-'||i,'Manufacturer reference '||i,0,true,auth.uid(),'31000000-0000-4000-8000-000000000001'::uuid FROM generate_series(1,500) i;
 summary:=public.tercis_catalog_summary();
 IF (summary->>'total')::int<>501 OR (summary->>'pending_prices')::int<>500 THEN RAISE EXCEPTION '500 references not persisted';END IF;
 IF NOT EXISTS(SELECT 1 FROM public.custom_catalog_items WHERE code='EXISTING' AND unit_cost=79 AND price_pending=false) THEN RAISE EXCEPTION 'Existing cost modified';END IF;
 SELECT count(*) INTO total_before FROM public.custom_catalog_items;
 BEGIN
  INSERT INTO public.custom_catalog_items(code,description,unit_cost,price_pending,created_by)
  VALUES('SHOULD-ROLL-BACK','New before duplicate',0,true,auth.uid()),('BATCH-1','Duplicate concurrent code',0,true,auth.uid());
 EXCEPTION WHEN unique_violation THEN denied:=true;END;
 IF NOT denied OR (SELECT count(*) FROM public.custom_catalog_items)<>total_before THEN RAISE EXCEPTION 'Concurrent duplicate partially committed';END IF;
 denied:=false;
 BEGIN
  INSERT INTO public.custom_catalog_items(code,description,unit_cost,created_by,organization_id)
  VALUES('CROSS-TENANT','Must be denied',0,auth.uid(),'31000000-0000-4000-8000-000000000002');
 EXCEPTION WHEN insufficient_privilege THEN denied:=true;END;
 IF NOT denied THEN RAISE EXCEPTION 'Cross-tenant insert allowed';END IF;
END $$;
ROLLBACK;
SELECT '500 manufacturer items, unchanged costs, atomic duplicate rejection and tenant isolation: passed' AS verification;
