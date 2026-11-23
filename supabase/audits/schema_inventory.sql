-- Read-only inventory: no customer rows, credentials, writes or schema changes.
-- Keep migration history immutable; use this inventory before proposing DDL changes.
SELECT jsonb_build_object(
 'tables',coalesce((SELECT jsonb_agg(jsonb_build_object(
  'name',c.relname,
  'domain',CASE WHEN c.relname LIKE '%catalog%' THEN 'catalogue'
    WHEN c.relname LIKE '%attachment%' THEN 'files'
    WHEN c.relname LIKE '%message%' OR c.relname LIKE '%chat%' OR c.relname LIKE '%call%' THEN 'communication'
    WHEN c.relname LIKE '%budget%' OR c.relname LIKE '%quote%' THEN 'quotes'
    WHEN c.relname IN ('companies','customer_types','tercis_business_links','tercis_contact_links') THEN 'commercial_relationships'
    WHEN c.relname LIKE '%organization%' OR c.relname LIKE '%profile%' OR c.relname LIKE '%permission%' OR c.relname LIKE '%role%' THEN 'identity'
    ELSE 'operations' END,
  'rls_enabled',c.relrowsecurity,'rls_forced',c.relforcerowsecurity,
  'columns',(SELECT count(*) FROM information_schema.columns x WHERE x.table_schema='public' AND x.table_name=c.relname),
  'policies',(SELECT count(*) FROM pg_policies x WHERE x.schemaname='public' AND x.tablename=c.relname),
  'indexes',(SELECT count(*) FROM pg_indexes x WHERE x.schemaname='public' AND x.tablename=c.relname),
  'foreign_keys',(SELECT count(*) FROM pg_constraint x WHERE x.conrelid=c.oid AND x.contype='f')
 ) ORDER BY c.relname) FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
 WHERE n.nspname='public' AND c.relkind IN ('r','p')),'[]'::jsonb),
 'functions',coalesce((SELECT jsonb_agg(jsonb_build_object(
  'name',p.proname,'arguments',pg_get_function_identity_arguments(p.oid),
  'security_definer',p.prosecdef,'settings',p.proconfig,
  'anonymous_execute',has_function_privilege('anon',p.oid,'EXECUTE'),
  'authenticated_execute',has_function_privilege('authenticated',p.oid,'EXECUTE')
 ) ORDER BY p.proname,p.oid) FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
 WHERE n.nspname='public'),'[]'::jsonb)
) AS schema_inventory;
