import type {PanelRectangle,PanelSpecification} from '../types';
import {boundedPosition,structurePresets} from './panelCadSteps';
import type {CadStructure} from './panelCadSteps';

export function cabinetSize(spec:PanelSpecification){
 const size=(n:number|undefined,fallback:number)=>typeof n==='number'&&Number.isFinite(n)&&n>=50&&n<=10000?n:fallback;
 return {width:size(spec.width,800),height:size(spec.height,1000),depth:size(spec.depth,300),provisional:!spec.width||!spec.height||!spec.depth||spec.dimensions_verified!==true};
}
export function assemblyBounds(width:number,height:number):PanelRectangle{
 const inset=Math.min(25,width*.045,height*.045);
 return {x:inset,y:inset,width:width-2*inset,height:height-2*inset};
}
export function structureAxis(r:CadStructure){return r.width>=r.height?'horizontal':'vertical';}
export function moveStructure(r:CadStructure,x:number,y:number,b:PanelRectangle,snap:boolean):CadStructure{
 return {...r,...boundedPosition(x,y,r.width,r.height,b,snap)};
}
export function resizeStructure(r:CadStructure,edge:'start'|'end',coordinate:number,b:PanelRectangle,snap:boolean):CadStructure{
 const horizontal=structureAxis(r)==='horizontal',origin=horizontal?r.x:r.y,len=horizontal?r.width:r.height,cross=horizontal?r.height:r.width,min=Math.max(50,cross),low=horizontal?b.x:b.y,high=low+(horizontal?b.width:b.height);
 if(!Number.isFinite(coordinate)||high-low<min)return r;
 const c=snap?Math.round(coordinate/5)*5:Math.round(coordinate*1000)/1000;
 const start=edge==='start'?Math.max(low,Math.min(origin+len-min,c)):origin;
 const end=edge==='end'?Math.min(high,Math.max(origin+min,c)):origin+len;
 if(start<low||end>high||end-start<min)return r;
 return horizontal?{...r,x:start,width:end-start}:{...r,y:start,height:end-start};
}
export function rotateStructure(r:CadStructure,b:PanelRectangle,snap:boolean):CadStructure{
 if(r.height>b.width||r.width>b.height)throw Error('A estrutura rodada não cabe no armário.');
 return {...r,width:r.height,height:r.width,...boundedPosition(r.x+(r.width-r.height)/2,r.y+(r.height-r.width)/2,r.height,r.width,b,snap)};
}
export function structureNominalDepth(r:CadStructure){return structurePresets.find(p=>p.name===r.label)?.depth??(r.kind==='rail'?7.5:40);}
export function overlap(a:PanelRectangle,b:PanelRectangle){return a.x<b.x+b.width&&a.x+a.width>b.x&&a.y<b.y+b.height&&a.y+a.height>b.y;}
