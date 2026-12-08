import type {SupabaseClient} from '@supabase/supabase-js';
/** Old databases may save old documents; never discard a new commercial field. */
export async function saveBudgetCompatible(client:Pick<SupabaseClient,'rpc'>,budget:Record<string,unknown>,items:Record<string,unknown>[],legacyDocument:boolean){
  if(items.some(item=>item.price_pending===true))return client.rpc('save_quotation_cost_confirmation',{p_budget:budget,p_items:items}).single<unknown>();
  if(items.some(item=>item.unit_sale!=null||item.cost_source!=null))return client.rpc('save_quotation_industrial',{p_budget:budget,p_items:items}).single<unknown>();
  if(budget.commercial_config!==undefined)return client.rpc('save_quotation_composition',{p_budget:budget,p_items:items}).single<unknown>();
  if(budget.studio!==undefined)return client.rpc('save_quotation_studio',{p_budget:budget,p_items:items}).single<unknown>();
  if(budget.panels!==undefined)return client.rpc('save_budget_with_panels',{p_budget:budget,p_items:items}).single<unknown>();
  const response=await client.rpc('save_budget_commercial',{p_budget:budget,p_items:items}).single<unknown>();
  if(response.error?.code==='PGRST202'&&legacyDocument&&budget.commercial_document!==null
    &&typeof budget.commercial_document==='object'&&Object.keys(budget.commercial_document).length===0){
    const legacy={...budget};delete legacy.commercial_document;
    return client.rpc('save_budget_atomic_with_ref',{p_budget:legacy,p_items:items}).single<unknown>();
  }
  return response;
}
