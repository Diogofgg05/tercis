import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import ts from 'typescript';
async function moduleURL(url){
 let source=ts.transpileModule(await readFile(url,'utf8'),{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText;
 for(const match of [...source.matchAll(/from ['"]([^'"]+)['"]/g)])if(match[1].startsWith('.'))source=source.replace(match[0],`from '${await moduleURL(new URL(match[1]+(match[1].endsWith('.ts')?'':'.ts'),url))}'`);
 return 'data:text/javascript;base64,'+Buffer.from(source).toString('base64');
}
const {filterBudgets,DEFAULT_BUDGET_FILTERS,budgetFilterArgs,validityWindow,hasBudgetFilters}=await import(await moduleURL(new URL('../../src/lib/budgetFilters.ts',import.meta.url)));
const {searchBudgetWorkspace}=await import(await moduleURL(new URL('../../src/lib/budgetWorkspace.ts',import.meta.url)));
const {parseDashboardSummary}=await import(await moduleURL(new URL('../../src/lib/dashboardSummary.ts',import.meta.url)));
const now=new Date(2026,10,24,12);
const quote=(id,patch={})=>({id,ref:id,name:id,status:'rascunho',company_id:'a',assigned_to:'person',company:{name:'Alpha'},date:'2026-11-24',valid_until:'2026-11-27',include_tax:false,tax_rate:23,items:[{quantity:2,unit_cost:10,margin:20,discount:0}],...patch});
const rows=[quote('a'),quote('b',{company_id:'b',company:{name:'Zulu'},date:'2026-11-20',valid_until:'2026-11-23'}),quote('c',{company_id:null,company:null,assigned_to:null,valid_until:null}),quote('d',{archived_at:'2026-11-24'}),quote('e',{status:'concluido'}),quote('f',{is_example:true})];
test('combined customer, assignee, date and validity filters match local/demo records',()=>{
 const filters={...DEFAULT_BUDGET_FILTERS,companyId:'a',assigneeId:'person',dateFrom:'2026-11-24',dateTo:'2026-11-24',validity:'soon'};
 assert.deepEqual(filterBudgets(rows,filters,now).map(b=>b.id),['a']);
 assert.deepEqual(filterBudgets(rows,{...DEFAULT_BUDGET_FILTERS,companyId:'none',assigneeId:'none',validity:'none'},now).map(b=>b.id),['c']);
 assert.deepEqual(filterBudgets(rows,{...DEFAULT_BUDGET_FILTERS,validity:'expired'},now).map(b=>b.id),['b']);
 assert.equal(hasBudgetFilters(DEFAULT_BUDGET_FILTERS),false);
 assert.equal(hasBudgetFilters({...DEFAULT_BUDGET_FILTERS,companyId:'a'}),true);
 assert.equal(hasBudgetFilters({...DEFAULT_BUDGET_FILTERS,sort:'value_asc'}),false);
 assert.deepEqual(validityWindow(new Date(2026,11,29,12)),{today:'2026-12-29',soon:'2027-01-05'});
});
test('local sorting uses final tax-inclusive money and places missing values last in both directions',()=>{
 const data=[quote('small',{include_tax:true,tax_rate:23}),quote('large',{items:[{quantity:1,unit_cost:28,margin:0,discount:0}]}),quote('none',{company:null,valid_until:null})];
 assert.equal(filterBudgets(data,{...DEFAULT_BUDGET_FILTERS,sort:'value_desc'},now)[0].id,'small');
 for(const sort of ['client_asc','client_desc','validity_asc','validity_desc'])assert.equal(filterBudgets(data,{...DEFAULT_BUDGET_FILTERS,sort},now).at(-1).id,'none');
});
test('server search forwards every filter and cursor, and rejects incomplete pages',async()=>{
 let args;const filters={...DEFAULT_BUDGET_FILTERS,companyId:'customer',assigneeId:'person',dateFrom:'2026-11-01',dateTo:'2026-11-30',validity:'soon',sort:'value_desc'};
 const cursor={id:'old',value:'100'};
 const client={rpc:async(name,input)=>{assert.equal(name,'tercis_budget_workspace_page');args=input;return {data:{items:[{id:'a'}],total:120,has_more:true,next:{id:'a',value:'90'}},error:null};}};
 const page=await searchBudgetWorkspace(client,filters,cursor);
 assert.equal(page.hasMore,true);assert.equal(page.total,120);
 assert.deepEqual(args,{...budgetFilterArgs(filters),p_after:cursor});
 for(const data of [{items:[],total:2,has_more:true,next:null},{items:[{id:'a'},{id:'a'}],total:2,has_more:false},{items:[],total:null,has_more:false}]){
  await assert.rejects(searchBudgetWorkspace({rpc:async()=>({data,error:null})},filters,null));
 }
 await assert.rejects(searchBudgetWorkspace({rpc:async()=>({error:{code:'PGRST202'}})},filters,null),/atualização/);
});
test('dashboard refuses partial or inconsistent metrics rather than showing local substitutes',()=>{
 const data={quote_count:2,pending_count:1,approved_count:1,quote_volume:55,companies_count:1,client_count:1,approval_count:1,expiring_count:1,by_status:{pendente_aprovacao:1,aprovado:1},recent:[{id:'a',status:'pendente_aprovacao',amount:30},{id:'b',status:'aprovado',amount:25}]};
 assert.equal(parseDashboardSummary(data).quote_count,2);
 for(const invalid of [{...data,quote_count:100},{...data,approval_count:undefined},{...data,quote_volume:NaN},{...data,by_status:{unknown:2}}])assert.throws(()=>parseDashboardSummary(invalid));
});
