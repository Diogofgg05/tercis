import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import ts from 'typescript';
async function moduleURL(url){
 let source=ts.transpileModule(await readFile(url,'utf8'),{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText;
 for(const match of [...source.matchAll(/from ['"]([^'"]+)['"]/g)])if(match[1].startsWith('.'))source=source.replace(match[0],`from '${await moduleURL(new URL(match[1]+(match[1].endsWith('.ts')?'':'.ts'),url))}'`);
 return 'data:text/javascript;base64,'+Buffer.from(source+'\n//# sourceURL='+url.href).toString('base64');
}
const load=async path=>import(await moduleURL(new URL('../../'+path,import.meta.url)));
const {emptyStudio,validateStudio,pruneStudio,quotationAnalysis,simulateQuotation,groupKinds}=await load('src/quotation/studio.ts');
const {bomNumber,bomToItems,matchBom,readBom}=await load('src/quotation/bom.ts');
const {duplicateBudgetDraft}=await load('src/domain/budget-drafts.ts');
const {percentageRatio}=await load('supabase/functions/_shared/decimal.ts');
const {saveBudgetCompatible}=await load('src/lib/budgetSave.ts');
const {readBudgetForOpen}=await load('src/lib/budgetRead.ts');
const {draftFields}=await load('src/lib/draftRecovery.ts');
const {applyDocumentTemplate}=await load('src/quotation/templateContent.ts');
const {parseQuoteMetrics}=await load('src/lib/quoteMetrics.ts');
const {quotePreferenceKey,parseBudgetFilters}=await load('src/lib/quotePreferences.ts');
test('metrics reject partial, corrupt and out-of-range server responses',()=>{
 const valid={count:0,total:0,negotiation:0,approved:0,pending:0,expired:0,conversion:null};assert.deepEqual(parseQuoteMetrics(valid),valid);
 for(const invalid of [{},{...valid,total:NaN},{...valid,pending:1},{...valid,conversion:101},{...valid,conversion:undefined},{...valid,count:.5}])assert.throws(()=>parseQuoteMetrics(invalid));
});
test('quote preferences isolate identities and tenants and constrain restored filters',()=>{
 const a={id:'a',organization_id:'one',role:'company_admin'};
 for(const other of [{...a,id:'b'},{...a,organization_id:'two'},{...a,role:'client'},{...a,company_id:'customer'}])assert.notEqual(quotePreferenceKey(a,'filters'),quotePreferenceKey(other,'filters'));
 const f=parseBudgetFilters({query:'x'.repeat(1000),status:'constructor',archived:'true',sort:'sql',dateFrom:'not-a-date',companyId:'customer'});
 assert.equal(f.query.length,100);assert.equal(f.status,'todos');assert.equal(f.sort,'date_desc');assert.equal(f.archived,false);assert.equal(f.dateFrom,'');assert.equal(f.companyId,'customer');
});
const group='00000000-0000-4000-8000-000000000101',panel='00000000-0000-4000-8000-000000000102';
const quote={id:'q',ref:'Q1',name:'QA',status:'rascunho',version:2,organization_id:'org-a',include_tax:true,tax_rate:23,panels:[{id:panel,name:'Q1',serial_number:'SN'}],items:[{id:'one',description:'Material',unit_cost:10,quantity:100,margin:100,discount:0},{id:'two',description:'Labour',unit_cost:100,quantity:1,margin:0,discount:0}]};
test('full templates copy content while preserving destination customer, version and identity',()=>{
 const target={...quote,id:'destination',ref:'DEST',name:'Current proposal',version:17,company_id:'current-customer',created_by:'current-actor',date:'2026-12-03',valid_until:'2027-01-03',status:'rascunho'};
 let id=0;const result=applyDocumentTemplate({budget:{...quote,company_id:'source-customer',status:'enviado'},items:quote.items},target,{id:'current-actor',role:'company_admin',organization_id:'org-a'},()=>String(++id));
 for(const key of ['id','ref','name','version','company_id','created_by','date','valid_until','status'])assert.equal(result[key],target[key]);
 assert.deepEqual(result.items.map(i=>i.id),['1','2']);assert.ok(result.items.every(i=>i.price_pending));assert.equal(result.panels[0].serial_number,'');
 assert.equal(quote.items[0].id,'one');assert.equal(quote.panels[0].serial_number,'SN');
});
test('industrial cost categories reconcile without double counting revenue or cost',()=>{
 for(const kind of Object.keys(groupKinds)){
  const studio={...emptyStudio(),groups:[{id:group,name:'Industrial cost',kind}],assignments:{one:group}};
  validateStudio(studio,quote.items,quote.panels);
  const analysis=quotationAnalysis({...quote,studio});
  assert.equal(analysis.costs,1100);assert.equal(analysis.net,2100);
  if(kind!=='unclassified')assert.equal(analysis.distribution[kind],1000);
  assert.equal(Object.values(analysis.distribution).reduce((a,b)=>a+b,0),1100);
 }
});
test('five thousand assignments prune deleted lines without losing remaining classifications',()=>{
 const items=Array.from({length:5000},(_,i)=>({id:'industrial-'+i}));
 const studio={...emptyStudio(),groups:[{id:group,name:'Montagem',kind:'assembly'}],assignments:Object.fromEntries(items.map(i=>[i.id,group]))};
 const result=pruneStudio(studio,items.slice(1),[]);
 assert.equal(Object.keys(result.assignments).length,4999);assert.equal(result.assignments['industrial-0'],undefined);assert.equal(result.assignments['industrial-4999'],group);
});
test('profitability uses exact line cents and weighted gross margin, separate from cost markup',()=>{
 const a=quotationAnalysis(quote);assert.equal(a.net,2100);assert.equal(a.gross,2583);assert.equal(a.costs,1100);assert.equal(a.profit,1000);assert.equal(a.margin,47.619);assert.equal(a.markup,90.9091);assert.equal(a.distribution.unclassified,1100);
 assert.equal(percentageRatio(1,6),16.6667);assert.equal(percentageRatio(-1,6),-16.6667);assert.equal(percentageRatio(1,0),null);
 const empty=quotationAnalysis({...quote,items:[]});assert.equal(empty.margin,null);assert.equal(empty.markup,null);assert.equal(empty.gross,0);
});
test('discounts and negative profit reconcile to the same commercial engine',()=>{
 const a=quotationAnalysis({...quote,items:[{id:'a',unit_cost:10.34,margin:74.33,discount:40.89,quantity:649}]});assert.equal(a.net,6915.1);assert.equal(a.discount,4783.58);assert.equal(a.costs,6710.66);assert.equal(a.profit,204.44);
 const loss=quotationAnalysis({...quote,items:[{id:'x',unit_cost:100,margin:0,discount:20,quantity:1}]});assert.equal(loss.profit,-20);assert.equal(loss.margin,-25);
});
test('simulations remain isolated until the caller explicitly applies their result',()=>{
 const source=structuredClone(quote),copy=simulateQuotation(source,12.345678,3.456789);assert.deepEqual(source,quote);assert.notEqual(copy.items,source.items);assert.equal(copy.items[0].margin,12.3457);assert.equal(copy.items[0].discount,3.4568);assert.equal(copy.items[0].id,'one');
 for(const [m,d] of [[NaN,0],[-1,0],[1,101],[1,Infinity]])assert.throws(()=>simulateQuotation(source,m,d));
});
test('group assignments and panel specifications must belong to the same document',()=>{
 const studio={...emptyStudio(),groups:[{id:group,name:'BOM',kind:'materials'}],assignments:{one:group},panel_specs:{[panel]:{width:600,height:800,group_id:group}}};
 assert.equal(validateStudio(studio,quote.items,quote.panels),studio);const a=quotationAnalysis({...quote,studio});assert.equal(a.distribution.materials,1000);assert.equal(a.distribution.unclassified,100);
 for(const patch of [{schema:2},{groups:[...studio.groups,...studio.groups]},{assignments:{foreign:group}},{panel_specs:{unknown:{width:10}}},{panel_specs:{[panel]:{width:NaN}}},{private_customer:{email:'must not cache'}}])assert.throws(()=>validateStudio({...studio,...patch},quote.items,quote.panels));
 const cleaned=pruneStudio({...studio,groups:[]},[],[]);assert.deepEqual(cleaned.assignments,{});assert.deepEqual(cleaned.panel_specs,{});
});
test('duplicates rekey every item and panel, clear serials and preserve valid group links',()=>{
 const original={...quote,studio:{...emptyStudio(),groups:[{id:group,name:'BOM',kind:'materials'}],assignments:{one:group},panel_specs:{[panel]:{width:600}}}};
 let n=200;const uuid=()=>`00000000-0000-4000-8000-${String(n++).padStart(12,'0')}`;
 const copy=duplicateBudgetDraft(original,{id:'actor',organization_id:'org-a',role:'company_admin'},'copy','Q2',uuid);assert.notEqual(copy.items[0].id,'one');assert.notEqual(copy.studio.groups[0].id,group);assert.equal(copy.studio.assignments[copy.items[0].id],copy.studio.groups[0].id);assert.equal(copy.panels[0].serial_number,'');assert.equal(copy.studio.panel_specs[copy.panels[0].id].width,600);
 const legacy=duplicateBudgetDraft({...quote,items:[{quantity:1},{quantity:2}]},{id:'actor',role:'company_admin'},'copy','Q2',uuid);assert.notEqual(legacy.items[0].id,legacy.items[1].id);
 assert.deepEqual(draftFields(original).studio,original.studio);
});
test('BOM decimals use the declared locale and reject grouping, formulas and excess precision',()=>{
 assert.equal(bomNumber('12,3456',',',4),12.3456);assert.equal(bomNumber('0.125','.',3),0.125);
 for(const value of ['1.234,56','1 000','1e3','=1+1','-1','1,12345',''])assert.ok(Number.isNaN(bomNumber(value,',',4)),value);
});
test('BOM reader preserves quoted CSV and enforces row, format and file bounds',async()=>{
 assert.deepEqual(await readBom(new File(['ref;description;qty\nABC;"A; B";1'], 'bom.csv')), [['ref','description','qty'],['ABC','A; B','1']]);
 await assert.rejects(readBom(new File(['x'],'native.elk')),/CSV ou XLSX/);
 await assert.rejects(readBom(new File(['x'.repeat(2*1024*1024+1)],'bom.csv')),/2 MB/);
 await assert.rejects(readBom(new File(['ref;qty\n'+Array.from({length:501},()=> 'ABC;1').join('\n')],'bom.csv')),/500/);
});
test('BOM matching is exact, bounded, and never substitutes technical equivalents',async()=>{
 const rows=[['ref','description','qty','cost'],['A','First','1,5','12,3456'],['A','Second','2',''],['UNKNOWN','Service','1','25']];let active=0,maximum=0;
 const review=await matchBom(rows,{reference:0,description:1,quantity:2,cost:3,unit:-1},',',async ref=>{active++;maximum=Math.max(maximum,active);await new Promise(r=>setTimeout(r,5));active--;return [{id:'catalog-a',code:'A',reference:'A-1',description:'Catalog item',unit_cost:10,unit:'un',price_pending:false},{id:'near',code:ref+'-OTHER',description:'Not equivalent',unit_cost:1}];});
 assert.ok(maximum<=4);assert.equal(review[0].matches.length,1);assert.equal(review[0].duplicate,true);assert.equal(review[1].cost,'10');assert.equal(review[2].matches.length,0);assert.equal(review[2].selected,'');
 assert.throws(()=>bomToItems(review,',',()=> 'new-id'),/Reveja/);let id=0;const items=bomToItems(review.map(r=>({...r,confirmed:true})),',',()=> 'new-'+id++);assert.equal(items[0].unit_cost,12.3456);assert.equal(items[0].quantity,1.5);assert.equal(items[2].code,'UNKNOWN');assert.equal(items[0].margin,0);assert.notEqual(items[0].id,items[1].id);
});
test('studio save never falls back to an endpoint that would discard metadata',async()=>{
 const calls=[];const result=await saveBudgetCompatible({rpc:(name,args)=>{calls.push({name,args});return {single:async()=>({data:null,error:{code:'PGRST202'}})};}},{id:'q',studio:emptyStudio(),panels:[]},[],true);assert.equal(result.error.code,'PGRST202');assert.equal(calls.length,1);assert.equal(calls[0].name,'save_quotation_studio');
});
test('legacy database reads fall back only when the studio endpoint is absent',async()=>{
 const row={...quote,budget_items:quote.items};delete row.items;let queried=0;
 const table={select:()=>table,eq:()=>table,single:async()=>{queried++;return {data:row,error:null};}};
 const legacy={rpc:async()=>({data:null,error:{code:'PGRST202'}}),from:()=>table};assert.equal((await readBudgetForOpen(legacy,'q',false)).items.length,2);assert.equal(queried,1);
 await assert.rejects(readBudgetForOpen({...legacy,rpc:async()=>({data:null,error:{code:'42501'}})},'q',false),e=>e.code==='42501');assert.equal(queried,1);
});
