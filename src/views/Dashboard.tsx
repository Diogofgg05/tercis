import { useEffect, useState } from 'react';
import {readDemoBudgets} from '../lib/demoBudgets';
import {hydrateDemoBudget} from '../demoData';
import {localDate,validityWindow} from '../lib/budgetFilters';
import {parseDashboardSummary} from '../lib/dashboardSummary';
import {readClientQuoteFeed} from '../lib/budgetRead';
import type {DashboardSummary} from '../lib/dashboardSummary';
import { useAuth } from '../auth/context';
import { supabase } from '../lib/supabase';
import { isClientUser } from '../domain/workflow';
import { totalWithTax } from '../calc';
import type { Budget, Company } from '../types';
import {OverviewSurface} from '../design/OverviewSurface';

interface Props {
  companies: Company[];
  onNew: () => void;
  canCreate?: boolean;
  onOpen: (budget: Budget) => void;
  onShowBudgets?: () => void;
  onShowCompanies?: () => void;
  onShortcut?: (shortcut:'approval'|'soon') => void;
  onShowMessages?:()=>void;
}

export function Dashboard({ companies, onNew, onOpen, onShowBudgets, onShowCompanies, onShortcut,onShowMessages, canCreate = true }: Props) {
  const {profile,demoMode}=useAuth();
  const clientPortal=isClientUser(profile);
  const scope=JSON.stringify([demoMode,profile?.id,profile?.organization_id,profile?.role,profile?.company_id]);
  const [result,setResult]=useState<{scope:string;data:DashboardSummary}|null>(null);
  const serverKpis=result?.scope===scope?result.data:null;
  const [loading,setLoading]=useState(true),[error,setError]=useState(''),[revision,setRevision]=useState(0);
  useEffect(()=>{
    let active=true;setLoading(true);setError('');
    async function load():Promise<DashboardSummary>{
      if(!demoMode&&!clientPortal){
        const {data,error:failure}=await supabase.rpc('tercis_dashboard_summary',{p_today:localDate()});
        if(failure)throw new Error(failure.code==='PGRST202'?'O painel requer a atualização da base de dados.':failure.message);
        return parseDashboardSummary(data);
      }
      let records:Budget[];
      if(demoMode){
        const published=new Set(['enviado','aceite','rejeitado','pedido_alteracoes','expirado','em_execucao','concluido']);
        records=readDemoBudgets().filter(b=>clientPortal?b.company_id===profile?.company_id&&published.has(b.status):profile?.role==='collaborator'?b.created_by===profile.id||b.assigned_to===profile.id:true).map(hydrateDemoBudget);
      }else{
        records=await readClientQuoteFeed(supabase,()=>active);
      }
      records=records.filter(b=>!b.archived_at&&!b.is_example);
      const by_status:Record<string,number>={};for(const b of records)by_status[b.status]=(by_status[b.status]||0)+1;
      const {today,soon}=validityWindow();
      return {quote_count:records.length,pending_count:records.filter(b=>['rascunho','pendente_aprovacao','em_analise_tecnica','pedido_alteracoes'].includes(b.status)).length,
        approved_count:records.filter(b=>['aprovado','aceite','concluido'].includes(b.status)).length,
        quote_volume:records.reduce((sum,b)=>sum+totalWithTax(b,b.items||[]),0),companies_count:companies.length,
        client_count:new Set(records.map(b=>b.company_id).filter(Boolean)).size,approval_count:by_status.pendente_aprovacao||0,
        expiring_count:records.filter(b=>['rascunho','pendente_aprovacao','em_analise_tecnica','aprovado','enviado','pedido_alteracoes'].includes(b.status)&&b.valid_until>=today&&b.valid_until<=soon).length,
        by_status,recent:[...records].sort((a,b)=>(b.created_at||b.date||'').localeCompare(a.created_at||a.date||'')||b.id.localeCompare(a.id)).slice(0,7).map(b=>({...b,amount:totalWithTax(b,b.items||[])}))};
    }
    void load().then(data=>{if(active)setResult({scope,data});}).catch(cause=>{if(active){setResult(null);setError(cause instanceof Error?cause.message:'Não foi possível carregar o painel.');}}).finally(()=>{if(active)setLoading(false);});
    return()=>{active=false;};
  },[scope,demoMode,clientPortal,profile?.id,profile?.organization_id,profile?.role,profile?.company_id,companies,revision]);
  const count=(states:string[])=>serverKpis?states.reduce((sum,s)=>sum+(serverKpis.by_status[s]||0),0):null;
  const workflowBreakdown=[
    {label:'Em preparação',count:count(['rascunho','pedido_alteracoes','rejeitado'])},
    {label:'Em aprovação',count:count(['pendente_aprovacao','em_analise_tecnica','aprovado'])},
    {label:'Enviados e aceites',count:count(['enviado','aceite'])},
    {label:'Em execução ou concluídos',count:count(['em_execucao','concluido'])},
    {label:'Expirados',count:count(['expirado'])},
  ];

  return <OverviewSurface summary={serverKpis} loading={loading} error={error} companies={companies} name={profile?.full_name}
    canCreate={canCreate} clientPortal={clientPortal} onNew={onNew} onOpen={onOpen} onRefresh={()=>setRevision(v=>v+1)}
    onShowBudgets={onShowBudgets} onShowCompanies={onShowCompanies} onShowMessages={onShowMessages} onShortcut={onShortcut} stages={workflowBreakdown}/>;
}
