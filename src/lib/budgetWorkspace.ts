import type {SupabaseClient} from '@supabase/supabase-js';
import {budgetFilterArgs} from './budgetFilters';
import type {BudgetFilters} from './budgetFilters';
export type WorkspaceCursor={id:string;value:string|null};
export async function searchBudgetWorkspace(client:SupabaseClient,filters:BudgetFilters,cursor:WorkspaceCursor|null){
  const {data,error}=await client.rpc('tercis_budget_workspace_page',{...budgetFilterArgs(filters),p_after:cursor});
  if(error)throw new Error(error.code==='PGRST202'?'A pesquisa melhorada requer a atualização da base de dados.':error.message);
  if(!data||!Array.isArray(data.items)||!Number.isSafeInteger(data.total)||data.total<0||typeof data.has_more!=='boolean'||data.items.length>100||data.items.length>data.total)
    throw new Error('O servidor não confirmou os resultados da pesquisa.');
  const seen=new Set<string>();
  for(const row of data.items){
    if(!row||typeof row.id!=='string'||seen.has(row.id))throw new Error('Página de orçamentos inválida.');
    seen.add(row.id);
  }
  if(data.has_more&&(!data.next||typeof data.next.id!=='string'||!(data.next.value===null||typeof data.next.value==='string')||data.next.id!==data.items[data.items.length-1]?.id))
    throw new Error('Cursor de pesquisa inválido.');
  if(data.has_more&&cursor&&data.next.id===cursor.id&&data.next.value===cursor.value)
    throw new Error('A paginação não avançou. Atualize a lista antes de continuar.');
  if(!cursor&&data.has_more!==(data.items.length<data.total))throw new Error('O servidor não confirmou a página completa da pesquisa.');
  return {items:data.items as {id:string}[],total:data.total as number,hasMore:data.has_more as boolean,next:data.has_more?data.next as WorkspaceCursor:null};
}
