import type {Budget,QuoteGroupKind} from '../types';
import {panelItems} from './panelWorkspace';
import {projectCommercial} from '../../supabase/functions/_shared/commercial';
export type PanelRequirement={lineId:string;reference:string;manufacturer:string;description:string;unit:string;quantity:number;included:boolean;zone:string;kind:QuoteGroupKind;stockCandidate:boolean};
/** Neutral exchange boundary: no provider credentials, availability or reservations. */
export interface PanelStockAdapter {
 readAvailability(request:{organizationId:string;requirements:PanelRequirement[]}):Promise<{reference:string;manufacturer:string;available:number|null;observedAt:string}[]>;
 requestReservation(request:{organizationId:string;budgetId:string;version:number;requirements:PanelRequirement[];idempotencyKey:string}):Promise<{requestId:string;state:'pending'|'authorized'|'rejected'}>;
}
export function panelRequirements(b:Budget,panelId:string):PanelRequirement[]{
 const spec=b.studio?.panel_specs[panelId]??{},ids=new Set(panelItems(b,panelId).map(i=>i.id)),groups=new Map(b.studio?.groups.map(g=>[g.id,g.kind]));
 return projectCommercial(b.items??[],b.commercial_config).filter(i=>ids.has(i.id)).map(i=>{const kind=groups.get(b.studio?.assignments[i.id!]??'')??'unclassified';return {lineId:i.id!,reference:i.reference||i.code||'',manufacturer:i.brand||'',description:i.description||'',unit:i.unit||'un',quantity:i.quantity,included:i.commercial_included!==false,zone:spec.zones?.find(z=>z.id===spec.item_zones?.[i.id!])?.name??'',kind,stockCandidate:['materials','consumables'].includes(kind)&&!['h','hora','horas'].includes(i.unit?.trim().toLowerCase()??'')};});
}
export function panelBomRows(b:Budget,panelId:string){const panel=b.panels?.find(p=>p.id===panelId);if(!panel)throw Error('Quadro inexistente.');
 return [['Quadro','Referência','Fabricante','Descrição','Quantidade','Unidade','Zona','Incluído','Tipo de custo'],...panelRequirements(b,panelId).map(i=>[panel.name,i.reference,i.manufacturer,i.description,String(i.quantity),i.unit,i.zone,i.included?'Sim':'Não',i.kind])];
}
export function panelStockRows(b:Budget,panelId:string){return [['Referência','Fabricante','Descrição','Necessário','Unidade'],...panelRequirements(b,panelId).filter(i=>i.included&&i.stockCandidate).map(i=>[i.reference,i.manufacturer,i.description,String(i.quantity),i.unit])];}
