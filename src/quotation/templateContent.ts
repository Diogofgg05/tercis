import type {Budget,Profile} from '../types';
import {duplicateBudgetDraft} from '../domain/budget-drafts';
import {normaliseEditorBudget} from '../lib/budgetValidation';

/** Copy content, never the source customer, tenant, identity, status or version. */
export function applyDocumentTemplate(snapshot:{budget:Budget;items:Budget['items'];studio?:Budget['studio']|null},target:Budget,profile:Profile,newId=()=>crypto.randomUUID()){
 const source={...snapshot.budget,items:snapshot.items,...(snapshot.studio?{studio:snapshot.studio}:{})};
 const copy=duplicateBudgetDraft(source,profile,target.id,target.ref,newId);
 return normaliseEditorBudget({...target,name:target.name||source.name,sector:copy.sector,include_tax:copy.include_tax,tax_rate:copy.tax_rate,commercial_document:copy.commercial_document,notes:copy.notes,
  commercial_config:copy.commercial_config,items:copy.items?.map(item=>({...item,price_pending:true})),studio:copy.studio,panels:copy.panels});
}
