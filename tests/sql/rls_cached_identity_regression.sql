-- Cached identity must be evaluated per execution, never retained across JWT sessions.
BEGIN;
INSERT INTO public.organizations(id,slug,name) VALUES('51000000-0000-4000-8000-000000000001','cached-identity-test','Cached identity test');
INSERT INTO auth.users(id,email,raw_user_meta_data) VALUES
 ('52000000-0000-4000-8000-000000000001','cached-a@example.test','{}'),
 ('52000000-0000-4000-8000-000000000002','cached-b@example.test','{}');
UPDATE public.profiles SET active=true,role='collaborator',collaborator_type='internal',organization_id='51000000-0000-4000-8000-000000000001'
WHERE id IN ('52000000-0000-4000-8000-000000000001','52000000-0000-4000-8000-000000000002');
INSERT INTO public.budgets(ref,name,organization_id,created_by,status) VALUES
 ('IDENTITY-CACHE-A','Own A','51000000-0000-4000-8000-000000000001','52000000-0000-4000-8000-000000000001','rascunho'),
 ('IDENTITY-CACHE-B','Own B','51000000-0000-4000-8000-000000000001','52000000-0000-4000-8000-000000000002','rascunho');
SET LOCAL ROLE authenticated;
SET LOCAL plan_cache_mode=force_generic_plan;
PREPARE cached_quote_scope AS SELECT array_agg(ref ORDER BY ref) FROM public.budgets WHERE ref LIKE 'IDENTITY-CACHE-%';
DO $$ DECLARE visible text[]; BEGIN
 PERFORM set_config('request.jwt.claim.sub','52000000-0000-4000-8000-000000000001',true);
 PERFORM set_config('request.jwt.claims','{"aal":"aal2","role":"authenticated","sub":"52000000-0000-4000-8000-000000000001"}',true);
 EXECUTE 'EXECUTE cached_quote_scope' INTO visible;
 IF visible IS DISTINCT FROM ARRAY['IDENTITY-CACHE-A'] THEN RAISE EXCEPTION 'Actor A scope failed: %',visible;END IF;
 PERFORM set_config('request.jwt.claim.sub','52000000-0000-4000-8000-000000000002',true);
 PERFORM set_config('request.jwt.claims','{"aal":"aal2","role":"authenticated","sub":"52000000-0000-4000-8000-000000000002"}',true);
 EXECUTE 'EXECUTE cached_quote_scope' INTO visible;
 IF visible IS DISTINCT FROM ARRAY['IDENTITY-CACHE-B'] THEN RAISE EXCEPTION 'Prepared statement retained the previous JWT identity: %',visible;END IF;
END $$;
DEALLOCATE cached_quote_scope;
ROLLBACK;
SELECT 'Prepared plans evaluate JWT identity per execution: passed' AS verification;
