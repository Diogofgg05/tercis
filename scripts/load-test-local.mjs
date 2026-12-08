// Progressive PostgreSQL/RLS load, not hosted HTTP/Auth or end-user concurrency.
import {execFileSync,spawn} from 'node:child_process';
import {readFile,readdir,mkdir,writeFile} from 'node:fs/promises';
import {randomUUID} from 'node:crypto';
const docker=process.env.TERCIS_DOCKER??'docker',name='tercis-load-'+randomUUID().slice(0,8),reports=[];
const run=(args,input)=>execFileSync(docker,args,{input,encoding:'utf8',maxBuffer:32*1024*1024});
const sql=input=>run(['exec','-i',name,'psql','-h','/tmp','-X','-qAt','-U','postgres','-v','ON_ERROR_STOP=1'],input);
const percentile=(values,p)=>values[Math.max(0,Math.ceil(values.length*p)-1)]??null;
try{
 run(['run','-d','--network','none','--memory','2g','--cpus','2','--pids-limit','512','--user','postgres','--name',name,'--entrypoint','bash','public.ecr.aws/supabase/postgres:17.12.0.000','-lc',"initdb -D /tmp/tercis-db -U postgres --auth=trust --encoding=UTF8 --no-locale >/tmp/init.log 2>&1 && exec postgres -D /tmp/tercis-db -c listen_addresses='' -c unix_socket_directories=/tmp -c max_connections=240"]);
 let ready=false;for(let i=0;i<60;i++){try{sql('select 1');ready=true;break;}catch{await new Promise(r=>setTimeout(r,500));}}if(!ready)throw Error('Local PostgreSQL unavailable');
 sql(await readFile('tests/sql/bootstrap.sql','utf8'));const migrations=(await readdir('supabase/migrations')).filter(f=>f.endsWith('.sql')&&(!process.argv.includes('--baseline')||!f.includes('rls_statement_identity_plans'))).sort();for(const file of migrations)sql(await readFile('supabase/migrations/'+file,'utf8'));
 sql("insert into public.organizations(id,slug,name) values('90000000-0000-4000-8000-000000000001','local-load-qa','Local Load QA');insert into auth.users(id,email) values('00000000-0000-4000-8000-000000000001','load@example.test');update public.profiles set active=true,role='company_admin',organization_id='90000000-0000-4000-8000-000000000001' where id='00000000-0000-4000-8000-000000000001';insert into public.companies(id,name,organization_id,created_by) select '00000000-0000-4000-8000-000000000100','Load QA',organization_id,id from public.profiles where id='00000000-0000-4000-8000-000000000001';");
 // One thousand private drafts, actual authority and tenant triggers intact.
 sql("set role authenticated;set request.jwt.claim.sub='00000000-0000-4000-8000-000000000001';set request.jwt.claims='{\"aal\":\"aal2\"}';insert into public.budgets(name,status,company_id,assigned_to,date,valid_until,organization_id,created_by) select 'Load QA '||n,'rascunho','00000000-0000-4000-8000-000000000100',auth.uid(),current_date,current_date+30,public.tercis_current_organization_id(),auth.uid() from generate_series(1,1000) n;");
 const plan=JSON.parse(sql("set role authenticated;set request.jwt.claim.sub='00000000-0000-4000-8000-000000000001';set request.jwt.claims='{\"aal\":\"aal2\"}';explain (analyze,buffers,format json) select count(*) from public.budgets;"));
 const script="BEGIN;\nSET LOCAL ROLE authenticated;\nSET LOCAL request.jwt.claim.sub='00000000-0000-4000-8000-000000000001';\nSET LOCAL request.jwt.claims='{\"aal\":\"aal2\"}';\nSELECT count(*) FROM public.budgets;\nSELECT id,name,status FROM public.budgets ORDER BY updated_at DESC,id LIMIT 25;\nCOMMIT;\n";
 run(['exec','-i',name,'sh','-c','cat > /tmp/tercis-load.sql'],script);
 for(const clients of [10,25,50,100,200]){
  const prefix='/tmp/tercis-load-'+clients;
  const child=spawn(docker,['exec',name,'pgbench','-h','/tmp','-U','postgres','-n','-c',String(clients),'-j','2','-T','5','-l','--log-prefix',prefix,'-f','/tmp/tercis-load.sql','postgres'],{stdio:['ignore','pipe','pipe']});
  let output='',errors='';child.stdout.on('data',c=>output+=c);child.stderr.on('data',c=>errors+=c);
  const samples=[],interval=setInterval(()=>{try{samples.push(JSON.parse(run(['stats','--no-stream','--format','{{json .}}',name]).trim()));}catch{/* transient sample failure */}},1000);
  const code=await new Promise(resolve=>child.on('close',resolve));clearInterval(interval);
  if(code!==0)throw Error('Load stage failed: '+errors.slice(-1500));
  const records=run(['exec',name,'sh','-c',`cat ${prefix}.*`]).trim().split('\n'),latencies=records.map(line=>Number(line.trim().split(/\s+/)[2])/1000).filter(Number.isFinite).sort((a,b)=>a-b);
  if(!latencies.length)throw Error('Load log contains no measured latencies');
  const failed=Number(/number of failed transactions:\s*(\d+)/.exec(output)?.[1]??0),processed=Number(/number of transactions actually processed:\s*(\d+)/.exec(output)?.[1]??latencies.length),tps=Number(/tps = ([\d.]+)/.exec(output)?.[1]??0);
  const report={clients,seconds:5,processed,failed,errorRate:failed/Math.max(1,processed+failed),tps,p50Ms:percentile(latencies,.5),p95Ms:percentile(latencies,.95),p99Ms:percentile(latencies,.99),samples,output};reports.push(report);console.log(JSON.stringify({...report,samples:undefined,output:undefined}));
  if(report.errorRate>.01||report.p95Ms>2000){console.log('Stopped at error/latency safety threshold');break;}
 }
 const out=process.env.TERCIS_LOAD_OUTPUT??'output/production-readiness-20261206/load.json';await mkdir(out.slice(0,out.lastIndexOf('/')),{recursive:true});await writeFile(out,JSON.stringify({scope:'Isolated PostgreSQL 17.12, real RLS with synthetic JWT settings, 1000 drafts, 2 CPU / 2 GiB. Five seconds per stage; not production capacity or real Auth/HTTP performance.',migrations:migrations.length,plan,thresholds:{errorRate:.01,p95Ms:2000},reports},null,2));
}finally{try{run(['rm','-f',name]);}catch{/* Already removed. */}}
