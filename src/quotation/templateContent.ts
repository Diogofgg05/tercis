import type {Budget,Profile} from '../types';
import {duplicateBudgetDraft} from '../domain/budget-drafts';
import {normaliseEditorBudget} from '../lib/budgetValidation';

export type TemplateReuse={items:boolean;panels:boolean;conditions:boolean;notes:boolean};
export const safeTemplateReuse:TemplateReuse={items:true,panels:true,conditions:false,notes:false};

/** Copy content, never the source customer, tenant, identity, status or version. */
export function applyDocumentTemplate(snapshot:{budget:Budget;items:Budget['items'];studio?:Budget['studio']|null},target:Budget,profile:Profile,newId=()=>crypto.randomUUID(),reuse:TemplateReuse=safeTemplateReuse){
 const source={...snapshot.budget,items:snapshot.items,...(snapshot.studio?{studio:snapshot.studio}:{})};
 const copy=duplicateBudgetDraft(source,profile,target.id,target.ref,newId,new Date(),{conditions:reuse.conditions});
 const items=reuse.items?copy.items:target.items;
 const studio=reuse.items?copy.studio:target.studio;
 const panels=reuse.items&&reuse.panels?copy.panels:target.panels;
 return normaliseEditorBudget({...target,name:target.name||source.name,sector:source.sector,
  ...(reuse.conditions?{include_tax:source.include_tax,tax_rate:source.tax_rate,commercial_document:source.commercial_document}:{}),
  ...(reuse.notes?{notes:source.notes}:{}),
  commercial_config:reuse.items?copy.commercial_config:target.commercial_config,
  items:reuse.items?items?.map(item=>({...item,unit_sale:reuse.conditions?item.unit_sale:null,margin:reuse.conditions?item.margin:0,discount:reuse.conditions?item.discount:0})):items,
  studio:studio?{...studio,panel_specs:reuse.items&&!reuse.panels?{}:studio.panel_specs}:studio,panels});
}
