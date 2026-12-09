import type { SupabaseClient } from '@supabase/supabase-js';
import type { Budget, BudgetItem } from '../types';
import {validateStudio} from '../quotation/studio';

export function validateBudgetRecord(value:unknown,id:string):Budget{
  if(!value||typeof value!=='object'||Array.isArray(value))throw new Error('Resposta inválida ao abrir o orçamento.');
  const row=value as Record<string,unknown>;
  const statuses=['rascunho','pendente_aprovacao','em_analise_tecnica','enviado','aprovado','rejeitado','pedido_alteracoes','em_execucao','aceite','expirado','concluido'];
  if(row.id!==id||typeof row.name!=='string'||!Number.isSafeInteger(row.version)||(row.version as number)<1
    ||typeof row.status!=='string'||!statuses.includes(row.status)||!Array.isArray(row.items))throw new Error('O servidor não confirmou o documento, estado e versão atuais.');
  if(['date','valid_until','ref'].some(field=>row[field]!=null&&typeof row[field]!=='string')
    ||row.company!=null&&(typeof row.company!=='object'||Array.isArray(row.company)
      ||(row.company as {name?:unknown}).name!=null&&typeof (row.company as {name?:unknown}).name!=='string'))
    throw new Error('O servidor não confirmou a identificação e os prazos da proposta.');
  if(row.include_tax!==undefined&&typeof row.include_tax!=='boolean'
    ||row.tax_rate!=null&&(typeof row.tax_rate!=='number'||!Number.isFinite(row.tax_rate)||row.tax_rate<0||row.tax_rate>100)
    ||row.include_tax===true&&row.tax_rate==null)
    throw new Error('O servidor não confirmou os dados de IVA da proposta.');
  for(const item of row.items){
    if(!item||typeof item!=='object'||typeof item.quantity!=='number'||!Number.isFinite(item.quantity)||item.quantity<=0)
      throw new Error('O servidor devolveu itens inválidos no orçamento.');
    if(item.unit_sale!=null&&(typeof item.unit_sale!=='number'||!Number.isFinite(item.unit_sale)||item.unit_sale<0))throw Error('Preço base inválido.');
    for(const field of ['unit_cost','unit_price','margin','discount'])if(item[field]!==undefined&&(typeof item[field]!=='number'||!Number.isFinite(item[field])))
      throw new Error('O servidor devolveu valores comerciais inválidos.');
  }
  if(row.panels!==undefined){
    if(!Array.isArray(row.panels)||row.panels.length>100||row.panels.some(panel=>
      !panel||typeof panel.id!=='string'||!panel.id||typeof panel.name!=='string'||typeof panel.serial_number!=='string'
      ||panel.name.length>120||panel.serial_number.length>120)||new Set(row.panels.map(panel=>panel.id)).size!==row.panels.length)
      throw new Error('O servidor não confirmou os quadros e números de série da proposta.');
  }
  if(row.commercial_document!=null&&(typeof row.commercial_document!=='object'||Array.isArray(row.commercial_document)
    ||Object.values(row.commercial_document).some(field=>typeof field!=='string')))
    throw new Error('O servidor não confirmou os dados comerciais da proposta.');
  if(row.studio!==undefined)validateStudio(row.studio,row.items as BudgetItem[],row.panels as Budget['panels']);
  return value as Budget;
}

/** An invalid portal response must never become a successful empty list. */
export function parseBudgetFeed(value:unknown):Budget[]{
  if(!Array.isArray(value))throw new Error('O servidor não confirmou a lista de propostas. Tente atualizar novamente.');
  const seen=new Set<string>();
  return value.map(row=>{
    if(!row||typeof row.id!=='string'||!row.id||seen.has(row.id))throw new Error('O servidor devolveu uma lista de propostas inválida.');
    seen.add(row.id);
    return validateBudgetRecord(row,row.id);
  });
}

/** Read every bounded keyset page before applying local portal filters/KPIs. */
export async function readClientQuoteFeed(client:Pick<SupabaseClient,'rpc'>,isCurrent=()=>true):Promise<Budget[]>{
  const result:Budget[]=[];const seen=new Set<string>();let cursor:{id:string;created_at:string|null}|null=null;
  for(;;){
    if(!isCurrent())throw new Error('A consulta foi substituída por outra sessão.');
    const response:{data:unknown;error:unknown}=await client.rpc('tercis_client_quote_page',{p_before_id:cursor?.id??null,p_before_created_at:cursor?.created_at??null,p_page_size:100});
    if(!isCurrent())throw new Error('A consulta foi substituída por outra sessão.');
    if(response.error)throw response.error;
    const data=response.data as {items?:unknown;has_more?:unknown;next?:unknown}|null;
    if(!data||typeof data.has_more!=='boolean')throw new Error('O servidor não confirmou a paginação das propostas.');
    const page=parseBudgetFeed(data.items);
    if(page.length>100||data.has_more&&!page.length)throw new Error('Página de propostas incompleta.');
    for(const quote of page){if(seen.has(quote.id))throw new Error('A paginação das propostas não avançou.');seen.add(quote.id);result.push(quote);}
    if(!data.has_more)return result;
    const next=data.next as {id?:unknown;created_at?:unknown}|null,last=page[page.length-1];
    if(!next||next.id!==last.id||!(next.created_at===null||typeof next.created_at==='string')||next.created_at!==(last.created_at??null)||cursor?.id===next.id)
      throw new Error('Cursor das propostas inválido.');
    cursor={id:last.id,created_at:next.created_at};
  }
}

/** This exact PostgREST relationship query is also exercised against staging. */
export async function readBudgetPage(client:Pick<SupabaseClient,'from'>,ids:string[]):Promise<Budget[]>{
  if(!ids.length)return [];
  const {data,error}=await client.from('budgets')
    .select('*, budget_items(*), company:companies(id,name,sector,city,email,phone)').in('id',ids);
  if(error)throw error;
  const positions=new Map(ids.map((id,index)=>[id,index]));
  if(positions.size!==ids.length||data?.length!==ids.length||new Set(data.map(row=>row.id)).size!==ids.length||data.some(row=>!positions.has(row.id)))
    throw new Error('A página mudou durante a pesquisa. Tente novamente.');
  return data.map(({budget_items,...budget})=>validateBudgetRecord({...budget,items:budget_items as BudgetItem[]},budget.id))
    .sort((a,b)=>(positions.get(a.id)??0)-(positions.get(b.id)??0));
}

/** Read header, lock version and lines in the same PostgREST statement.
 * Never combine a cached header with newer lines from a different revision. */
export async function readBudgetForOpen(client: SupabaseClient, id: string, clientPortal: boolean): Promise<Budget> {
  if (clientPortal) {
    const {data,error}=await client.rpc('tercis_client_quote',{p_budget_id:id});
    if(error)throw error;
    if(!data)throw new Error('Este orçamento já não está disponível no portal.');
    return validateBudgetRecord(data,id);
  }
  const studio=await client.rpc('tercis_quote_studio',{p_budget_id:id});
  if(!studio.error){if(!studio.data)throw new Error('Este orçamento já não está disponível.');return validateBudgetRecord(studio.data,id);}
  if(studio.error.code!=='PGRST202')throw studio.error;
  const {data,error}=await client.from('budgets')
    .select('*, budget_items(*), company:companies(*)')
    .eq('id',id).single();
  if(error)throw error;
  if(!data)throw new Error('Este orçamento já não está disponível.');
  const {budget_items,...budget}=data;
  if(!Array.isArray(budget_items))throw new Error('O servidor não confirmou os itens do orçamento.');
  return validateBudgetRecord({...budget,items:[...budget_items as BudgetItem[]]
    .sort((a,b)=>(a.sort_order??0)-(b.sort_order??0))},id);
}
