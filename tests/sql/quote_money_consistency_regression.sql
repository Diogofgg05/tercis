-- Decimal inputs survive the atomic save, and published prices match internal
-- prices without returning supplier costs or markup to the customer.
BEGIN;
SET LOCAL ROLE authenticated;
SET LOCAL request.jwt.claim.sub='00000000-0000-4000-8000-000000000001';
SET LOCAL request.jwt.claims='{"aal":"aal2"}';
DO $$
DECLARE q uuid:=gen_random_uuid(); header jsonb; v integer; internal_amount numeric; portal_amount numeric; entry jsonb;
BEGIN
 header:=jsonb_build_object('id',q,'name','Decimal consistency regression','status','rascunho','version',1,
  'date',CURRENT_DATE,'valid_until',CURRENT_DATE+30,'include_tax',true,'tax_rate',23,
  'company_id','00000000-0000-4000-8000-000000000100','panels','[]'::jsonb,
  'commercial_document',jsonb_build_object('issuer_name','Issuer','issuer_tax_id','PT500000001','issuer_address','Street','payment_terms','30 days'));
 PERFORM public.save_budget_with_panels(header,jsonb_build_array(
  jsonb_build_object('id',gen_random_uuid(),'description','Halfway markup','quantity',1000,'unit_cost',0.01,'margin',0.5,'discount',50),
  jsonb_build_object('id',gen_random_uuid(),'description','Four decimal percentages','quantity',100,'unit_cost',100,'margin',12.3456,'discount',1.2345),
  jsonb_build_object('id',gen_random_uuid(),'description','Email halfway cents','quantity',649,'unit_cost',10.34,'margin',74.33,'discount',40.89)));
 IF NOT EXISTS(SELECT 1 FROM public.budget_items WHERE budget_id=q AND margin=12.3456 AND discount=1.2345) THEN
  RAISE EXCEPTION 'Percentage precision lost during atomic save';
 END IF;
 SELECT amount INTO internal_amount FROM public.tercis_budget_workspace_rows() WHERE id=q;
 SELECT version INTO v FROM public.tercis_transition_quote(q,'pendente_aprovacao',1);
 SELECT version INTO v FROM public.tercis_transition_quote(q,'aprovado',v);
 PERFORM public.tercis_transition_quote(q,'enviado',v);
 PERFORM set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000004',true);
 SELECT item INTO entry FROM jsonb_array_elements(public.tercis_client_quote_feed()) item WHERE item->>'id'=q::text;
 IF entry IS NULL OR jsonb_array_length(entry->'items')<>3 THEN RAISE EXCEPTION 'Published quote not found'; END IF;
 SELECT sum(round((line->>'unit_price')::numeric*(line->>'quantity')::numeric,2)) INTO portal_amount FROM jsonb_array_elements(entry->'items') line;
 portal_amount:=portal_amount+round(portal_amount*(entry->>'tax_rate')::numeric/100,2);
 IF portal_amount IS DISTINCT FROM internal_amount THEN RAISE EXCEPTION 'Customer total % differs from internal total %',portal_amount,internal_amount; END IF;
 IF EXISTS(SELECT 1 FROM jsonb_array_elements(entry->'items') line WHERE line ?| ARRAY['unit_cost','margin','discount','notes']) THEN RAISE EXCEPTION 'Private pricing exposed'; END IF;
END $$;
ROLLBACK;
SELECT 'Atomic percentage precision and published decimal totals PASSED' AS result;
