import RBush from 'rbush';
import {dinKinds,footprint,inside} from './panelCadModel';
import type {CadDocument,CadEntity} from './panelCadModel';
type Box={minX:number;minY:number;maxX:number;maxY:number;entity:CadEntity};
const box=(e:CadEntity):Box=>{const f=footprint(e);return {minX:e.x,minY:e.y,maxX:e.x+f.width,maxY:e.y+f.height,entity:e};};
export class CadSpatialIndex{
 tree=new RBush<Box>();
 constructor(doc:CadDocument){this.tree.load(doc.entities.map(box));}
 overlaps(e:CadEntity,ignore=new Set<string>()){
  const b=box(e);return this.tree.search(b).filter(o=>o.entity.id!==e.id&&!ignore.has(o.entity.id)&&o.entity.surface===e.surface&&e.railId!==o.entity.id&&o.entity.railId!==e.id&&b.minX<o.maxX-.01&&b.maxX>o.minX+.01&&b.minY<o.maxY-.01&&b.maxY>o.minY+.01).map(o=>o.entity);
 }
}
export type Placement={entity:CadEntity;valid:boolean;reason:string;guides:{axis:'x'|'y';value:number}[]};
export function constrain(doc:CadDocument,entity:CadEntity,x:number,y:number,grid:number,tolerance:number,index=new CadSpatialIndex(doc),ignore=new Set<string>()):Placement{
 const f=footprint(entity),step=grid||.001,round=(v:number)=>Math.round(v/step)*step;
 const unmounted={...entity};delete unmounted.railId;let e:CadEntity={...unmounted,x:round(x),y:round(y)};const guides:Placement['guides']=[];
 // Only our explicitly declared generic DIN templates snap automatically. A catalogue label is not mounting evidence.
 if(e.illustrative&&dinKinds.has(e.kind)){
  const rail=doc.entities.filter(r=>r.kind==='rail'&&r.profile&&r.surface===e.surface&&r.rotation===e.rotation).find(r=>{const rf=footprint(r);return e.rotation===0?e.x>=r.x&&e.x+f.width<=r.x+rf.width&&Math.abs(y+f.height/2-r.y-rf.height/2)<=Math.max(.001,tolerance):e.y>=r.y&&e.y+f.height<=r.y+rf.height&&Math.abs(x+f.width/2-r.x-rf.width/2)<=Math.max(.001,tolerance);});
  if(rail){const rf=footprint(rail);e={...e,...(e.rotation===0?{y:rail.y+rf.height/2-f.height/2}:{x:rail.x+rf.width/2-f.width/2}),railId:rail.id};}
 }
 if(!e.railId){
  const near=index.tree.search({minX:x-tolerance,minY:y-tolerance,maxX:x+f.width+tolerance,maxY:y+f.height+tolerance}).filter(b=>b.entity.id!==e.id&&b.entity.surface===e.surface&&!ignore.has(b.entity.id));
  for(const axis of ['x','y'] as const){const size=axis==='x'?'width':'height';let distance=tolerance;let match:number|undefined;
   for(const b of near){const o=b.entity,of=footprint(o);for(const target of [o[axis],o[axis]+of[size]/2,o[axis]+of[size]])for(const offset of [0,f[size]/2,f[size]]){const delta=Math.abs(target-(e[axis]+offset));if(delta<distance){distance=delta;match=target-offset;}}}
   if(match!==undefined){e={...e,[axis]:match};guides.push({axis,value:match});}
  }
 }
 const inBounds=inside(e,doc),overlap=index.overlaps(e,ignore);
 return {entity:e,valid:inBounds&&!overlap.length,reason:!inBounds?'Fora da superfície útil ou profundidade insuficiente.':overlap.length?'Sobreposição com '+overlap[0].label:entity.illustrative?'Modelo genérico ilustrativo.':'',guides};
}
export function moveAssembly(doc:CadDocument,entity:CadEntity):CadDocument{
 const old=doc.entities.find(e=>e.id===entity.id);if(!old)return doc;const dx=entity.x-old.x,dy=entity.y-old.y;
 return {...doc,entities:doc.entities.map(e=>e.id===entity.id?entity:e.railId===entity.id?{...e,x:e.x+dx,y:e.y+dy}:e)};
}
export function validateAssemblyEdit(doc:CadDocument,entity:CadEntity){
 const next=moveAssembly(doc,entity),changed=next.entities.filter(e=>e.id===entity.id||e.railId===entity.id),index=new CadSpatialIndex(next),rf=footprint(entity);
 if(changed.some(e=>{const before=doc.entities.find(p=>p.id===e.id);return before?.locked&&JSON.stringify(e)!==JSON.stringify(before);}))return 'Existe uma peça bloqueada nesta montagem.';
 if(changed.some(e=>!inside(e,next)||index.overlaps(e).length))return 'A alteração ultrapassa os limites ou provoca uma sobreposição.';
 if(changed.filter(e=>e.railId===entity.id).some(e=>{const f=footprint(e);return entity.rotation===0?e.x<entity.x||e.x+f.width>entity.x+rf.width:e.y<entity.y||e.y+f.height>entity.y+rf.height;}))return 'O comprimento deixaria um componente fora do carril.';
 return '';
}
export function duplicateAssembly(doc:CadDocument,source:CadEntity[],newId:()=>string,grid=5):{document:CadDocument;ids:string[]}|null{
 if(!source.length||doc.entities.length+source.length>5000)return null;
 const ids=new Map(source.map(e=>[e.id,newId()])),index=new CadSpatialIndex(doc),step=Math.max(5,grid);
 // Find nearby free space, preserving the relative positions and parent identities of a copied assembly.
 for(let distance=step;distance<=Math.max(doc.cabinet.width,doc.cabinet.height);distance+=step)for(const [dx,dy] of [[distance,0],[0,distance],[-distance,0],[0,-distance],[distance,distance]]){
  const copies=source.map(e=>{const copy={...e,id:ids.get(e.id)!,locked:false,x:e.x+dx,y:e.y+dy};delete copy.railId;if(e.railId&&ids.has(e.railId))copy.railId=ids.get(e.railId);return copy;});
  if(copies.every(e=>inside(e,doc)&&index.overlaps(e).length===0))return {document:{...doc,entities:[...doc.entities,...copies]},ids:copies.map(e=>e.id)};
 }
 return null;
}
