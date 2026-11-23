import {useCallback,useRef,useState} from 'react';
import type {Budget,BudgetItem,BudgetStatus,Profile} from '../types';
import {readDemoBudgets} from '../lib/demoBudgets';
import {hydrateDemoBudget} from '../demoData';
import {isClientUser} from '../domain/workflow';
import {calcItem} from '../calc';
import {supabase} from '../lib/supabase';
import {searchBudgetCursorPage} from '../lib/directorySearch';

/** Owns quote pagination and stale-request guards for one mounted workspace. */
export function useBudgetFeed(profile:Profile|null,demoMode:boolean){
  const [budgets, setBudgets] = useState<Budget[]>([]);
  const [hasMoreBudgets,setHasMoreBudgets] = useState(false);
  const budgetCursorRef = useRef<{ created_at: string | null; id: string } | null>(null);
  const budgetCursorFilterRef = useRef('');
  const budgetAppendInFlightRef = useRef(false);
  const budgetRequestRef = useRef(0);
  const loadBudgets=useCallback(async(append = false, filters: {query:string;status:BudgetStatus|'todos';archived:boolean} = {query:'',status:'todos',archived:false}) => {
    // Reject duplicate append and a cursor from a different filter set.
    // Neither should cancel a request that is already in progress.
    const filterKey=JSON.stringify([filters.query.trim().slice(0,100),filters.status,filters.archived]);
    if (append && budgetAppendInFlightRef.current) return [];
    if (append && budgetCursorFilterRef.current !== filterKey) {
      setHasMoreBudgets(false);
      return [];
    }
    const requestId=++budgetRequestRef.current;
    if (!append) budgetCursorFilterRef.current=filterKey;
    if (demoMode) {
      const records = readDemoBudgets();
      const published = new Set(['enviado','aceite','rejeitado','pedido_alteracoes','expirado','em_execucao','concluido']);
      const visible = isClientUser(profile)
        ? records.filter(b => b.company_id === profile?.company_id && published.has(b.status))
        : profile?.role === 'collaborator'
          ? records.filter(b => b.created_by === profile.id || b.assigned_to === profile.id)
          : records;
      const loaded = visible.map(hydrateDemoBudget).map(b => {
        if(!isClientUser(profile)) return b;
        return {
          ...b,notes:'',client_contact:'',client_email:'',
          items:(b.items||[]).map(item => ({
            id:item.id, budget_id:item.budget_id, code:item.code,
            description:item.description, reference:item.reference,
            unit:item.unit, quantity:item.quantity, sort_order:item.sort_order,
            unit_price:calcItem(item).finalPrice,
          })),
        };
      });
      setHasMoreBudgets(false);
      budgetCursorRef.current=null;
      setBudgets(loaded);
      return loaded;
    }
    // Customer-facing data is sourced from a dedicated server-side redacted
    // feed; PostgREST raw tables intentionally deny clients access to margins.
    if(isClientUser(profile)) {
      const {data,error}=await supabase.rpc('tercis_client_quote_feed');
      if(requestId!==budgetRequestRef.current)return [];
      if(error) throw new Error(error.code==='PGRST202'
        ? 'A migração do portal de cliente ainda não está instalada no Supabase.'
        : error.message);
      const loaded=(Array.isArray(data)?data:[]) as Budget[];
      setHasMoreBudgets(false);
      budgetCursorRef.current=null;
      setBudgets(loaded);
      return loaded;
    }
    // Keyset pagination uses the last displayed (created_at, id) tuple.
    // A concurrent insertion/deletion before the cursor cannot shift pages.
    // Reject repeated "load more" requests while the previous one is pending.
    if (append) budgetAppendInFlightRef.current = true;
    try {
      const cursor = append ? budgetCursorRef.current : null;
      const result=await searchBudgetCursorPage(supabase,{...filters,after:cursor});
      if(requestId!==budgetRequestRef.current)return [];
      const pageRows=result.items;
      const ids=pageRows.map(row=>row.id);
      let loaded:Budget[]=[];
      if(ids.length){
        const {data,error}=await supabase.from('budgets')
          .select('*, budget_items(*), company:companies(id,name,sector,city,email,phone), assignee:profiles!budgets_assigned_to_fkey(id,full_name,email,role), creator:profiles!budgets_created_by_fkey(id,full_name)')
          .in('id',ids);
        if(requestId!==budgetRequestRef.current)return [];
        if(error)throw error;
        const position=new Map(ids.map((id,i)=>[id,i]));
        loaded=(data||[]).map(row=>{
          const {budget_items,...budget}=row;
          return {...budget,items:(budget_items||[]) as BudgetItem[]} as Budget;
        }).sort((a,b)=>(position.get(a.id)??0)-(position.get(b.id)??0));
      }
      if(requestId!==budgetRequestRef.current)return loaded;
      const last=pageRows[pageRows.length-1];
      budgetCursorRef.current=last?{created_at:last.created_at,id:last.id}:null;
      setHasMoreBudgets(result.hasMore);
      setBudgets(previous=>append
        ? [...previous.filter(old=>!loaded.some(next=>next.id===old.id)),...loaded]
        : loaded);
      return loaded;
    } finally {
      if(append)budgetAppendInFlightRef.current=false;
    }
  },[demoMode,profile]);

  return {budgets,setBudgets,hasMoreBudgets,setHasMoreBudgets,budgetRequestRef,loadBudgets};
}
