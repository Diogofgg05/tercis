// Real concurrent PostgreSQL sessions; disposable cluster, no ports/network.
import assert from 'node:assert/strict';
import {execFileSync,execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {randomUUID} from 'node:crypto';
import {readFile,readdir,mkdir,writeFile} from 'node:fs/promises';
const binary=process.env.TERCIS_DOCKER||'docker';
const run='tercis-quote-race-'+randomUUID().slice(0,8),label='tercis.quote-race';
const sync=(args,input)=>execFileSync(binary,args,{input,maxBuffer:32*1024*1024,stdio:['pipe','pipe','pipe']});
const psql=['psql','-h','/tmp','-X','-qAt','-U','postgres','-v','ON_ERROR_STOP=1','-v','VERBOSITY=verbose','-d','postgres'];
const sql=input=>sync(['exec','-i',run,...psql],input).toString().trim();
const asyncExec=promisify(execFile);
let created=false;
try{
 sync(['run','--detach','--network','none','--user','postgres','--label',label+'='+run,'--name',run,'--entrypoint','bash','public.ecr.aws/supabase/postgres:17.12.0.000','-lc',"initdb -D /tmp/tercis-db -U postgres --auth=trust --encoding=UTF8 --no-locale >/tmp/init.log 2>&1 && exec postgres -D /tmp/tercis-db -c listen_addresses='' -c unix_socket_directories=/tmp"]);created=true;
 for(let i=0;i<60;i++){try{sql('select 1');break;}catch{await new Promise(r=>setTimeout(r,500));}}
 sql(await readFile('tests/sql/bootstrap.sql','utf8'));
 for(const file of (await readdir('supabase/migrations')).filter(f=>f.endsWith('.sql')).sort())sql(await readFile('supabase/migrations/'+file,'utf8'));
 sql(await readFile('tests/sql/onboarding_smoke.sql','utf8'));
 const id='00000000-0000-4000-8000-000000000200';
 const version=Number(sql(`select version from public.budgets where id='${id}'`));assert.ok(Number.isInteger(version));
 const header={id,ref:'ORC-TEST-001',name:'First writer wins',status:'rascunho',version,date:'2026-12-03',valid_until:'2027-01-03',company_id:'00000000-0000-4000-8000-000000000100',tax_rate:23,include_tax:false,panels:[]};
 const line={id:'00000000-0000-4000-8000-000000000301',description:'Winning line',quantity:1,unit_cost:10,margin:20,discount:0};
 const quote=value=>"'"+JSON.stringify(value).replaceAll("'","''")+"'::jsonb";
 const auth="SET LOCAL ROLE authenticated;SET LOCAL request.jwt.claim.sub='00000000-0000-4000-8000-000000000001';SET LOCAL request.jwt.claims='{\"aal\":\"aal2\"}';";
 const save=(h,l)=>`SELECT * FROM public.save_budget_with_panels(${quote(h)},${quote([l])});`;
 const firstSql=`BEGIN;${auth}SELECT version FROM public.budgets WHERE id='${id}' FOR UPDATE;SELECT pg_sleep(2);${save(header,line)}COMMIT;`;
 const first=asyncExec(binary,['exec','-e','PGAPPNAME=tercis-quote-race-first',run,...psql,'-c',firstSql],{maxBuffer:1024*1024});
 // Start the competing call only after the first connection actually holds
 // the row lock and is sleeping; no assumption based on arbitrary launch time.
 let holding=false;
 for(let i=0;i<100;i++){
  if(sql("SELECT count(*) FROM pg_stat_activity WHERE application_name='tercis-quote-race-first' AND wait_event='PgSleep'")==='1'){holding=true;break;}
  await new Promise(r=>setTimeout(r,20));
 }
 assert.ok(holding,'First writer did not reach locked state');
 const second=asyncExec(binary,['exec','-e','PGAPPNAME=tercis-quote-race-second',run,...psql,'-c',`BEGIN;${auth}${save({...header,name:'MUST NOT OVERWRITE'},{...line,description:'Losing line',unit_cost:999})}COMMIT;`],{maxBuffer:1024*1024});
 const outcomes=await Promise.allSettled([first,second]);
 assert.equal(outcomes[0].status,'fulfilled');assert.equal(outcomes[1].status,'rejected');
 assert.match(outcomes[1].reason.stderr,/40001/);
 const final=JSON.parse(sql(`SELECT jsonb_build_object('version',b.version,'name',b.name,'lines',(SELECT jsonb_agg(jsonb_build_object('description',i.description,'cost',i.unit_cost)) FROM public.budget_items i WHERE i.budget_id=b.id)) FROM public.budgets b WHERE b.id='${id}'`));
 assert.equal(final.version,version+1);assert.equal(final.name,header.name);assert.deepEqual(final.lines,[{description:'Winning line',cost:10}]);
 const report={status:'pass',scope:'real PostgreSQL, two concurrent writers, synthetic JWT/Auth',firstWriterHeldRowLock:true,secondWriterRejectedWith:'40001',initialVersion:version,final,productionValidated:false};
 await mkdir('.tools.local/quote-audit',{recursive:true});await writeFile('.tools.local/quote-audit/concurrent-save.json',JSON.stringify(report,null,2)+'\n');
 console.log('PASS: competing save waits for row lock, rejects stale version, retains winning header/items and increments once');
}catch(error){console.error(error.stderr?.toString()||error.message);process.exitCode=1;}
finally{if(created){assert.equal(sync(['inspect','--format','{{index .Config.Labels "'+label+'"}}',run]).toString().trim(),run);sync(['rm','--force','--volumes',run]);}}
