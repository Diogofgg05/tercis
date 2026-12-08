import type {EditorBudget} from '../types';
import {normaliseEditorBudget} from '../lib/budgetValidation';
import {emptyStudio,MAX_QUOTE_ITEMS,pruneStudio} from './studio';

/** A line copy inherits every commercial exclusion and its physical placement. */
export function duplicateQuoteLines(budget:EditorBudget,selected:ReadonlySet<string>,newId:()=>string=()=>crypto.randomUUID()):EditorBudget {
  if(budget.items.some(item=>selected.has(item.id)&&item.cost_source?.kind==='freight'))throw Error('O transporte de uma oferta só pode ser contabilizado uma vez.');
  const count=budget.items.filter(item=>selected.has(item.id)).length;
  if(budget.items.length+count>MAX_QUOTE_ITEMS)throw Error('A proposta admite no máximo '+MAX_QUOTE_ITEMS+' linhas.');
  const studio=budget.studio??emptyStudio();
  const assignments={...studio.assignments};
  const commercial=budget.commercial_config?{...budget.commercial_config,assignments:{...budget.commercial_config.assignments},optionals:{...budget.commercial_config.optionals}}:undefined;
  const panel_specs=Object.fromEntries(Object.entries(studio.panel_specs).map(([id,spec])=>[id,{...spec,...(spec.item_zones?{item_zones:{...spec.item_zones}}:{})}]));
  const ids=new Set(budget.items.map(item=>item.id));
  const items=budget.items.flatMap(item=>{
    if(!selected.has(item.id))return [item];
    const id=newId();
    if(ids.has(id))throw Error('Identificador de linha duplicado.');
    ids.add(id);
    if(assignments[item.id])assignments[id]=assignments[item.id];
    if(commercial){
      if(commercial.assignments[item.id])commercial.assignments[id]=commercial.assignments[item.id];
      if(Object.prototype.hasOwnProperty.call(commercial.optionals,item.id))commercial.optionals[id]=commercial.optionals[item.id];
    }
    for(const spec of Object.values(panel_specs))if(spec.item_zones?.[item.id])spec.item_zones[id]=spec.item_zones[item.id];
    return [item,{...item,id}];
  }).map((item,sort_order)=>({...item,sort_order}));
  return normaliseEditorBudget({...budget,items,commercial_config:commercial,...(budget.studio?{studio:pruneStudio({...studio,assignments,panel_specs},items,budget.panels)}:{})});
}
