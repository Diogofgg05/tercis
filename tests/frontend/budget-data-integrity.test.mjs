import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import ts from 'typescript';
async function moduleURL(url){
 let source=ts.transpileModule(await readFile(url,'utf8'),{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText;
 for(const match of [...source.matchAll(/from ['"]([^'"]+)['"]/g)])if(match[1].startsWith('.'))source=source.replace(match[0],`from '${await moduleURL(new URL(match[1]+(match[1].endsWith('.ts')?'':'.ts'),url))}'`);
 return 'data:text/javascript;base64,'+Buffer.from(source).toString('base64');
}
const {parseBudgetFeed,validateBudgetRecord,readClientQuoteFeed}=await import(await moduleURL(new URL('../../src/lib/budgetRead.ts',import.meta.url)));
const {validateBudget,normaliseEditorBudget}=await import(await moduleURL(new URL('../../src/lib/budgetValidation.ts',import.meta.url)));
const {searchBudgetWorkspace}=await import(await moduleURL(new URL('../../src/lib/budgetWorkspace.ts',import.meta.url)));
const {DEFAULT_BUDGET_FILTERS}=await import(await moduleURL(new URL('../../src/lib/budgetFilters.ts',import.meta.url)));
const quote={id:'q',name:'Proposal',status:'rascunho',version:1,date:'2026-11-25',valid_until:'2026-12-25',items:[{id:'i',description:'Panel',quantity:1,unit_cost:20}]};

test('published history reads beyond 500 records with tied and missing dates',async()=>{
 const rows=Array.from({length:607},(_,i)=>({...quote,id:String(10000-i),created_at:i<505?'2026-11-28T12:00:00Z':null}));
 const calls=[];const client={rpc:async(name,args)=>{
  assert.equal(name,'tercis_client_quote_page');calls.push(args);
  const start=args.p_before_id?rows.findIndex(row=>row.id===args.p_before_id)+1:0,items=rows.slice(start,start+37),more=start+items.length<rows.length;
  return {data:{items,has_more:more,next:more?{id:items.at(-1).id,created_at:items.at(-1).created_at}:null},error:null};
 }};
 assert.deepEqual(await readClientQuoteFeed(client),rows);assert.ok(calls.length>16);
 for(const args of calls)assert.equal(args.p_page_size,100);
 await assert.rejects(readClientQuoteFeed({rpc:async()=>({data:{items:[quote],has_more:true,next:{id:'foreign',created_at:null}}})}),/Cursor/);
 await assert.rejects(readClientQuoteFeed(client,()=>false),/substituída/);
});
test('unconfirmed portal payloads and duplicated records cannot become an empty or successful list',()=>{
 assert.deepEqual(parseBudgetFeed([]),[]);assert.deepEqual(parseBudgetFeed([quote]),[quote]);
 for(const value of [null,{},'[]',[quote,quote],[{...quote,version:undefined}],[{...quote,items:null}]])assert.throws(()=>parseBudgetFeed(value));
});
test('corrupt panel identifiers, numeric data and commercial values are rejected before rendering',()=>{
 for(const patch of [{panels:[{id:'p',name:'Panel',serial_number:null}]},{panels:[{id:'p',name:'Panel',serial_number:'a'},{id:'p',name:'Panel',serial_number:'b'}]},{commercial_document:{issuer_name:{name:'Wrong shape'}}},{items:[{quantity:Infinity}]},{valid_until:123},{company:{name:{}}},{include_tax:'yes'},{include_tax:true,tax_rate:NaN}])assert.throws(()=>validateBudgetRecord({...quote,...patch},'q'));
 assert.throws(()=>validateBudgetRecord(quote,'other'));
});
test('missing dates remain visible blanks and cannot enter the autosave transaction',()=>{
 const editor=normaliseEditorBudget({...quote,date:null,valid_until:null});
 assert.equal(editor.date,'');assert.equal(editor.valid_until,'');
 assert.deepEqual(validateBudget(editor).map(issue=>issue.field),['date','valid_until']);
 assert.ok(validateBudget({...quote,tax_rate:Infinity}).some(issue=>issue.field==='tax_rate'));
});
test('incomplete first pages and a nonadvancing pagination cursor fail instead of looping',async()=>{
 for(const [data,cursor] of [[{items:[],total:1,has_more:false,next:null},null],[{items:[{id:'q'}],total:2,has_more:false,next:null},null],[{items:[{id:'q'}],total:2,has_more:true,next:{id:'q',value:'x'}},{id:'q',value:'x'}]])await assert.rejects(searchBudgetWorkspace({rpc:async()=>({data,error:null})},DEFAULT_BUDGET_FILTERS,cursor));
});
