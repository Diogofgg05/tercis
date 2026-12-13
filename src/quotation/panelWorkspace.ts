import {remapCad} from './panelCadModel';
import type {Budget,EditorBudget,EditorBudgetItem,PanelSpecification,QuoteGroupKind} from '../types';
import {emptyStudio,groupKinds,pruneStudio,quotationAnalysis,validateStudio} from './studio';
import {panelGroupIds} from './panelContracts';
import {normaliseEditorBudget} from '../lib/budgetValidation';
import {projectCommercial} from '../../supabase/functions/_shared/commercial';
import {remapPanelLayout} from './panelLayout';

export function panelItems(budget:Budget,id:string){
  const s=budget.studio??emptyStudio(),ids=new Set(panelGroupIds(s.panel_specs[id]??{}));
  return (budget.items??[]).filter(i=>ids.has(s.assignments[i.id??'']));
}
export function panelAnalysis(budget:Budget,id:string){const ids=new Set(panelItems(budget,id).map(i=>i.id));return quotationAnalysis({...budget,items:projectCommercial(budget.items??[],budget.commercial_config).filter(i=>ids.has(i.id)),commercial_config:undefined});}
export function panelZoneSummaries(budget:Budget,id:string){
 const spec=budget.studio?.panel_specs[id]??{},lines=panelItems(budget,id),projected=projectCommercial(budget.items??[],budget.commercial_config);
 return [...(spec.zones??[]),{id:'',name:'Sem zona'}].map(zone=>{const selected=lines.filter(i=>(spec.item_zones?.[i.id!]??'')===zone.id),ids=new Set(selected.map(i=>i.id)),quantities=new Map<string,bigint>();for(const i of selected){const unit=i.unit?.trim()||'un';quantities.set(unit,(quantities.get(unit)??0n)+BigInt(Math.round(i.quantity*1000)));}return {...zone,count:selected.length,quantities:Object.fromEntries([...quantities].map(([unit,value])=>[unit,Number(value)/1000])),analysis:quotationAnalysis({...budget,items:projected.filter(i=>ids.has(i.id)),commercial_config:undefined})};});
}
export function panelHours(budget:Budget,id:string){const ids=new Set(panelItems(budget,id).map(i=>i.id)),totals=new Map<string,bigint>(),groups=new Map(budget.studio?.groups.map(g=>[g.id,g.kind]));for(const i of projectCommercial(budget.items??[],budget.commercial_config)){if(!ids.has(i.id)||i.commercial_included===false||!['h','hora','horas'].includes(i.unit?.trim().toLowerCase()??''))continue;const kind=groups.get(budget.studio?.assignments[i.id!]??'')??'unclassified';totals.set(kind,(totals.get(kind)??0n)+BigInt(Math.round(i.quantity*1000)));}return Object.fromEntries([...totals].map(([kind,value])=>[kind,Number(value)/1000]));}

export function insertPanelItems(budget:EditorBudget,id:string,lines:EditorBudgetItem[],kind:QuoteGroupKind='materials'):EditorBudget{
  if(!budget.panels?.some(p=>p.id===id))throw Error('O quadro já não existe nesta proposta.');
  if(budget.items.length+lines.length>5000)throw Error('A proposta admite até 5000 artigos.');
  const s=budget.studio??emptyStudio(),spec=s.panel_specs[id]??{},gids=panelGroupIds(spec);
  let group=s.groups.find(g=>gids.includes(g.id)&&g.kind===kind);
  const groups=[...s.groups];
  if(!group){if(groups.length>=100)throw Error('A proposta admite até 100 grupos de artigos.');group={id:crypto.randomUUID(),name:(budget.panels.find(p=>p.id===id)!.name+' · '+groupKinds[kind]).slice(0,120),kind};groups.push(group);}
  const next={...budget,items:[...budget.items,...lines],studio:{...s,groups,assignments:{...s.assignments,...Object.fromEntries(lines.map(i=>[i.id,group!.id]))},panel_specs:{...s.panel_specs,[id]:{...spec,group_ids:[...new Set([...gids,group.id])]}}}};
  validateStudio(next.studio,next.items,next.panels);
  return normaliseEditorBudget(next);
}

export type PanelTemplateSnapshot={panel:{id:string;name:string;serial_number:string};spec:PanelSpecification;groups:NonNullable<Budget['studio']>['groups'];assignments:Record<string,string>;items:NonNullable<Budget['items']>};
export function panelSnapshot(budget:Budget,id:string):PanelTemplateSnapshot{
  const panel=budget.panels?.find(p=>p.id===id);if(!panel)throw Error('Quadro inexistente.');
  const s=budget.studio??emptyStudio(),spec=s.panel_specs[id]??{},gids=new Set(panelGroupIds(spec)),items=panelItems(budget,id),ids=new Set(items.map(i=>i.id));
  return {panel:{...panel,serial_number:''},spec:{...spec,visual_request_id:undefined,assembly:remapCad(spec.assembly,new Map(items.flatMap(i=>i.id?[[i.id,i.id]]:[])),()=>crypto.randomUUID()),attachment_ids:[],document_kinds:{}},groups:s.groups.filter(g=>gids.has(g.id)),assignments:Object.fromEntries(Object.entries(s.assignments).filter(([line])=>ids.has(line))),items};
}

export function applyPanelTemplate(budget:EditorBudget,snapshot:PanelTemplateSnapshot,reconfirm=true):EditorBudget{
  if(!snapshot?.panel||!snapshot.spec||!Array.isArray(snapshot.items)||!Array.isArray(snapshot.groups)||snapshot.items.length>5000)throw Error('Modelo de quadro inválido.');
  validateStudio({schema:1,groups:snapshot.groups,assignments:snapshot.assignments,panel_specs:{[snapshot.panel.id]:snapshot.spec}},snapshot.items,[snapshot.panel]);
  if((budget.panels?.length??0)>=100||budget.items.length+snapshot.items.length>5000)throw Error('Limite de quadros ou artigos atingido.');
  const s=budget.studio??emptyStudio();if(s.groups.length+snapshot.groups.length>100)throw Error('A proposta admite até 100 grupos.');
  const reusableItems=snapshot.items.filter(i=>reconfirm||i.cost_source?.kind!=='freight'||!budget.items.some(existing=>existing.cost_source?.kind==='freight'&&existing.cost_source.id===i.cost_source?.id));
  const id=crypto.randomUUID(),groups=new Map(snapshot.groups.map(g=>[g.id,crypto.randomUUID()])),lines=new Map(reusableItems.map(i=>[i.id!,crypto.randomUUID()])),zones=new Map(snapshot.spec.zones?.map(z=>[z.id,crypto.randomUUID()]));
  const spec={...snapshot.spec,visual_request_id:undefined,dimensions_verified:reconfirm?false:snapshot.spec.dimensions_verified,identification:'',responsible_id:undefined,state:'planning' as const,layout:remapPanelLayout(snapshot.spec.layout,lines,()=>crypto.randomUUID()),assembly:remapCad(snapshot.spec.assembly,lines,()=>crypto.randomUUID()),group_id:undefined,group_ids:panelGroupIds(snapshot.spec).map(g=>groups.get(g)!),attachment_ids:[],document_kinds:{},zones:snapshot.spec.zones?.map(z=>({...z,id:zones.get(z.id)!})),item_zones:Object.fromEntries(Object.entries(snapshot.spec.item_zones??{}).filter(([line])=>lines.has(line)).map(([line,zone])=>[lines.get(line)!,zones.get(zone)!]))};
  const items=reusableItems.map(i=>{const copy={...i};for(const key of ['global_markup','global_discount','commercial_included','commercial_section','commercial_kind','commercial_path'] as const)delete copy[key];return {...copy,id:lines.get(i.id!)!,budget_id:undefined,cost_source:reconfirm?null:i.cost_source,...(reconfirm?{margin:0,discount:0,unit_sale:null}:{}),price_pending:reconfirm||i.price_pending};});
  // Commercial membership is preserved only when duplicating within this quote.
  const c=budget.commercial_config;
  const commercial_config=!reconfirm&&c?{...c,assignments:{...c.assignments,...Object.fromEntries([...lines].filter(([old])=>c.assignments[old]).map(([old,newId])=>[newId,c.assignments[old]]))},optionals:{...c.optionals,...Object.fromEntries([...lines].filter(([old])=>Object.prototype.hasOwnProperty.call(c.optionals,old)).map(([old,newId])=>[newId,c.optionals[old]]))}}:c;
  const next=normaliseEditorBudget({...budget,commercial_config,panels:[...(budget.panels??[]),{...snapshot.panel,id,name:(snapshot.panel.name+' · cópia').slice(0,120),serial_number:''}],items:[...budget.items,...items],studio:{...s,groups:[...s.groups,...snapshot.groups.map(g=>({...g,id:groups.get(g.id)!}))],assignments:{...s.assignments,...Object.fromEntries(Object.entries(snapshot.assignments).filter(([line])=>lines.has(line)).map(([line,group])=>[lines.get(line)!,groups.get(group)!]))},panel_specs:{...s.panel_specs,[id]:spec}}});
  next.studio=pruneStudio(next.studio!,next.items,next.panels);validateStudio(next.studio,next.items,next.panels);return next;
}
