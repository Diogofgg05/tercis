import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import ts from 'typescript';
async function url(file){let code=ts.transpileModule(await readFile(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText;for(const m of [...code.matchAll(/from ['"]([^'"]+)['"]/g)])if(m[1].startsWith('.'))code=code.replace(m[0],`from '${await url(new URL(m[1]+(m[1].endsWith('.ts')?'':'.ts'),file))}'`);return 'data:text/javascript;base64,'+Buffer.from(code).toString('base64');}
const load=async file=>import(await url(new URL('../../'+file,import.meta.url)));
const {emptyCommercial,validateCommercial,projectCommercial}=await load('supabase/functions/_shared/commercial.ts');
const {grandTotal,totalWithTax}=await load('src/calc.ts');
const {quotationAnalysis}=await load('src/quotation/studio.ts');
const {quoteDocumentHtml}=await load('src/lib/quoteDocument.ts');
const {duplicateBudgetDraft}=await load('src/domain/budget-drafts.ts');
const {draftFields}=await load('src/lib/draftRecovery.ts');
const {saveBudgetCompatible}=await load('src/lib/budgetSave.ts');
const {duplicateQuoteLines}=await load('src/quotation/lineOperations.ts');
const {excelDocumentXml}=await load('src/excel.ts');
const id=n=>'10000000-0000-4000-8000-'+String(n).padStart(12,'0');
const lines=[100,50,30,40].map((cost,i)=>({id:id(i+1),description:'Line '+i,quantity:i===1?2:1,unit_cost:cost,margin:i===0?20:0,discount:i===0?10:0,notes:'PRIVATE-COST'}));
const config={...emptyCommercial(),markup:10,discount:5,sections:[{id:id(10),name:'Instalação',kind:'subquote'},{id:id(11),name:'Opção A',kind:'section',parent_id:id(10)},{id:id(12),name:'Opção B',kind:'section',parent_id:id(10)}],assignments:{[id(1)]:id(10),[id(2)]:id(10),[id(3)]:id(11),[id(4)]:id(12)},optionals:{[id(2)]:false},alternatives:[{id:id(20),name:'Controlo',choices:[id(11),id(12)],selected:id(11)}]};
const budget={id:id(100),ref:'C-1',name:'Composition QA',organization_id:'org-a',status:'rascunho',version:3,company_id:null,assigned_to:null,include_tax:true,tax_rate:23,notes:'PRIVATE-HEADER',panels:[],items:lines,commercial_config:config};

test('SpreadsheetML has direct data cells and reconciles selected commercial content and sector totals',()=>{
 const xml=excelDocumentXml({...budget,name:'<A&B>'});
 assert.match(xml,/&lt;A&amp;B&gt;/);assert.doesNotMatch(xml,/PRIVATE-|Custo Un\./);
 assert.doesNotMatch(xml,/<Cell[^>]*>\s*<Cell/);
 assert.match(xml,/<Cell[^>]*ss:Index="10"[^>]*><Data ss:Type="String">Subtotal:/);
 assert.match(xml,/<Data ss:Type="Number">144\.21<\/Data>/);
 assert.match(xml,/<Data ss:Type="Number">177\.38<\/Data>/);
 assert.doesNotMatch(xml,/>Line 1<|>Line 3</);
 assert.match(excelDocumentXml(budget,{internal:true}),/PRIVATE-HEADER/);
});

test('inline copies preserve optional and alternative exclusions, section, group and panel zone',()=>{
 const group=id(30),panel=id(31),zone=id(32);
 const input={...budget,panels:[{id:panel,name:'Panel',serial_number:''}],studio:{schema:1,groups:[{id:group,name:'Materials',kind:'materials'}],assignments:{[id(2)]:group},panel_specs:{[panel]:{group_ids:[group],zones:[{id:zone,name:'Zone'}],item_zones:{[id(2)]:zone}}}}};
 let n=200;const result=duplicateQuoteLines(input,new Set([id(2),id(4),'stale-selection']),()=>id(n++));
 assert.equal(result.items.length,6);
 assert.equal(quotationAnalysis(result).net,quotationAnalysis(input).net);
 assert.equal(result.commercial_config.optionals[id(200)],false);
 assert.equal(result.commercial_config.assignments[id(201)],id(12));
 assert.equal(result.studio.assignments[id(200)],group);
 assert.equal(result.studio.panel_specs[panel].item_zones[id(200)],zone);
 assert.equal(result.items.find(i=>i.id===id(201)).commercial_included,false);
 assert.equal(result.items.find(i=>i.id===id(201)).commercial_section,'Instalação / Opção B');
 assert.equal(input.items.length,4);assert.equal(input.commercial_config.optionals[id(200)],undefined);
 assert.deepEqual(result.items.map(i=>i.sort_order),[0,1,2,3,4,5]);
});

test('inline copies preserve explicitly accepted options and enforce the real 5000-row limit',()=>{
 const accepted={...budget,commercial_config:{...config,optionals:{[id(2)]:true}}};
 const result=duplicateQuoteLines(accepted,new Set([id(2)]),()=>id(200));
 assert.equal(result.commercial_config.optionals[id(200)],true);
 assert.equal(quotationAnalysis(result).net,353.21);
 const full={...budget,commercial_config:undefined,items:Array.from({length:5000},(_,i)=>({...lines[0],id:id(i+1000)}))};
 assert.throws(()=>duplicateQuoteLines(full,new Set([full.items[0].id])),/5000/);
 assert.equal(duplicateQuoteLines(full,new Set(['absent'])).items.length,5000);
 assert.throws(()=>duplicateQuoteLines(budget,new Set([id(1)]),()=>id(1)),/duplicado/);
});
test('independent global conditions preserve per-line terms and reconcile exact totals',()=>{
 const items=projectCommercial(lines,config);assert.equal(items[0].margin,20);assert.equal(items[0].discount,10);
 assert.equal(grandTotal(items),144.21);assert.equal(totalWithTax(budget,items),177.38);
 const a=quotationAnalysis(budget);assert.equal(a.net,144.21);assert.equal(a.costs,130);assert.equal(a.profit,14.21);
 assert.equal(items[1].commercial_included,false);assert.equal(items[3].commercial_included,false);
 assert.equal(items[2].commercial_section,'Instalação / Opção A');
});
test('optional acceptance and alternative switches change only contracted content',()=>{
 assert.equal(grandTotal(projectCommercial(lines,{...config,optionals:{[id(2)]:true}})),248.71);
 assert.equal(grandTotal(projectCommercial(lines,{...config,alternatives:[{...config.alternatives[0],selected:id(12)}]})),154.66);
 const excluded={...config,sections:config.sections.map(s=>s.id===id(10)?{...s,optional:true,selected:false}:s),optionals:{[id(2)]:true}};
 assert.equal(grandTotal(projectCommercial(lines,excluded)),0);assert.equal(quotationAnalysis({...budget,commercial_config:excluded}).costs,0);
});
test('invalid hierarchy, duplicate choices, foreign assignments and lossy rates fail closed',()=>{
 for(const c of [{...config,markup:1.12345},{...config,discount:101},{...config,sections:config.sections.map(s=>s.id===id(10)?{...s,parent_id:id(11)}:s)},{...config,assignments:{[id(999)]:id(10)}},{...config,alternatives:[{...config.alternatives[0],choices:[id(11),id(11)]}]},{...config,alternatives:[{...config.alternatives[0],choices:[id(10),id(11)]}]}])assert.throws(()=>validateCommercial(c,new Set(lines.map(i=>i.id))));
});
test('public document contains sections and exclusions without private cost metadata',()=>{
 const html=quoteDocumentHtml(budget);assert.ok(html.includes('Suborçamento · Instalação')&&html.includes('Opção A'));assert.ok(html.includes('Alternativa não selecionada'));assert.ok(html.includes('não incluído no total'));assert.ok(html.includes('144,21'));assert.ok(!html.includes('PRIVATE'));assert.ok(!html.includes('global_markup'));assert.ok(!html.includes('unit_cost'));
});
test('duplicates remap composition references and recovery retains the complete contract',()=>{
 let next=200;const copy=duplicateBudgetDraft(budget,{id:'actor',organization_id:'org-a',role:'company_admin'},id(101),'COPY',()=>id(next++));
 assert.doesNotThrow(()=>validateCommercial(copy.commercial_config,new Set(copy.items.map(i=>i.id))));assert.equal(Object.keys(copy.commercial_config.optionals).length,1);assert.equal(grandTotal(projectCommercial(copy.items,copy.commercial_config)),144.21);
 assert.deepEqual(draftFields(budget).commercial_config,config);
});
test('composition saves cannot silently fall back to a server that drops the contract',async()=>{
 const calls=[];const response={data:null,error:{code:'PGRST202'}};const client={rpc:(name,args)=>{calls.push({name,args});return {single:async()=>response};}};
 assert.equal(await saveBudgetCompatible(client,budget,lines,false),response);assert.equal(calls.length,1);assert.equal(calls[0].name,'save_quotation_composition');
});
