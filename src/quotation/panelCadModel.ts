import {extraCadTemplates} from './panelCadLibrary';
import type {ExtraCadKind} from './panelCadLibrary';
import {validateBrief,validateIdentity} from './panelVisualExperience';
import type {CadBrief,CadIdentity,HmiScreen} from './panelVisualExperience';
import type {BudgetItem,PanelSpecification} from '../types';

export type CadKind='rail'|'duct'|'breaker'|'motor_breaker'|'contactor'|'relay'|'safety_relay'|'terminal'|'power_supply'|'plc'|'vfd'|'hmi'|'button'|'fan'|'other'|ExtraCadKind;
export type CadEntity={id:string;kind:CadKind;label:string;surface:'plate'|'door';x:number;y:number;width:number;height:number;depth:number;rotation:0|90;locked:boolean;illustrative:boolean;railId?:string;lineId?:string;profile?:'TS35x7.5'|'TS35x15';cover?:boolean;fidelity?:1|2|3|4;identity?:CadIdentity;assetId?:string;screen?:HmiScreen};
export type CadDocument={schema:1;cabinet:{width:number;height:number;depth:number;doors:'single'|'double';hinge:'left'|'right';material:'steel'|'stainless';color:string;plate:boolean;installation?:'wall'|'floor';plinth?:boolean;cablePlates?:'none'|'top'|'bottom'|'both';ventilation?:'none'|'left'|'right'|'both';logoAssetId?:string;liftingEyes?:boolean};brief?:CadBrief;entities:CadEntity[]};
export type CadTemplate=Omit<CadEntity,'id'|'x'|'y'|'rotation'|'locked'> & {key:string};
export const cadTemplates:CadTemplate[]=[
 ...extraCadTemplates,
 {key:'rail75',kind:'rail',label:'Carril TS35 × 7,5',surface:'plate',width:300,height:35,depth:7.5,profile:'TS35x7.5',illustrative:true},
 {key:'rail15',kind:'rail',label:'Carril TS35 × 15',surface:'plate',width:300,height:35,depth:15,profile:'TS35x15',illustrative:true},
 ...[[25,40],[40,40],[40,60],[40,80],[60,60],[60,80],[80,80],[100,80],[100,100]].map(([w,d])=>({key:`duct${w}x${d}`,kind:'duct' as const,label:`Calha ${w} × ${d}`,surface:'plate' as const,width:300,height:w,depth:d,cover:true,illustrative:true})),
 ...([['breaker','Disjuntor 1P',18,85,70],['breaker','Disjuntor 2P / 2F',36,85,70],['breaker','Disjuntor 3P / 3F',54,85,70],['breaker','Disjuntor 4P / 4 polos',72,85,70],['contactor','Contactor',45,85,80],['relay','Relé auxiliar',22,80,65],['safety_relay','Relé de segurança',45,100,110],['terminal','Borne',6,50,45],['power_supply','Fonte de alimentação',55,125,110],['plc','PLC',90,100,75],['vfd','Variador',100,180,140],['hmi','HMI',180,130,45],['button','Botão de pressão',30,30,50],['fan','Ventilador',120,120,40]] as [CadKind,string,number,number,number][]).map(([kind,label,width,height,depth],i)=>({key:`device${i}`,kind,label,width,height,depth,surface:kind==='hmi'||kind==='button'||kind==='fan'?'door' as const:'plate' as const,illustrative:true})),
 {key:'motor-breaker-3f',kind:'motor_breaker',label:'Disjuntor t\u00e9rmico de motor 3F',surface:'plate',width:45,height:90,depth:90,illustrative:true},
 {key:'vfd-compact',kind:'vfd',label:'Variador compacto',surface:'plate',width:72,height:140,depth:120,illustrative:true},
 {key:'vfd-large',kind:'vfd',label:'Variador de maior formato',surface:'plate',width:130,height:240,depth:180,illustrative:true},
 {key:'duct40x80-open',kind:'duct',label:'Calha ranhurada 40 \u00d7 80 sem tampa',surface:'plate',width:300,height:40,depth:80,cover:false,illustrative:true},
];
export const dinKinds=new Set<CadKind>(['fuse_holder','isolator','timer','communication','io_module','network_switch','thermostat','heater','socket','breaker','motor_breaker','contactor','relay','safety_relay','terminal','power_supply','plc']);
export function footprint(e:Pick<CadEntity,'width'|'height'|'rotation'>){return e.rotation===90?{width:e.height,height:e.width}:{width:e.width,height:e.height};}
export function initialCad(spec:PanelSpecification,lines:BudgetItem[]=[]):CadDocument{
 if(spec.assembly)return {...spec.assembly,cabinet:{...spec.assembly.cabinet,width:spec.width||spec.assembly.cabinet.width,height:spec.height||spec.assembly.cabinet.height,depth:spec.depth||spec.assembly.cabinet.depth}};
 const entities:CadEntity[]=(spec.layout?.structures??[]).map(r=>({id:r.id,kind:r.kind,label:r.label,surface:'plate',x:r.x,y:r.y,width:Math.max(r.width,r.height),height:Math.min(r.width,r.height),depth:r.kind==='rail'?7.5:40,rotation:r.width>=r.height?0:90,locked:false,illustrative:!r.verified,...(r.kind==='rail'?{profile:'TS35x7.5' as const}:{cover:true})}));
 for(const [id,p] of Object.entries(spec.layout?.placements??{})){const line=lines.find(l=>l.id===id);if(!line)continue;entities.push({id,lineId:id,kind:'other',label:line.reference||line.description||'Artigo',surface:'plate',x:p.x,y:p.y,width:p.width||30,height:p.height||50,depth:45,rotation:0,locked:false,illustrative:!p.verified});}
 return {schema:1,cabinet:{width:spec.width||600,height:spec.height||800,depth:spec.depth||300,doors:'single',hinge:'left',material:'steel',color:'#c6cecf',plate:true},entities};
}
export function instantiate(t:CadTemplate,id:string,x:number,y:number):CadEntity{const {key,...entity}=t;void key;return {...entity,id,x,y,rotation:0,locked:false};}
export function inside(e:CadEntity,doc:CadDocument){const f=footprint(e),margin=e.surface==='plate'?20:10;return (e.surface!=='plate'||doc.cabinet.plate)&&e.x>=margin&&e.y>=margin&&e.x+f.width<=doc.cabinet.width-margin&&e.y+f.height<=doc.cabinet.height-margin&&e.depth<=doc.cabinet.depth-25;}
export function cadPatch(doc:CadDocument,spec:PanelSpecification):Partial<PanelSpecification>{const changed=spec.width!==doc.cabinet.width||spec.height!==doc.cabinet.height||spec.depth!==doc.cabinet.depth;return {assembly:doc,width:doc.cabinet.width,height:doc.cabinet.height,depth:doc.cabinet.depth,...(changed?{dimensions_verified:false}:{})};}
const uuid=/^[a-f0-9]{8}-([a-f0-9]{4}-){3}[a-f0-9]{12}$/i;
const kinds=new Set<CadKind>([...extraCadTemplates.map(t=>t.kind),'rail','duct','breaker','motor_breaker','contactor','relay','safety_relay','terminal','power_supply','plc','vfd','hmi','button','fan','other']);
const object=(v:unknown):v is Record<string,unknown>=>Boolean(v&&typeof v==='object'&&!Array.isArray(v));
const finite=(v:unknown,min:number,max:number):v is number=>typeof v==='number'&&Number.isFinite(v)&&v>=min&&v<=max;
export function validateCad(v:unknown,lines:Set<string>){
 if(!object(v)||v.schema!==1||Object.keys(v).some(k=>!['schema','cabinet','entities','brief'].includes(k))||!object(v.cabinet)||!Array.isArray(v.entities)||v.entities.length>5000)throw Error('Documento CAD inválido.');
 const c=v.cabinet;if(v.brief!==undefined)validateBrief(v.brief);
 if(c.logoAssetId!==undefined&&(typeof c.logoAssetId!=='string'||!uuid.test(c.logoAssetId)))throw Error('Logótipo privado inválido.');
 const baseKeys=['width','height','depth','doors','hinge','material','color','plate'];
 for(const field of ['plinth','liftingEyes'])if(c[field]!==undefined&&typeof c[field]!=='boolean')throw Error('Opção do armário inválida.');
 for(const [field,values] of [['installation',['wall','floor']],['cablePlates',['none','top','bottom','both']],['ventilation',['none','left','right','both']]] as const)if(c[field]!==undefined&&!(values as readonly string[]).includes(String(c[field])))throw Error('Opção do armário inválida.');
 if(baseKeys.some(k=>c[k]===undefined)||Object.keys(c).some(k=>![...baseKeys,'installation','plinth','cablePlates','ventilation','liftingEyes','logoAssetId'].includes(k))||!['width','height','depth'].every(k=>finite(c[k],50,10000))||!['single','double'].includes(String(c.doors))||!['left','right'].includes(String(c.hinge))||!['steel','stainless'].includes(String(c.material))||typeof c.plate!=='boolean'||typeof c.color!=='string'||!/^#[a-f0-9]{6}$/i.test(c.color))throw Error('Armário CAD inválido.');
 const ids=new Map<string,Record<string,unknown>>();
 for(const e of v.entities){
  if(!object(e)||Object.keys(e).some(k=>!['id','kind','label','surface','x','y','width','height','depth','rotation','locked','illustrative','railId','lineId','profile','cover','fidelity','identity','assetId','screen'].includes(k))||typeof e.id!=='string'||!uuid.test(e.id)||ids.has(e.id)||!kinds.has(e.kind as CadKind)||typeof e.label!=='string'||!e.label.trim()||e.label.length>120||!['plate','door'].includes(String(e.surface))||!['x','y'].every(k=>finite(e[k],0,1000000))||!['width','height','depth'].every(k=>finite(e[k],.1,10000))||![0,90].includes(Number(e.rotation))||typeof e.rotation!=='number'||typeof e.locked!=='boolean'||typeof e.illustrative!=='boolean'||e.cover!==undefined&&typeof e.cover!=='boolean'||e.profile!==undefined&&!['TS35x7.5','TS35x15'].includes(String(e.profile))||e.lineId!==undefined&&(typeof e.lineId!=='string'||!lines.has(e.lineId)))throw Error('Instância física CAD inválida.');
  if(e.fidelity!==undefined&&![1,2,3,4].includes(e.fidelity as number)||e.assetId!==undefined&&(typeof e.assetId!=='string'||!uuid.test(e.assetId))||e.screen!==undefined&&!['machine','motors','temperature','alarms','production','indicators','process','off'].includes(String(e.screen)))throw Error('Representação visual inválida.');
  if(e.identity!==undefined)validateIdentity(e.identity);if(Number(e.fidelity)>2&&(!e.identity||!(e.identity as CadIdentity).verified||!e.assetId))throw Error('O modelo específico precisa de fonte verificada e ficheiro privado.');
  ids.set(e.id,e);
 }
 for(const e of ids.values())if(e.railId!==undefined){const parent=ids.get(String(e.railId));if(!parent||parent.kind!=='rail'||parent.surface!==e.surface||!dinKinds.has(e.kind as CadKind))throw Error('Associação ao carril inválida.');}
}
export function remapCad(doc:CadDocument|undefined,lines:Map<string,string>,newId:()=>string):CadDocument|undefined{
 if(!doc)return undefined;const ids=new Map(doc.entities.map(e=>[e.id,newId()]));return {...doc,brief:undefined,cabinet:{...doc.cabinet,logoAssetId:undefined},entities:doc.entities.map(e=>{const {lineId,railId,assetId,identity,...rest}=e;void assetId;void identity;return {...rest,fidelity:Math.min(rest.fidelity??2,2) as 1|2,id:ids.get(e.id)!,...(lineId&&lines.has(lineId)?{lineId:lines.get(lineId)}:{}),...(railId?{railId:ids.get(railId)}:{})};})};
}
