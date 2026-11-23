import type { SupabaseClient } from '@supabase/supabase-js';
import type { Budget, BudgetItem } from '../types';

function validateBudget(value:unknown,id:string):Budget{
  if(!value||typeof value!=='object'||Array.isArray(value))throw new Error('Resposta inválida ao abrir o orçamento.');
  const row=value as Record<string,unknown>;
  const statuses=['rascunho','pendente_aprovacao','em_analise_tecnica','enviado','aprovado','rejeitado','pedido_alteracoes','em_execucao','aceite','expirado','concluido'];
  if(row.id!==id||typeof row.name!=='string'||!Number.isSafeInteger(row.version)||(row.version as number)<1
    ||typeof row.status!=='string'||!statuses.includes(row.status)||!Array.isArray(row.items))throw new Error('O servidor não confirmou o documento, estado e versão atuais.');
  for(const item of row.items){
    if(!item||typeof item!=='object'||typeof item.quantity!=='number'||!Number.isFinite(item.quantity)||item.quantity<=0)
      throw new Error('O servidor devolveu itens inválidos no orçamento.');
    for(const field of ['unit_cost','unit_price','margin','discount'])if(item[field]!==undefined&&(typeof item[field]!=='number'||!Number.isFinite(item[field])))
      throw new Error('O servidor devolveu valores comerciais inválidos.');
  }
  return value as Budget;
}

/** Read header, lock version and lines in the same PostgREST statement.
 * Never combine a cached header with newer lines from a different revision. */
export async function readBudgetForOpen(client: SupabaseClient, id: string, clientPortal: boolean): Promise<Budget> {
  if (clientPortal) {
    const {data,error}=await client.rpc('tercis_client_quote_feed');
    if(error)throw error;
    if(!Array.isArray(data))throw new Error('Resposta inválida do portal de cliente.');
    const budget=(data as Budget[]).find(record=>record.id===id);
    if(!budget)throw new Error('Este orçamento já não está disponível no portal.');
    return validateBudget(budget,id);
  }
  const {data,error}=await client.from('budgets')
    .select('*, budget_items(*), company:companies(*)')
    .eq('id',id).single();
  if(error)throw error;
  if(!data)throw new Error('Este orçamento já não está disponível.');
  const {budget_items,...budget}=data;
  if(!Array.isArray(budget_items))throw new Error('O servidor não confirmou os itens do orçamento.');
  return validateBudget({...budget,items:[...budget_items as BudgetItem[]]
    .sort((a,b)=>(a.sort_order??0)-(b.sort_order??0))},id);
}
