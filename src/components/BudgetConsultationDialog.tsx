import {lazy,Suspense,useCallback,useEffect,useRef,useState} from 'react';
import {CheckCheck,Download,RefreshCw,WifiOff} from 'lucide-react';
import {useAuth} from '../auth/context';
import {supabase} from '../lib/supabase';
import {readBudgetForOpen} from '../lib/budgetRead';
import {isClientUser} from '../domain/workflow';
import {canEditBudget,canWorkOnBudget} from '../domain/budget-actions';
import {exportToPDF} from '../pdf';
import {transitionQuote} from '../lib/quoteWorkflow';
import type {Budget,BudgetStatus} from '../types';
import {WorkspaceDialog} from './WorkspaceDialog';
import {useAutomaticRead} from '../hooks/useWorkspaceSync';
import {createRequestGuard} from '../lib/requestGuard';
const BudgetDetail=lazy(()=>import('../views/BudgetDetail').then(module=>({default:module.BudgetDetail})));

type Props={budgetId:string;demoBudget?:Budget;onClose:()=>void;presentation?:'dialog'|'drawer';onOpenEditor?:(budget:Budget)=>void;responsible?:{id:string;name:string}};

/** A new account, tenant or quote gets a fresh session before its first paint. */
export function BudgetConsultationDialog(props:Props){
  const {profile,demoMode}=useAuth();
  const clientPortal=isClientUser(profile);
  const scope=JSON.stringify([props.budgetId,profile?.id,profile?.organization_id,profile?.role,profile?.company_id,profile?.active,profile?.permissions,clientPortal,demoMode]);
  return <ConsultationSession key={scope} {...props} clientPortal={clientPortal} demoMode={demoMode}/>;
}

function ConsultationSession({budgetId,demoBudget,onClose,onOpenEditor,responsible,clientPortal,demoMode,presentation='dialog'}:Props&{clientPortal:boolean;demoMode:boolean}){
  const {profile}=useAuth();
  const [budget,setBudget]=useState<Budget|null>(null);
  const [loading,setLoading]=useState(true),[error,setError]=useState('');
  const [responding,setResponding]=useState(false),[notice,setNotice]=useState(''),[downloadError,setDownloadError]=useState('');
  const responseInFlight=useRef(false),mounted=useRef(true);
  useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;};},[]);
  const reads=useRef(createRequestGuard());
  const load=useCallback(async(silent=false)=>{
    const requestId=reads.current.begin();
    if(!silent){setLoading(true);setBudget(null);setError('');setNotice('');setDownloadError('');}
    const request=demoMode
      ?demoBudget?.id===budgetId?Promise.resolve(demoBudget):Promise.reject(new Error('Orçamento de demonstração indisponível.'))
      :readBudgetForOpen(supabase,budgetId,clientPortal);
    try{const value=await request;if(reads.current.isCurrent(requestId)&&mounted.current){setBudget(value);setError('');}}
    catch(cause){if(reads.current.isCurrent(requestId)&&mounted.current){setBudget(null);setError(cause instanceof Error?cause.message:'Não foi possível consultar a proposta.');}}
    finally{if(reads.current.isCurrent(requestId)&&mounted.current)setLoading(false);}
  },[budgetId,demoBudget,demoMode,clientPortal]);
  useEffect(()=>{const guard=reads.current;void load();return()=>{guard.invalidate();};},[load]);
  useAutomaticRead(budgetId,()=>load(true),!demoMode,()=>!loading&&!responseInFlight.current);

  function close(){if(!responseInFlight.current)onClose();}
  function refresh(){
    if(responseInFlight.current)return;
    void load();
  }
  async function respond(target:BudgetStatus,reason='',selections?:Record<string,string>){
    if(!budget||demoMode||!clientPortal&&!canWorkOnBudget(profile,budget))throw new Error('A proposta não está disponível para resposta. Aguarde a consulta do documento.');
    if(responseInFlight.current)throw new Error('Aguarde a confirmação da resposta em curso.');
    responseInFlight.current=true;setResponding(true);setNotice('');setDownloadError('');
    reads.current.invalidate(); // An older background read cannot undo the confirmed response.
    try{
      const receipt=await transitionQuote(supabase,budget,target,reason,selections);
      // Keep the document's published version; only its workflow lock advanced.
      if(mounted.current){
        setBudget({...budget,status:target,version:clientPortal?budget.version:receipt.version,can_respond:clientPortal?false:budget.can_respond});
        setNotice('Alteração confirmada e registada no servidor.');
        void load(true);
      }
      window.dispatchEvent(new Event('tercis:quotes-changed'));
    }finally{
      responseInFlight.current=false;
      if(mounted.current)setResponding(false);
    }
  }
  function download(){
    if(!budget||loading||responseInFlight.current)return;
    setDownloadError('');
    try{exportToPDF(budget);}catch(cause){setDownloadError(cause instanceof Error?cause.message:'A exportação não foi concluída.');}
  }

  return <WorkspaceDialog open onClose={close} busy={responding} title={budget?'Orçamento '+budget.ref:'Consultar orçamento'} size="wide" presentation={presentation} className={presentation==='drawer'?'quote-consultation-drawer':''}
    eyebrow={clientPortal?'Portal do cliente':'Consulta da proposta'}
    description={clientPortal?'Proposta publicada · consulte o documento e responda aqui':'Documento completo · consulta sem alterar o orçamento'}
    footer={<>
      <button type="button" className="tercis-button tercis-button-neutral" disabled={!budget||loading||responding} onClick={download}><Download size={15}/> Exportar PDF</button>
      {budget&&onOpenEditor&&canEditBudget(profile,budget)&&<button type="button" className="tercis-button tercis-button-primary" disabled={loading||responding} onClick={()=>onOpenEditor(budget)}>Abrir editor</button>}
      <button type="button" className="tercis-button tercis-button-primary" disabled={responding} onClick={close}>Fechar consulta</button>
    </>}>
    {notice&&<p role="status" className="quote-consultation-feedback is-success"><CheckCheck size={17}/>{notice}</p>}
    {downloadError&&<p role="alert" className="quote-consultation-feedback is-error">{downloadError}</p>}
    {loading&&<div role="status" className="quote-consultation-loading"><RefreshCw size={21} className="animate-spin"/><p>A consultar o orçamento completo…</p></div>}
    {error&&<div role="alert" className="quote-consultation-feedback is-error"><WifiOff size={20}/><div><p>{error}</p><button type="button" className="tercis-button tercis-button-neutral mt-3" onClick={refresh}>Tentar novamente</button></div></div>}
    {!loading&&budget&&<Suspense fallback={<p role="status">A preparar a apresentação…</p>}>
      <BudgetDetail budget={budget} responsibleName={responsible&&responsible.id===budget.assigned_to?responsible.name:undefined} onBack={close} readOnly={!clientPortal||demoMode} workflow={!clientPortal&&!demoMode&&canWorkOnBudget(profile,budget)} onTransition={!demoMode&&(clientPortal||canWorkOnBudget(profile,budget))?respond:undefined} transitionBusy={responding} embedded/>
    </Suspense>}
  </WorkspaceDialog>;
}
