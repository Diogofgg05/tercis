BEGIN;
SET LOCAL ROLE authenticated;
SET LOCAL request.jwt.claim.sub='00000000-0000-4000-8000-000000000001';
SET LOCAL request.jwt.claims='{"aal":"aal2"}';
DO $$
DECLARE q uuid=gen_random_uuid();p uuid=gen_random_uuid();p2 uuid=gen_random_uuid();g uuid=gen_random_uuid();g2 uuid=gen_random_uuid();i uuid=gen_random_uuid();i2 uuid=gen_random_uuid();z uuid=gen_random_uuid();f uuid=gen_random_uuid();t uuid=gen_random_uuid();
 copyid uuid=gen_random_uuid();h jsonb;spec jsonb;lines jsonb;r record;v integer;bad jsonb;snapshot jsonb;path text;
BEGIN
 spec:=jsonb_build_object('identification','PANEL-ONE','manufacturer','Declared manufacturer','reference','Q-01','type','Automation','state','estimating','responsible_id',auth.uid(),'characteristics','PRIVATE-DECLARED-CHARACTERISTICS','observations','PRIVATE-PANEL-OBSERVATIONS','quantity',3,'width',600,'height',800,'depth',300,'dimensions_verified',true,'dimensions_source','Verified drawing QA',
 'group_ids',jsonb_build_array(g,g2),'zones',jsonb_build_array(jsonb_build_object('id',z,'name','Protection','kind','protection','bounds',jsonb_build_object('x',0,'y',0,'width',600,'height',300))),'item_zones',jsonb_build_object(i::text,z),
 'layout',jsonb_build_object('schema',1,'plate',jsonb_build_object('x',20,'y',20,'width',500,'height',700,'verified',true,'source','Verified plate drawing'),
 'structures',jsonb_build_array(jsonb_build_object('id',gen_random_uuid(),'kind','rail','label','DIN QA','x',30,'y',50,'width',400,'height',35,'source','Measured rail QA','verified',true)),
 'placements',jsonb_build_object(i::text,jsonb_build_object('x',50,'y',60,'width',17.5,'height',80,'verified',true,'source','Verified component drawing'))));
 spec:=jsonb_set(spec,'{layout,copies}',jsonb_build_object(copyid::text,jsonb_build_object('line_id',i,'x',100,'y',100)));
 spec:=jsonb_set(spec,'{layout,editor}',jsonb_build_object('grid',10,'snap',true,'locked',jsonb_build_array(copyid),'rotations',jsonb_build_object(i::text,90),'groups',jsonb_build_object(gen_random_uuid()::text,jsonb_build_array(i,copyid))));
 h:=jsonb_build_object('id',q,'name','Visual panel QA','status','rascunho','company_id','00000000-0000-4000-8000-000000000100','assigned_to',auth.uid(),'date',current_date,'valid_until',current_date+30,'version',1,
 'panels',jsonb_build_array(jsonb_build_object('id',p,'name','QGBT','serial_number','VISUAL-1'),jsonb_build_object('id',p2,'name','Secondary','serial_number','VISUAL-2')),
 'commercial_document',jsonb_build_object('issuer_name','Panel QA','issuer_tax_id','PT500000001','issuer_address','Private lab','payment_terms','30 days'),
 'studio',jsonb_build_object('schema',1,'groups',jsonb_build_array(jsonb_build_object('id',g,'name','Materials','kind','materials'),jsonb_build_object('id',g2,'name','Engineering','kind','engineering')),'assignments',jsonb_build_object(i::text,g,i2::text,g2),'panel_specs',jsonb_build_object(p::text,spec)));
 lines:=jsonb_build_array(jsonb_build_object('id',i,'description','Actual component','reference','REAL-PART','quantity',2,'unit_cost',100,'margin',20,'discount',0),jsonb_build_object('id',i2,'description','Hourly engineering','unit','h','quantity',8,'unit_cost',30,'unit_sale',55,'margin',0,'discount',0));
 SELECT * INTO r FROM public.save_quotation_industrial(h,lines);h:=h||jsonb_build_object('version',r.version,'ref',r.ref);
 IF (SELECT quantity FROM public.budget_items WHERE id=i)<>2 OR (public.tercis_industrial_financials(q)->>'costs')::numeric<>440 OR (public.tercis_industrial_financials(q)->>'net')::numeric<>680 THEN RAISE EXCEPTION 'Panel geometry changed finance or duplicated panel quantity';END IF;
 snapshot:=public.tercis_quote_studio(q);IF snapshot#>ARRAY['studio','panel_specs',p::text,'layout'] IS DISTINCT FROM spec->'layout' OR snapshot#>>ARRAY['studio','panel_specs',p::text,'responsible_id']<>auth.uid()::text THEN RAISE EXCEPTION 'Visual metadata lost';END IF;
 bad:=jsonb_set(h,ARRAY['studio','panel_specs',p::text,'layout','copies',copyid::text,'line_id'],to_jsonb(gen_random_uuid()));
 BEGIN PERFORM public.save_quotation_industrial(bad,lines);RAISE EXCEPTION 'Foreign graphic BOM link accepted';EXCEPTION WHEN SQLSTATE '22023' THEN NULL;END;
 bad:=jsonb_set(h,ARRAY['studio','panel_specs',p::text,'layout','editor','locked'],jsonb_build_array(gen_random_uuid()));
 BEGIN PERFORM public.save_quotation_industrial(bad,lines);RAISE EXCEPTION 'Unknown lock accepted';EXCEPTION WHEN SQLSTATE '22023' THEN NULL;END;
 bad:=jsonb_set(h,ARRAY['studio','panel_specs',p::text,'layout','editor','grid'],'0');
 BEGIN PERFORM public.save_quotation_industrial(bad,lines);RAISE EXCEPTION 'Invalid grid accepted';EXCEPTION WHEN SQLSTATE '22023' THEN NULL;END;
 bad:=jsonb_set(h,ARRAY['studio','panel_specs',p::text,'layout','editor','groups'],jsonb_build_object(gen_random_uuid()::text,jsonb_build_array(i,copyid),gen_random_uuid()::text,jsonb_build_array(i,copyid)));
 BEGIN PERFORM public.save_quotation_industrial(bad,lines);RAISE EXCEPTION 'Overlapping groups accepted';EXCEPTION WHEN SQLSTATE '22023' THEN NULL;END;
 bad:=jsonb_set(h,ARRAY['studio','panel_specs',p::text,'layout','editor','rotations'],jsonb_build_object(copyid::text,90));
 BEGIN PERFORM public.save_quotation_industrial(bad,lines);RAISE EXCEPTION 'Symbolic rotation accepted';EXCEPTION WHEN SQLSTATE '22023' THEN NULL;END;
 bad:=jsonb_set(h,ARRAY['studio','panel_specs',p2::text],jsonb_build_object('identification','panel-one'));
 BEGIN PERFORM public.save_quotation_industrial(bad,lines);RAISE EXCEPTION 'Duplicate operational identification accepted';EXCEPTION WHEN SQLSTATE '22023' THEN NULL;END;
 bad:=h#-ARRAY['studio','panel_specs',p::text,'dimensions_source'];
 BEGIN PERFORM public.save_quotation_industrial(bad,lines);RAISE EXCEPTION 'Unverified cabinet accepted';EXCEPTION WHEN SQLSTATE '22023' THEN NULL;END;
 bad:=jsonb_set(h,ARRAY['studio','panel_specs',p::text,'layout','placements'],jsonb_build_object(gen_random_uuid()::text,jsonb_build_object('x',1,'y',1)));
 BEGIN PERFORM public.save_quotation_industrial(bad,lines);RAISE EXCEPTION 'Foreign visual line accepted';EXCEPTION WHEN SQLSTATE '22023' THEN NULL;END;
 bad:=h#-ARRAY['studio','panel_specs',p::text,'layout','placements',i::text,'source'];
 BEGIN PERFORM public.save_quotation_industrial(bad,lines);RAISE EXCEPTION 'Component dimensions without evidence accepted';EXCEPTION WHEN SQLSTATE '22023' THEN NULL;END;
 bad:=jsonb_set(h,ARRAY['studio','panel_specs',p::text,'responsible_id'],'"00000000-0000-4000-8000-000000000007"');
 BEGIN PERFORM public.save_quotation_industrial(bad,lines);RAISE EXCEPTION 'Foreign responsible accepted';EXCEPTION WHEN insufficient_privilege THEN NULL;END;
 IF (SELECT version FROM public.budgets WHERE id=q)<>r.version THEN RAISE EXCEPTION 'Rejected visual update partially persisted';END IF;
 path:=public.tercis_current_organization_id()::text||'/'||q::text||'/'||gen_random_uuid()::text||'-visual.pdf';
 INSERT INTO storage.objects(bucket_id,name,owner_id) VALUES('tercis-private-attachments',path,auth.uid()::text);
 INSERT INTO public.budget_attachments(id,budget_id,company_id,uploaded_by,file_name,file_path,mime_type,size_bytes,visibility) VALUES(f,q,'00000000-0000-4000-8000-000000000100',auth.uid(),'Private drawing.pdf',path,'application/pdf',1500,'internal');
 h:=jsonb_set(h,ARRAY['studio','panel_specs',p::text,'attachment_ids'],jsonb_build_array(f));h:=jsonb_set(h,ARRAY['studio','panel_specs',p::text,'document_kinds'],jsonb_build_object(f::text,'drawing'));
 SELECT * INTO r FROM public.save_quotation_industrial(h,lines);h:=jsonb_set(h,'{version}',to_jsonb(r.version));
 IF NOT EXISTS(SELECT 1 FROM public.quote_studio_revisions revisions WHERE revisions.budget_id=q AND revisions.version=r.version AND revisions.snapshot#>>ARRAY['studio','panel_specs',p::text,'document_kinds',f::text]='drawing') THEN RAISE EXCEPTION 'Document classification not versioned';END IF;
 bad:=jsonb_set(h,ARRAY['studio','panel_specs',p::text,'document_kinds'],jsonb_build_object(gen_random_uuid()::text,'drawing'));
 BEGIN PERFORM public.save_quotation_industrial(bad,lines);RAISE EXCEPTION 'Detached classified document accepted';EXCEPTION WHEN SQLSTATE '22023' THEN NULL;END;
 INSERT INTO public.quote_panel_templates(id,organization_id,source_budget_id,source_panel_id,source_version,name) VALUES(t,public.tercis_current_organization_id(),q,p,r.version,'Automation with PLC model');
 SELECT pt.snapshot INTO snapshot FROM public.quote_panel_templates pt WHERE pt.id=t;
 IF snapshot->'spec'?'attachment_ids' OR snapshot->'spec'?'document_kinds' OR snapshot->'spec'->'layout' IS DISTINCT FROM spec->'layout' OR snapshot#>>'{panel,serial_number}'<>'' THEN RAISE EXCEPTION 'Model lost geometry or copied private file links';END IF;
 PERFORM set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000007',true);
 IF public.tercis_quote_studio(q) IS NOT NULL OR EXISTS(SELECT 1 FROM public.quote_panel_templates WHERE id=t) THEN RAISE EXCEPTION 'Cross tenant visual leak';END IF;
 PERFORM set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000004',true);
 IF EXISTS(SELECT 1 FROM public.budget_attachments WHERE id=f) OR EXISTS(SELECT 1 FROM public.quote_studio_documents WHERE budget_id=q) THEN RAISE EXCEPTION 'Customer read private visual data';END IF;
 PERFORM set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000001',true);
 PERFORM set_config('request.jwt.claims','{"aal":"aal1"}',true);
 BEGIN PERFORM public.save_quotation_industrial(h,lines);RAISE EXCEPTION 'Visual write bypassed MFA';EXCEPTION WHEN insufficient_privilege THEN NULL;END;
 PERFORM set_config('request.jwt.claims','{"aal":"aal2"}',true);
 SELECT version INTO v FROM public.tercis_transition_quote(q,'pendente_aprovacao',r.version);
 SELECT version INTO v FROM public.tercis_transition_quote(q,'aprovado',v);
 SELECT version INTO v FROM public.tercis_transition_quote(q,'enviado',v);
 PERFORM set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000004',true);
 snapshot:=public.tercis_client_quote(q);
 IF snapshot::text LIKE '%PRIVATE-PANEL%' OR snapshot::text LIKE '%PRIVATE-DECLARED%' OR snapshot?'studio' OR snapshot::text LIKE '%placements%' OR snapshot::text LIKE '%unit_cost%' THEN RAISE EXCEPTION 'Private technical metadata in public quote';END IF;
END $$;
ROLLBACK;
SELECT 'Panel commands: copies, locked groups, rotation, atomic rejection, finance, MFA and isolation PASSED' AS result;
