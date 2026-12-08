BEGIN;
SET LOCAL ROLE authenticated;
SET LOCAL request.jwt.claim.sub='00000000-0000-4000-8000-000000000001';
SET LOCAL request.jwt.claims='{"aal":"aal2"}';
DO $$ DECLARE page jsonb;cursor uuid;seen integer=0;fingerprint text;BEGIN
 INSERT INTO public.custom_catalog_items(code,reference,description,brand,unit_cost,price_pending,organization_id,created_by)
 SELECT 'EXACT-'||n,'EXACT-SHARED','Exact reference '||n,'QA',0,true,public.tercis_current_organization_id(),auth.uid() FROM generate_series(1,135) n;
 -- One fuzzy search page would be incomplete. Exact cursor pages remain complete.
 LOOP
  page:=public.tercis_catalog_exact_page(' exact-shared ',cursor,50);
  IF (page->>'total')::integer<>135 THEN RAISE EXCEPTION 'Incorrect exact total';END IF;
  IF fingerprint IS NOT NULL AND fingerprint<>page->>'snapshot' THEN RAISE EXCEPTION 'Unstable exact fingerprint';END IF;fingerprint:=page->>'snapshot';
  seen:=seen+jsonb_array_length(page->'items');IF page->>'next' IS NULL THEN EXIT;END IF;
  IF cursor IS NOT NULL AND cursor=(page->>'next')::uuid THEN RAISE EXCEPTION 'Stalled exact cursor';END IF;cursor:=(page->>'next')::uuid;
 END LOOP;
 IF seen<>135 THEN RAISE EXCEPTION 'Exact pagination lost matches';END IF;
 UPDATE public.custom_catalog_items SET description='Changed during lookup' WHERE code='EXACT-1';
 IF public.tercis_catalog_exact_page('EXACT-SHARED')->>'snapshot'=fingerprint THEN RAISE EXCEPTION 'Content edit did not change fingerprint';END IF;
 INSERT INTO public.custom_catalog_items(code,reference,description,brand,unit_cost,price_pending,organization_id,created_by)
 VALUES('EXACT-LITERAL','literal_%','Literal percent and underscore','QA',0,true,public.tercis_current_organization_id(),auth.uid());
 IF (public.tercis_catalog_exact_page('literal_%')->>'total')::integer<>1 OR (public.tercis_catalog_exact_page('%')->>'total')::integer<>0 THEN RAISE EXCEPTION 'Wildcard interpreted in exact lookup';END IF;
 PERFORM set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000007',true);
 IF (public.tercis_catalog_exact_page('EXACT-SHARED')->>'total')::integer<>0 THEN RAISE EXCEPTION 'Foreign catalog leaked';END IF;
 PERFORM set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000004',true);
 BEGIN PERFORM public.tercis_catalog_exact_page('EXACT-SHARED');RAISE EXCEPTION 'Customer read internal catalog';EXCEPTION WHEN insufficient_privilege THEN NULL;END;
END $$;
ROLLBACK;
SELECT 'Exact catalog cursor, literal search, mutable fingerprint, financial privacy and tenant isolation PASSED' AS result;
