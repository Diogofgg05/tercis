import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import ts from 'typescript';
const cache=new Map();
async function url(file){if(cache.has(String(file)))return cache.get(String(file));let code=ts.transpileModule(await readFile(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText;for(const m of [...code.matchAll(/from ['"]([^'"]+)['"]/g)])if(m[1].startsWith('.'))code=code.replace(m[0],`from '${await url(new URL(m[1]+(m[1].endsWith('.ts')?'':'.ts'),file))}'`);const result='data:text/javascript;base64,'+Buffer.from(code).toString('base64');cache.set(String(file),result);return result;}
const load=async file=>import(await url(new URL('../../'+file,import.meta.url)));
const {validateStudio,pruneStudio}=await load('src/quotation/studio.ts');
const {panelSnapshot,applyPanelTemplate,panelAnalysis,panelZoneSummaries,panelHours}=await load('src/quotation/panelWorkspace.ts');
const {verifiedPanelDimensions,outsidePanel}=await load('src/quotation/panelLayout.ts');
const {duplicateBudgetDraft}=await load('src/domain/budget-drafts.ts');
const {normaliseEditorBudget}=await load('src/lib/budgetValidation.ts');
const {panelBomRows,panelStockRows}=await load('src/quotation/panelExchange.ts');
const id=n=>'10000000-0000-4000-8000-'+String(n).padStart(12,'0');
function fixture(){return normaliseEditorBudget({id:id(1),name:'Panel QA',ref:'P1',status:'rascunho',date:'2026-12-06',valid_until:'2027-01-06',version:1,organization_id:id(90),panels:[{id:id(2),name:'Automation',serial_number:'SERIAL-PRIVATE'}],items:[{id:id(3),reference:'REAL-PART',brand:'Declared brand',description:'Actual part',unit:'un',quantity:2,unit_cost:100,margin:20,discount:0},{id:id(4),description:'Engineering',unit:'h',quantity:8,unit_cost:30,unit_sale:55,margin:0,discount:0}],studio:{schema:1,groups:[{id:id(5),name:'Materials',kind:'materials'},{id:id(6),name:'Engineering',kind:'engineering'}],assignments:{[id(3)]:id(5),[id(4)]:id(6)},panel_specs:{[id(2)]:{identification:'QA-ONE',state:'review',responsible_id:id(91),manufacturer:'Declared manufacturer',quantity:3,hours:500,width:600,height:800,dimensions_verified:true,dimensions_source:'Verified drawing',group_ids:[id(5),id(6)],zones:[{id:id(7),name:'Supply',kind:'supply'}],item_zones:{[id(3)]:id(7)},attachment_ids:[id(8)],document_kinds:{[id(8)]:'drawing'},layout:{schema:1,plate:{x:10,y:10,width:500,height:700,source:'Plate drawing',verified:true},structures:[{id:id(9),kind:'rail',label:'DIN',x:20,y:20,width:450,height:35,source:'Rail drawing',verified:true}],placements:{[id(3)]:{x:50,y:50,width:17.5,height:80,verified:true,source:'Part drawing'}}}}}}});}
test('panel geometry requires actual evidence; unknown parts are explicitly symbolic',()=>{
 const b=fixture(),spec=b.studio.panel_specs[id(2)];assert.doesNotThrow(()=>validateStudio(b.studio,b.items,b.panels));assert.equal(verifiedPanelDimensions(spec),true);
 const check=patch=>()=>validateStudio({...b.studio,panel_specs:{[id(2)]:{...spec,...patch}}},b.items,b.panels);
 assert.throws(check({dimensions_source:''}));assert.throws(check({dimensions_verified:'true'}));
 assert.throws(check({layout:{...spec.layout,placements:{[id(3)]:{x:5,y:5,width:18,height:80}}}}));
 assert.doesNotThrow(check({layout:{...spec.layout,placements:{[id(3)]:{x:5,y:5}}}}));
 assert.throws(check({layout:{...spec.layout,placements:{[id(3)]:{x:Infinity,y:5}}}}));
});
test('foreign components, unverified structures and ambiguous operational identities fail validation',()=>{
 const b=fixture(),spec=b.studio.panel_specs[id(2)];
 for(const layout of [{...spec.layout,placements:{[id(99)]:{x:1,y:1}}},{...spec.layout,structures:[{...spec.layout.structures[0],source:''}]}])assert.throws(()=>validateStudio({...b.studio,panel_specs:{[id(2)]:{...spec,layout}}},b.items,b.panels));
 assert.throws(()=>validateStudio({...b.studio,panel_specs:{[id(2)]:spec,[id(10)]:{identification:'qa-one'}}},b.items,[...b.panels,{id:id(10),name:'Second',serial_number:''}]));
});
test('dimensions may change without moving components silently or claiming fit',()=>{
 const b=fixture(),spec=b.studio.panel_specs[id(2)],smaller={...spec,width:30,height:30,dimensions_verified:false};assert.equal(verifiedPanelDimensions(smaller),false);assert.equal(outsidePanel(spec.layout.plate,smaller),true);assert.doesNotThrow(()=>validateStudio({...b.studio,panel_specs:{[id(2)]:smaller}},b.items,b.panels));assert.equal(smaller.layout.placements[id(3)].x,50);
});
test('zone contribution reconciles hourly cost and independent sale without multiplying panel count or planned hours',()=>{
 const b=fixture(),all=panelAnalysis(b,id(2)),zones=panelZoneSummaries(b,id(2));assert.equal(all.costs,440);assert.equal(all.net,680);assert.equal(all.profit,240);assert.equal(zones.reduce((n,z)=>n+z.analysis.costs,0),440);assert.equal(zones.reduce((n,z)=>n+z.analysis.net,0),680);assert.equal(zones.find(z=>z.id==='').analysis.costs,240);assert.equal(all.distribution.engineering,240);assert.equal(zones.find(z=>z.id==='').quantities.h,8);assert.equal(panelHours(b,id(2)).engineering,8);
});
test('optional costs and prices stay out of zone and panel totals',()=>{
 const b=fixture();b.commercial_config={schema:1,markup:0,discount:0,sections:[],assignments:{},optionals:{[id(4)]:false},alternatives:[]};assert.equal(panelAnalysis(b,id(2)).costs,200);assert.equal(panelZoneSummaries(b,id(2)).find(z=>z.id==='').analysis.net,0);assert.equal(panelStockRows(b,id(2)).length,2);
});
test('model reuse and duplication remap every visual identity and clear personal and file metadata',()=>{
 const b=fixture(),copy=applyPanelTemplate(b,panelSnapshot(b,id(2)),false),p=copy.panels[1],spec=copy.studio.panel_specs[p.id];assert.equal(p.serial_number,'');assert.equal(spec.identification,'');assert.equal(spec.responsible_id,undefined);assert.equal(spec.state,'planning');assert.deepEqual(spec.document_kinds,{});assert.notEqual(spec.layout.structures[0].id,id(9));assert.ok(!spec.layout.placements[id(3)]);assert.equal(Object.keys(spec.layout.placements).length,1);assert.equal(panelAnalysis(copy,p.id).net,680);
 const model=applyPanelTemplate(b,panelSnapshot(b,id(2)));assert.ok(model.items.slice(b.items.length).every(i=>i.price_pending));assert.equal(model.studio.panel_specs[model.panels[1].id].dimensions_verified,false);assert.doesNotThrow(()=>validateStudio(model.studio,model.items,model.panels));
});
test('whole quote copies and pruning leave no old component or private file references',()=>{
 const b=fixture();let n=100;const copy=duplicateBudgetDraft(b,{id:id(91),role:'company_admin',organization_id:id(90)},id(92),'COPY',()=>id(n++)),spec=Object.values(copy.studio.panel_specs)[0];assert.equal(spec.responsible_id,undefined);assert.equal(spec.identification,'');assert.deepEqual(spec.document_kinds,{});assert.ok(!spec.layout.placements[id(3)]);assert.doesNotThrow(()=>validateStudio(copy.studio,copy.items,copy.panels));
 const pruned=pruneStudio(b.studio,b.items.filter(i=>i.id!==id(3)),b.panels);assert.deepEqual(pruned.panel_specs[id(2)].layout.placements,{});
});
test('BOM exchange and optional stock boundary export actual identifiers with no private finance or claimed availability',()=>{
 const b=fixture(),bom=panelBomRows(b,id(2)),stock=panelStockRows(b,id(2));assert.equal(bom[1][1],'REAL-PART');assert.equal(bom[1][4],'2');assert.equal(bom[2][4],'8');assert.equal(stock.length,2);assert.ok(!JSON.stringify(bom).includes('unit_cost'));assert.ok(!JSON.stringify(stock).includes('available'));assert.throws(()=>panelBomRows(b,id(99)));
});
