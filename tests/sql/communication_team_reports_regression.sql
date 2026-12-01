BEGIN;
INSERT INTO public.organizations(id,slug,name) VALUES('30000000-0000-4000-8000-000000000001','report-proof','Reports proof');
INSERT INTO auth.users(id,email,raw_user_meta_data) SELECT ('31000000-0000-4000-8000-'||lpad(i::text,12,'0'))::uuid,'report-proof-'||i||'@example.test','{}'::jsonb FROM generate_series(1,5)i;
UPDATE public.profiles SET organization_id='30000000-0000-4000-8000-000000000001',role=CASE WHEN id='31000000-0000-4000-8000-000000000001' THEN 'company_admin' WHEN id='31000000-0000-4000-8000-000000000005' THEN 'client' ELSE 'collaborator' END,active=id<>'31000000-0000-4000-8000-000000000003' WHERE id::text LIKE '31000000-%';
UPDATE public.profiles SET active=false WHERE id='31000000-0000-4000-8000-000000000004';
DO $$ BEGIN
 IF (SELECT access_state FROM public.profiles WHERE id='31000000-0000-4000-8000-000000000003')<>'pending' OR (SELECT access_state FROM public.profiles WHERE id='31000000-0000-4000-8000-000000000004')<>'disabled' THEN RAISE EXCEPTION 'Pending and disabled accounts conflated';END IF;
END $$;
SET LOCAL ROLE authenticated;
SET LOCAL request.jwt.claim.sub='31000000-0000-4000-8000-000000000001';
SET LOCAL request.jwt.claims='{"aal":"aal2","role":"authenticated"}';
DO $$ DECLARE client uuid:=gen_random_uuid();b uuid;r jsonb;docs jsonb;counts jsonb;n integer;BEGIN
 INSERT INTO public.companies(id,name) VALUES(client,'Report proof customer');
 FOR n IN 1..1025 LOOP
  INSERT INTO public.budgets(ref,name,date,valid_until,company_id,created_by,assigned_to,status,include_tax,tax_rate)
  VALUES('REPORT-PROOF-'||n,'Report proof '||n,CASE WHEN n<=1020 THEN date '2026-01-01'+(n%31) ELSE date '2025-12-15' END,'2026-02-28',client,auth.uid(),CASE WHEN n%2=0 THEN auth.uid() ELSE '31000000-0000-4000-8000-000000000002'::uuid END,'rascunho',false,23) RETURNING id INTO b;
  INSERT INTO public.budget_items(budget_id,description,quantity,unit_cost,margin,discount,sort_order) VALUES(b,'Report line',2,10,0,0,0);
 END LOOP;
 r:=public.tercis_report_range('2026-01-01','2026-01-31');
 IF (r->'current'->>'count')::int<>1020 OR (r->'current'->>'value')::numeric<>20400 OR (r->'previous'->>'count')::int<>5 OR r->'previous'->>'from'<>'2025-12-01' OR r->'previous'->>'to'<>'2025-12-31' THEN RAISE EXCEPTION 'Custom or comparison totals wrong: %',r;END IF;
 docs:=public.tercis_report_documents_page('2026-01-01','2026-01-31',p_export=>true);
 IF (docs->>'total')::int<>1020 OR jsonb_array_length(docs->'items')<>1020 OR (docs->>'value')::numeric<>20400 THEN RAISE EXCEPTION 'Full export truncated or mismatching';END IF;
 docs:=public.tercis_report_documents_page('2026-01-01','2026-01-31',p_page=>40);
 IF jsonb_array_length(docs->'items')<>20 THEN RAISE EXCEPTION 'Document page incomplete';END IF;
 docs:=public.tercis_report_documents_page('2026-01-01','2026-01-31',p_without_company=>true);
 IF (docs->>'total')::int<>0 THEN RAISE EXCEPTION 'Unassigned filter ignored';END IF;
 counts:=public.tercis_team_budget_counts();
 IF NOT EXISTS(SELECT 1 FROM jsonb_array_elements(counts)x WHERE x->>'user_id'=auth.uid()::text AND (x->>'quote_count')::int=1025) THEN RAISE EXCEPTION 'Team counts filtered or counted creator/assignee twice: %',counts;END IF;
 IF NOT EXISTS(SELECT 1 FROM jsonb_array_elements(public.tercis_company_team())x WHERE x->>'id'='31000000-0000-4000-8000-000000000003' AND x->>'access_state'='pending') THEN RAISE EXCEPTION 'Directory state absent';END IF;
 PERFORM public.tercis_admin_update_user('31000000-0000-4000-8000-000000000003','collaborator',true,NULL);
 PERFORM public.tercis_admin_update_user('31000000-0000-4000-8000-000000000003','collaborator',false,NULL);
 IF (SELECT access_state FROM public.profiles WHERE id='31000000-0000-4000-8000-000000000003')<>'disabled' THEN RAISE EXCEPTION 'Deactivation returned to pending';END IF;
 UPDATE public.profiles SET access_state='pending' WHERE id=auth.uid();
 IF (SELECT access_state FROM public.profiles WHERE id=auth.uid())<>'active' THEN RAISE EXCEPTION 'Client forged lifecycle state';END IF;
 BEGIN PERFORM public.tercis_report_range('2026-02-01','2026-01-01');RAISE EXCEPTION 'Invalid range accepted';EXCEPTION WHEN SQLSTATE '22023' THEN NULL;END;
END $$;
SET LOCAL request.jwt.claim.sub='31000000-0000-4000-8000-000000000005';
DO $$ BEGIN BEGIN PERFORM public.tercis_report_range('2026-01-01','2026-01-31');RAISE EXCEPTION 'Customer accessed internal reports';EXCEPTION WHEN insufficient_privilege THEN NULL;END;BEGIN PERFORM public.tercis_team_budget_counts();RAISE EXCEPTION 'Customer accessed team counts';EXCEPTION WHEN insufficient_privilege THEN NULL;END;END $$;
SET LOCAL request.jwt.claim.sub='00000000-0000-4000-8000-000000000007';
DO $$ BEGIN IF (public.tercis_report_documents_page('2026-01-01','2026-01-31')->>'total')::int<>0 THEN RAISE EXCEPTION 'Report crossed organization';END IF;END $$;
RESET ROLE;
DO $$ BEGIN IF has_function_privilege('anon','public.tercis_report_range(date,date,text,uuid,boolean)','EXECUTE') OR has_function_privilege('anon','public.tercis_team_budget_counts()','EXECUTE') THEN RAISE EXCEPTION 'Anonymous reporting';END IF;END $$;
ROLLBACK;
SELECT 'Custom reports, equal-day comparisons, 1020-row export, team counts, account lifecycle and tenant authorization PASSED' AS result;
