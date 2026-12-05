-- Run against migration ACLs: no fixture grants or hosted credentials.
BEGIN;
INSERT INTO public.organizations(id,name,slug) VALUES
 ('81000000-0000-4000-8000-000000000001','Audit own','audit-own'),
 ('81000000-0000-4000-8000-000000000002','Audit foreign','audit-foreign');
INSERT INTO auth.users(id,email,raw_user_meta_data) SELECT
 ('82000000-0000-4000-8000-'||lpad(n::text,12,'0'))::uuid,'authority-'||n||'@example.test','{}'::jsonb FROM generate_series(1,5)n;
UPDATE public.profiles SET active=true,organization_id=CASE WHEN right(id::text,1)='5' THEN NULL ELSE '81000000-0000-4000-8000-000000000001'::uuid END,
 role=CASE right(id::text,1) WHEN '1' THEN 'company_admin' WHEN '2' THEN 'company_admin' WHEN '3' THEN 'collaborator' WHEN '4' THEN 'client' ELSE 'app_admin' END
 WHERE id::text LIKE '82000000-0000-4000-8000-%';
INSERT INTO tercis_platform.administrators(user_id) VALUES('82000000-0000-4000-8000-000000000001');
SET LOCAL ROLE authenticated;
DO $$ DECLARE actor uuid; n int; assurance text; BEGIN
 FOR n IN 1..5 LOOP
  actor:=('82000000-0000-4000-8000-'||lpad(n::text,12,'0'))::uuid;
  PERFORM set_config('request.jwt.claim.sub',actor::text,true);
  FOREACH assurance IN ARRAY ARRAY['aal1','aal2'] LOOP
   PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',actor,'role','authenticated','aal',assurance)::text,true);
   IF EXISTS(SELECT 1 FROM public.organizations WHERE id='81000000-0000-4000-8000-000000000002') THEN RAISE EXCEPTION 'Foreign organization visible for actor %, %',n,assurance;END IF;
   IF n<5 AND NOT EXISTS(SELECT 1 FROM public.organizations WHERE id='81000000-0000-4000-8000-000000000001') THEN RAISE EXCEPTION 'Own organization unavailable for actor %',n;END IF;
   IF n=5 AND EXISTS(SELECT 1 FROM public.organizations) THEN RAISE EXCEPTION 'Legacy app_admin gained direct tenant access';END IF;
   IF n=1 AND assurance='aal2' THEN
    IF public.tercis_platform_organizations()::text NOT LIKE '%Audit foreign%' THEN RAISE EXCEPTION 'Registered AAL2 owner lost platform directory';END IF;
   ELSE
    BEGIN PERFORM public.tercis_platform_organizations();RAISE EXCEPTION 'Unprivileged platform directory succeeded for %, %',n,assurance;
    EXCEPTION WHEN insufficient_privilege THEN NULL;END;
   END IF;
  END LOOP;
 END LOOP;
END $$;
RESET ROLE;
UPDATE public.profiles SET active=false WHERE id='82000000-0000-4000-8000-000000000002';
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','82000000-0000-4000-8000-000000000002',true);
DO $$ BEGIN IF EXISTS(SELECT 1 FROM public.organizations) THEN RAISE EXCEPTION 'Suspended account reads organizations';END IF;END $$;
SET LOCAL ROLE anon;
DO $$ BEGIN
 BEGIN IF EXISTS(SELECT 1 FROM public.organizations) THEN RAISE EXCEPTION 'Anonymous organization access';END IF;
 EXCEPTION WHEN insufficient_privilege THEN NULL;END;
END $$;
RESET ROLE;
SELECT 'PASS organization authority: owner/company/collaborator/client/legacy/anonymous, AAL1/AAL2' AS verification;
ROLLBACK;
