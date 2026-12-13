import test from 'node:test';
import assert from 'node:assert/strict';
import {build} from 'esbuild';
const bundle=await build({stdin:{contents:"export * from './src/quotation/panelCadModel';export * from './src/quotation/panelCadConstraints';export * from './src/quotation/panelCadHistory';",resolveDir:process.cwd()},bundle:true,write:false,platform:'node',format:'esm',logLevel:'silent'});
const {cadTemplates,initialCad,instantiate,validateCad,remapCad,footprint,CadSpatialIndex,constrain,moveAssembly,duplicateAssembly,createCadHistory,validateAssemblyEdit}=await import('data:text/javascript;base64,'+Buffer.from(bundle.outputFiles[0].text).toString('base64'));
let n=0;const id=()=>`10000000-0000-4000-8000-${String(++n).padStart(12,'0')}`;
const part=(key,x=50,y=100)=>instantiate(cadTemplates.find(t=>t.key===key),id(),x,y);
test('CAD generic assembly works with an empty commercial BOM and uses independent identities',()=>{
 const doc=initialCad({}),a=part('device0'),b=part('device0',100);doc.entities=[a,b];validateCad(doc,new Set());assert.notEqual(a.id,b.id);assert.equal(doc.schema,1);assert.equal(a.lineId,undefined);assert.equal(a.illustrative,true);
 assert.throws(()=>validateCad({...doc,entities:[a,{...b,id:a.id}]},new Set()));
});
test('CAD rejects foreign commercial references, unknown properties and malformed physical geometry',()=>{
 const doc=initialCad({}),a=part('device0');
 for(const patch of [{lineId:id()},{x:NaN},{width:0},{rotation:'90'},{cost:100},{surface:'unknown'},{depth:Infinity}])assert.throws(()=>validateCad({...doc,entities:[{...a,...patch}]},new Set()));
 assert.throws(()=>validateCad({...doc,cabinet:{...doc.cabinet,color:'url(example.test)'}},new Set()));
});
test('legacy positions and dimensional evidence remain untouched while the new model imports the drawing',()=>{
 const line=id(),rail=id(),spec={width:600,height:800,depth:300,layout:{schema:1,structures:[{id:rail,kind:'rail',label:'Legacy',x:50,y:80,width:35,height:300,verified:true,source:'Drawing'}],placements:{[line]:{x:100,y:120,width:18,height:80,verified:true,source:'Drawing'}}}},before=JSON.stringify(spec),doc=initialCad(spec,[{id:line,description:'Legacy part',quantity:20}]);assert.equal(JSON.stringify(spec),before);assert.equal(doc.entities[0].rotation,90);assert.equal(doc.entities[1].lineId,line);assert.equal(doc.entities.length,2);
});
test('snap prioritizes documented generic DIN templates without inferring catalog compatibility',()=>{
 const doc=initialCad({}),rail=part('rail75',50,200);doc.entities=[rail];const device=part('device0',120,180),p=constrain(doc,device,120,180,5,12);assert.equal(p.entity.railId,rail.id);assert.equal(p.entity.y,175);assert.equal(p.valid,true);
 assert.equal(constrain(doc,p.entity,p.entity.x,p.entity.y,0,0).valid,true,'A snapped candidate must remain valid during commit validation');
 const unknown=constrain(doc,{...device,kind:'other'},120,180,5,12);assert.equal(unknown.entity.railId,undefined);assert.equal(unknown.valid,false);
});
test('thermal motor breakers retain their explicit type, snap and duplicate with the rail',()=>{
 const rail=part('rail75',50,200),doc={...initialCad({}),entities:[rail]},motor=part('motor-breaker-3f',100,173),placement=constrain(doc,motor,100,173,5,12);
 assert.equal(placement.valid,true);assert.equal(placement.entity.railId,rail.id);assert.equal(placement.entity.kind,'motor_breaker');
 doc.entities.push({...placement.entity,label:'Motor protection renamed'});validateCad(doc,new Set());
 const copy=duplicateAssembly(doc,doc.entities,id,5);assert.equal(copy.document.entities[3].kind,'motor_breaker');assert.equal(copy.document.entities[3].railId,copy.document.entities[2].id);validateCad(copy.document,new Set());
});
test('broad-phase index respects surfaces and narrow phase rejects rotated overlap, boundaries and depth',()=>{
 const doc=initialCad({}),a=part('device0',100,100);doc.entities=[a];const index=new CadSpatialIndex(doc);assert.equal(index.overlaps({...a,id:id(),surface:'door'}).length,0);assert.equal(index.overlaps({...a,id:id(),x:110}).length,1);assert.equal(index.overlaps({...a,id:id(),x:118}).length,0);
 assert.equal(constrain(doc,{...a,id:id()},-10,100,5,0).valid,false);assert.equal(constrain(doc,{...a,id:id(),depth:300},200,100,5,0).valid,false);assert.deepEqual(footprint({...a,rotation:90}),{width:85,height:18});
});
test('rail movement and duplication preserve mounted relative positions and remap physical parents',()=>{
 const rail=part('rail75',50,200),child={...part('device0',100,175),railId:rail.id},doc={...initialCad({}),entities:[rail,child]},moved=moveAssembly(doc,{...rail,x:70,y:250});assert.equal(moved.entities[1].x,120);assert.equal(moved.entities[1].y,225);
 const copy=duplicateAssembly(doc,[rail,child],id,5);assert.ok(copy);assert.equal(copy.document.entities.length,4);assert.equal(copy.document.entities[3].railId,copy.document.entities[2].id);validateCad(copy.document,new Set());
});
test('undo and redo operate on entire transactions and a new edit discards the redo branch',()=>{
 const original=initialCad({}),store=createCadHistory(original),edited={...original,entities:[part('rail75')]};store.getState().commit(edited);store.getState().undo();assert.equal(store.getState().document,original);store.getState().redo();assert.equal(store.getState().document,edited);store.getState().undo();store.getState().commit({...original,cabinet:{...original.cabinet,width:800}});assert.equal(store.getState().future.length,0);
});
test('quote copies remap physical IDs, rail parents and commercial links independently',()=>{
 const line=id(),rail=part('rail75'),child={...part('device0'),lineId:line,railId:rail.id},doc={...initialCad({}),entities:[rail,child]},newLine=id(),copy=remapCad(doc,new Map([[line,newLine]]),id);assert.notEqual(copy.entities[0].id,rail.id);assert.equal(copy.entities[1].railId,copy.entities[0].id);assert.equal(copy.entities[1].lineId,newLine);assert.equal(doc.entities[1].lineId,line);validateCad(copy,new Set([newLine]));
});
test('rail edits cannot move locked children or shorten the profile beneath a mounted component',()=>{
 const rail=part('rail75',50,200),child={...part('device0',300,175),railId:rail.id,locked:true},doc={...initialCad({}),entities:[rail,child]};
 assert.match(validateAssemblyEdit(doc,{...rail,y:250}),/bloqueada/);assert.match(validateAssemblyEdit(doc,{...rail,width:100}),/fora do carril/);
 assert.equal(validateAssemblyEdit({...doc,entities:[rail,{...child,locked:false}]},{...rail,y:250}),'');
});
