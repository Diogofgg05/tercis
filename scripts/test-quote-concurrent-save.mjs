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
 const rate=randomUUID();
 sql(`BEGIN;SET LOCAL ROLE authenticated;SET LOCAL request.jwt.claim.sub='00000000-0000-4000-8000-000000000001';INSERT INTO public.industrial_cost_records(id,kind,reference,description,unit,category,unit_cost,sale_rate,valid_until) VALUES('${rate}','service','RACE-H','Hourly race','h','engineering',10,25,current_date+30);COMMIT;`);
 const line={id:'00000000-0000-4000-8000-000000000301',description:'Winning line',reference:'RACE-H',unit:'h',quantity:1,unit_cost:10,unit_sale:25,margin:0,discount:0,cost_source:{id:rate,kind:'service'}};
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
 const priced=JSON.parse(sql(`SELECT jsonb_build_object('rate',unit_sale,'source',cost_source) FROM public.budget_items WHERE budget_id='${id}'`));assert.equal(priced.rate,25);assert.equal(priced.source.snapshot.unit_cost,10);assert.equal(priced.source.id,rate);
 // A second race exercises the customer API itself. Its first transaction
 // sleeps AFTER the acceptance call while retaining the actual write lock.
 const q=randomUUID(),a=randomUUID(),b=randomUUID(),alt=randomUUID(),ia=randomUUID(),ib=randomUUID();
 const config={schema:1,markup:0,discount:0,sections:[{id:a,name:'A',kind:'section'},{id:b,name:'B',kind:'section'}],assignments:{[ia]:a,[ib]:b},optionals:{},alternatives:[{id:alt,name:'Controller',choices:[a,b],selected:a,client_selectable:true}]};
 const customer='00000000-0000-4000-8000-000000000004';
 sql(`INSERT INTO auth.users(id,email) VALUES('${customer}','race-customer@example.test');UPDATE public.profiles SET active=true,role='client',organization_id='00000000-0000-4000-8000-000000000900',company_id='00000000-0000-4000-8000-000000000100' WHERE id='${customer}';`);
 const customerHeader={...header,id:q,name:'Customer race',ref:'RACE-CUSTOMER',version:1,commercial_config:config,commercial_document:{issuer_name:'Race QA',issuer_tax_id:'PT500000001',issuer_address:'Local test',payment_terms:'30 days'}};
 const customerLines=[{id:ia,description:'Controller A',quantity:1,unit_cost:10,margin:100,discount:0},{id:ib,description:'Controller B',quantity:1,unit_cost:20,margin:100,discount:0}];
 sql(`BEGIN;${auth}SELECT * FROM public.save_quotation_composition(${quote(customerHeader)},${quote(customerLines)});COMMIT;`);
 for(const status of ['pendente_aprovacao','aprovado','enviado']){const current=Number(sql(`SELECT version FROM public.budgets WHERE id='${q}'`));sql(`BEGIN;${auth}SELECT * FROM public.tercis_transition_quote('${q}','${status}',${current});COMMIT;`);}
 const sentVersion=Number(sql(`SELECT version FROM public.budgets WHERE id='${q}'`)),clientAuth=`SET LOCAL ROLE authenticated;SET LOCAL request.jwt.claim.sub='${customer}';SET LOCAL request.jwt.claims='{"aal":"aal1"}';`;
 const accept=choice=>`SELECT * FROM public.tercis_accept_client_configuration('${q}',${sentVersion},${quote({[alt]:choice})});`;
 const winning=asyncExec(binary,['exec','-e','PGAPPNAME=tercis-accept-race-first',run,...psql,'-c',`BEGIN;${clientAuth}${accept(b)}SELECT pg_sleep(2);COMMIT;`],{maxBuffer:1024*1024});
 holding=false;for(let i=0;i<100;i++){if(sql("SELECT count(*) FROM pg_stat_activity WHERE application_name='tercis-accept-race-first' AND wait_event='PgSleep'")==='1'){holding=true;break;}await new Promise(r=>setTimeout(r,20));}assert.ok(holding);
 const losing=asyncExec(binary,['exec',run,...psql,'-c',`BEGIN;${clientAuth}${accept(a)}COMMIT;`],{maxBuffer:1024*1024});
 const accepted=await Promise.allSettled([winning,losing]);assert.equal(accepted[0].status,'fulfilled');assert.equal(accepted[1].status,'rejected');assert.match(accepted[1].reason.stderr,/40001/);
 const customerResult=JSON.parse(sql(`SELECT jsonb_build_object('version',version,'status',status,'selected',commercial_config->'alternatives'->0->>'selected','snapshots',(SELECT count(*) FROM public.budget_versions WHERE budget_id='${q}' AND snapshot->>'snapshot_kind' IN ('sent_quote','accepted_quote'))) FROM public.budgets WHERE id='${q}'`));
 assert.equal(customerResult.version,sentVersion+1);assert.equal(customerResult.status,'aceite');assert.equal(customerResult.selected,b);assert.equal(customerResult.snapshots,2);
 const report={status:'pass',scope:'real PostgreSQL, two concurrent saves and two concurrent customer acceptances, synthetic JWT/Auth',firstWriterHeldRowLock:true,secondWriterRejectedWith:'40001',initialVersion:version,final,sourceSnapshot:priced,customerRace:{...customerResult,secondRejectedWith:'40001'},productionValidated:false};
 const output=process.env.TERCIS_QUOTE_RACE_OUTPUT||'.tools.local/quote-audit';await mkdir(output,{recursive:true});await writeFile(output+'/concurrent-save.json',JSON.stringify(report,null,2)+'\n');
 console.log('PASS: concurrent source-aware saves and customer alternatives both retain the first commit and reject the stale writer with 40001');
}catch(error){console.error(error.stderr?.toString()||error.message);process.exitCode=1;}
finally{if(created){assert.equal(sync(['inspect','--format','{{index .Config.Labels "'+label+'"}}',run]).toString().trim(),run);sync(['rm','--force','--volumes',run]);}}
