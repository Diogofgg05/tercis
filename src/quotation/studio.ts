import {pruneVisualSettings} from './panelCommands';
import {projectCommercial} from '../../supabase/functions/_shared/commercial';
import type {Budget,BudgetItem,QuoteStudio} from '../types';
import {calcItem,grandTotal} from '../calc';
import {addCents,roundDecimal,totalAfterTax} from '../domain/decimal';
import {percentageRatio} from '../../supabase/functions/_shared/decimal';
import {panelGroupIds,validatePanelSpecs} from './panelContracts';

export const emptyStudio=():QuoteStudio=>({schema:1,groups:[],assignments:{},panel_specs:{}});
export const MAX_QUOTE_ITEMS=5000;
export const groupKinds={engineering:'Engenharia',installation:'Instalação',testing:'Ensaios',materials:'Materiais',labour:'Mão de obra',programming:'Programação',assembly:'Montagem',transport:'Transporte',travel:'Deslocações',consumables:'Consumíveis',overheads:'Custos indiretos',services:'Serviços',unclassified:'Por classificar'} as const;
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function validateStudio(value:unknown,items:BudgetItem[],panels:Budget['panels']=[]):QuoteStudio{
 if(!value||typeof value!=='object')throw Error('Estrutura do workspace inválida.');
 const s=value as QuoteStudio;
 if(s.schema!==1||Object.keys(s).some(k=>!['schema','groups','assignments','panel_specs'].includes(k))||!Array.isArray(s.groups)||s.groups.length>100||!s.assignments||Array.isArray(s.assignments)||typeof s.assignments!=='object'||!s.panel_specs||Array.isArray(s.panel_specs)||typeof s.panel_specs!=='object')throw Error('Estrutura do workspace inválida.');
 const groups=new Set<string>(),ids=new Set(items.map(i=>i.id));
 for(const g of s.groups){if(!g||Object.keys(g).some(k=>!['id','name','kind'].includes(k))||!uuid.test(g.id)||groups.has(g.id)||typeof g.name!=='string'||!g.name.trim()||g.name.length>120||!Object.prototype.hasOwnProperty.call(groupKinds,g.kind))throw Error('Grupo de artigos inválido.');groups.add(g.id);}
 for(const [id,group] of Object.entries(s.assignments))if(!ids.has(id)||!groups.has(group))throw Error('O grupo não corresponde aos artigos desta versão.');
 validatePanelSpecs(s,new Set(panels?.map(p=>p.id)));
 return s;
}
export function pruneStudio(studio:QuoteStudio,items:BudgetItem[],panels:Budget['panels']):QuoteStudio{
 const ids=new Set(items.map(i=>i.id)),groups=new Set(studio.groups.map(g=>g.id));
 return {...studio,assignments:Object.fromEntries(Object.entries(studio.assignments).filter(([id,group])=>ids.has(id)&&groups.has(group))),panel_specs:Object.fromEntries(Object.entries(studio.panel_specs).filter(([id])=>panels?.some(p=>p.id===id)).map(([id,spec])=>{
  const copy={...spec};if(copy.group_id&&!groups.has(copy.group_id))delete copy.group_id;
  if(copy.group_ids)copy.group_ids=copy.group_ids.filter(g=>groups.has(g));
  if(copy.item_zones)copy.item_zones=Object.fromEntries(Object.entries(copy.item_zones).filter(([line])=>ids.has(line)&&panelGroupIds(copy).includes(studio.assignments[line])));
  if(copy.layout)copy.layout=pruneVisualSettings({...copy.layout,placements:Object.fromEntries(Object.entries(copy.layout.placements).filter(([line])=>ids.has(line)&&panelGroupIds(copy).includes(studio.assignments[line]))),...(copy.layout.copies?{copies:Object.fromEntries(Object.entries(copy.layout.copies).filter(([,p])=>ids.has(p.line_id)&&panelGroupIds(copy).includes(studio.assignments[p.line_id])))}:{})});
  if(copy.document_kinds)copy.document_kinds=Object.fromEntries(Object.entries(copy.document_kinds).filter(([id])=>copy.attachment_ids?.includes(id)));
  return [id,copy];
 }))};
}
export function quotationAnalysis(budget:Pick<Budget,'items'|'include_tax'|'tax_rate'|'studio'|'commercial_config'>){
 const items=projectCommercial(budget.items??[],budget.commercial_config).filter(i=>i.commercial_included!==false),net=grandTotal(items),gross=totalAfterTax(net,budget.tax_rate,budget.include_tax);
 const costLines=items.map(item=>({item,cost:calcItem({...item,unit_sale:null,margin:0,discount:0,global_markup:0,global_discount:0}).subtotal}));
 const costs=addCents(costLines.map(line=>line.cost));
 const beforeDiscount=addCents(items.map(i=>calcItem({...i,discount:0,global_discount:0}).subtotal));
 const profit=addCents([net,-costs]);
 const ratio=percentageRatio;
 const kinds=new Map(budget.studio?.groups.map(g=>[g.id,g.kind]));
 const distribution=Object.fromEntries(Object.keys(groupKinds).map(kind=>[kind,addCents(costLines.filter(({item:i})=>{
  return (kinds.get(budget.studio?.assignments[i.id??'']??'')??'unclassified')===kind;
 }).map(line=>line.cost))])) as Record<keyof typeof groupKinds,number>;
 return {net,gross,costs,directCosts:addCents([costs,-distribution.overheads]),indirectCosts:distribution.overheads,beforeDiscount,discount:addCents([beforeDiscount,-net]),profit,vat:addCents([gross,-net]),margin:ratio(profit,net),markup:ratio(profit,costs),distribution,pending:items.filter(i=>i.price_pending).length};
}
export function simulateQuotation(budget:Budget,markup:number,discount:number):Budget{
 if(!Number.isFinite(markup)||markup<0||!Number.isFinite(discount)||discount<0||discount>100)throw Error('Verifique os valores da simulação.');
 return {...budget,items:budget.items?.map(i=>({...i,margin:roundDecimal(markup,4),discount:roundDecimal(discount,4)}))};
}
