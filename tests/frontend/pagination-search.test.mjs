import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import ts from 'typescript';
import {createClient} from '@supabase/supabase-js';
async function load(name){const source=await readFile(new URL('../../src/lib/'+name+'.ts',import.meta.url),'utf8');const {outputText}=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}});return import('data:text/javascript;base64,'+Buffer.from(outputText).toString('base64'));}
const {readAllCompanies,searchCompanies,searchCompanyBudgets,searchBudgetCursorPage,textSearch}=await load('directorySearch');
const {readBudgetNoteDirectory,readConversationPreviews}=await load('messageSearch');
const companies=Array.from({length:1305},(_,i)=>({id:'id-'+String(i).padStart(5,'0'),name:i===1304?'Hidden needle':'Client '+String(i).padStart(5,'0'),active:true,sector:'Industrial',created_at:'2026-11-20'}));
function backend(tables,{cap=37,omitCount=false}={}){
 const calls=[];
 const client=createClient('https://fixture.example.test','public-fixture',{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false},global:{fetch:async(input)=>{
  const url=new URL(input),p=url.searchParams;calls.push(url);
  let rows=[...(tables[url.pathname.split('/').pop()]??[])];
  for(const [key,value] of p){
   if(value.startsWith('gt.'))rows=rows.filter(r=>r[key]>value.slice(3));
   if(value.startsWith('eq.'))rows=rows.filter(r=>String(r[key])===value.slice(3));
   if(value.startsWith('in.')){const ids=value.slice(4,-1).split(',').map(v=>v.replaceAll('"',''));rows=rows.filter(r=>ids.includes(String(r[key])));}
   if(value.startsWith('ilike.')){const term=value.slice(6).replace(/^%|%$/g,'').replace(/\\([%_])/g,'$1').toLowerCase();rows=rows.filter(r=>String(r[key]??'').toLowerCase().includes(term));}
  }
  if(p.get('or')){const match=p.get('or').match(/ilike\."%(.+?)%"/);if(match){const term=match[1].replace(/\\([%_"\\])/g,'$1').toLowerCase();rows=rows.filter(r=>['name','city','sector','email','phone','tax_id'].some(key=>String(r[key]??'').toLowerCase().includes(term)));}}
  const order=p.get('order')??'id.asc';const [key,direction]=order.split(',')[0].split('.');rows.sort((a,b)=>(String(a[key]??'').localeCompare(String(b[key]??''))||a.id.localeCompare(b.id))*(direction==='desc'?-1:1));
  const count=rows.length,offset=Number(p.get('offset')??0),limit=Math.min(Number(p.get('limit')??cap),cap);
  rows=rows.slice(offset,offset+limit);
  const headers={'Content-Type':'application/json'};if(!omitCount)headers['Content-Range']=`${offset}-${Math.max(offset,offset+rows.length-1)}/${count}`;
  return new Response(JSON.stringify(rows),{status:200,headers});
 }}});
 return {client,calls};
}

test('complete directory follows keyset pages beyond 1000 and handles a lower API cap',async()=>{
 const {client,calls}=backend({companies});const result=await readAllCompanies(client);
 assert.equal(result.length,1305);assert.equal(new Set(result.map(r=>r.id)).size,1305);assert.ok(result.some(r=>r.name==='Hidden needle'));
 assert.ok(calls.length>30);assert.ok(calls.slice(1).every(url=>url.searchParams.has('id')));
});

test('history filters include inactive customers while assignment directories stay active only',async()=>{
 const rows=[...companies,{id:'inactive',name:'Old customer',active:false}];
 const {client}=backend({companies:rows});
 assert.equal((await readAllCompanies(client)).some(row=>!row.active),false);
 assert.equal((await readAllCompanies(client,true)).some(row=>row.id==='inactive'),true);
});
test('server search finds a record outside the original page and range pages carry exact totals',async()=>{
 const {client,calls}=backend({companies});
 const hit=await searchCompanies(client,{query:'needle',sector:'all',sort:'name',page:0});
 assert.equal(hit.total,1);assert.equal(hit.items[0].id,'id-01304');assert.match(calls[0].searchParams.get('or'),/name.ilike/);
 const page=await searchCompanies(client,{query:'',sector:'Industrial',sort:'name',page:40});
 assert.equal(page.total,1305);assert.equal(page.items.length,25);assert.equal(calls.at(-1).searchParams.get('offset'),'1000');
});
test('quote-count sorting ranks all matches rather than the current page',async()=>{
 const {client}=backend({companies});
 const result=await searchCompanies(client,{query:'',sector:'all',sort:'quotes',page:0},{'id-01304':300,'id-01000':200});
 assert.equal(result.total,1305);assert.equal(result.items[0].id,'id-01304');assert.equal(result.items[1].id,'id-01000');
});
test('all and inactive customer filters retain inactive records in ordinary and commercial-history sorting',async()=>{
 const {client}=backend({companies:[companies[0],{...companies[1],active:false}]});
 for(const sort of ['name','quotes']){
  const all=await searchCompanies(client,{query:'',sector:'all',sort,page:0,status:'all'},{});
  assert.equal(all.total,2);
  const inactive=await searchCompanies(client,{query:'',sector:'all',sort,page:0,status:'inactive'},{});
  assert.equal(inactive.total,1);assert.equal(inactive.items[0].active,false);
 }
});
test('missing count or truncated range pages fail explicitly instead of reporting a complete list',async()=>{
 const noCount=backend({companies},{omitCount:true});
 await assert.rejects(searchCompanies(noCount.client,{query:'',sector:'all',sort:'name',page:0}),/total/);
 const truncated=backend({companies},{cap:10});
 await assert.rejects(searchCompanies(truncated.client,{query:'',sector:'all',sort:'name',page:0}),/incompleta/);
 assert.match(textSearch(['name'],'a,b("x")%_'),/^name\.ilike\."%a,b\(\\"x\\"\)\\%\\_%"$/);
});
test('customer quote history queries the database directly with customer scope and a new page',async()=>{
 const budgets=Array.from({length:32},(_,i)=>({id:'q'+String(i).padStart(3,'0'),company_id:'customer',is_example:false,created_at:'2026-11-20',budget_items:[{quantity:1,unit_cost:10}]}));
 const {client,calls}=backend({budgets});const result=await searchCompanyBudgets(client,'customer',2);
 assert.equal(result.total,32);assert.equal(result.items.length,10);assert.equal(result.items[0].items[0].quantity,1);
 assert.equal(calls[0].searchParams.get('company_id'),'eq.customer');assert.equal(calls[0].searchParams.get('offset'),'20');
});
test('note search includes old messages beyond 200 and all accessible proposal headers',async()=>{
 const notes=Array.from({length:251},(_,i)=>({id:'m'+String(i).padStart(4,'0'),budget_id:'q1',body:i===0?'Ancient needle':'ordinary note',created_at:'2026-11-20',visibility:'internal'}));
 const {client,calls}=backend({budget_messages:notes,budgets:[{id:'q1',name:'Proposal'}]});
 const all=await readBudgetNoteDirectory(client,'',false);assert.equal(all.messages.length,251);
 const found=await readBudgetNoteDirectory(client,'needle',false);assert.equal(found.messages.length,1);assert.equal(found.messages[0].id,'m0000');
 assert.ok(calls.some(url=>url.searchParams.get('body')==='ilike.%needle%'));
});
test('missing batch endpoint preserves quiet conversations through the legacy reader',async()=>{
 const rows=[{id:'m1',sender_id:'actor',recipient_id:'old-peer',body:'Old but latest for peer',created_at:'2020-01-01'}];
 const {client,calls}=backend({tercis_direct_messages:rows});client.rpc=async()=>({data:null,error:{code:'PGRST202'}});const result=await readConversationPreviews(client,'actor',['old-peer','empty-peer']);
 assert.equal(result['old-peer'].id,'m1');assert.equal(result['empty-peer'],undefined);assert.equal(calls.length,2);
 assert.ok(calls.every(url=>url.searchParams.get('limit')==='1'&&url.searchParams.has('recipient_id')));
});

test('501 conversation previews require three requests and retain empty and quiet peers',async()=>{
 const peers=Array.from({length:501},(_,i)=>'peer-'+i),calls=[];
 const client={rpc:async(name,args)=>{calls.push({name,args});return {data:args.p_peers.map(peer=>({peer_id:peer,message:peer==='peer-500'?{id:'old',sender_id:peer,recipient_id:'actor',created_at:'2020-01-01'}:null})),error:null};}};
 const result=await readConversationPreviews(client,'actor',[...peers,'peer-500']);
 assert.equal(calls.length,3);assert.equal(result['peer-500'].id,'old');
 assert.ok(calls.every(call=>call.name==='tercis_conversation_previews'&&call.args.p_peers.length<=200));
});

test('preview authorization failures and incomplete or foreign responses never fall back',async()=>{
 for(const response of [{data:null,error:{code:'42501'}},{data:[],error:null},{data:[{peer_id:'other',message:null}],error:null},{data:[{peer_id:'peer',message:{id:'foreign',created_at:'2026',sender_id:'other',recipient_id:'actor'}}],error:null}]){
  let legacy=0;
  const client={rpc:async()=>response,from:()=>{legacy++;throw new Error('Unexpected legacy query');}};
  await assert.rejects(readConversationPreviews(client,'actor',['peer']));assert.equal(legacy,0);
 }
});

test('searching a quote reference keeps its notes even when message bodies do not match',async()=>{
 const notes=[{id:'m1',budget_id:'q1',body:'Technical comment without the reference',created_at:'2026-11-20',visibility:'internal'}];
 const {client,calls}=backend({budget_messages:notes,budgets:[{id:'q1',name:'Proposal',ref:'ORC-LOOKUP'}]});
 const result=await readBudgetNoteDirectory(client,'ORC-LOOKUP',false);
 assert.equal(result.messages.length,1);assert.equal(result.messages[0].body,notes[0].body);
 assert.ok(calls.some(url=>url.searchParams.get('budget_id')==='in.(q1)'));
 assert.ok(calls.filter(url=>url.pathname.endsWith('/budgets')).every(url=>!url.searchParams.get('select').startsWith('*')));
});

test('budget cursor uses exact count when an API cap hides the next-page sentinel',async()=>{
 const rows=Array.from({length:101},(_,i)=>({id:'q'+String(i).padStart(3,'0'),created_at:'2026-11-20T12:00:00Z'}));
 const {client}=backend({tercis_budget_search_cursor:rows},{cap:37});
 const result=await searchBudgetCursorPage(client,{query:'',status:'todos',archived:false,after:null});
 assert.equal(result.items.length,37);assert.equal(result.hasMore,true);
 const noCount=backend({tercis_budget_search_cursor:rows},{omitCount:true});
 await assert.rejects(searchBudgetCursorPage(noCount.client,{query:'',status:'todos',archived:false,after:null}),/total/);
});
