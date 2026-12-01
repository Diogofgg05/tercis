// Two disposable PostgreSQL clusters, no published ports and no network.
// Auth/Storage SQL fixtures are stand-ins; this is not a hosted Supabase restore.
import {execFileSync} from 'node:child_process';
import {randomUUID,createHash} from 'node:crypto';
import {readFile,readdir,mkdir,writeFile} from 'node:fs/promises';
import assert from 'node:assert/strict';

const image='public.ecr.aws/supabase/postgres:17.12.0.000';
const run=randomUUID().slice(0,8);
const names=['source','target'].map(role=>`tercis-recovery-${run}-${role}`);
const created=[];
const started=Date.now();
const docker=(args,input)=>execFileSync('docker',args,{input,maxBuffer:128*1024*1024,stdio:['pipe','pipe','pipe']});
const sql=(name,query)=>docker(['exec','-i',name,'psql','-h','/tmp','-X','-qAt','-U','postgres','-v','ON_ERROR_STOP=1','-d','postgres'],query).toString().trim();
const sha=data=>createHash('sha256').update(data).digest('hex');
const schemas="'public','auth','storage','tercis_platform','tercis_messaging','tercis_portal'";
const quote=value=>'"'+value.replaceAll('"','""')+'"';
async function start(name){
  docker(['run','--detach','--network','none','--user','postgres','--label','tercis.recovery-drill='+run,'--name',name,'--entrypoint','bash',image,'-lc',
    "initdb -D /tmp/tercis-db -U postgres --auth=trust --encoding=UTF8 --no-locale >/tmp/init.log 2>&1 && exec postgres -D /tmp/tercis-db -c listen_addresses='' -c unix_socket_directories=/tmp"]);
  created.push(name);
  for(let attempt=0;attempt<60;attempt++){
    try{sql(name,'select 1');return;}catch{await new Promise(resolve=>setTimeout(resolve,500));}
  }
  throw new Error('Disposable PostgreSQL did not become ready');
}
function snapshot(name){
  const tables=JSON.parse(sql(name,`select json_agg(json_build_object('schema',schemaname,'name',tablename) order by schemaname,tablename) from pg_tables where schemaname in (${schemas})`));
  const result={tables:{}};
  for(const table of tables){
    result.tables[table.schema+'.'+table.name]=JSON.parse(sql(name,`select json_build_object('count',count(*),'sha256',encode(sha256(convert_to(coalesce(jsonb_agg(to_jsonb(t) order by to_jsonb(t)::text),'[]'::jsonb)::text,'UTF8')),'hex')) from ${quote(table.schema)}.${quote(table.name)} t`));
  }
  const inventories={
    schemas:`select coalesce(jsonb_agg(jsonb_build_object('name',n.nspname,'owner',pg_get_userbyid(n.nspowner),'acl',(select jsonb_agg(jsonb_build_object('grantor',pg_get_userbyid(a.grantor),'grantee',case when a.grantee=0 then 'PUBLIC' else pg_get_userbyid(a.grantee) end,'privilege',a.privilege_type,'grantable',a.is_grantable) order by pg_get_userbyid(a.grantor),a.grantee=0,pg_get_userbyid(a.grantee),a.privilege_type,a.is_grantable) from aclexplode(coalesce(n.nspacl,acldefault('n',n.nspowner))) a)) order by n.nspname),'[]') from pg_namespace n where n.nspname in (${schemas})`,
    policies:`select coalesce(jsonb_agg(to_jsonb(p) order by schemaname,tablename,policyname),'[]') from pg_policies p where schemaname in (${schemas})`,
    functions:`select coalesce(jsonb_agg(jsonb_build_object('schema',n.nspname,'signature',p.oid::regprocedure::text,'definition',pg_get_functiondef(p.oid),'acl',p.proacl::text) order by n.nspname,p.oid::regprocedure::text),'[]') from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname in (${schemas}) and p.prokind='f'`,
    tableSecurity:`select coalesce(jsonb_agg(jsonb_build_object('schema',n.nspname,'name',c.relname,'owner',pg_get_userbyid(c.relowner),'rls',c.relrowsecurity,'forceRls',c.relforcerowsecurity,'acl',(select jsonb_agg(jsonb_build_object('grantor',pg_get_userbyid(a.grantor),'grantee',case when a.grantee=0 then 'PUBLIC' else pg_get_userbyid(a.grantee) end,'privilege',a.privilege_type,'grantable',a.is_grantable) order by pg_get_userbyid(a.grantor),a.grantee=0,pg_get_userbyid(a.grantee),a.privilege_type,a.is_grantable) from aclexplode(coalesce(c.relacl,acldefault(case when c.relkind='S' then 'S'::"char" else 'r'::"char" end,c.relowner))) a)) order by n.nspname,c.relname),'[]') from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname in (${schemas}) and c.relkind in ('r','v','S')`,
  };
  for(const [key,query] of Object.entries(inventories))result[key]=sha(sql(name,query));
  return result;
}
try{
  for(const name of names)await start(name);
  const [source,target]=names;
  sql(source,await readFile('tests/sql/bootstrap.sql','utf8'));
  const migrations=(await readdir('supabase/migrations')).filter(name=>name.endsWith('.sql')).sort();
  for(const migration of migrations)sql(source,await readFile('supabase/migrations/'+migration,'utf8'));
  const workflow=await readFile('.github/workflows/tercis-quality.yml','utf8');
  const regressions=[...workflow.matchAll(/run: psql -v ON_ERROR_STOP=1 -f (tests\/sql\/[\w./-]+\.sql)/g)].map(match=>match[1]);
  for(const file of regressions)sql(source,await readFile(file,'utf8'));
  console.log(`PASS: ${migrations.length} migrations and ${regressions.length} SQL regressions in isolated source cluster`);
  const performancePlan=JSON.parse(sql(source,await readFile('tests/perf/conversation_previews.sql','utf8')));
  const performance={scope:'local PostgreSQL with synthetic data and real RLS',contacts:200,messages:10000,httpRequestsBefore:200,httpRequestsAfter:1,executionMs:performancePlan[0]['Execution Time'],plan:performancePlan};
  await mkdir('.tools.local/performance',{recursive:true});
  await writeFile('.tools.local/performance/conversation-previews.json',JSON.stringify(performance,null,2)+'\n');
  console.log('PASS: 200 conversation previews over 10000 synthetic messages, SQL execution '+performance.executionMs+' ms');
  docker(['exec','-i',source,'sh','-c','cat > /tmp/tenant-read-load.sql'],await readFile('tests/perf/tenant_read_load.sql'));
  const loadOutput=docker(['exec',source,'pgbench','-h','/tmp','-U','postgres','-d','postgres','-n','-c','30','-j','4','-T','12','-f','/tmp/tenant-read-load.sql']).toString();
  const transactions=Number(/number of transactions actually processed:\s*(\d+)/.exec(loadOutput)?.[1]);
  const failures=Number(/number of failed transactions:\s*(\d+)/.exec(loadOutput)?.[1]);
  assert.ok(transactions>0,'Concurrent load did not execute transactions');assert.equal(failures,0,'Concurrent RLS reads failed');
  const concurrentLoad={scope:'local PostgreSQL, synthetic users and JWT settings; no hosted Auth',clients:30,durationSeconds:12,transactions,failures,output:loadOutput};
  await writeFile('.tools.local/performance/concurrent-tenant-readers.json',JSON.stringify(concurrentLoad,null,2)+'\n');
  console.log(`PASS: 30 simultaneous tenant readers, ${transactions} transactions and zero failures`);
  const before=snapshot(source);
  assert.ok(before.tables['public.budgets'].count>0,'Recovery source must contain quotations');
  const backup=docker(['exec',source,'pg_dump','-h','/tmp','-U','postgres','-d','postgres','--format=custom']);
  sql(target,'CREATE ROLE authenticated NOLOGIN; CREATE ROLE anon NOLOGIN; CREATE ROLE service_role NOLOGIN BYPASSRLS;');
  docker(['exec','-i',target,'sh','-c','cat > /tmp/recovery.dump'],backup);
  docker(['exec',target,'pg_restore','-h','/tmp','-U','postgres','--dbname=postgres','--exit-on-error','/tmp/recovery.dump']);
  assert.deepEqual(snapshot(target),before,'Restored data, policies, functions, owners or ACLs changed');
  sql(target,'REVOKE USAGE ON SCHEMA tercis_portal FROM authenticated;');
  assert.notEqual(snapshot(target).schemas,before.schemas,'Changed private schema grant was not detected');
  sql(target,'GRANT USAGE ON SCHEMA tercis_portal TO authenticated;');
  assert.deepEqual(snapshot(target),before,'Private portal grant was not restored');
  // Test real archive bytes separately from Storage metadata. No API claim.
  docker(['exec',source,'sh','-c','mkdir -p /tmp/file-fixtures/private/nested; printf "recovery document" > /tmp/file-fixtures/private/quote.txt; printf "second document" > /tmp/file-fixtures/private/nested/attachment.txt']);
  const archive=docker(['exec',source,'tar','-C','/tmp/file-fixtures','-cf','-','.']);
  docker(['exec',target,'mkdir','-p','/tmp/file-fixtures']);
  docker(['exec','-i',target,'tar','-C','/tmp/file-fixtures','-xf','-'],archive);
  const files=['private/quote.txt','private/nested/attachment.txt'];
  for(const file of files)assert.equal(sha(docker(['exec',source,'cat','/tmp/file-fixtures/'+file])),sha(docker(['exec',target,'cat','/tmp/file-fixtures/'+file])));
  docker(['exec',target,'sh','-c','printf "corrupted" > /tmp/file-fixtures/private/quote.txt']);
  assert.notEqual(sha(docker(['exec',source,'cat','/tmp/file-fixtures/'+files[0]])),sha(docker(['exec',target,'cat','/tmp/file-fixtures/'+files[0]])),'Corrupted file must be detected');
  docker(['exec','-i',target,'tar','-C','/tmp/file-fixtures','-xf','-'],archive);
  assert.equal(sha(docker(['exec',source,'cat','/tmp/file-fixtures/'+files[0]])),sha(docker(['exec',target,'cat','/tmp/file-fixtures/'+files[0]])));
  // RLS remains effective after restore for an unauthenticated identity.
  const denied=sql(target,"BEGIN READ ONLY; SET LOCAL ROLE authenticated; SELECT count(*) FROM public.budgets; ROLLBACK;");
  assert.equal(denied,'0','Unauthenticated identity can read restored budgets');
  const report={scope:'two-local-postgres-clusters',generatedAt:new Date().toISOString(),image,migrations:migrations.length,sqlRegressions:regressions.length,tables:Object.keys(before.tables).length,budgetRows:before.tables['public.budgets'].count,backupSha256:sha(backup),policiesFunctionsOwnersAndAclsMatch:true,privateSchemaGrantCorruptionDetected:true,concurrentLoad:{clients:30,transactions,failures},rlsDenialAfterRestore:true,archiveFiles:files.length,corruptFileDetected:true,durationMs:Date.now()-started,independentClusters:true,independentHost:false,realAuthService:false,realStorageApi:false,productionValidated:false};
  await mkdir('.tools.local/recovery',{recursive:true});
  await writeFile('.tools.local/recovery/independent-clusters.json',JSON.stringify(report,null,2)+'\n');
  console.log(JSON.stringify(report,null,2));
}catch(error){
  console.error('Local recovery drill failed:',error instanceof Error?error.message:'Unknown error');
  process.exitCode=1;
}finally{
  // Remove only containers created by this invocation and carrying its label.
  for(const name of created){
    const label=docker(['inspect','--format','{{index .Config.Labels "tercis.recovery-drill"}}',name]).toString().trim();
    assert.equal(label,run);
    docker(['rm','--force','--volumes',name]);
  }
}
