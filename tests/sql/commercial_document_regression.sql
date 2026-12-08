BEGIN;
SET LOCAL ROLE authenticated;
SET LOCAL request.jwt.claim.sub='00000000-0000-4000-8000-000000000001';
DO $$ DECLARE header jsonb; lines jsonb; receipt record; BEGIN
 header:=jsonb_build_object('id','00000000-0000-4000-8000-000000000299','ref','DOC-TEST','name','Commercial document',
 'company_id','00000000-0000-4000-8000-000000000100','date',current_date,'valid_until',current_date+30,'version',1,
 'notes','PRIVATE_INTERNAL_NOTE','commercial_document',jsonb_build_object('issuer_name','Issuer Ltd','issuer_tax_id','123456789','issuer_address','Address','issuer_email','issuer@example.test','payment_terms','30 days','public_notes','PUBLIC_SENT_NOTE'));
 lines:='[{"description":"Product","quantity":1,"unit_cost":10,"margin":20,"discount":0}]'::jsonb;
 SELECT * INTO receipt FROM public.save_budget_commercial(header,lines);
 IF (SELECT commercial_document->>'payment_terms' FROM public.budgets WHERE id=receipt.id)<>'30 days' THEN RAISE EXCEPTION 'Document not persisted';END IF;
 BEGIN
  PERFORM public.save_budget_commercial(header||jsonb_build_object('version',receipt.version,'commercial_document','{"unknown":"forbidden"}'::jsonb),lines);
  RAISE EXCEPTION 'Unknown field accepted';
 EXCEPTION WHEN invalid_parameter_value THEN NULL;END;
 IF (SELECT commercial_document->>'public_notes' FROM public.budgets WHERE id=receipt.id)<>'PUBLIC_SENT_NOTE' THEN RAISE EXCEPTION 'Invalid save destroyed document';END IF;
 SELECT * INTO receipt FROM public.save_budget_commercial((header-'commercial_document')||jsonb_build_object('version',receipt.version),lines);
 IF (SELECT commercial_document->>'public_notes' FROM public.budgets WHERE id=receipt.id)<>'PUBLIC_SENT_NOTE' THEN RAISE EXCEPTION 'Legacy save erased document';END IF;
 PERFORM public.tercis_transition_budget(receipt.id,'pendente_aprovacao',receipt.version);
 PERFORM public.tercis_transition_budget(receipt.id,'aprovado',receipt.version+1);
 PERFORM public.tercis_transition_budget(receipt.id,'enviado',receipt.version+2);
 BEGIN
  UPDATE public.budgets SET commercial_document='{"public_notes":"ILLEGAL"}' WHERE id=receipt.id;
  RAISE EXCEPTION 'Published document edited';
 EXCEPTION WHEN insufficient_privilege THEN NULL;END;
 PERFORM public.tercis_transition_budget(receipt.id,'rejeitado',receipt.version+3);
 PERFORM public.tercis_transition_budget(receipt.id,'rascunho',receipt.version+4);
 UPDATE public.budgets SET commercial_document='{"public_notes":"PRIVATE_NEW_DRAFT"}' WHERE id=receipt.id;
END $$;
RESET ROLE;
SELECT set_config('request.jwt.claim.sub','',true);
INSERT INTO auth.users(id,email,raw_user_meta_data) VALUES('00000000-0000-4000-8000-000000002999','document-client@example.test','{}');
UPDATE public.profiles SET active=true,role='client',organization_id='00000000-0000-4000-8000-000000000900',company_id='00000000-0000-4000-8000-000000000100' WHERE id='00000000-0000-4000-8000-000000002999';
SET LOCAL ROLE authenticated;
SET LOCAL request.jwt.claim.sub='00000000-0000-4000-8000-000000002999';
DO $$ DECLARE feed jsonb; BEGIN
 feed:=public.tercis_client_quote_feed();
 IF feed::text NOT LIKE '%PUBLIC_SENT_NOTE%' OR feed::text NOT LIKE '%Issuer Ltd%' OR feed::text LIKE '%PRIVATE_NEW_DRAFT%' OR feed::text LIKE '%PRIVATE_INTERNAL_NOTE%' THEN RAISE EXCEPTION 'Published public document missing or private revision leaked';END IF;
END $$;
ROLLBACK;
