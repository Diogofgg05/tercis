import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import ts from 'typescript';
const cache=new Map();
async function url(file){if(cache.has(String(file)))return cache.get(String(file));let code=ts.transpileModule(await readFile(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText;for(const m of [...code.matchAll(/from ['"]([^'"]+)['"]/g)])if(m[1].startsWith('.'))code=code.replace(m[0],`from '${await url(new URL(m[1]+(m[1].endsWith('.ts')?'':'.ts'),file))}'`);const result='data:text/javascript;base64,'+Buffer.from(code).toString('base64');cache.set(String(file),result);return result;}
const {demoCommercialOperations:demo,parseCommercialOperations:parse,parseCommercialAlerts:alerts}=await import(await url(new URL('../../src/lib/commercialOperations.ts',import.meta.url)));
const {saveBudgetCompatible}=await import(await url(new URL('../../src/lib/budgetSave.ts',import.meta.url)));
const q={id:'one',ref:'Q1',name:'Industrial quotation',status:'aprovado',version:1,date:'2026-12-01',valid_until:'2027-01-01',include_tax:true,tax_rate:23,items:[{id:'i',quantity:1,unit_cost:100,margin:10,discount:0}]};
test('commercial contracts accept empty cohorts and reject partial, corrupt, unauthorized payloads',()=>{
 const valid=demo([],'2026-12-06',false);assert.deepEqual(parse(valid),valid);
 for(const patch of [{schema:2},{metrics:{...valid.metrics,total:NaN}},{financial:{net:1,cost:0,profit:1,margin:100,count:1}},{rows:{leaked:{cost:100}}},{trend:{...valid.trend,limited:null}}])assert.throws(()=>parse({...valid,...patch}));
});
test('conversion uses actual decisions, never unaccepted execution or open pipeline',()=>{
 const rows=['enviado','aceite','rejeitado','em_execucao','concluido','aprovado'].map((status,i)=>({...q,id:String(i),status}));
 const result=parse(demo(rows,'2026-12-06',true));assert.equal(result.metrics.conversion,50);assert.equal(result.metrics.won_count,1);assert.equal(result.metrics.approved,405.9);
 rows[3].accepted_at='2026-12-01T12:00:00Z';assert.equal(demo(rows,'2026-12-06',true).metrics.conversion,66.67);
 assert.throws(()=>parse({...result,metrics:{...result.metrics,conversion:100}}));
});
test('one alert groups multiple reasons, bounds the list and keeps private margins out of unprivileged views',()=>{
 const rows=Array.from({length:270},(_,i)=>({...q,id:String(i),status:'enviado',sent_at:'2026-11-01T12:00:00Z',valid_until:'2026-12-08'}));
 const data=parse(demo(rows,'2026-12-06',true));assert.equal(data.alerts.total,270);assert.equal(data.alerts.items.length,20);assert.equal(data.alerts.has_more,true);assert.equal(data.alerts.items[0].reasons.length,3);
 const basic=parse(demo(rows,'2026-12-06',false));assert.equal(basic.financial,null);assert.deepEqual(basic.rows,{});assert.equal(basic.alerts.items[0].reasons.length,2);
 assert.throws(()=>alerts({...data.alerts,items:[data.alerts.items[0],data.alerts.items[0]]}));
 assert.throws(()=>alerts({...data.alerts,has_more:false}));
 assert.throws(()=>alerts({...data.alerts,items:[{...data.alerts.items[0],reasons:[{kind:'constructor'}]}]}));
});
test('drafts stay out of actionable alerts, unknown acquisition prices stay out of estimated profit',()=>{
 const pending={...q,id:'pending',status:'rascunho',items:q.items.map(i=>({...i,price_pending:true}))};
 const data=parse(demo([q,pending],'2026-12-06',true));assert.equal(data.financial.count,1);assert.equal(data.financial.incomplete,1);assert.equal(data.financial.profit,10);assert.equal(data.alerts.items.some(a=>a.id==='pending'),false);
});
test('unconfirmed costs use an explicit capability with no destructive legacy fallback',async()=>{
 const calls=[],client={rpc(name,args){calls.push({name,args});return {single:async()=>({data:null,error:{code:'PGRST202'}})};}};
 const result=await saveBudgetCompatible(client,q,[{id:'one',unit_cost:0,price_pending:true}],true);
 assert.equal(result.error.code,'PGRST202');assert.equal(calls.length,1);assert.equal(calls[0].name,'save_quotation_cost_confirmation');assert.equal(calls[0].args.p_items[0].price_pending,true);
});
test('expired commercial offers do not inflate negotiation and monthly cohorts reconcile large values',()=>{
 const rows=Array.from({length:1250},(_,i)=>({...q,id:String(i),status:'enviado',date:i%2?'2026-11-01':'2026-12-01',valid_until:'2026-12-05'}));
 const result=parse(demo(rows,'2026-12-06',true));assert.equal(result.metrics.expired,1250);assert.equal(result.metrics.negotiation,0);assert.equal(result.metrics.total,169125);assert.equal(result.trend.months.reduce((n,m)=>n+m.count,0),1250);
});
