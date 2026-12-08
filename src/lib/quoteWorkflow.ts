import type {SupabaseClient} from '@supabase/supabase-js';
import type {Budget,BudgetStatus} from '../types';
import {confirmBudgetTransition} from './commercialReceipts';
export async function transitionQuote(client:Pick<SupabaseClient,'rpc'>,budget:Budget,target:BudgetStatus,reason='',selections?:Record<string,string>){
 const id=budget.id,expectedVersion=budget.version??1;
 if(['rejeitado','pedido_alteracoes'].includes(target)&&!reason.trim())throw new Error('Indique o motivo da resposta.');
 if(reason.trim().length>2000)throw new Error('O motivo deve ter até 2000 caracteres.');
 const {data,error}=await (target==='aceite'&&selections!==undefined
  ?client.rpc('tercis_accept_client_configuration',{p_budget_id:id,p_expected_version:expectedVersion,p_selections:selections})
  :client.rpc('tercis_transition_quote',{p_budget_id:id,p_to:target,p_expected_version:expectedVersion,p_reason:reason.trim()})).single();
 if(error)throw Object.assign(new Error(error.code==='PGRST202'?'As respostas e o histórico requerem a atualização da base de dados.':error.message),{code:error.code});
 return confirmBudgetTransition(data,id,expectedVersion,target);
}
