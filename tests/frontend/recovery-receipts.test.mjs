import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import ts from 'typescript';
async function moduleURL(url){let source=ts.transpileModule(await readFile(url,'utf8'),{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText;for(const match of [...source.matchAll(/from ['"]([^'"]+)['"]/g)])if(match[1].startsWith('.'))source=source.replace(match[0],`from '${await moduleURL(new URL(match[1]+(match[1].endsWith('.ts')?'':'.ts'),url))}'`);return 'data:text/javascript;base64,'+Buffer.from(source).toString('base64');}
const load=async name=>import(await moduleURL(new URL('../../src/lib/'+name+'.ts',import.meta.url)));
const {writeDraft,listDrafts,removeDraft}=await load('draftRecovery');
const {confirmBudgetSave,confirmBudgetTransition,confirmBudgetArchive,parseServiceReadiness}=await load('commercialReceipts');
function storage(){const map=new Map();return {get length(){return map.size;},key:i=>[...map.keys()][i]??null,getItem:key=>map.get(key)??null,setItem:(key,value)=>map.set(key,value),removeItem:key=>map.delete(key)};}
const scope={userId:'actor-a',organizationId:'org-a',demo:false};
const budget={id:'q1',ref:'Q1',name:'Uncommitted work',organization_id:'org-a',created_by:'actor-a',status:'rascunho',version:4,
  date:'2026-11-20',valid_until:'2026-12-20',notes:'Unsaved note',company_id:null,assigned_to:'actor-a',sector:'Industrial',client_contact:'',client_email:'',include_tax:true,tax_rate:23,
  items:[{description:'Motor',quantity:2,unit_cost:12.5}],company:{name:'DO NOT CACHE JOINED CLIENT'},creator:{email:'DO NOT CACHE PROFILE'}};

test('recovery persists commercial edits across reload and isolates user, company and demo',()=>{
  const db=storage();writeDraft(db,scope,'tab-a',budget,4);
  const loaded=listDrafts(db,{...scope});assert.equal(loaded.length,1);assert.equal(loaded[0].budget.items[0].quantity,2);
  assert.equal(loaded[0].baseVersion,4);assert.equal(loaded[0].budget.company,undefined);assert.equal(loaded[0].budget.creator,undefined);
  for(const changed of [{userId:'other'},{organizationId:'other'},{demo:true}])assert.equal(listDrafts(db,{...scope,...changed}).length,0);
});
test('acknowledgement removes only its exact copy, never a newer edit or another tab',()=>{
  const db=storage();const first=writeDraft(db,scope,'tab-a',budget,4);
  const second=writeDraft(db,scope,'tab-a',{...budget,name:'Newer edit'},4);
  writeDraft(db,scope,'tab-b',{...budget,name:'Other tab'},4);
  assert.equal(removeDraft(db,first),false);assert.equal(listDrafts(db,scope).length,2);
  assert.equal(removeDraft(db,second),true);assert.equal(listDrafts(db,scope)[0].budget.name,'Other tab');
});
test('unconfirmed new draft, corrupt storage and unavailable storage never become confirmed saves',()=>{
  const db=storage();const row=writeDraft(db,scope,'tab-a',budget,null);assert.equal(row.baseVersion,null);
  db.setItem(row.key,'not json');assert.deepEqual(listDrafts(db,scope),[]);
  assert.throws(()=>writeDraft({...db,setItem:()=>{throw new Error('Quota exceeded');}},scope,'tab-a',budget,4),/Quota/);
  assert.throws(()=>writeDraft(db,{...scope,organizationId:'foreign'},'tab-a',budget,4),/contexto/);
});
test('save receipts require matching ID, committed version and a real reference',()=>{
  assert.deepEqual(confirmBudgetSave({id:'q1',version:1,ref:'Q-1'},'q1',1,false),{id:'q1',version:1,ref:'Q-1'});
  assert.equal(confirmBudgetSave({id:'q1',version:5,ref:'Q-1'},'q1',4,true).version,5);
  for(const row of [null,[],{}, {id:'wrong',version:5,ref:'Q'},{id:'q1',version:4,ref:'Q'},{id:'q1',version:6,ref:'Q'},{id:'q1',version:'5',ref:'Q'},{id:'q1',version:5,ref:' '}])assert.throws(()=>confirmBudgetSave(row,'q1',4,true));
});
test('transitions and archives never infer success from an empty or mismatching response',()=>{
  assert.equal(confirmBudgetTransition({id:'q1',version:5,status:'aprovado'},'q1',4,'aprovado').status,'aprovado');
  for(const row of [null,{id:'q1',version:5,status:'enviado'},{id:'q1',version:4,status:'aprovado'}])assert.throws(()=>confirmBudgetTransition(row,'q1',4,'aprovado'));
  assert.equal(confirmBudgetArchive({id:'q1',version:5,archived_at:null},'q1',4,false).archived_at,null);
  assert.throws(()=>confirmBudgetArchive({id:'q1',version:5,archived_at:null},'q1',4,true));
  assert.throws(()=>confirmBudgetArchive({id:'q1',version:5,archived_at:'bad date'},'q1',4,true));
});
test('service readiness rejects malformed nested configuration before rendering',()=>{
  const valid={email:{state:'disabled',ready:false,missing:[]},billing:{enabled:false},antivirus:{configured:false}};
  assert.deepEqual(parseServiceReadiness(valid),valid);
  for(const data of [null,{},[],{...valid,email:null},{...valid,billing:{enabled:'true'}}])assert.throws(()=>parseServiceReadiness(data));
});
