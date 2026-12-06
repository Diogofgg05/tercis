import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import ts from 'typescript';
import {createClient} from '@supabase/supabase-js';

async function moduleURL(url){
 let source=ts.transpileModule(await readFile(url,'utf8'),{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText;
 for(const match of [...source.matchAll(/from ['"]([^'"]+)['"]/g)])if(match[1].startsWith('.'))source=source.replace(match[0],`from '${await moduleURL(new URL(match[1]+(match[1].endsWith('.ts')?'':'.ts'),url))}'`);
 return 'data:text/javascript;base64,'+Buffer.from(source).toString('base64');
}
const load=async file=>import(await moduleURL(new URL('../../src/lib/'+file,import.meta.url)));
const {readNotificationFeed}=await load('notifications.ts');
const {readBudgetForOpen}=await load('budgetRead.ts');
function backend(handler){
  const calls=[];
  const client=createClient('https://fixture.example.test','public-fixture-key',{
    auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false},
    global:{fetch:async(input,init)=>{
      const url=new URL(input);calls.push({url,init});
      const response=handler(url,init);
      return new Response(JSON.stringify(response.data),{
        status:response.status??200,
        headers:{'Content-Type':'application/json','Content-Range':response.range??'0-0/1'},
      });
    }},
  });
  return {client,calls};
}
const contacts=[{direction:'incoming',status:'pending'},{direction:'outgoing',status:'pending'},{direction:'incoming',status:'accepted'}];

test('notification refresh reads recipient-only unread messages, exact total and real actionable quotes',async()=>{
  const {client,calls}=backend(url=>({data:url.pathname.endsWith('tercis_direct_messages')
    ?[{id:'m1',body:'A new message',sender_id:'peer'}]:url.pathname.endsWith('tercis_commercial_alert_feed')?{total:25,has_more:true,items:[{id:'q1',ref:'Q1',name:'Quote',status:'pendente_aprovacao',version:1,reasons:[{kind:'pending_approval'}]}]}:url.pathname.includes('/rpc/')?contacts:[],range:'0-0/25'}));
  const feed=await readNotificationFeed(client,'actor',false,new Date('2026-11-19T12:00:00'));
  assert.equal(feed.unread,25);assert.equal(feed.requests,1);assert.equal(feed.quotes[0].id,'q1');
  const messages=calls.find(c=>c.url.pathname.endsWith('tercis_direct_messages'));
  assert.equal(messages.url.searchParams.get('recipient_id'),'eq.actor');
  assert.equal(messages.url.searchParams.get('read_at'),'is.null');
  assert.equal(messages.url.searchParams.get('limit'),'10');
  assert.equal(feed.quoteCount,25);
  const alertCall=calls.find(c=>c.url.pathname.endsWith('tercis_commercial_alert_feed'));
  assert.deepEqual(JSON.parse(alertCall.init.body),{p_today:'2026-11-19',p_limit:10});
});

test('client notifications never query private quote tables',async()=>{
  const {client,calls}=backend(url=>({data:url.pathname.includes('/rpc/')?contacts:[]}));
  const feed=await readNotificationFeed(client,'customer',true);
  assert.deepEqual(feed.quotes,[]);
  assert.deepEqual(feed.drafts,[]);assert.equal(feed.draftCount,0);
  assert.equal(calls.length,2);
  assert.ok(calls.every(c=>!c.url.pathname.endsWith('/budgets')));
});

test('draft notifications read a bounded page with an exact total and explicit organization scope',async()=>{
  const {client,calls}=backend(url=>({data:url.pathname.endsWith('tercis_commercial_alert_feed')?{total:0,items:[],has_more:false}:url.pathname.includes('/rpc/')?[]:url.searchParams.get('status')==='eq.rascunho'?[{id:'d1',status:'rascunho',ref:'D1',name:'Draft'}]:[],range:'0-0/37'}));
  const feed=await readNotificationFeed(client,'actor',false,new Date('2026-12-01T12:00:00'),'org-a');
  assert.equal(feed.draftCount,37);assert.equal(feed.drafts[0].id,'d1');
  const drafts=calls.find(c=>c.url.searchParams.get('status')==='eq.rascunho');
  assert.equal(drafts.url.searchParams.get('organization_id'),'eq.org-a');
  assert.equal(drafts.url.searchParams.get('limit'),'5');
  assert.equal(drafts.url.searchParams.get('archived_at'),'is.null');
  assert.equal(drafts.url.searchParams.get('is_example'),'eq.false');
  assert.match(new Headers(drafts.init.headers).get('Prefer'),/count=exact/);
  assert.ok(calls.filter(c=>c.url.pathname.endsWith('/budgets')).every(c=>c.url.searchParams.get('organization_id')==='eq.org-a'));
});

test('one failed notification query rejects the entire refresh instead of returning partial success',async()=>{
  const {client}=backend(url=>url.pathname.includes('/rpc/')
    ?{status:403,data:{message:'Permission denied',code:'42501'}}:{data:[{id:'fresh-message'}]});
  await assert.rejects(readNotificationFeed(client,'actor',false),error=>error.code==='42501');
});

test('opening a notification reads current header, version and ordered lines together',async()=>{
  const {client,calls}=backend(()=>({data:{id:'q1',name:'Current title',version:9,status:'enviado',
    items:[{id:'first',quantity:1,sort_order:1},{id:'second',quantity:1,sort_order:2}]}}));
  const budget=await readBudgetForOpen(client,'q1',false);
  assert.equal(budget.name,'Current title');assert.equal(budget.version,9);assert.equal(budget.status,'enviado');
  assert.deepEqual(budget.items.map(i=>i.id),['first','second']);
  assert.equal(calls.length,1);assert.match(calls[0].url.pathname,/rpc\/tercis_quote_studio$/);
  assert.equal(JSON.parse(calls[0].init.body).p_budget_id,'q1');
});

test('customer opening reads the published document by ID and never fetches supplier costs',async()=>{
  const published={id:'q1',name:'Published quote',status:'enviado',version:3,items:[{id:'line',quantity:1,unit_price:120}]};
  const {client,calls}=backend(()=>({data:published}));
  assert.deepEqual(await readBudgetForOpen(client,'q1',true),published);
  assert.equal(calls.length,1);assert.match(calls[0].url.pathname,/rpc\/tercis_client_quote$/);
  assert.equal(JSON.parse(calls[0].init.body).p_budget_id,'q1');
  const revoked=backend(()=>({data:null}));
  await assert.rejects(readBudgetForOpen(revoked.client,'revoked',true),/já não está disponível/);
});

test('deleted or forbidden quote cannot open a cached header',async()=>{
  const {client}=backend(()=>({status:406,data:{message:'No visible row',code:'PGRST116'}}));
  await assert.rejects(readBudgetForOpen(client,'q1',false),error=>error.code==='PGRST116');
});
