import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';
import ts from 'typescript';
const source=(await readFile(new URL('../../supabase/functions/operations-health/index.ts',import.meta.url),'utf8')).replace(/import\s*\{\s*createClient\s*\}[^;]+;/,'');
const zero={stale_email_queue:0,stuck_email_workers:0,pending_attachment_scans:0,stuck_attachment_scans:0,scan_errors:0,malware_detected:0,email_bounces:0,orphan_files_over_48h:0};
function harness(metrics=zero,deliveryStatus=200){
 const deliveries=[];let queries=0;
 const context={Request,Response,AbortSignal,createClient:()=>({rpc:async()=>{queries++;return {data:metrics,error:null};}}),
  fetch:async(url,options)=>{deliveries.push({url,...options});return new Response('',{status:deliveryStatus});},
  Deno:{env:{get:name=>({OPS_HEALTH_WORKER_SECRET:'fixture-secret',SUPABASE_URL:'https://fixture.example.test',SUPABASE_SERVICE_ROLE_KEY:'fixture-private',OPS_ALERT_WEBHOOK_URL:'https://alerts.example.test/receiver'})[name]},serve(fn){this.handler=fn;}}};
 vm.runInNewContext(ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText,context);
 return {deliveries,queries:()=>queries,probe:secret=>context.Deno.handler(new Request('https://fixture.example.test/health',{method:'POST',headers:{'x-tercis-worker-secret':secret??'fixture-secret'}}))};
}
test('health rejects unauthenticated requests without querying counters or dispatching alerts',async()=>{
 const h=harness();assert.equal((await h.probe('wrong')).status,401);assert.equal(h.queries(),0);assert.equal(h.deliveries.length,0);
});
test('complete zero counters are healthy; positive counters reach the controlled receiver',async()=>{
 const healthy=harness();assert.equal((await (await healthy.probe()).json()).status,'ok');assert.equal(healthy.deliveries.length,0);
 const h=harness({...zero,stuck_email_workers:2});const response=await h.probe();assert.equal(response.status,200);
 assert.equal((await response.json()).alerted,1);assert.equal(h.deliveries.length,1);
 const payload=JSON.parse(h.deliveries[0].body);assert.deepEqual(payload.alerts,[{metric:'stuck_email_workers',count:2}]);
 assert.equal(JSON.stringify(payload).includes('fixture-private'),false);
});
test('unknown, missing, negative and non-integer counters never report healthy',async()=>{
 for(const metrics of [{},[],null,{...zero,extra:1},{...zero,scan_errors:-1},{...zero,scan_errors:1.5},{...zero,scan_errors:NaN}]){
  const h=harness(metrics);assert.equal((await h.probe()).status,500);assert.equal(h.deliveries.length,0);
 }
});
test('failed alert delivery is an unhealthy probe rather than confirmed delivery',async()=>{
 const h=harness({...zero,scan_errors:1},503);assert.equal((await h.probe()).status,500);assert.equal(h.deliveries.length,1);
});
