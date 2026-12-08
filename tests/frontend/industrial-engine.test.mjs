import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import ts from 'typescript';
const cache=new Map();
async function url(file){if(cache.has(String(file)))return cache.get(String(file));let code=ts.transpileModule(await readFile(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText;for(const m of [...code.matchAll(/from ['"]([^'"]+)['"]/g)])if(m[1].startsWith('.'))code=code.replace(m[0],`from '${await url(new URL(m[1]+(m[1].endsWith('.ts')?'':'.ts'),file))}'`);const result='data:text/javascript;base64,'+Buffer.from(code).toString('base64');cache.set(String(file),result);return result;}
const load=async file=>import(await url(new URL('../../'+file,import.meta.url)));
const {saleForMargin,priceLine}=await load('supabase/functions/_shared/decimal.ts');
const {insertIndustrialCost,supplierUnitCost}=await load('src/quotation/industrial.ts');
const {quotationAnalysis}=await load('src/quotation/studio.ts');
const {quoteDocumentHtml}=await load('src/lib/quoteDocument.ts');
const {duplicateBudgetDraft}=await load('src/domain/budget-drafts.ts');
const {applyDocumentTemplate}=await load('src/quotation/templateContent.ts');
const {draftFields}=await load('src/lib/draftRecovery.ts');
const {validateBudget}=await load('src/lib/budgetValidation.ts');
const {confirmIndustrialWrite}=await load('src/lib/industrialReceipts.ts');
const {transitionQuote}=await load('src/lib/quoteWorkflow.ts');
const {saveBudgetCompatible}=await load('src/lib/budgetSave.ts');
const id=n=>'10000000-0000-4000-8000-'+String(n).padStart(12,'0');
const profile={id:id(900),role:'company_admin',organization_id:id(901),active:true};
const base={id:id(1),name:'Industrial',ref:'QA',status:'rascunho',version:1,company_id:null,assigned_to:profile.id,organization_id:profile.organization_id,include_tax:true,tax_rate:23,items:[],panels:[]};
const offer={id:id(2),revision:1,kind:'supplier',reference:'REAL-REF',description:'Industrial part',supplier:'Supplier QA',category:'materials',specialty:'',responsible:'',unit:'un',unit_cost:10.1234,sale_rate:null,discount:5,minimum_quantity:2,tiers:[{quantity:10,unit_cost:9.1234},{quantity:100,unit_cost:8.1234}],lead_days:null,valid_from:'2026-01-01',valid_until:'2026-12-31',freight:20};
let n=100;const next=()=>id(n++);
test('margin target rounds upwards and rejects impossible or invalid objectives',()=>{
 assert.equal(saleForMargin(100,30),142.86);assert.equal(saleForMargin(0.01,33.3333),0.02);assert.equal(saleForMargin(10.01,0),10.01);assert.equal(saleForMargin(0,90),0.01);
 for(const [cost,margin] of [[-1,10],[100,100],[100,-1],[NaN,20],[100,Infinity]])assert.throws(()=>saleForMargin(cost,margin));
});
test('unrepresentable money fails visibly instead of silently changing cents',()=>{
 assert.ok(Number.isNaN(priceLine(9998888888.8889,30,0,8888888.888).subtotal));
 const issues=validateBudget({...base,date:'2026-12-05',valid_until:'2026-12-31',items:[{id:id(90),description:'Extreme',quantity:8888888.888,unit_cost:9998888888.8889,margin:30,discount:0}]});
 assert.ok(issues.some(i=>i.field==='unit_cost'));
});
test('supplier tiers and negotiated discounts match four-place server rounding',()=>{
 assert.throws(()=>supplierUnitCost(offer,1));assert.equal(supplierUnitCost(offer,2),9.6172);assert.equal(supplierUnitCost(offer,10),8.6672);assert.equal(supplierUnitCost(offer,100),7.7172);
 assert.throws(()=>insertIndustrialCost(base,offer,10,true,'2027-01-01',next),/validade/);
 const unknownFreight=insertIndustrialCost(base,{...offer,freight:null},10,true,'2026-12-05',next);
 assert.equal(unknownFreight.items.length,1);assert.equal(unknownFreight.items[0].cost_source.snapshot.freight,null);
});
test('freight is charged once per offer and hours are a single cost line',()=>{
 const first=insertIndustrialCost(base,offer,10,true,'2026-12-05',next);const second=insertIndustrialCost(first,offer,10,true,'2026-12-05',next);
 assert.ok(!quoteDocumentHtml(first).includes('Supplier QA'),'private supplier identity must not enter the commercial freight description');
 assert.equal(second.items.filter(i=>i.cost_source.kind==='freight').length,1);assert.equal(quotationAnalysis(second).costs,193.34);
 const service={...offer,id:id(3),kind:'service',category:'engineering',unit:'h',unit_cost:30,sale_rate:55,discount:0,tiers:[],freight:0,minimum_quantity:0.001};
 const quoted=insertIndustrialCost(base,service,8,false,'2026-12-05',next);const analysis=quotationAnalysis(quoted);
 assert.equal(quoted.items.length,1);assert.equal(analysis.costs,240);assert.equal(analysis.net,440);assert.equal(analysis.gross,541.2);assert.equal(analysis.profit,200);assert.equal(analysis.directCosts,240);assert.equal(analysis.indirectCosts,0);
 const recovered=draftFields(quoted);assert.equal(recovered.items[0].unit_sale,55);assert.equal(recovered.items[0].cost_source.id,service.id);
 const overhead=insertIndustrialCost(quoted,{...service,id:id(4),category:'overheads',unit_cost:10,sale_rate:15},2,false,'2026-12-05',next);
 assert.equal(quotationAnalysis(overhead).indirectCosts,20);assert.equal(quotationAnalysis(overhead).costs,260);
});
test('hourly sale is independent of cost including zero cost and discounted loss',()=>{
 const service={...offer,id:id(3),kind:'service',category:'testing',unit:'h',unit_cost:0,sale_rate:25,discount:0,tiers:[],freight:0,minimum_quantity:0.001};
 const quoted=insertIndustrialCost(base,service,1.5,false,'2026-12-05',next);assert.equal(quotationAnalysis(quoted).net,37.5);assert.equal(quotationAnalysis(quoted).costs,0);
 const html=quoteDocumentHtml(quoted);assert.ok(!html.includes('cost_source')&&!html.includes('Supplier QA')&&!html.includes('unit_cost'));
});
test('configurable public document text is escaped and included in the shared PDF/preview renderer',()=>{
 const html=quoteDocumentHtml({...base,commercial_document:{title:'Industrial <proposal>',scope:'Automation <script>alert(1)</script>',exclusions:'Civil works',delivery_terms:'On site',warranty:'12 months'}});
 assert.match(html,/Industrial &lt;proposal&gt;/);assert.match(html,/Automation &lt;script&gt;/);assert.match(html,/Civil works/);assert.match(html,/On site/);assert.match(html,/12 months/);assert.doesNotMatch(html,/<script>/);
});
test('new proposals and selective templates discard source identity and stale terms',()=>{
 const quoted=insertIndustrialCost({...base,company_id:id(22),client_email:'old@example.test',notes:'INTERNAL',commercial_document:{payment_terms:'expired'},panels:[{id:id(23),name:'Cabinet',serial_number:'UNIQUE'}]},offer,10,false,'2026-12-05',next);
 quoted.items[0].margin=30;const copy=duplicateBudgetDraft(quoted,profile,id(24),'NEW',next);
 assert.equal(copy.company_id,null);assert.equal(copy.client_email,'');assert.equal(copy.notes,'');assert.equal(copy.commercial_document,undefined);assert.equal(copy.items[0].price_pending,true);assert.equal(copy.items[0].margin,0);assert.equal(copy.items[0].cost_source,null);assert.equal(copy.panels[0].serial_number,'');
 const target={...base,commercial_document:{payment_terms:'current'},notes:'Keep'};
 const applied=applyDocumentTemplate({budget:quoted,items:quoted.items},target,profile,next);
 assert.equal(applied.commercial_document.payment_terms,'current');assert.equal(applied.notes,'Keep');assert.equal(applied.items[0].margin,0);
 const explicit=applyDocumentTemplate({budget:quoted,items:quoted.items},target,profile,next,{items:true,panels:false,conditions:true,notes:true});assert.equal(explicit.commercial_document.payment_terms,'expired');assert.equal(explicit.notes,'INTERNAL');assert.equal(explicit.items[0].margin,30);assert.equal(explicit.panels.length,0);
});
test('uncertain cost insert retries confirm the same immutable record without duplicating',async()=>{
 const payload={id:id(70),reference:'REAL',unit_cost:10,tiers:[{quantity:10,unit_cost:9}]};let record=null,inserts=0;
 const client={from:()=>({insert:async p=>{inserts++;if(record)return {error:{code:'23505'}};record={...p,tiers:[{unit_cost:9,quantity:10}],revision:1};return {error:{code:'NETWORK'}};},select:()=>({eq:()=>({single:async()=>({data:record,error:null})})})})};
 await assert.rejects(confirmIndustrialWrite(client,'industrial_cost_records',payload));
 assert.equal((await confirmIndustrialWrite(client,'industrial_cost_records',payload)).revision,1);assert.equal(inserts,2);
 await assert.rejects(confirmIndustrialWrite(client,'industrial_cost_records',{...payload,unit_cost:999}),/confirmou/);
 assert.equal(record.unit_cost,10);
});
test('customer configuration acceptance uses the dedicated CAS endpoint and confirmed receipt',async()=>{
 const calls=[];const selections={[id(80)]:id(81)};const client={rpc:(rpc,args)=>{calls.push({rpc,args});return {single:async()=>({data:{id:base.id,version:2,status:'aceite'},error:null})};}};
 await transitionQuote(client,{...base,status:'enviado'},'aceite','',selections);
 assert.equal(calls[0].rpc,'tercis_accept_client_configuration');assert.deepEqual(calls[0].args.p_selections,selections);assert.equal(calls[0].args.p_expected_version,1);
});
test('transition receipt uses the dispatched version even if the caller object changes while awaiting it',async()=>{
 const budget={...base,status:'enviado'};const originalId=budget.id;
 const client={rpc:()=>({single:async()=>{budget.version=99;budget.id=id(88);return {data:{id:originalId,version:2,status:'aceite'},error:null};}})};
 assert.equal((await transitionQuote(client,budget,'aceite')).version,2);
});
test('older servers cannot silently discard independent sale prices or cost snapshots',async()=>{
 for(const fields of [{unit_sale:55},{unit_sale:0},{cost_source:{id:id(2),kind:'supplier'}}]){
  const calls=[],response={data:null,error:{code:'PGRST202'}};
  const client={rpc:(rpc,args)=>{calls.push({rpc,args});return {single:async()=>response};}};
  assert.equal(await saveBudgetCompatible(client,base,[{quantity:1,unit_cost:30,...fields}],true),response);
  assert.equal(calls.length,1);assert.equal(calls[0].rpc,'save_quotation_industrial');
 }
});
