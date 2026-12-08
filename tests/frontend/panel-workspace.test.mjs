import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import ts from 'typescript';
async function moduleURL(url){
 let source=ts.transpileModule(await readFile(url,'utf8'),{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText;
 for(const m of [...source.matchAll(/from ['"]([^'"]+)['"]/g)])if(m[1].startsWith('.'))source=source.replace(m[0],`from '${await moduleURL(new URL(m[1]+(m[1].endsWith('.ts')?'':'.ts'),url))}'`);
 return 'data:text/javascript;base64,'+Buffer.from(source).toString('base64');
}
const {panelItems,panelAnalysis,panelSnapshot,applyPanelTemplate,insertPanelItems}=await import(await moduleURL(new URL('../../src/quotation/panelWorkspace.ts',import.meta.url)));
const {validateStudio,pruneStudio,quotationAnalysis}=await import(await moduleURL(new URL('../../src/quotation/studio.ts',import.meta.url)));
const {normaliseEditorBudget}=await import(await moduleURL(new URL('../../src/lib/budgetValidation.ts',import.meta.url)));
const {duplicateBudgetDraft}=await import(await moduleURL(new URL('../../src/domain/budget-drafts.ts',import.meta.url)));
const id=n=>`00000000-0000-4000-8000-${String(n).padStart(12,'0')}`;
function fixture(){return normaliseEditorBudget({id:id(1),name:'Panel quote',ref:'QA',date:'2026-12-04',valid_until:'2027-01-04',status:'rascunho',version:1,organization_id:id(90),panels:[{id:id(2),name:'QGBT',serial_number:'SN-PRIVATE'}],items:[{id:id(10),description:'Material',unit_cost:100,quantity:2,margin:20,discount:10},{id:id(11),description:'Labour',unit_cost:10,quantity:3},{id:id(12),description:'Programming optional',unit_cost:20,quantity:1},{id:id(13),description:'Outside panel',unit_cost:100,quantity:1}],commercial_config:{schema:1,markup:10,discount:5,sections:[],assignments:{},optionals:{[id(12)]:false},alternatives:[]},studio:{schema:1,groups:[{id:id(3),name:'Materials',kind:'materials'},{id:id(4),name:'Labour',kind:'labour'},{id:id(5),name:'Programming',kind:'programming'}],assignments:{[id(10)]:id(3),[id(11)]:id(4),[id(12)]:id(5)},panel_specs:{[id(2)]:{reference:'QG-01',quantity:3,width:600,height:800,group_ids:[id(3),id(4),id(5)],zones:[{id:id(6),name:'Power'}],item_zones:{[id(10)]:id(6)},attachment_ids:[id(80)]}}}});}

test('panel costs and contribution reconcile with optional items and global terms without multiplying panel quantity',()=>{
 const b=fixture(),a=panelAnalysis(b,id(2));assert.equal(panelItems(b,id(2)).length,3);assert.equal(a.net,257.07);assert.equal(a.costs,230);assert.equal(a.distribution.materials,200);assert.equal(a.distribution.labour,30);assert.equal(a.distribution.programming,0);assert.equal(quotationAnalysis(b).net,361.57);
});
test('panel duplication remaps BOM, groups and zones, clears private links/series and preserves commercial membership',()=>{
 const b=fixture(),copy=applyPanelTemplate(b,panelSnapshot(b,id(2)),false),p=copy.panels[1],spec=copy.studio.panel_specs[p.id];assert.equal(copy.items.length,7);assert.equal(p.serial_number,'');assert.deepEqual(spec.attachment_ids,[]);assert.notEqual(spec.zones[0].id,id(6));assert.equal(panelItems(copy,p.id).length,3);assert.equal(panelAnalysis(copy,p.id).net,257.07);assert.equal(quotationAnalysis(copy).net,618.64);assert.ok(Object.keys(spec.item_zones).every(line=>line!==id(10)));assert.deepEqual(validateStudio(copy.studio,copy.items,copy.panels),copy.studio);
});
test('reusable panel models require cost reconfirmation and use destination commercial terms',()=>{
 const target=normaliseEditorBudget({...fixture(),items:[],panels:[],studio:undefined,commercial_config:undefined});const copy=applyPanelTemplate(target,panelSnapshot(fixture(),id(2)));assert.ok(copy.items.every(i=>i.price_pending));assert.equal(quotationAnalysis(copy).net,250);assert.ok(copy.items.every(i=>i.global_markup===undefined&&i.commercial_included===undefined));assert.equal(copy.panels[0].serial_number,'');
});
test('duplicating a panel does not charge the same source freight twice',()=>{
 const original=fixture(),line=id(70),group=id(71),offer=id(72);
 const source=normaliseEditorBudget({...original,items:[...original.items,{id:line,description:'Freight',unit:'un',quantity:1,unit_cost:10,margin:0,discount:0,cost_source:{id:offer,kind:'freight'}}],studio:{...original.studio,groups:[...original.studio.groups,{id:group,name:'Freight',kind:'transport'}],assignments:{...original.studio.assignments,[line]:group},panel_specs:{...original.studio.panel_specs,[id(2)]:{...original.studio.panel_specs[id(2)],group_ids:[...original.studio.panel_specs[id(2)].group_ids,group]}}}});
 const copy=applyPanelTemplate(source,panelSnapshot(source,id(2)),false);
 assert.equal(copy.items.filter(i=>i.cost_source?.kind==='freight'&&i.cost_source.id===offer).length,1);
 assert.equal(panelAnalysis(copy,copy.panels[1].id).net,257.07);assert.doesNotThrow(()=>validateStudio(copy.studio,copy.items,copy.panels));
});
test('a BOM cannot contribute to two panels, invalid zones fail, and removed lines are pruned',()=>{
 const b=fixture();assert.throws(()=>validateStudio({...b.studio,panel_specs:{...b.studio.panel_specs,[id(99)]:{group_ids:[id(3)]}}},b.items,[...b.panels,{id:id(99),name:'Other',serial_number:''}]),/um quadro/);assert.throws(()=>validateStudio({...b.studio,panel_specs:{[id(2)]:{...b.studio.panel_specs[id(2)],item_zones:{[id(13)]:id(6)}}}},b.items,b.panels),/artigo deste quadro/);const s=pruneStudio(b.studio,b.items.filter(i=>i.id!==id(10)),b.panels);assert.deepEqual(s.panel_specs[id(2)].item_zones,{});assert.throws(()=>validateStudio({...b.studio,panel_specs:{[id(2)]:{quantity:1.5}}},b.items,b.panels),/quantidade/);
});
test('catalog or material-set insertion is assigned once and complete quote copies remap zones without attachments',()=>{
 const b=fixture(),copy=insertPanelItems(b,id(2),[{...b.items[0],id:id(33)}],'programming');assert.equal(panelItems(copy,id(2)).length,4);assert.equal(copy.studio.assignments[id(33)],id(5));assert.throws(()=>insertPanelItems(b,id(99),[]),/não existe/);let next=100;const duplicated=duplicateBudgetDraft(b,{id:id(91),role:'company_admin',organization_id:id(90)},id(92),'COPY',()=>id(next++));const spec=Object.values(duplicated.studio.panel_specs)[0];assert.deepEqual(spec.attachment_ids,[]);assert.ok(!Object.keys(spec.item_zones).includes(id(10)));assert.equal(Object.keys(spec.item_zones).length,1);
});
