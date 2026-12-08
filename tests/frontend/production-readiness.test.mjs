import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import ts from 'typescript';
async function url(file){let code=ts.transpileModule(await readFile(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText;for(const m of [...code.matchAll(/from ['"]([^'"]+)['"]/g)])if(m[1].startsWith('.'))code=code.replace(m[0],`from '${await url(new URL(m[1]+(m[1].endsWith('.ts')?'':'.ts'),file))}'`);return 'data:text/javascript;base64,'+Buffer.from(code).toString('base64');}
const load=async file=>import(await url(new URL('../../'+file,import.meta.url)));
const {collectExactCatalog}=await load('src/quotation/catalogLookup.ts');
const {translateVisuals,arrangeVisuals,duplicateVisuals,removeVisuals,expandedSelection,replayPanelCommand,defaultPanelSettings}=await load('src/quotation/panelCommands.ts');
const {validatePanelLayout,remapPanelLayout}=await load('src/quotation/panelLayout.ts');
const {reservationContract,stockAvailability,stockRetryDelay}=await load('src/quotation/stockControlContract.ts');
const {bomPreset,applyBomPreset,readBomPresets}=await load('src/quotation/bomPresets.ts');
const id=n=>'90000000-0000-4000-8000-'+String(n).padStart(12,'0');
const layout=()=>({schema:1,structures:[],placements:Object.fromEntries([1,2,3].map((n)=>[id(n),{x:10*n,y:20*n,width:5,height:10,verified:true,source:'Verified test drawing'}])),editor:defaultPanelSettings()});
test('exact lookup finds more than fifty matches across cursor pages without omitting an ambiguous identity',async()=>{
 const records=Array.from({length:135},(_,i)=>({id:id(i),reference:'PART'})),requests=[];
 const result=await collectExactCatalog(async after=>{requests.push(after);const start=after?records.findIndex(r=>r.id===after)+1:0,items=records.slice(start,start+50);return{items,total:135,snapshot:'stable',next:start+items.length<135?items[items.length-1].id:null};});
 assert.deepEqual(result,records);assert.equal(requests.length,3);
});
test('exact lookup refuses edits between pages, stalled cursors, duplicates and incomplete responses',async()=>{
 const row={id:id(1)};let count=0;
 await assert.rejects(collectExactCatalog(async()=>({items:[row],total:2,snapshot:count++?'changed':'first',next:row.id})),/mudou/);
 await assert.rejects(collectExactCatalog(async()=>({items:[row],total:2,snapshot:'a',next:null})),/todos/);
 await assert.rejects(collectExactCatalog(async()=>({items:[row],total:2,snapshot:'a',next:id(2)})),/avançou/);
 await assert.rejects(collectExactCatalog(async()=>({items:[row,row],total:2,snapshot:'a',next:null})),/repetiu/);
});
test('group translation preserves distances, snaps once and blocks the complete group if one element is locked',()=>{
 const l=layout();l.editor.groups[id(8)]=[id(1),id(2)];const moved=translateVisuals(l,[id(1)],7,7,true);
 assert.equal(moved.placements[id(1)].x,20);assert.equal(moved.placements[id(2)].x,30);assert.equal(moved.placements[id(2)].y-moved.placements[id(1)].y,20);
 l.editor.locked=[id(2)];assert.equal(translateVisuals(l,[id(1)],10,10),l);assert.deepEqual(expandedSelection(l,[id(1)]),[id(1),id(2)]);
});
test('alignment and distribution use extents and never mutate the original or silently overlap',()=>{
 const l=layout(),aligned=arrangeVisuals(l,[id(1),id(2)],'top');assert.equal(aligned.placements[id(2)].y,20);assert.equal(l.placements[id(2)].y,40);
 l.placements[id(2)].x=14;const distributed=arrangeVisuals(l,[id(1),id(2),id(3)],'distribute-x');assert.equal(distributed.placements[id(2)].x,20);
 l.placements[id(3)].x=12;assert.throws(()=>arrangeVisuals(l,[id(1),id(2),id(3)],'distribute-x'),/espaço/);
});
test('alignment treats visual groups as one unit and locked groups cannot be partly copied or removed',()=>{
 const l=layout();l.editor.groups[id(8)]=[id(1),id(2)];const aligned=arrangeVisuals(l,[id(1),id(2),id(3)],'left');
 assert.equal(aligned.placements[id(2)].x-aligned.placements[id(1)].x,10);assert.equal(aligned.placements[id(3)].x,10);
 l.editor.locked=[id(2)];assert.equal(removeVisuals(l,[id(1)]),l);assert.equal(duplicateVisuals(l,[id(1)],()=>id(99)).layout,l);
});
test('duplicating graphics keeps commercial line identity and cost data untouched; copying a model remaps all visual identities',()=>{
 const l=layout(),original=structuredClone(l);let n=20;const result=duplicateVisuals(l,[id(1)],()=>id(n++));
 assert.deepEqual(l,original);assert.equal(result.layout.copies[id(20)].line_id,id(1));assert.equal(Object.keys(result.layout.placements).length,3);assert.equal(result.layout.copies[id(20)].unit_cost,undefined);
 result.layout.editor.groups[id(30)]=[id(1),id(20)];result.layout.editor.locked=[id(20)];result.layout.editor.rotations[id(20)]=90;
 const mapped=remapPanelLayout(result.layout,new Map([[id(1),id(101)],[id(2),id(102)],[id(3),id(103)]]),()=>id(n++));
 assert.equal(Object.values(mapped.copies)[0].line_id,id(101));assert.ok(!JSON.stringify(mapped).includes(id(20)));assert.equal(mapped.editor.locked.length,1);
});
test('visual deletion prunes group, lock and rotation references without deleting BOM articles',()=>{
 const l=layout();l.editor.groups[id(8)]=[id(1),id(2)];l.editor.rotations[id(1)]=90;
 const next=removeVisuals(l,[id(1)]);assert.equal(Object.keys(next.placements).length,1);assert.deepEqual(next.editor.groups,{});assert.deepEqual(next.editor.rotations,{});assert.equal(Object.keys(l.placements).length,3);
});
test('undo/redo replays atomic snapshots and refuses a concurrent layout',()=>{
 const before=layout(),after=translateVisuals(before,[id(1)],10,10),command={label:'Move',before,after};
 assert.deepEqual(replayPanelCommand(command,after,'undo'),before);assert.deepEqual(replayPanelCommand(command,before,'redo'),after);
 assert.throws(()=>replayPanelCommand(command,translateVisuals(after,[id(2)],1,0),'undo'),/mudou/);
});
test('server-equivalent visual contract refuses foreign copy lines, unknown locks, overlapping groups and symbolic rotation',()=>{
 const l=layout(),items=new Set(Object.keys(l.placements)),check=value=>()=>validatePanelLayout({layout:value},items);
 assert.doesNotThrow(check(l));
 assert.throws(check({...l,copies:{[id(20)]:{line_id:id(90),x:1,y:1}}}));
 for(const editor of [{...l.editor,locked:[id(90)]},{...l.editor,groups:{[id(8)]:[id(1),id(2)],[id(9)]:[id(2),id(3)]}},{...l.editor,grid:0}])assert.throws(check({...l,editor}));
 l.placements[id(1)]={x:1,y:1};l.editor.rotations[id(1)]=90;assert.throws(check(l),/Rotação/);
});
test('StockControl CONTRACT ONLY: no costs exported, unknown stock stays null, tenant/unit mismatch fails and retry keys remain stable',()=>{
 const scope={organizationId:id(100),budgetId:id(101),version:4},requirements=[{lineId:id(1),reference:'REAL-PART',manufacturer:'QA',unit:'un',quantity:2,included:true,stockCandidate:true,unit_cost:500},{lineId:id(2),reference:'HOURS',manufacturer:'',unit:'h',quantity:8,included:true,stockCandidate:false}];
 const request=reservationContract(scope,requirements,id(90));assert.equal(request.items.length,1);assert.equal(JSON.stringify(request).includes('unit_cost'),false);assert.equal(request.idempotencyKey,id(90));
 const response={contractVersion:1,organizationId:scope.organizationId,items:[{...request.items[0],available:null,observedAt:'2026-12-08T12:00:00Z'}]};assert.equal(stockAvailability(request,response)[0].available,null);
 assert.throws(()=>stockAvailability(request,{...response,organizationId:id(99)}));assert.throws(()=>stockAvailability(request,{...response,items:[{...response.items[0],unit:'m'}]}));
 assert.equal(stockRetryDelay(0,503),1000);assert.equal(stockRetryDelay(2,429),4000);assert.equal(stockRetryDelay(3,503),null);assert.equal(stockRetryDelay(0,403),null);
});
test('BOM mappings can be reused only with identical column meaning and parsing rules',()=>{
 const headers=['Reference','Description','Quantity','Cost','Unit'],mapping={reference:0,description:1,quantity:2,cost:3,unit:4},preset=bomPreset('Industrial CSV',headers,mapping,';',',');
 assert.deepEqual(applyBomPreset(preset,headers,';',','),mapping);assert.deepEqual(readBomPresets(JSON.stringify([preset])),[preset]);
 assert.throws(()=>applyBomPreset(preset,['Cost',...headers.slice(1)],';',','),/cabeçalhos/);assert.throws(()=>applyBomPreset(preset,headers,';','.'),/separador/);
 assert.throws(()=>bomPreset('Unsafe',headers,{...mapping,cost:2},';',','),/coluna/);assert.deepEqual(readBomPresets('{broken'),[]);
});
