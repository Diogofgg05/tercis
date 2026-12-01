BEGIN;
SET LOCAL ROLE authenticated;
SET LOCAL request.jwt.claim.sub='00000000-0000-4000-8000-000000000001';
SET LOCAL request.jwt.claims='{"aal":"aal2"}';
DO $$ DECLARE result jsonb;next_page jsonb;collected text[]:='{}';row jsonb;n integer;BEGIN
 INSERT INTO public.custom_catalog_items(code,description,brand,unit_cost,price_pending,created_by)
 SELECT 'BRAND-BROWSE-ABB-'||lpad(i::text,3,'0'),'Regression component','ABB',0,true,auth.uid() FROM generate_series(1,60)i;
 INSERT INTO public.custom_catalog_items(code,description,brand,unit_cost,price_pending,created_by)
 SELECT 'BRAND-BROWSE-'||b,'Other manufacturer',b,0,true,auth.uid() FROM unnest(ARRAY['Hager','Siemens','WAGO'])b;
 result:=public.tercis_catalog_page_v4(p_query=>'BRAND-BROWSE-',p_page_size=>10);
 IF (result->>'total')::int<>63 OR (SELECT count(DISTINCT r->>'brand') FROM jsonb_array_elements(result->'items')r)<>4 THEN RAISE EXCEPTION 'A large manufacturer hid other brands: %',result;END IF;
 IF EXISTS(SELECT 1 FROM jsonb_array_elements(result->'items')r WHERE r ? 'brand_position') THEN RAISE EXCEPTION 'Internal rank leaked';END IF;
 FOR n IN 0..6 LOOP
  next_page:=public.tercis_catalog_page_v4(p_query=>'BRAND-BROWSE-',p_page=>n,p_page_size=>10);
  FOR row IN SELECT * FROM jsonb_array_elements(next_page->'items') LOOP
   IF row->>'id'=ANY(collected) THEN RAISE EXCEPTION 'Repeated record across pages';END IF;
   collected:=array_append(collected,row->>'id');
  END LOOP;
 END LOOP;
 IF cardinality(collected)<>63 THEN RAISE EXCEPTION 'Incomplete catalog';END IF;
 result:=public.tercis_catalog_page_v4(p_query=>'BRAND-BROWSE-',p_brand=>'Siemens');
 IF (result->>'total')::int<>1 OR result->'items'->0->>'brand'<>'Siemens' THEN RAISE EXCEPTION 'Brand filter ignored';END IF;
 result:=public.tercis_catalog_page_v4(p_query=>'BRAND-BROWSE-',p_sort=>'code');
 IF result->'items'->0->>'code'<>'BRAND-BROWSE-ABB-001' THEN RAISE EXCEPTION 'Code ordering wrong';END IF;
 BEGIN PERFORM public.tercis_catalog_page_v4(p_sort=>'invalid');RAISE EXCEPTION 'Invalid ordering accepted';EXCEPTION WHEN SQLSTATE '22023' THEN NULL;END;
 PERFORM set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000008',true);
 BEGIN IF (public.tercis_catalog_page_v4(p_query=>'BRAND-BROWSE-')->>'total')::int<>0 THEN RAISE EXCEPTION 'Foreign catalog leaked';END IF;EXCEPTION WHEN insufficient_privilege THEN NULL;END;
END $$;
RESET ROLE;
DO $$ BEGIN IF has_function_privilege('anon','public.tercis_catalog_page_v4(text,text,integer,integer,text,text,text,text,date,date,text)','EXECUTE') THEN RAISE EXCEPTION 'Anonymous access';END IF;END $$;
ROLLBACK;
SELECT 'All manufacturers, complete deterministic pagination, filters and tenant isolation PASSED' AS result;
