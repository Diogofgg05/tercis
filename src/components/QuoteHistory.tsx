import {useEffect,useState} from 'react';
import {Clock3,History,RefreshCw} from 'lucide-react';
import {supabase} from '../lib/supabase';
import {STATUS_LABELS} from '../domain/workflow';
import type {BudgetStatus} from '../types';

type QuoteEvent={key:string;created_at:string;kind:'publication'|'transition';version:number;from_status:BudgetStatus|null;to_status:BudgetStatus;reason:string};
type Props={budgetId:string;version?:number;status?:BudgetStatus};

export function QuoteHistory(props:Props){
  // Remounting discards the old cursor before reading a changed proposal.
  return <HistoryPage key={JSON.stringify([props.budgetId,props.version,props.status])} budgetId={props.budgetId}/>;
}

function HistoryPage({budgetId}:{budgetId:string}){
  const [events,setEvents]=useState<QuoteEvent[]>([]),[more,setMore]=useState(false),[loading,setLoading]=useState(true),[error,setError]=useState('');
  const [cursor,setCursor]=useState<QuoteEvent|null>(null),[retry,setRetry]=useState(0);
  useEffect(()=>{
    let active=true;setLoading(true);setError('');
    void Promise.resolve(supabase.rpc('tercis_quote_history',{p_budget_id:budgetId,p_before_time:cursor?.created_at??null,p_before_key:cursor?.key??null})).then(({data,error:failure})=>{
      if(!active)return;
      if(failure)throw new Error(failure.code==='PGRST202'?'O histórico requer a atualização da base de dados.':failure.message);
      if(!data||!Array.isArray(data.events)||data.events.length>30||typeof data.has_more!=='boolean'||data.has_more&&!data.events.length
        ||new Set(data.events.map((event:QuoteEvent)=>event?.key)).size!==data.events.length
        ||data.events.some((event:QuoteEvent)=>!event||typeof event.key!=='string'||!['publication','transition'].includes(event.kind)||!Number.isSafeInteger(event.version)||event.version<1||!(event.to_status in STATUS_LABELS)||!Number.isFinite(Date.parse(event.created_at))||typeof event.reason!=='string'))
        throw new Error('Não foi possível confirmar os eventos do histórico.');
      const next=data.events[data.events.length-1] as QuoteEvent|undefined;
      if(cursor&&data.has_more&&next?.key===cursor.key&&next.created_at===cursor.created_at)throw new Error('A consulta do histórico não avançou. Tente novamente.');
      setEvents(old=>cursor?[...old,...data.events.filter((event:QuoteEvent)=>!old.some(previous=>previous.key===event.key))]:data.events);
      setMore(data.has_more);
    }).catch(cause=>{if(active)setError(cause instanceof Error?cause.message:'Não foi possível carregar o histórico.');})
      .finally(()=>{if(active)setLoading(false);});
    return()=>{active=false;};
  },[budgetId,cursor,retry]);

  return <section className="tercis-card p-4 space-y-3 quote-history" aria-label="Histórico da proposta" aria-busy={loading}>
    <header className="quote-history-heading"><History size={18} aria-hidden="true"/><div><h2 className="tercis-card-title">Versões e alterações de estado</h2><p>Versões publicadas e respostas confirmadas.</p></div></header>
    {loading&&<p role="status" className="text-xs flex items-center gap-2"><RefreshCw size={13} className="animate-spin"/> A carregar histórico…</p>}
    {error&&<div role="alert" className="quote-consultation-feedback is-error"><div><p>{error}</p><button type="button" className="tercis-button tercis-button-neutral mt-2" onClick={()=>setRetry(value=>value+1)}>Repetir consulta do histórico</button></div></div>}
    {!loading&&!error&&!events.length&&<p className="quote-history-empty"><Clock3 size={18} aria-hidden="true"/>Sem eventos disponíveis.</p>}
    <ol className="quote-history-timeline">{events.map(event=><li key={event.key} className="quote-history-event">
      <span className={'quote-history-dot '+(event.kind==='publication'?'is-publication':'')} aria-hidden="true"/>
      <div><strong>{event.kind==='publication'?'Versão publicada':STATUS_LABELS[event.to_status]} · v{event.version}</strong>
        <time dateTime={event.created_at}>{new Date(event.created_at).toLocaleString('pt-PT')}</time>
        {event.reason&&<p>{event.reason}</p>}
      </div>
    </li>)}</ol>
    {more&&!error&&<button type="button" disabled={loading} onClick={()=>setCursor(events[events.length-1])} className="tercis-button tercis-button-neutral">Eventos anteriores</button>}
  </section>;
}
