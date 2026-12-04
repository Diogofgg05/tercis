import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import ts from 'typescript';
async function moduleURL(url){
 let source=ts.transpileModule(await readFile(url,'utf8'),{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText;
 for(const match of [...source.matchAll(/from ['"]([^'"]+)['"]/g)])if(match[1].startsWith('.'))source=source.replace(match[0],`from '${await moduleURL(new URL(match[1]+(match[1].endsWith('.ts')?'':'.ts'),url))}'`);
 return 'data:text/javascript;base64,'+Buffer.from(source).toString('base64');
}
const {validateBudget,normaliseEditorBudget}=await import(await moduleURL(new URL('../../src/lib/budgetValidation.ts',import.meta.url)));
const {mergeBudgetConflict}=await import(await moduleURL(new URL('../../src/lib/budgetConflict.ts',import.meta.url)));
const {transitionQuote}=await import(await moduleURL(new URL('../../src/lib/quoteWorkflow.ts',import.meta.url)));
const {draftFields}=await import(await moduleURL(new URL('../../src/lib/draftRecovery.ts',import.meta.url)));
const quote={id:'q',organization_id:'org',version:3,name:'Panel',date:'2026-11-24',valid_until:'2026-12-24',company_id:'client',items:[{id:'i',description:'Switch',quantity:1,unit_cost:12,margin:20,discount:0}],commercial_document:{issuer_name:'Issuer',issuer_tax_id:'PT123456789',issuer_address:'Street',payment_terms:'30 days'}};
test('submission checklist covers customer, dates, lines, confirmed costs and issuer while partial drafts can save',()=>{
 assert.deepEqual(validateBudget(quote,true),[]);
 const draft={...quote,company_id:null,items:[],commercial_document:{}};
 assert.deepEqual(validateBudget(draft),[]);
 const issues=validateBudget(draft,true);
 for(const key of ['company_id','items','commercial_document.issuer_name','commercial_document.issuer_tax_id','commercial_document.issuer_address','commercial_document.payment_terms'])assert.ok(issues.some(i=>i.field===key));
 const invalid={...quote,valid_until:'2026-10-01',items:[{...quote.items[0],unit_cost:NaN,quantity:0,discount:101}],commercial_document:{...quote.commercial_document,issuer_email:'bad'}};
 const errors=validateBudget(invalid,true);assert.ok(errors.some(i=>i.field==='valid_until'));
 for(const field of ['unit_cost','quantity','discount'])assert.ok(errors.some(i=>i.itemId==='i'&&i.field===field));
 assert.ok(errors.some(i=>i.field==='commercial_document.issuer_email'));
});
test('editor normalization retains metadata and pending costs and never confirms a missing cost',()=>{
 const source={...quote,items:[{...quote.items[0],unit_cost:undefined,price_pending:true,budget_id:'q',notes:'Keep this'}]};
 const normal=normaliseEditorBudget(source);
 assert.equal(normal.items[0].price_pending,true);assert.equal(normal.items[0].budget_id,'q');assert.equal(normal.items[0].notes,'Keep this');
 assert.ok(validateBudget(normal).some(i=>i.field==='unit_cost'));
 assert.equal(JSON.parse(JSON.stringify(draftFields(normal))).items[0].price_pending,true);
 assert.equal(normaliseEditorBudget({...quote,items:[{id:'i',quantity:1}]}).items[0].price_pending,true);
});
test('conflict resolution recovers only explicitly chosen fields and keeps the authoritative lock version and state',()=>{
 const local={...quote,version:3,name:'My title',notes:'Local note',status:'rascunho'};
 const remote={...quote,version:4,name:'Server title',notes:'Server note',status:'aprovado'};
 const merged=mergeBudgetConflict(local,remote,['name']);
 assert.equal(merged.name,'My title');assert.equal(merged.notes,'Server note');assert.equal(merged.version,4);assert.equal(merged.status,'aprovado');
 assert.equal(local.version,3);
 assert.throws(()=>mergeBudgetConflict(local,{...remote,organization_id:'other'},['name']));
 assert.throws(()=>mergeBudgetConflict(local,remote,['version']));
});
test('quote response requires a reason, forwards the published lock version and rejects unconfirmed receipts',async()=>{
 let calls=0,args;
 const client={rpc:(name,input)=>{calls++;args=input;assert.equal(name,'tercis_transition_quote');return {single:async()=>({data:{id:'q',version:4,status:'pedido_alteracoes'},error:null})};}};
 await assert.rejects(transitionQuote(client,quote,'pedido_alteracoes','  '),/motivo/);assert.equal(calls,0);
 await transitionQuote(client,quote,'pedido_alteracoes',' New delivery date ');
 assert.equal(args.p_expected_version,3);assert.equal(args.p_reason,'New delivery date');
 await assert.rejects(transitionQuote({rpc:()=>({single:async()=>({data:{id:'q',version:99,status:'aceite'}})})},quote,'aceite'),/confirmad/);
 await assert.rejects(transitionQuote({rpc:()=>({single:async()=>({error:{code:'PGRST202'}})})},quote,'aceite'),/atualização/);
});
