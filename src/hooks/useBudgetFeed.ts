import {useCallback,useRef,useState} from 'react';
import type {Budget,Profile} from '../types';
import {canAppendBudgetPage,mergeBudgetPage} from '../domain/budget-list';
import {readDemoBudgets} from '../lib/demoBudgets';
import {hydrateDemoBudget} from '../demoData';
import {isClientUser} from '../domain/workflow';
import {calcItem} from '../calc';
import {supabase} from '../lib/supabase';
import {searchBudgetWorkspace} from '../lib/budgetWorkspace';
import type {WorkspaceCursor} from '../lib/budgetWorkspace';
import {DEFAULT_BUDGET_FILTERS} from '../lib/budgetFilters';
import type {BudgetFilters} from '../lib/budgetFilters';
import {readClientQuoteFeed,readBudgetPage} from '../lib/budgetRead';
import {dataErrorMessage,dataErrorDiagnostic} from '../lib/dataError';
const noBudgets:Budget[]=[];

/** Owns quote pagination and stale-request guards for one mounted workspace. */
export function useBudgetFeed(profile:Profile|null,demoMode:boolean){
  const scope=JSON.stringify([profile?.id,profile?.organization_id,profile?.role,profile?.company_id,profile?.active,isClientUser(profile),demoMode]);
  const scopeRef=useRef(scope);scopeRef.current=scope;
  const [dataScope,setDataScope]=useState(''),[errorScope,setErrorScope]=useState('');
  const [budgets, setBudgets] = useState<Budget[]>([]);
  const [hasMoreBudgets,setHasMoreBudgets] = useState(false);
  const budgetCursorRef = useRef<WorkspaceCursor | null>(null);
  const [budgetLoading,setBudgetLoading]=useState(false);
  const [budgetLoadingMore,setBudgetLoadingMore]=useState(false);
  const [budgetError,setBudgetError]=useState('');
  const [budgetMoreError,setBudgetMoreError]=useState('');
  const [budgetFailureKey,setBudgetFailureKey]=useState('');
  const [budgetUpdatedAt,setBudgetUpdatedAt]=useState<number|null>(null);
  const [budgetTotal,setBudgetTotal]=useState<number|null>(null);
  const [loadedFilterKey,setLoadedFilterKey]=useState('');
  const budgetCursorFilterRef = useRef('');
  const budgetAppendRequestRef = useRef<number|null>(null);
  const budgetRequestRef = useRef(0);
  const reading=useRef<number|null>(null);
  const windowRef=useRef({size:0,key:''});windowRef.current={size:dataScope===scope?budgets.length:0,key:loadedFilterKey};
  const loadBudgets=useCallback(async(append = false, input: Partial<BudgetFilters> = DEFAULT_BUDGET_FILTERS,preserveWindow=false) => {
    if(!profile?.active)return [];
    const filters={...DEFAULT_BUDGET_FILTERS,...input};
    // Reject duplicate append and a cursor from a different filter set.
    // Neither should cancel a request that is already in progress.
    const filterKey=JSON.stringify(filters);
    if(preserveWindow&&reading.current===budgetRequestRef.current)return [];
    const keepWindow=preserveWindow&&windowRef.current.key===filterKey;
    const target=keepWindow?windowRef.current.size:0;
    if (append && !canAppendBudgetPage({
      reading:reading.current===budgetRequestRef.current,
      appending:budgetAppendRequestRef.current!==null,
      hasCursor:budgetCursorRef.current!==null,
      cursorFilter:budgetCursorFilterRef.current,
      requestedFilter:filterKey,
    })) return [];
    const requestId=++budgetRequestRef.current;
    reading.current=requestId;
    const isCurrent=()=>requestId===budgetRequestRef.current&&scopeRef.current===scope;
    setBudgetError('');setBudgetMoreError('');setBudgetFailureKey('');
    if(append){budgetAppendRequestRef.current=requestId;setBudgetLoadingMore(true);}
    else {budgetAppendRequestRef.current=null;setBudgetLoading(true);setBudgetLoadingMore(false);if(!keepWindow)setBudgetTotal(null);}
    try {
    // A failed or superseded replacement must not leave a cursor usable by a later append.
    if (!append) {
      budgetCursorRef.current=null;
      budgetCursorFilterRef.current='';
      setHasMoreBudgets(false);
    }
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
      setBudgetTotal(loaded.length);setLoadedFilterKey(filterKey);
      setDataScope(scope);setBudgetUpdatedAt(Date.now());
      return loaded;
    }
    // Customer-facing data is sourced from a dedicated server-side redacted
    // feed; PostgREST raw tables intentionally deny clients access to margins.
    if(isClientUser(profile)) {
      const loaded=await readClientQuoteFeed(supabase,isCurrent);
      if(!isCurrent())return [];
      setHasMoreBudgets(false);
      budgetCursorRef.current=null;
      setBudgets(loaded);
      setBudgetTotal(loaded.length);setLoadedFilterKey(filterKey);
      setDataScope(scope);setBudgetUpdatedAt(Date.now());
      return loaded;
    }
    // Keyset pagination uses the selected sort value and the last displayed ID.
    // A concurrent insertion/deletion before the cursor cannot shift pages.
    // Reject repeated "load more" requests while the previous one is pending.
    try {
      let cursor = append ? budgetCursorRef.current : null;
      let result:Awaited<ReturnType<typeof searchBudgetWorkspace>>;
      const loaded:Budget[]=[];
      const seen=new Set<string>();
      do {
        result=await searchBudgetWorkspace(supabase,filters,cursor);
        if(!isCurrent())return [];
        const ids=result.items.map(row=>row.id);
        if(ids.some(id=>seen.has(id)))throw new Error('A lista mudou durante a atualização. Tente novamente.');
        ids.forEach(id=>seen.add(id));
        if(ids.length)loaded.push(...await readBudgetPage(supabase,ids));
        if(!isCurrent())return [];
        cursor=result.next;
      }while(!append&&result.hasMore&&loaded.length<target);
      if(!isCurrent())return [];
      budgetCursorRef.current=result.next;
      budgetCursorFilterRef.current=filterKey;
      setHasMoreBudgets(result.hasMore);
      setBudgetTotal(result.total);setLoadedFilterKey(filterKey);
      setDataScope(scope);setBudgetUpdatedAt(Date.now());
      setBudgets(previous=>append
        ? mergeBudgetPage(previous,loaded)
        : loaded);
      return loaded;
    } finally {
      if(budgetAppendRequestRef.current===requestId)budgetAppendRequestRef.current=null;
    }
    }catch(error){
      if(!isCurrent())return [];
      console.error('Falha na consulta de orçamentos',dataErrorDiagnostic(error));
      const message=dataErrorMessage(error,'Não foi possível consultar os orçamentos. Tente novamente.');
      setErrorScope(scope);
      if(append)setBudgetMoreError(message);
      else {setBudgetError(message);setBudgetFailureKey(filterKey);setBudgets([]);setHasMoreBudgets(false);setLoadedFilterKey('');}
      throw error;
    }finally{
      if(reading.current===requestId)reading.current=null;
      if(isCurrent()){setBudgetLoading(false);setBudgetLoadingMore(false);}
    }
  },[demoMode,profile,scope]);

  return {budgets:dataScope===scope?budgets:noBudgets,setBudgets,hasMoreBudgets:dataScope===scope&&hasMoreBudgets,setHasMoreBudgets,budgetRequestRef,loadBudgets,
    budgetLoading,budgetLoadingMore:dataScope===scope&&budgetLoadingMore,budgetError:errorScope===scope?budgetError:'',budgetMoreError:errorScope===scope?budgetMoreError:'',
    budgetTotal:dataScope===scope?budgetTotal:null,loadedFilterKey:dataScope===scope?loadedFilterKey:'',budgetFailureKey:errorScope===scope?budgetFailureKey:'',budgetUpdatedAt:dataScope===scope?budgetUpdatedAt:null};
}
