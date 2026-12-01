import type {Budget, BudgetStatus} from '../types';
import {totalWithTax} from '../calc';

export type BudgetSort = 'date_desc'|'date_asc'|'value_desc'|'value_asc'|'client_asc'|'client_desc'|'validity_asc'|'validity_desc';
export type BudgetFilters = {
  query:string; status:BudgetStatus|'todos'; archived:boolean;
  companyId:string; assigneeId:string; dateFrom:string; dateTo:string;
  validity:'all'|'soon'|'expired'|'valid'|'none'; sort:BudgetSort;
};
export const DEFAULT_BUDGET_FILTERS:BudgetFilters={query:'',status:'todos',archived:false,companyId:'',assigneeId:'',dateFrom:'',dateTo:'',validity:'all',sort:'date_desc'};
export function localDate(date=new Date()){
  return `${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,'0')}-${String(date.getDate()).padStart(2,'0')}`;
}
export function validityWindow(now=new Date()){
  const end=new Date(now);end.setDate(end.getDate()+7);
  return {today:localDate(now),soon:localDate(end)};
}
export function hasBudgetFilters(filters:BudgetFilters){
  return Boolean(filters.query.trim()||filters.status!=='todos'||filters.archived||filters.companyId||filters.assigneeId||filters.dateFrom||filters.dateTo||filters.validity!=='all');
}
export function filterBudgets(budgets:Budget[],f:BudgetFilters,now=new Date()){
  const {today,soon}=validityWindow(now),q=f.query.trim().toLocaleLowerCase('pt-PT');
  const actionable=new Set(['rascunho','pendente_aprovacao','em_analise_tecnica','aprovado','enviado','pedido_alteracoes']);
  return budgets.filter(b=>{
    const validity=b.valid_until?.slice(0,10),date=b.date?.slice(0,10);
    return Boolean(b.archived_at)===f.archived && (f.status==='todos'||b.status===f.status) &&
      (!f.companyId||(f.companyId==='none'?!b.company_id:b.company_id===f.companyId)) &&
      (!f.assigneeId||(f.assigneeId==='none'?!b.assigned_to:b.assigned_to===f.assigneeId)) &&
      (!f.dateFrom||Boolean(date&&date>=f.dateFrom)) && (!f.dateTo||Boolean(date&&date<=f.dateTo)) &&
      (!q||[b.ref,b.name,b.company?.name,b.sector].some(v=>(v||'').toLocaleLowerCase('pt-PT').includes(q))) &&
      (f.validity==='all'||(f.validity==='none'?!validity:
        Boolean(validity&&(f.validity==='soon'?!b.is_example&&actionable.has(b.status)&&validity>=today&&validity<=soon:
          f.validity==='expired'?validity<today:validity>=today))));
  }).sort((a,b)=>{
    const direction=f.sort.endsWith('_desc')?-1:1;
    const key=(b:Budget)=>f.sort.startsWith('value')?totalWithTax(b,b.items||[]):
      f.sort.startsWith('client')?b.company?.name?.toLocaleLowerCase('pt-PT'):
      f.sort.startsWith('validity')?b.valid_until:b.date;
    const x=key(a),y=key(b);
    if(x==null||x==='')return y==null||y===''?a.id.localeCompare(b.id):1;
    if(y==null||y==='')return -1;
    return (typeof x==='number'&&typeof y==='number'?x-y:String(x).localeCompare(String(y),'pt-PT'))*direction||a.id.localeCompare(b.id);
  });
}
export function budgetFilterArgs(f:BudgetFilters){
  return {p_query:f.query.trim().slice(0,100),p_status:f.status==='todos'?'':f.status,p_archived:f.archived,
    p_company:f.companyId,p_assignee:f.assigneeId,p_date_from:f.dateFrom||null,p_date_to:f.dateTo||null,
    p_validity:f.validity,p_sort:f.sort,p_today:localDate()};
}
