// Disposable local cluster only. No production URLs, passwords or arbitrary container names accepted.
import {execFileSync} from 'node:child_process';
import {randomUUID,createHash} from 'node:crypto';
import {readFile,writeFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
const container='supabase_db_tercis30-acceptance-local';
const run=randomUUID().replaceAll('-','').slice(0,8),target='tercis30_restore_'+run;
if(!/^tercis30_restore_[a-f0-9]{8}$/.test(target)||target==='postgres')throw Error('Invalid disposable recovery database');
const docker=(...args)=>execFileSync('docker',args,{encoding:'utf8',maxBuffer:32*1024*1024});
assert.equal(docker('inspect','--format','{{.Name}}',container).trim(),'/'+container);
const query=(database,sql)=>JSON.parse(docker('exec',container,'psql','-X','-U','postgres','-d',database,'-At','-v','ON_ERROR_STOP=1','-c',sql));
const schemas="'public','auth','storage','tercis_platform','tercis_messaging'";
const tables=query('postgres',`select coalesce(json_agg(json_build_object('schema',schemaname,'name',tablename) order by schemaname,tablename),'[]') from pg_tables where schemaname in (${schemas})`);
const quote=value=>'"'+value.replaceAll('"','""')+'"';
function tableDigest(database,table){return query(database,`select json_build_object('count',count(*),'sha256',encode(sha256(convert_to(coalesce(jsonb_agg(to_jsonb(t) order by to_jsonb(t)::text),'[]'::jsonb)::text,'UTF8')),'hex')) from ${quote(table.schema)}.${quote(table.name)} t`);}
const before={};for(const table of tables)before[table.schema+'.'+table.name]=tableDigest('postgres',table);
const dump='/tmp/tercis30-'+run+'.dump';
docker('exec',container,'pg_dump','-U','postgres','-d','postgres','--format=custom','--file='+dump);
docker('exec',container,'createdb','-U','postgres','--template=template0',target);
// Supabase's protected schema owners require the local cluster administrator.
// Do not strip owners/ACLs or weaken RLS just to make a restore pass.
docker('exec',container,'pg_restore','-U','supabase_admin','--dbname='+target,'--exit-on-error',dump);
for(const table of tables)assert.deepEqual(tableDigest(target,table),before[table.schema+'.'+table.name],'Restored table differs: '+table.schema+'.'+table.name);
const policies=`select coalesce(jsonb_agg(to_jsonb(p) order by schemaname,tablename,policyname),'[]') from pg_policies p where schemaname in (${schemas})`;
assert.deepEqual(query(target,policies),query('postgres',policies),'RLS policies changed on restore');
const functions=`select coalesce(jsonb_agg(jsonb_build_object('signature',p.oid::regprocedure::text,'definition',pg_get_functiondef(p.oid),'acl',p.proacl::text) order by n.nspname,p.proname,p.oid::regprocedure::text),'[]') from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname in ('public','tercis_platform','tercis_messaging') and p.prokind='f'`;
assert.deepEqual(query(target,functions),query('postgres',functions),'Function definitions or ACLs changed on restore');
const acceptance=JSON.parse(await readFile('.tools.local/local-integration/acceptance.json','utf8'));
const scopeCheck=`BEGIN READ ONLY;SET LOCAL ROLE authenticated;SELECT set_config('request.jwt.claim.sub','${acceptance.users[1]}',true);SELECT set_config('request.jwt.claims','{"role":"authenticated","aal":"aal2","sub":"${acceptance.users[1]}"}',true);DO $$ BEGIN IF EXISTS(SELECT 1 FROM public.budgets WHERE id='${acceptance.budgetId}') THEN RAISE EXCEPTION 'Cross-tenant access after restore';END IF;END $$;ROLLBACK;`;
docker('exec',container,'psql','-X','-U','postgres','-d',target,'-v','ON_ERROR_STOP=1','-c',scopeCheck);
// A local-only dump remains available for inspection until the disposable cluster is removed.
const report={scope:'isolated-local-postgres-restore',container,target,tables:tables.length,tableDigests:before,rlsPoliciesVerified:true,functionDefinitionsAndAclsVerified:true,crossTenantDenialAfterRestore:true,storageBytesVerifiedBy:'local-supabase-acceptance.mjs',independentHost:false,productionValidated:false,dump};
await writeFile('.tools.local/local-integration/restore-report.json',JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify({restoredDatabase:target,tables:tables.length,rls:true,functionAcls:true,crossTenantDenial:true,sourceDigest:createHash('sha256').update(JSON.stringify(before)).digest('hex'),independentHost:false,productionValidated:false}));
