-- Read-only live schema check using existing administrator profiles.
-- SQL claims exercise database authorization; this is NOT a real Auth login.
BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY;
SELECT set_config('tercis.qa.directory_actors',(
 SELECT jsonb_agg(to_jsonb(actor))::text FROM (
  SELECT DISTINCT ON (p.organization_id) p.id,p.organization_id,
   (SELECT count(*) FROM public.profiles q WHERE q.organization_id=p.organization_id
    AND q.role IN ('admin','company_admin','collaborator','client')
    AND NOT EXISTS(SELECT 1 FROM tercis_platform.administrators a WHERE a.user_id=q.id)) AS expected
  FROM public.profiles p WHERE p.active AND p.role IN ('admin','company_admin')
   AND p.organization_id IS NOT NULL
   AND NOT EXISTS(SELECT 1 FROM tercis_platform.administrators a WHERE a.user_id=p.id)
  ORDER BY p.organization_id,p.id LIMIT 2
 ) actor
),true);
SELECT set_config('tercis.qa.directory_colleague',coalesce((
 SELECT id::text FROM public.profiles WHERE active AND role='collaborator' LIMIT 1
),''),true);
SET LOCAL ROLE authenticated;
DO $$ DECLARE actors jsonb:=current_setting('tercis.qa.directory_actors')::jsonb; actor jsonb; page jsonb; BEGIN
 IF jsonb_array_length(actors)<>2 THEN RAISE EXCEPTION 'Two administrator organizations required for this live check';END IF;
 FOR actor IN SELECT value FROM jsonb_array_elements(actors) LOOP
  PERFORM set_config('request.jwt.claim.sub',actor->>'id',true);
  PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',actor->>'id','aal','aal2','role','authenticated')::text,true);
  page:=public.tercis_account_directory();
  IF (page->>'total')::int<>(actor->>'expected')::int OR EXISTS(
   SELECT 1 FROM jsonb_array_elements(page->'items') row WHERE row->>'organization_id'<>actor->>'organization_id'
  ) THEN RAISE EXCEPTION 'Account directory escaped its organization';END IF;
  IF jsonb_array_length(public.tercis_account_directory('','all',1000000)->'items')<>0 THEN RAISE EXCEPTION 'Offset ignored';END IF;
  PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',actor->>'id','aal','aal1','role','authenticated')::text,true);
  BEGIN PERFORM public.tercis_account_directory();RAISE EXCEPTION 'AAL1 administrator admitted';EXCEPTION WHEN insufficient_privilege THEN NULL;END;
 END LOOP;
 IF current_setting('tercis.qa.directory_colleague')='' THEN RAISE EXCEPTION 'Active collaborator required';END IF;
 PERFORM set_config('request.jwt.claim.sub',current_setting('tercis.qa.directory_colleague'),true);
 PERFORM set_config('request.jwt.claims','{"aal":"aal2","role":"authenticated"}',true);
 BEGIN PERFORM public.tercis_account_directory();RAISE EXCEPTION 'Collaborator admitted';EXCEPTION WHEN insufficient_privilege THEN NULL;END;
END $$;
ROLLBACK;
SELECT 'PASS: live DB organization isolation, exact totals, pagination and MFA/role denial; no data modified' AS verification;
