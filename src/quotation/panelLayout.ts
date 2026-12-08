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
 if(!record(v)||v.schema!==1||Object.keys(v).some(k=>!['schema','plate','structures','placements','copies','editor'].includes(k))||!Array.isArray(v.structures)||v.structures.length>100||!record(v.placements)||Object.keys(v.placements).length>5000)throw Error('Organização visual inválida.');
 if(v.plate&&(!validRectangle(v.plate)||Object.keys(v.plate).some(k=>!['x','y','width','height','source','verified'].includes(k))||v.plate.verified!==true||typeof v.plate.source!=='string'||!v.plate.source.trim()||v.plate.source.length>240))throw Error('A chapa precisa de dimensões e fonte verificadas.');
 const ids=new Set<string>();for(const r of v.structures){if(!validRectangle(r)||Object.keys(r).some(k=>!['id','kind','label','x','y','width','height','source','verified'].includes(k))||typeof r.id!=='string'||!uuid.test(r.id)||ids.has(r.id)||!['rail','duct'].includes(r.kind)||typeof r.label!=='string'||!r.label.trim()||r.label.length>120||r.verified!==true||typeof r.source!=='string'||!r.source.trim()||r.source.length>240)throw Error('Trilho ou calha inválidos.');ids.add(r.id);}
 for(const [id,p] of Object.entries(v.placements)){if(!items.has(id)||!record(p)||Object.keys(p).some(k=>!['x','y','width','height','source','verified'].includes(k))||!number(p.x)||!number(p.y))throw Error('O componente visual deve pertencer a este quadro.');
  if(p.width!==undefined||p.height!==undefined||p.verified===true){if(!number(p.width)||!p.width||!number(p.height)||!p.height||p.verified!==true||typeof p.source!=='string'||!p.source.trim()||p.source.length>240)throw Error('Dimensões de componente sem confirmação e fonte.');}
  else if(p.source!==undefined||p.verified!==undefined&&p.verified!==false)throw Error('Símbolo sem dimensões não pode declarar características físicas.');
 }
 const graphicIds=new Set([...Object.keys(v.placements),...v.structures.map(r=>r.id)]);
 if(v.copies!==undefined){if(!record(v.copies)||Object.keys(v.copies).length>1000)throw Error('Cópias gráficas inválidas.');for(const [id,p] of Object.entries(v.copies)){
  if(!uuid.test(id)||graphicIds.has(id)||!record(p)||typeof p.line_id!=='string'||!items.has(p.line_id))throw Error('Cópia sem linha deste quadro.');
  const {line_id,...position}=p;validatePanelLayout({layout:{schema:1,structures:[],placements:{[line_id]:position as PanelLayout['placements'][string]}}},items);graphicIds.add(id);
 }}
 if(v.editor!==undefined){const e=v.editor;
  if(!record(e)||Object.keys(e).some(k=>!['grid','snap','groups','locked','rotations'].includes(k))||!number(e.grid)||e.grid<1||e.grid>100||typeof e.snap!=='boolean'||!Array.isArray(e.locked)||e.locked.length>6100||new Set(e.locked).size!==e.locked.length||e.locked.some(id=>typeof id!=='string'||!graphicIds.has(id))||!record(e.groups)||Object.keys(e.groups).length>100||!record(e.rotations))throw Error('Definições visuais inválidas.');
  const members=new Set<string>();for(const [id,group] of Object.entries(e.groups)){
   if(!uuid.test(id)||!Array.isArray(group)||group.length<2||group.length>6100)throw Error('Grupo visual inválido.');
   for(const member of group){if(typeof member!=='string'||!graphicIds.has(member)||members.has(member))throw Error('Um elemento só pode pertencer a um grupo visual.');members.add(member);}
  }
  for(const [id,angle] of Object.entries(e.rotations)){const p=v.placements[id]??v.copies?.[id]??v.structures.find(r=>r.id===id);if(!graphicIds.has(id)||![0,90,180,270].includes(angle as number)||angle!==0&&(!p?.width||!p?.height||!p.verified))throw Error('Rotação exige dimensões verificadas.');}
 }

}
/** Remap every visual identity when copying; private responsibility is reset. */
export function remapPanelLayout(layout:PanelLayout|undefined,lines:Map<string,string>,newId:()=>string):PanelLayout|undefined{
 if(!layout)return undefined;
 const ids=new Map(lines),structures=layout.structures.map(r=>{const id=newId();ids.set(r.id,id);return {...r,id};});
 const copies=Object.fromEntries(Object.entries(layout.copies??{}).filter(([,p])=>lines.has(p.line_id)).map(([id,p])=>{const key=newId();ids.set(id,key);return [key,{...p,line_id:lines.get(p.line_id)!}];}));
 return {...layout,plate:layout.plate?{...layout.plate}:undefined,structures,placements:Object.fromEntries(Object.entries(layout.placements).filter(([id])=>lines.has(id)).map(([id,p])=>[lines.get(id)!,{...p}])),...(layout.copies?{copies}:{}),...(layout.editor?{editor:{...layout.editor,locked:layout.editor.locked.filter(id=>ids.has(id)).map(id=>ids.get(id)!),rotations:Object.fromEntries(Object.entries(layout.editor.rotations).filter(([id])=>ids.has(id)).map(([id,angle])=>[ids.get(id)!,angle])),groups:Object.fromEntries(Object.values(layout.editor.groups).map(members=>[newId(),members.filter(id=>ids.has(id)).map(id=>ids.get(id)!)] as const).filter(([,members])=>members.length>1))}}:{})};
}
