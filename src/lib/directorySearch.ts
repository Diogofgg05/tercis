import type {SupabaseClient} from '@supabase/supabase-js';
import type {Company,Budget} from '../types';

/** Quoted PostgREST literals keep commas/parentheses out of the filter grammar. */
export function textSearch(columns:string[],text:string):string{
  const term=text.trim().slice(0,100).replace(/\\/g,'\\\\').replace(/"/g,'\\"').replace(/[%_]/g,'\\$&');
  return term?columns.map(column=>`${column}.ilike."%${term}%"`).join(','):'';
}
function total(value:number|null){
  if(value===null||!Number.isSafeInteger(value)||value<0)throw new Error('O servidor não confirmou o total da pesquisa.');
  return value;
}
/** Continue even if the API caps a response below the requested page size. */
export async function readAllCompanies(client:SupabaseClient,includeInactive=false):Promise<Company[]>{
  const rows:Company[]=[];let cursor:string|null=null;
  for(;;){
    let query=client.from('companies').select('*').is('merged_into_id',null).order('id').limit(100);
    if(!includeInactive)query=query.eq('active',true);
    if(cursor)query=query.gt('id',cursor);
    const {data,error}=await query;if(error)throw error;
    if(!Array.isArray(data))throw new Error('Resposta inválida do diretório de empresas.');
    if(!data.length)return rows.sort((a,b)=>a.name.localeCompare(b.name,'pt-PT'));
    const last=data[data.length-1]?.id;
    if(typeof last!=='string'||last===cursor)throw new Error('A paginação do diretório não avançou.');
    rows.push(...data as Company[]);cursor=last;
  }
}
export type CompanySearch={query:string;sector:string;sort:'name'|'recent'|'quotes';status?:'all'|'active'|'inactive';page:number;pageSize?:number};
const fields=['name','city','sector','email','phone','tax_id'];
export async function searchCompanies(client:SupabaseClient,filters:CompanySearch,counts:Record<string,number>|null=null){
  const pageSize=filters.pageSize??25;
  if(!Number.isInteger(filters.page)||filters.page<0||!Number.isInteger(pageSize)||pageSize<1||pageSize>100)throw new Error('Página inválida.');
  const filter=textSearch(fields,filters.query);
  const base=()=>{let q=client.from('companies').select('*',{count:'exact'}).is('merged_into_id',null);if(filters.status!=='all')q=q.eq('active',filters.status!=='inactive');if(filter)q=q.or(filter);if(filters.sector!=='all')q=q.eq('sector',filters.sector);return q;};
  if(filters.sort==='quotes'){
    if(counts===null)throw new Error('Aguarde a confirmação das contagens de orçamentos para ordenar.');
    // Existing count RPC is RLS-scoped. Rank ALL matching IDs, never only a page.
    const matches:{id:string;name:string}[]=[];let cursor:string|null=null;
    for(;;){
      let q=client.from('companies').select('id,name').is('merged_into_id',null).order('id').limit(100);
      if(filters.status!=='all')q=q.eq('active',filters.status!=='inactive');
      if(filter)q=q.or(filter);if(filters.sector!=='all')q=q.eq('sector',filters.sector);if(cursor)q=q.gt('id',cursor);
      const {data,error}=await q;if(error)throw error;
      if(!Array.isArray(data))throw new Error('Resposta inválida na ordenação de clientes.');
      if(!data.length)break;
      const last=data[data.length-1].id;if(typeof last!=='string'||last===cursor)throw new Error('A paginação da ordenação não avançou.');
      matches.push(...data);cursor=last;
    }
    matches.sort((a,b)=>(counts[b.id]??0)-(counts[a.id]??0)||a.name.localeCompare(b.name,'pt-PT')||a.id.localeCompare(b.id));
    const ids=matches.slice(filters.page*pageSize,(filters.page+1)*pageSize).map(row=>row.id);
    if(!ids.length)return {items:[] as Company[],total:matches.length};
    let page=client.from('companies').select('*').is('merged_into_id',null).in('id',ids);
    if(filters.status!=='all')page=page.eq('active',filters.status!=='inactive');
    if(filter)page=page.or(filter);if(filters.sector!=='all')page=page.eq('sector',filters.sector);
    const {data,error}=await page;if(error)throw error;
    if(!Array.isArray(data)||data.length!==ids.length)throw new Error('A página de clientes mudou ou ficou incompleta. Repita a pesquisa.');
    return {items:ids.flatMap(id=>data.filter(row=>row.id===id)) as Company[],total:matches.length};
  }
  const offset=filters.page*pageSize;
  const {data,count,error}=await base().order(filters.sort==='recent'?'created_at':'name',{ascending:filters.sort!=='recent'})
    .order('id').range(offset,offset+pageSize-1);
  if(error)throw error;
  if(!Array.isArray(data))throw new Error('Resposta inválida da pesquisa de clientes.');
  const found=total(count);
  if(data.length<Math.min(pageSize,Math.max(0,found-offset)))throw new Error('A API devolveu uma página incompleta. Reduza o tamanho da página antes de continuar.');
  return {items:data as Company[],total:found};
}
export async function searchCompanyBudgets(client:SupabaseClient,companyId:string,page:number,pageSize=10,includeMerged=false){
  if(includeMerged){const {data,error}=await client.rpc('tercis_company_history_page',{p_company:companyId,p_page:page});if(error)throw error;if(!data||!Array.isArray(data.items)||!Number.isSafeInteger(data.total)||data.total<0)throw new Error('Histórico incompleto.');return {items:data.items as Budget[],total:data.total};}
  const {data,error,count}=await client.from('budgets').select('*, budget_items(*), company:companies(*)',{count:'exact'})
    .eq('company_id',companyId).eq('is_example',false)
    .order('created_at',{ascending:false}).order('id').range(page*pageSize,(page+1)*pageSize-1);
  if(error)throw error;
  if(!Array.isArray(data))throw new Error('Resposta inválida do histórico do cliente.');
  const found=total(count);
  if(data.length<Math.min(pageSize,Math.max(0,found-page*pageSize)))throw new Error('A API devolveu uma página incompleta do histórico.');
  return {items:data.map(({budget_items,...row})=>({...row,items:budget_items??[]})) as Budget[],total:found};
}

export async function searchBudgetCursorPage(client:SupabaseClient,filters:{query:string;status:string;archived:boolean;after:{created_at:string|null;id:string}|null}){
  const {data,error,count}=await client.rpc('tercis_budget_search_cursor',{
    p_query:filters.query.trim().slice(0,100),p_status:filters.status==='todos'?'':filters.status,p_archived:filters.archived,
    p_after_created_at:filters.after?.created_at??null,p_after_id:filters.after?.id??null,p_page_size:100,
  },{count:'exact'});
  if(error)throw error;
  const found=total(count);
  if(!Array.isArray(data)||data.length>found||!data.length&&found>0)throw new Error('O servidor não confirmou a página de orçamentos.');
  const seen=new Set<string>();
  for(const row of data){
    if(!row||typeof row.id!=='string'||seen.has(row.id)||!(row.created_at===null||typeof row.created_at==='string'))throw new Error('Cursor de orçamento inválido.');
    seen.add(row.id);
  }
  // Exact count preserves "more" even if the API cuts off the sentinel row.
  const items=(data as {id:string;created_at:string|null}[]).slice(0,100);
  return {items,hasMore:found>items.length};
}
