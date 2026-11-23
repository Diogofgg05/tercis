import {lazy,Suspense,useEffect,useState} from 'react';
import {Download,RefreshCw} from 'lucide-react';
import {useAuth} from '../auth/context';
import {supabase} from '../lib/supabase';
import {readBudgetForOpen} from '../lib/budgetRead';
import {isClientUser} from '../domain/workflow';
import {exportToPDF} from '../pdf';
import type {Budget} from '../types';
import {WorkspaceDialog} from './WorkspaceDialog';
const BudgetDetail=lazy(()=>import('../views/BudgetDetail').then(module=>({default:module.BudgetDetail})));

/** Consultation is independent of edit permissions and never navigates to the editor. */
export function BudgetConsultationDialog({budgetId,demoBudget,onClose}:{budgetId:string;demoBudget?:Budget;onClose:()=>void}){
  const {profile,demoMode}=useAuth();
  const clientPortal=isClientUser(profile);
  const [result,setResult]=useState<{id:string;budget:Budget}|null>(null);
  const [loading,setLoading]=useState(true),[error,setError]=useState(''),[retry,setRetry]=useState(0);
  const budget=result?.id===budgetId?result.budget:null;
  useEffect(()=>{
    let active=true;setLoading(true);setResult(null);setError('');
    const request=demoMode?(demoBudget?.id===budgetId?Promise.resolve(demoBudget):Promise.reject(new Error('Orçamento de demonstração indisponível.'))):readBudgetForOpen(supabase,budgetId,clientPortal);
    void request.then(value=>{if(active)setResult({id:budgetId,budget:value});}).catch(cause=>{if(active)setError(cause instanceof Error?cause.message:'Não foi possível consultar a proposta.');}).finally(()=>{if(active)setLoading(false);});
    return()=>{active=false;};
  },[budgetId,demoBudget,demoMode,profile?.id,profile?.organization_id,profile?.role,clientPortal,retry]);
  const [downloadError,setDownloadError]=useState('');
  useEffect(()=>{setDownloadError('');},[budgetId]);
  return <WorkspaceDialog open onClose={onClose} title={budget?'Orçamento '+budget.ref:'Consultar orçamento'} size="wide" description="Documento completo · consulta sem alterar o orçamento" footer={<><button type="button" className="tercis-button tercis-button-neutral" disabled={!budget||loading} onClick={()=>{if(!budget)return;setDownloadError('');try{exportToPDF(budget);}catch(cause){setDownloadError(cause instanceof Error?cause.message:'A exportacao nao foi concluida.');}}}><Download size={15}/> Exportar PDF</button><button type="button" className="tercis-button tercis-button-primary" onClick={onClose}>Fechar consulta</button></>}>
    {downloadError&&<p role="alert" className="text-sm text-rose-700">{downloadError}</p>}
    {loading&&<p role="status" className="p-8 flex gap-2 items-center text-sm text-slate-500"><RefreshCw size={16} className="animate-spin"/> A consultar o orçamento completo…</p>}
    {error&&<div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">{error}<button type="button" className="tercis-button tercis-button-neutral mt-3" onClick={()=>setRetry(value=>value+1)}>Tentar novamente</button></div>}
    {!loading&&budget&&<Suspense fallback={<p role="status">A preparar a apresentação…</p>}><BudgetDetail budget={budget} onBack={onClose} readOnly embedded/></Suspense>}
  </WorkspaceDialog>;
}
