BEGIN;
SET LOCAL search_path=public,pg_catalog;
-- These six STABLE functions take no row input. Evaluate identity/assurance
-- once per statement via InitPlans, preserving every existing policy, role,
-- restrictive/permissive setting and row-dependent ownership condition.
DO $$ DECLARE p record;helper text;old_using text;old_check text;new_using text;new_check text;command text;changed integer=0;BEGIN
 FOR helper IN SELECT unnest(ARRAY['tercis_is_active','tercis_is_org_admin','tercis_current_organization_id','tercis_commercial_session_allowed','tercis_is_internal_staff','tercis_can_read_internal_catalog']) LOOP
  IF NOT EXISTS(SELECT 1 FROM pg_proc f JOIN pg_namespace n ON n.oid=f.pronamespace WHERE n.nspname='public' AND f.proname=helper AND f.pronargs=0 AND f.provolatile='s') THEN RAISE EXCEPTION 'Expected STABLE identity helper %',helper;END IF;
 END LOOP;
 FOR p IN SELECT pol.polname,pol.polrelid,pg_get_expr(pol.polqual,pol.polrelid) AS u,pg_get_expr(pol.polwithcheck,pol.polrelid) AS c,n.nspname,t.relname
  FROM pg_policy pol JOIN pg_class t ON t.oid=pol.polrelid JOIN pg_namespace n ON n.oid=t.relnamespace
  WHERE n.nspname='public' AND t.relname IN ('budgets','budget_items','custom_catalog_items') LOOP
  old_using:=p.u;old_check:=p.c;new_using:=old_using;new_check:=old_check;
  FOREACH helper IN ARRAY ARRAY['tercis_is_active','tercis_is_org_admin','tercis_current_organization_id','tercis_commercial_session_allowed','tercis_is_internal_staff','tercis_can_read_internal_catalog'] LOOP
   new_using:=replace(new_using,helper||'()','(SELECT public.'||helper||'())');
   new_check:=replace(new_check,helper||'()','(SELECT public.'||helper||'())');
  END LOOP;
  IF new_using IS DISTINCT FROM old_using OR new_check IS DISTINCT FROM old_check THEN
   command:=format('ALTER POLICY %I ON %I.%I',p.polname,p.nspname,p.relname);
   IF new_using IS NOT NULL THEN command:=command||' USING ('||new_using||')';END IF;
   IF new_check IS NOT NULL THEN command:=command||' WITH CHECK ('||new_check||')';END IF;
   EXECUTE command;changed:=changed+1;
  END IF;
 END LOOP;
 IF changed<10 THEN RAISE EXCEPTION 'Unexpected policy surface: only % policies changed',changed;END IF;
END $$;
COMMIT;
