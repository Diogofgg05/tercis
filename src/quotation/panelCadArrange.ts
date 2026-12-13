import type {CadDocument,CadEntity} from './panelCadModel';
import {footprint,inside} from './panelCadModel';
import {CadSpatialIndex} from './panelCadConstraints';
/** A reversible geometric suggestion; this makes no electrical or thermal inference. */
export function suggestCadArrangement(doc:CadDocument):CadDocument{
 if(doc.entities.length>250)throw Error('A sugestão está limitada a 250 elementos. Organize conjuntos maiores por montagem.');
 const roots=doc.entities.filter(e=>!e.railId),groups=roots.map(root=>[root,...doc.entities.filter(e=>e.railId===root.id)]),fixed=groups.filter(g=>g.some(e=>e.locked)),moving=groups.filter(g=>!g.some(e=>e.locked)).sort((a,b)=>Number(b[0].kind==='rail')-Number(a[0].kind==='rail'));
 const placed:CadEntity[]=fixed.flat();
 for(const group of moving){const root=group[0],minX=Math.min(...group.map(e=>e.x)),minY=Math.min(...group.map(e=>e.y)),xs=[20,...placed.filter(e=>e.surface===root.surface).map(e=>e.x+footprint(e).width+15)],ys=[30,...placed.filter(e=>e.surface===root.surface).map(e=>e.y+footprint(e).height+25)];let result:CadEntity[]|undefined;
  for(const y of [...new Set(ys)].sort((a,b)=>a-b)){for(const x of [...new Set(xs)].sort((a,b)=>a-b)){const candidates=group.map(e=>({...e,x:e.x-minX+x,y:e.y-minY+y})),index=new CadSpatialIndex({...doc,entities:[...placed,...candidates]});if(candidates.every(e=>inside(e,doc)&&!index.overlaps(e).length)){result=candidates;break;}}if(result)break;}
  if(!result)throw Error('Não existe uma organização sugerida que respeite todos os limites. Ajuste manualmente o espaço ou as dimensões.');placed.push(...result);
 }
 const byId=new Map(placed.map(e=>[e.id,e]));return {...doc,entities:doc.entities.map(e=>byId.get(e.id)??e)};
}
