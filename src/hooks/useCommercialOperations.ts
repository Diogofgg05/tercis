import {useEffect,useState} from 'react';
import {useAuth} from '../auth/context';
import {supabase} from '../lib/supabase';
import type {Budget} from '../types';
import type {BudgetFilters} from '../lib/budgetFilters';
import {budgetFilterArgs,localDate} from '../lib/budgetFilters';
import {hasPermission,isClientUser} from '../domain/workflow';
import {demoCommercialOperations,parseCommercialOperations} from '../lib/commercialOperations';
import type {CommercialOperations} from '../lib/commercialOperations';
export function useCommercialOperations(filters:BudgetFilters,budgets:Budget[],updatedAt?:number|null){
 const {profile,demoMode}=useAuth();
 const key=JSON.stringify([profile?.id,profile?.organization_id,profile?.role,profile?.active,profile?.permissions,profile?.platform_admin,profile?.collaborator_type,filters,budgets.map(b=>[b.id,b.version]),updatedAt,demoMode,localDate()]);
 const [state,setState]=useState<{key:string;data:CommercialOperations|null;error:string}>({key:'',data:null,error:''});
 const [attempt,setAttempt]=useState(0);
 useEffect(()=>{let alive=true;if(!profile?.active||isClientUser(profile))return;
  const timer=setTimeout(()=>{void (async()=>{
   try{
    let data:CommercialOperations;
    if(demoMode)data=demoCommercialOperations(budgets,localDate(),hasPermission(profile,'view_reports'));
    else {const args=Object.fromEntries(Object.entries(budgetFilterArgs(filters)).filter(([k])=>k!=='p_sort'));
     const result=await supabase.rpc('tercis_commercial_operations',{...args,p_ids:budgets.map(b=>b.id)});
     if(result.error)throw Error(result.error.code==='PGRST202'?'Aplique a migração do centro de operações para consultar os indicadores completos.':'Não foi possível confirmar os indicadores no servidor.');
     data=parseCommercialOperations(result.data);
     if(data.can_financial&&!hasPermission(profile,'view_reports'))throw Error('Permissão financeira não reconciliada. Reabra a sessão antes de continuar.');
    }
    if(alive)setState({key,data,error:''});
   }catch(error){if(alive)setState({key,data:null,error:error instanceof Error?error.message:'Indicadores indisponíveis.'});}
  })();},200);return()=>{alive=false;clearTimeout(timer);};
 // The key captures the complete identity, filter and loaded document scope.
 // eslint-disable-next-line react-hooks/exhaustive-deps
 },[key,attempt]);
 const current=state.key===key?state:null;
 return {data:current?.data??null,error:current?.error??'',loading:!current&&Boolean(profile?.active&&!isClientUser(profile)),retry:()=>{setState({key:'',data:null,error:''});setAttempt(n=>n+1);}};
}
