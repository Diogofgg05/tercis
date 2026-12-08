-- Raw financial values must not change silently when PostgreSQL applies scale.
BEGIN;
SET LOCAL ROLE authenticated;
SET LOCAL request.jwt.claim.sub='00000000-0000-4000-8000-000000000001';
SET LOCAL request.jwt.claims='{"aal":"aal2"}';
DO $$
DECLARE q uuid:=gen_random_uuid();i uuid:=gen_random_uuid();h jsonb;line jsonb;bad jsonb;v integer;issued_ref text;denied boolean;field text;
BEGIN
 h:=jsonb_build_object('id',q,'name','Numeric contract','status','rascunho','version',1,
  'date',CURRENT_DATE,'valid_until',CURRENT_DATE+30,'include_tax',true,'tax_rate',23.01,
  'company_id','00000000-0000-4000-8000-000000000100','panels','[]'::jsonb);
 line:=jsonb_build_object('id',i,'description','Precise item','quantity',0.502,'unit_cost',1.2345,'margin',12.3456,'discount',1.2345);
 SELECT version,ref INTO v,issued_ref FROM public.save_budget_with_panels(h,jsonb_build_array(line));
 h:=h||jsonb_build_object('version',v,'ref',issued_ref);
 FOR bad IN SELECT * FROM jsonb_array_elements('[
  {"field":"unit_cost","value":1.23445},{"field":"quantity","value":0.5015},
  {"field":"margin","value":12.34567},{"field":"discount","value":1.23456},
  {"field":"quantity","value":10000000},{"field":"quantity","value":0},
  {"field":"unit_cost","value":10000000000},{"field":"margin","value":1000000},
  {"field":"unit_cost","value":"NaN"},{"field":"quantity","value":"NaN"},
  {"field":"margin","value":"NaN"},{"field":"discount","value":"NaN"},
  {"field":"unit_cost","value":"Infinity"},{"field":"unit_cost","value":"-Infinity"},
  {"field":"unit_cost","value":"invalid"}
 ]'::jsonb) LOOP
  denied:=false;field:=bad->>'field';
  BEGIN
   PERFORM public.save_budget_with_panels(jsonb_set(h,'{name}','"MUST NOT COMMIT"'),jsonb_build_array(jsonb_set(line,ARRAY[field],bad->'value')));
  EXCEPTION WHEN SQLSTATE '22023' THEN denied:=true;END;
  IF NOT denied THEN RAISE EXCEPTION 'Invalid raw % accepted: %',field,bad;END IF;
  IF NOT EXISTS(SELECT 1 FROM public.budgets WHERE id=q AND version=v AND name='Numeric contract' AND panels='[]'::jsonb)
   OR (SELECT count(*) FROM public.budget_items WHERE budget_id=q)<>1
   OR NOT EXISTS(SELECT 1 FROM public.budget_items WHERE budget_id=q AND id=i AND quantity=.502 AND unit_cost=1.2345 AND margin=12.3456 AND discount=1.2345) THEN
   RAISE EXCEPTION 'Rejected financial input changed persisted header, panels, version or items';
  END IF;
 END LOOP;
 FOR bad IN SELECT * FROM jsonb_array_elements('[23.005,100.01,-1,"NaN","Infinity","bad"]'::jsonb) LOOP
  denied:=false;
  BEGIN PERFORM public.save_budget_atomic(jsonb_set(h,'{tax_rate}',bad),jsonb_build_array(line));
  EXCEPTION WHEN SQLSTATE '22023' THEN denied:=true;END;
  IF NOT denied THEN RAISE EXCEPTION 'Invalid VAT accepted: %',bad;END IF;
 END LOOP;
 -- Direct PostgREST table writes cannot inject non-finite numerics either.
 FOREACH field IN ARRAY ARRAY['quantity','unit_cost','margin','discount'] LOOP
  denied:=false;
  BEGIN EXECUTE format('UPDATE public.budget_items SET %I=''NaN''::numeric WHERE id=$1',field) USING i;
  EXCEPTION WHEN check_violation THEN denied:=true;END;
  IF NOT denied THEN RAISE EXCEPTION 'Direct non-finite % accepted',field;END IF;
 END LOOP;
 -- Zero cost and 100% discount remain valid; no arbitrary commercial rule added.
 PERFORM public.save_budget_commercial(h,jsonb_build_array(jsonb_set(jsonb_set(line,'{unit_cost}','0'),'{discount}','100')));
 IF NOT EXISTS(SELECT 1 FROM public.budget_items WHERE budget_id=q AND unit_cost=0 AND discount=100) THEN RAISE EXCEPTION 'Valid zero-cost/full-discount item rejected';END IF;
END $$;
ROLLBACK;
SELECT 'Quote numeric precision, finite values and atomic rollback PASSED' AS result;
