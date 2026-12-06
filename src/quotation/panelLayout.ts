import type {PanelLayout,PanelRectangle,PanelSpecification} from '../types';
export const panelStates={planning:'Planeamento',estimating:'Orçamentação',review:'Em revisão',released:'Preparado',archived:'Arquivado'};
export const zoneKinds={supply:'Alimentação',protection:'Proteção',control:'Comando',automation:'Automação',power:'Potência',communication:'Comunicação',terminals:'Bornes',door:'Porta do quadro',custom:'Outras zonas'};
export const documentKinds={photo:'Fotografia',schematic:'Esquema elétrico',technical:'Documentação técnica',bom:'Lista de materiais',drawing:'Desenho',datasheet:'Ficha técnica',test:'Relatório de ensaio',delivery:'Documento de entrega'};
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const emptyPanelLayout=():PanelLayout=>({schema:1,structures:[],placements:{}});
function record(v:unknown):v is Record<string,unknown>{return Boolean(v&&typeof v==='object'&&!Array.isArray(v));}
function number(v:unknown):v is number{return typeof v==='number'&&Number.isFinite(v)&&v>=0&&v<=1000000;}
export function validRectangle(v:unknown):v is PanelRectangle {if(!record(v))return false;return number(v.x)&&number(v.y)&&number(v.width)&&number(v.height)&&v.width>0&&v.height>0;}
export function verifiedPanelDimensions(s:PanelSpecification){return s.dimensions_verified===true&&Boolean(s.dimensions_source?.trim()&&s.width&&s.height);}
export function outsidePanel(r:PanelRectangle,s:PanelSpecification){return r.x+r.width>(s.width??0)||r.y+r.height>(s.height??0);}
export function validatePanelLayout(s:PanelSpecification,items:Set<string>){
 if(s.dimensions_verified!==undefined&&typeof s.dimensions_verified!=='boolean'||s.dimensions_source!==undefined&&(typeof s.dimensions_source!=='string'||s.dimensions_source.length>240))throw Error('Fonte dimensional inválida.');
 if(s.dimensions_verified&&!verifiedPanelDimensions(s))throw Error('Confirme largura, altura e fonte das dimensões.');
 if(s.document_kinds!==undefined){if(!record(s.document_kinds))throw Error('Classificação documental inválida.');for(const [id,kind] of Object.entries(s.document_kinds))if(!s.attachment_ids?.includes(id)||!Object.prototype.hasOwnProperty.call(documentKinds,kind))throw Error('O documento deve estar associado a este quadro.');}
 const v=s.layout;if(v===undefined)return;
 if(!record(v)||v.schema!==1||Object.keys(v).some(k=>!['schema','plate','structures','placements'].includes(k))||!Array.isArray(v.structures)||v.structures.length>100||!record(v.placements)||Object.keys(v.placements).length>5000)throw Error('Organização visual inválida.');
 if(v.plate&&(!validRectangle(v.plate)||Object.keys(v.plate).some(k=>!['x','y','width','height','source','verified'].includes(k))||v.plate.verified!==true||typeof v.plate.source!=='string'||!v.plate.source.trim()||v.plate.source.length>240))throw Error('A chapa precisa de dimensões e fonte verificadas.');
 const ids=new Set<string>();for(const r of v.structures){if(!validRectangle(r)||Object.keys(r).some(k=>!['id','kind','label','x','y','width','height','source','verified'].includes(k))||typeof r.id!=='string'||!uuid.test(r.id)||ids.has(r.id)||!['rail','duct'].includes(r.kind)||typeof r.label!=='string'||!r.label.trim()||r.label.length>120||r.verified!==true||typeof r.source!=='string'||!r.source.trim()||r.source.length>240)throw Error('Trilho ou calha inválidos.');ids.add(r.id);}
 for(const [id,p] of Object.entries(v.placements)){if(!items.has(id)||!record(p)||Object.keys(p).some(k=>!['x','y','width','height','source','verified'].includes(k))||!number(p.x)||!number(p.y))throw Error('O componente visual deve pertencer a este quadro.');
  if(p.width!==undefined||p.height!==undefined||p.verified===true){if(!number(p.width)||!p.width||!number(p.height)||!p.height||p.verified!==true||typeof p.source!=='string'||!p.source.trim()||p.source.length>240)throw Error('Dimensões de componente sem confirmação e fonte.');}
  else if(p.source!==undefined||p.verified!==undefined&&p.verified!==false)throw Error('Símbolo sem dimensões não pode declarar características físicas.');
 }
}
/** Remap every visual identity when copying; private responsibility is reset. */
export function remapPanelLayout(layout:PanelLayout|undefined,lines:Map<string,string>,newId:()=>string):PanelLayout|undefined{
 if(!layout)return undefined;return {...layout,plate:layout.plate?{...layout.plate}:undefined,structures:layout.structures.map(r=>({...r,id:newId()})),placements:Object.fromEntries(Object.entries(layout.placements).filter(([id])=>lines.has(id)).map(([id,p])=>[lines.get(id)!,{...p}]))};
}
