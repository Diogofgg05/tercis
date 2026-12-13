import type {CadDocument,CadEntity} from './panelCadModel';

export type CadQuality='performance'|'balanced'|'high'|'presentation';
export type CadMode='client'|'company';
export type HmiScreen='machine'|'motors'|'temperature'|'alarms'|'production'|'indicators'|'process'|'off';
export type CadIdentity={manufacturer:string;reference:string;source:string;license:string;verified:boolean};
export type CadBrief={dimensions:'company'|'approximate'|'exact';installation:string;supply:string;manufacturer:string;motors:number;expansion:number;notes:string;requirements:{id:string;text:string;mandatory:boolean}[];referenceAssets:string[]};
export const initialBrief=():CadBrief=>({dimensions:'company',installation:'Interior',supply:'',manufacturer:'',motors:0,expansion:20,notes:'',requirements:[],referenceAssets:[]});
export const visualDisclaimer='Representação visual indicativa do quadro elétrico pretendido. A seleção definitiva de equipamentos, dimensões, disposição, cablagem e características técnicas está sujeita à análise e validação da empresa responsável.';
export const qualityLabels:Record<CadQuality,string>={performance:'Performance',balanced:'Equilibrado',high:'Alta qualidade',presentation:'Apresentação'};
export const fidelityLabels={1:'Genérico conceptual',2:'Genérico detalhado',3:'Modelo específico',4:'CAD do fabricante'} as const;
export const hmiScreens:Record<HmiScreen,string>={machine:'Controlo de máquina',motors:'Monitorização de motores',temperature:'Temperatura',alarms:'Alarmes',production:'Produção',indicators:'Indicadores industriais',process:'Processo industrial',off:'Ecrã desligado'};
export const cabinetFinishes=[{name:'RAL 7035',color:'#c5c7c4'},{name:'RAL 7032',color:'#b8b799'},{name:'Branco',color:'#eceee9'},{name:'Preto',color:'#242a2c'},{name:'Inoxidável',color:'#a9b0b3'}];
export const uuidPattern=/^[0-9a-f]{8}-([0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
const object=(v:unknown):v is Record<string,unknown>=>Boolean(v&&typeof v==='object'&&!Array.isArray(v));
export function validateBrief(value:unknown):asserts value is CadBrief{
 if(!object(value)||Object.keys(value).sort().join(',')!=='dimensions,expansion,installation,manufacturer,motors,notes,referenceAssets,requirements,supply'||!['company','approximate','exact'].includes(String(value.dimensions))||!Number.isInteger(value.motors)||(value.motors as number)<0||(value.motors as number)>1000||!Number.isFinite(value.expansion)||(value.expansion as number)<0||(value.expansion as number)>100)throw Error('Requisitos visuais inválidos.');
 for(const [key,max] of [['installation',160],['supply',160],['manufacturer',160],['notes',8000]] as const)if(typeof value[key]!=='string'||value[key].length>max)throw Error('Texto dos requisitos inválido.');
 if(!Array.isArray(value.referenceAssets)||value.referenceAssets.length>20||value.referenceAssets.some(id=>typeof id!=='string'||!uuidPattern.test(id))||!Array.isArray(value.requirements)||value.requirements.length>100)throw Error('Referências ou requisitos inválidos.');
 const ids=new Set<string>();for(const item of value.requirements){if(!object(item)||Object.keys(item).sort().join(',')!=='id,mandatory,text'||typeof item.id!=='string'||!uuidPattern.test(item.id)||ids.has(item.id)||typeof item.text!=='string'||!item.text.trim()||item.text.length>1000||typeof item.mandatory!=='boolean')throw Error('Requisito inválido.');ids.add(item.id);}
}
export function validateIdentity(value:unknown){
 if(!object(value)||Object.keys(value).sort().join(',')!=='license,manufacturer,reference,source,verified'||typeof value.verified!=='boolean')throw Error('Identificação do modelo inválida.');
 for(const key of ['manufacturer','reference','source','license'])if(typeof value[key]!=='string'||!value[key].trim()||value[key].length>(key==='source'?1000:240))throw Error('Identificação do modelo incompleta.');
 try{if(new URL(String(value.source)).protocol!=='https:')throw Error();}catch{throw Error('A fonte do modelo deve ser uma ligação HTTPS.');}
}
export function modelFidelity(e:CadEntity,loaded=false){return e.fidelity&&e.fidelity>2&&!loaded?2:e.fidelity??2;}
export type VisualDiff={added:string[];removed:string[];changed:string[];unchanged:string[]};
export function compareVisualDocuments(original:CadDocument,proposal:CadDocument):VisualDiff{
 const old=new Map(original.entities.map(e=>[e.id,e])),next=new Set(proposal.entities.map(e=>e.id)),result:VisualDiff={added:[],removed:[],changed:[],unchanged:[]};
 for(const entity of proposal.entities){const previous=old.get(entity.id);result[!previous?'added':JSON.stringify(previous)!==JSON.stringify(entity)?'changed':'unchanged'].push(entity.id);}
 result.removed=original.entities.filter(e=>!next.has(e.id)).map(e=>e.id);return result;
}
/** A physical visual list deliberately contains no commercial quantities or money. */
export function visualMaterials(doc:CadDocument){const rows=new Map<string,{name:string;kind:string;width:number;height:number;depth:number;quantity:number;fidelity:number;manufacturer:string;reference:string}>();for(const e of doc.entities){const key=JSON.stringify([e.kind,e.label,e.width,e.height,e.depth,e.identity?.reference]);const row=rows.get(key);if(row)row.quantity++;else rows.set(key,{name:e.label,kind:e.kind,width:e.width,height:e.height,depth:e.depth,quantity:1,fidelity:e.fidelity??2,manufacturer:e.identity?.manufacturer??'',reference:e.identity?.reference??''});}return [...rows.values()];}
