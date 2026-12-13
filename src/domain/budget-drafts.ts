import {remapCad} from '../quotation/panelCadModel';
import {remapPanelLayout} from '../quotation/panelLayout';
import type { Budget, Profile } from '../types';

/** Use local calendar dates to avoid UTC midnight changing the displayed day. */
function localDate(date: Date): string {
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, '0'),
    String(date.getDate()).padStart(2, '0'),
  ].join('-');
}

function quoteDates(now: Date): { date: string; valid_until: string } {
  const valid = new Date(now);
  valid.setDate(valid.getDate() + 30);
  return { date: localDate(now), valid_until: localDate(valid) };
}

/** New unsaved drafts use the authenticated tenant for frontend permission checks.
 * PostgreSQL RLS and triggers still verify organization ownership on INSERT. */
export function createBudgetDraft(
  profile: Profile, id: string, ref: string, now: Date = new Date(),
): Budget {
  return {
    id, ref, name: '',
    organization_id: profile.organization_id ?? undefined,
    company_id: null,
    assigned_to: profile.id,
    status: 'rascunho',
    sector: 'Eletricidade Industrial',
    ...quoteDates(now),
    notes: '', client_contact: '', client_email: '',
    include_tax: false, tax_rate: 23,
    created_by: profile.id, version: 1, items: [],
    panels:[],
  };
}

/** A duplicate must never inherit the original publication and archive state. */
export function duplicateBudgetDraft(
  source: Budget,
  profile: Profile,
  id: string,
  ref: string,
  newItemId: () => string,
  now: Date = new Date(),
  reuse:{conditions?:boolean}={},
): Budget {
  const clonedItems=(source.items??[]).map(item=>({...item,id:newItemId(),budget_id:undefined,cost_source:null,price_pending:true,...(!reuse.conditions?{margin:0,discount:0,unit_sale:null}:{})}));
  const itemIds=new Map((source.items??[]).flatMap((item,index)=>item.id?[[item.id,clonedItems[index].id]]:[]));
  const groupIds=new Map((source.studio?.groups??[]).map(group=>[group.id,newItemId()]));
  const zoneIds=new Map(Object.values(source.studio?.panel_specs??{}).flatMap(spec=>(spec.zones??[]).map(zone=>[zone.id,newItemId()] as const)));
  const sectionIds=new Map((source.commercial_config?.sections??[]).map(section=>[section.id,newItemId()]));
  const commercial=source.commercial_config?{...source.commercial_config,sections:source.commercial_config.sections.map(section=>({...section,id:sectionIds.get(section.id)!,parent_id:section.parent_id?sectionIds.get(section.parent_id):undefined})),alternatives:source.commercial_config.alternatives.map(a=>({...a,id:newItemId(),choices:a.choices.map(id=>sectionIds.get(id)!),selected:sectionIds.get(a.selected)!})),assignments:Object.fromEntries(Object.entries(source.commercial_config.assignments).flatMap(([line,section])=>itemIds.has(line)?[[itemIds.get(line)!,sectionIds.get(section)!]]:[])),optionals:Object.fromEntries(Object.entries(source.commercial_config.optionals).flatMap(([line,included])=>itemIds.has(line)?[[itemIds.get(line)!,included]]:[]))}:undefined;
  const panelIds=new Map((source.panels??[]).map(panel=>[panel.id,newItemId()]));
  return {
    ...createBudgetDraft(profile,id,ref,now),sector:source.sector,is_example:source.is_example,
    include_tax:reuse.conditions?source.include_tax:false,tax_rate:reuse.conditions?source.tax_rate:23,
    id, ref, name: `${source.name} (cópia)`,
    organization_id: profile.organization_id ?? undefined,
    company_id: null,
    company: undefined,
    assigned_to: profile.id,
    assignee: undefined,
    creator: undefined,
    client_profile_id: null,
    customer_type_id: null,
    client_contact: '',
    client_email: '',
    commercial_document:reuse.conditions?source.commercial_document:undefined,
    notes:'',
    ...quoteDates(now),
    status: 'rascunho',
    sent_at: null, archived_at: null, archived_by: null,
    can_respond: false, version: 1,
    created_by: profile.id,
    created_at: undefined, updated_at: undefined,
    commercial_config:commercial?{...commercial,...(!reuse.conditions?{markup:0,discount:0}:{})}:undefined,
    studio:source.studio?{...source.studio,groups:source.studio.groups.map(group=>({...group,id:groupIds.get(group.id)!})),assignments:Object.fromEntries(Object.entries(source.studio.assignments).flatMap(([old,group])=>itemIds.has(old)?[[itemIds.get(old)!,groupIds.get(group)!]]:[])),panel_specs:Object.fromEntries(Object.entries(source.studio.panel_specs).flatMap(([old,spec])=>panelIds.has(old)?[[panelIds.get(old)!,{...spec,visual_request_id:undefined,dimensions_verified:false,identification:'',responsible_id:undefined,state:'planning',layout:remapPanelLayout(spec.layout,itemIds,newItemId),assembly:remapCad(spec.assembly,itemIds,newItemId),document_kinds:{},group_id:spec.group_id?groupIds.get(spec.group_id):undefined,group_ids:spec.group_ids?.map(id=>groupIds.get(id)!),zones:spec.zones?.map(zone=>({...zone,id:zoneIds.get(zone.id)!})),attachment_ids:[],item_zones:spec.item_zones?Object.fromEntries(Object.entries(spec.item_zones).flatMap(([line,zone])=>itemIds.has(line)?[[itemIds.get(line)!,zoneIds.get(zone)!]]:[])):undefined}]]:[]))}:undefined,
    panels:source.panels?.map(panel=>({...panel,id:panelIds.get(panel.id)!,serial_number:''})),
    items:clonedItems,
  };
}

/** Reuse an example as a new proposal; never promote fictional customer data. */
export function createRealBudgetFromExample(source:Budget,profile:Profile,id:string,ref:string,newItemId:()=>string):Budget{
 const copy=duplicateBudgetDraft(source,profile,id,ref,newItemId);
 return {...copy,is_example:false,panels:copy.panels?.map(panel=>({...panel,serial_number:''})),name:source.name.replace(/^\[Demonstração\]\s*/i,'').replace(/\s*\(cópia\)$/i,'').trim(),
  company_id:null,company:undefined,client_profile_id:null,customer_type_id:null,client_contact:'',client_email:'',
  items:(copy.items||[]).map(item=>({...item,price_pending:true}))};
}
