BEGIN;
SET LOCAL ROLE authenticated;
SET LOCAL request.jwt.claim.sub='00000000-0000-4000-8000-000000000001';
DO $$
DECLARE q uuid=gen_random_uuid(); t uuid=gen_random_uuid(); h jsonb; lines jsonb; receipt record; snap jsonb;
BEGIN
 h:=jsonb_build_object('id',q,'name','Saved template source','status','rascunho','company_id','00000000-0000-4000-8000-000000000100','assigned_to',auth.uid(),'date',current_date,'valid_until',current_date+30,'version',1,'panels','[]'::jsonb,'studio',jsonb_build_object('schema',1,'groups','[]'::jsonb,'assignments','{}'::jsonb,'panel_specs','{}'::jsonb));
 lines:=jsonb_build_array(jsonb_build_object('id',gen_random_uuid(),'description','Server source','quantity',1,'unit_cost',12.3456,'margin',30,'discount',5));
 SELECT * INTO receipt FROM public.save_quotation_studio(h,lines);
 INSERT INTO public.quote_document_templates(id,organization_id,source_budget_id,source_version,name,snapshot) VALUES(t,public.tercis_current_organization_id(),q,receipt.version,'Reusable model','{"forged":true}');
 SELECT snapshot INTO snap FROM public.quote_document_templates WHERE id=t;
 IF snap?'forged' OR snap->'budget'->>'name'<>'Saved template source' OR (snap->'items'->0->>'unit_cost')::numeric<>12.3456 THEN RAISE EXCEPTION 'Template snapshot was not canonical';END IF;
 BEGIN INSERT INTO public.quote_document_templates(id,organization_id,source_budget_id,source_version,name) VALUES(t,public.tercis_current_organization_id(),q,receipt.version,'Duplicate');RAISE EXCEPTION 'Retry duplicated a template';EXCEPTION WHEN unique_violation THEN NULL;END;
 BEGIN INSERT INTO public.quote_document_templates(id,organization_id,source_budget_id,source_version,name) VALUES(gen_random_uuid(),public.tercis_current_organization_id(),q,receipt.version+1,'Stale');RAISE EXCEPTION 'Stale template accepted';EXCEPTION WHEN serialization_failure THEN NULL;END;
 BEGIN INSERT INTO public.quote_document_templates(id,organization_id,source_budget_id,source_version,name) VALUES(gen_random_uuid(),gen_random_uuid(),q,receipt.version,'Foreign tenant');RAISE EXCEPTION 'Foreign tenant accepted';EXCEPTION WHEN insufficient_privilege THEN NULL;END;
 BEGIN UPDATE public.quote_document_templates SET snapshot='{}' WHERE id=t;IF FOUND THEN RAISE EXCEPTION 'Immutable snapshot changed';END IF;EXCEPTION WHEN insufficient_privilege THEN NULL;END;
 IF (SELECT snapshot FROM public.quote_document_templates WHERE id=t) IS DISTINCT FROM snap THEN RAISE EXCEPTION 'Template changed after denied update';END IF;
 PERFORM set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000007',true);
 IF EXISTS(SELECT 1 FROM public.quote_document_templates WHERE id=t) THEN RAISE EXCEPTION 'Foreign tenant read a private template';END IF;
 PERFORM set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000004',true);
 IF EXISTS(SELECT 1 FROM public.quote_document_templates WHERE id=t) THEN RAISE EXCEPTION 'Client read internal template costs';END IF;
 BEGIN INSERT INTO public.quote_document_templates(id,organization_id,source_budget_id,source_version,name) VALUES(gen_random_uuid(),public.tercis_current_organization_id(),q,receipt.version,'Client write');RAISE EXCEPTION 'Client wrote a template';EXCEPTION WHEN insufficient_privilege THEN NULL;END;
 PERFORM set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000001',true);
 DELETE FROM public.quote_document_templates WHERE id=t;
 IF EXISTS(SELECT 1 FROM public.quote_document_templates WHERE id=t) THEN RAISE EXCEPTION 'Personal model removal failed';END IF;
END $$;
ROLLBACK;
