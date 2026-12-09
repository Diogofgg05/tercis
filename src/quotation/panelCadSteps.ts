import type {PanelLayout,PanelSpecification,PanelRectangle} from '../types';
export type CadStep='door'|'interior'|'preview';
export type CadStructure=PanelLayout['structures'][number];
export const structurePresets=[
 {id:'din35',kind:'rail',name:'Carril DIN 35',width:35,depth:7.5},
 {id:'duct25x40',kind:'duct',name:'Calha 25 × 40',width:25,depth:40},
 {id:'duct40x40',kind:'duct',name:'Calha 40 × 40',width:40,depth:40},
 {id:'duct40x60',kind:'duct',name:'Calha 40 × 60',width:40,depth:60},
 {id:'duct40x80',kind:'duct',name:'Calha 40 × 80',width:40,depth:80},
 {id:'duct60x80',kind:'duct',name:'Calha 60 × 80',width:60,depth:80},
 {id:'duct80x80',kind:'duct',name:'Calha 80 × 80',width:80,depth:80},
 {id:'duct100x80',kind:'duct',name:'Calha 100 × 80',width:100,depth:80},
] as const;
export type StructurePreset=typeof structurePresets[number];
const positive=(v:unknown):v is number=>typeof v==='number'&&Number.isFinite(v)&&v>0&&v<=1000000;
export function hasCabinetSize(s:PanelSpecification){return positive(s.width)&&positive(s.height);}
export function isDoorLine(s:PanelSpecification,id:string){return (s.zones??[]).some(z=>z.kind==='door'&&z.id===s.item_zones?.[id]);}
export function assignCadSurface(s:PanelSpecification,id:string,step:'door'|'interior',newId:()=>string):Pick<PanelSpecification,'zones'|'item_zones'>{
 const zones=[...(s.zones??[])],item_zones={...s.item_zones};
 if(step==='door'){let zone=zones.find(z=>z.kind==='door');if(!zone){if(zones.length>=100)throw Error('Limite de zonas atingido.');zone={id:newId(),name:'Porta',kind:'door'};zones.push(zone);}item_zones[id]=zone.id;}
 else if(isDoorLine(s,id))delete item_zones[id];
 return {zones,item_zones};
}
export function surfaceLayout(s:PanelSpecification,layout:PanelLayout,step:'door'|'interior'):PanelLayout{
 return {...layout,plate:step==='door'?undefined:layout.plate,structures:step==='door'?[]:layout.structures,placements:Object.fromEntries(Object.entries(layout.placements).filter(([id])=>isDoorLine(s,id)===(step==='door')))};
}
export function boundedPosition(x:number,y:number,w:number,h:number,bounds:PanelRectangle,snap:boolean){
 const round=(n:number)=>Math.round(n/(snap?5:.001))*(snap?5:.001);
 return {x:Math.max(bounds.x,Math.min(bounds.x+Math.max(0,bounds.width-w),round(x))),y:Math.max(bounds.y,Math.min(bounds.y+Math.max(0,bounds.height-h),round(y)))};
}
export function makeStructure(p:StructurePreset,length:number,vertical:boolean,x:number,y:number,bounds:PanelRectangle,id:string,snap:boolean):CadStructure{
 const width=vertical?p.width:length,height=vertical?length:p.width;
 if(!positive(length)||width>bounds.width||height>bounds.height)throw Error('A estrutura não cabe na superfície. Reduza o comprimento.');
 return {id,kind:p.kind,label:p.name,...boundedPosition(x,y,width,height,bounds,snap),width,height,verified:true,source:'Dimensões nominais de desenho escolhidas no editor; largura × profundidade: '+p.width+' × '+p.depth+' mm.'};
}
export function structureDepthMm(r:CadStructure){const preset=structurePresets.find(p=>p.name===r.label);return preset?.depth??null;}
