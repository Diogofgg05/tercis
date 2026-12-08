#!/usr/bin/env bash
# Restore drill for the isolated PostgreSQL 16 CI database. No external
# credentials, no production access, no backups retained by GitHub artifacts.
set -euo pipefail
: "${PGDATABASE:?PGDATABASE must point to a disposable CI database}"
if [[ "$PGDATABASE" != "tercis_test" ]]; then
  echo "Refusing backup drill outside isolated tercis_test database" >&2
  exit 1
fi
case "${PGHOST:-localhost}" in
  localhost|127.0.0.1|/tmp) ;;
  *) echo "Refusing restore drill outside a local disposable server" >&2; exit 1 ;;
esac
archive="$(mktemp /tmp/tercis-backup-XXXXXX)"
trap 'rm -f "$archive"' EXIT
restore_db="tercis_restored_ci"
createdb --template=template0 "$restore_db"
# GitHub's default client may be newer than the PostgreSQL 16 service.
# Use a plain dump and remove only PG17's unsupported session setting.
pg_dump --format=plain --clean --if-exists --file="$archive" "$PGDATABASE"
sed -i '/^SET transaction_timeout = 0;$/d' "$archive"
psql -X -v ON_ERROR_STOP=1 -d "$restore_db" -f "$archive" >/dev/null

# Compare effective security metadata as well as row counts. Restoring stripped
# ACLs into a superuser-owned database would otherwise produce a false pass.
security_sql="SELECT jsonb_build_object(
 'relations',(SELECT jsonb_agg(jsonb_build_object('schema',n.nspname,'name',c.relname,'owner',pg_get_userbyid(c.relowner),'acl',(SELECT jsonb_agg(to_jsonb(a) ORDER BY a.grantor,a.grantee,a.privilege_type,a.is_grantable) FROM aclexplode(coalesce(c.relacl,acldefault(CASE WHEN c.relkind='S' THEN c.relkind ELSE 'r' END,c.relowner))) a),'rls',c.relrowsecurity,'forced',c.relforcerowsecurity) ORDER BY n.nspname,c.relname) FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname IN ('public','auth','storage','tercis_platform','tercis_messaging') AND c.relkind IN ('r','v','S')),
 'policies',(SELECT jsonb_agg(jsonb_build_object('schema',schemaname,'table',tablename,'policy',policyname,'roles',(SELECT jsonb_agg(r ORDER BY r) FROM unnest(p.roles) r),'permissive',permissive,'command',cmd,'qual',qual,'check',with_check) ORDER BY schemaname,tablename,policyname) FROM pg_policies p WHERE schemaname IN ('public','auth','storage','tercis_platform','tercis_messaging')),
 'functions',(SELECT jsonb_agg(jsonb_build_object('schema',n.nspname,'signature',p.oid::regprocedure::text,'owner',pg_get_userbyid(p.proowner),'acl',(SELECT jsonb_agg(to_jsonb(a) ORDER BY a.grantor,a.grantee,a.privilege_type,a.is_grantable) FROM aclexplode(coalesce(p.proacl,acldefault('f',p.proowner))) a),'definition',pg_get_functiondef(p.oid)) ORDER BY n.nspname,p.oid::regprocedure::text) FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname IN ('public','auth','storage','tercis_platform','tercis_messaging') AND p.prokind='f')
);"
source_security="$(psql -XAt -v ON_ERROR_STOP=1 -d "$PGDATABASE" -c "$security_sql")"
restored_security="$(psql -XAt -v ON_ERROR_STOP=1 -d "$restore_db" -c "$security_sql")"
if [[ "$source_security" != "$restored_security" ]]; then
  echo "Restore changed ownership, ACLs, RLS or function definitions" >&2
  summaries_sql="SELECT e.key,md5(e.value::text) FROM (${security_sql%;}) document CROSS JOIN LATERAL jsonb_each(document.jsonb_build_object) e ORDER BY e.key"
  echo 'Source security section digests:' >&2
  psql -XAt -v ON_ERROR_STOP=1 -d "$PGDATABASE" -c "$summaries_sql" >&2
  echo 'Restored security section digests:' >&2
  psql -XAt -v ON_ERROR_STOP=1 -d "$restore_db" -c "$summaries_sql" >&2
  exit 1
fi
for private_table in auth.users storage.buckets storage.objects; do
  original="$(psql -XAt -v ON_ERROR_STOP=1 -d "$PGDATABASE" -c "SELECT count(*) FROM $private_table")"
  restored="$(psql -XAt -v ON_ERROR_STOP=1 -d "$restore_db" -c "SELECT count(*) FROM $private_table")"
  test "$original" = "$restored" || { echo "Private fixture restore mismatch" >&2; exit 1; }
done
echo 'PASS restored ownership, ACLs, RLS, functions and Auth/Storage fixture counts'
tables=(
  profiles companies budgets budget_items budget_versions audit_logs
  custom_catalog_items budget_attachments quote_email_outbox
  quote_email_webhook_events
)
for table in "${tables[@]}"; do
  original="$(psql -XAt -d "$PGDATABASE" -c "SELECT count(*) FROM public.$table")"
  restored="$(psql -XAt -d "$restore_db" -c "SELECT count(*) FROM public.$table")"
  if [[ "$original" != "$restored" ]]; then
    echo "Restore mismatch for $table: original=$original restored=$restored" >&2
    exit 1
  fi
done
for table in profiles budgets budget_items; do
  count="$(psql -XAt -d "$restore_db" -c "SELECT count(*) FROM public.$table")"
  if [[ "$count" -lt 1 ]]; then
    echo "Restore drill was not meaningful: $table has no records" >&2
    exit 1
  fi
done
src="$(psql -XAt -d "$PGDATABASE" -c "
 SELECT md5(coalesce(string_agg(id::text||':'||coalesce(ref,'')||':'||version::text,',' ORDER BY id),'')) FROM public.budgets")"
dst="$(psql -XAt -d "$restore_db" -c "
 SELECT md5(coalesce(string_agg(id::text||':'||coalesce(ref,'')||':'||version::text,',' ORDER BY id),'')) FROM public.budgets")"
if [[ "$src" != "$dst" ]]; then
  echo "Restored budget identities/versions do not match" >&2
  exit 1
fi
echo "PASS: PostgreSQL CI backup can be restored, checked and queried in a fresh DB"
