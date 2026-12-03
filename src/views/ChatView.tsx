import {PageHeader} from '../components/Layout';
import {SegmentedControl} from '../components/WorkspaceUI';
import {Input,Textarea} from '../components/Input';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {createRequestGuard} from '../lib/requestGuard';
import {
  ArrowLeft, ArrowUpRight, FileText, Inbox, LockKeyhole, MessageSquare,
  RefreshCw, Search, Send, X,
} from 'lucide-react';
import { useAuth } from '../auth/context';
import { supabase } from '../lib/supabase';
import { isClientUser } from '../domain/workflow';
import { StatusBadge } from '../components/StatusBadge';
import { WorkspaceEmptyState } from '../components/WorkspacePrimitives';
import type { Budget } from '../types';
import { formatDatePt } from '../lib/formatDate';
import { DirectChatView } from './chat/DirectChatView';
import {readBudgetNoteDirectory} from '../lib/messageSearch';
import {BudgetConsultationDialog} from '../components/BudgetConsultation';
import {confirmUnsavedChanges} from '../lib/unsavedChanges';
import {useAutomaticRead} from '../hooks/useWorkspaceSync';

type Message = {
  id: string; budget_id: string; body: string; visibility: 'internal'|'client'|'both';
  sender_id: string|null; channel: string; created_at: string;
};
type ThreadFilter = 'all'|'active';
type Props = {
  onBack:()=>void;
  onOpenTeam?:()=>void;
  initialPeerId?:string|null;
  initialPeerRequest?:number;
  budgets?:Budget[];
  initialBudgetId?:string|null;
};

function messageTime(value:string):string {
  const date=new Date(value);
  return Number.isFinite(date.getTime()) ? date.toLocaleString('pt-PT', {day:'2-digit',month:'short',hour:'2-digit',minute:'2-digit'}) : 'Data indisponível';
}

/** Conversation inbox scoped to budgets returned by the authenticated feed.
 * Only internal notes can be created; customer messaging is NOT simulated. */
function BudgetNotesView({budgets=[],initialBudgetId=null}:Props){
  const {demoMode,profile}=useAuth();
  const [messages,setMessages]=useState<Message[]>([]);
  const [query,setQuery]=useState('');
  const [filter,setFilter]=useState<ThreadFilter>('all');
  const [selected,setSelected]=useState<string|null>(initialBudgetId);
  const [consulting,setConsulting]=useState<string|null>(null);
  const [mobilePane,setMobilePane]=useState<'list'|'thread'>(initialBudgetId?'thread':'list');
  const [drafts,setDrafts]=useState<Record<string,string>>({});
  const [loading,setLoading]=useState(!demoMode);
  const [sending,setSending]=useState(false);
  const [error,setError]=useState('');
  const [notice,setNotice]=useState('');
  const [lastUpdated,setLastUpdated]=useState<Date|null>(null);
  const reads=useRef(createRequestGuard());
  const [directoryBudgets,setDirectoryBudgets]=useState<Awaited<ReturnType<typeof readBudgetNoteDirectory>>['budgets']>([]);
  const availableBudgets=demoMode?budgets:directoryBudgets;
  const [threadPage,setThreadPage]=useState(0),[historyPage,setHistoryPage]=useState(0);

  const reload=useCallback(async(silent=false):Promise<boolean>=>{
    const request=reads.current.begin();
    if(demoMode){setMessages([]);setLoading(false);setLastUpdated(null);return true;}
    if(!silent)setLoading(true);
    setError('');
    try {
      const result=await readBudgetNoteDirectory(supabase,query,isClientUser(profile));
      if(!reads.current.isCurrent(request))return false;
      setMessages(result.messages);setDirectoryBudgets(result.budgets);
      setLastUpdated(new Date());
      return true;
    }catch(reason){
      if(reads.current.isCurrent(request))setError(reason instanceof Error?reason.message:'Não foi possível consultar mensagens.');
      return false;
    }finally{
      if(reads.current.isCurrent(request))setLoading(false);
    }
  },[demoMode,profile,query]);

  useEffect(()=>{const guard=reads.current;const timer=window.setTimeout(()=>{void reload();},query?200:0);return()=>{window.clearTimeout(timer);guard.invalidate();};},[reload,query]);
  useAutomaticRead(JSON.stringify([profile?.id,profile?.organization_id,query]),()=>reload(true),!demoMode,()=>!sending&&!loading);
  useEffect(()=>{setThreadPage(0);setHistoryPage(0);},[query,filter]);

  const threads=useMemo(()=>{
    const byBudget=new Map<string,Message[]>();
    for(const message of messages){
      const prior=byBudget.get(message.budget_id)||[];
      prior.push(message);
      byBudget.set(message.budget_id,prior);
    }
    const search=query.trim().toLocaleLowerCase('pt-PT');
    return availableBudgets
      .filter(b=>!b.archived_at || byBudget.has(b.id))
      .map(b=>{
        const history=(byBudget.get(b.id)||[]).sort((a,b)=>b.created_at.localeCompare(a.created_at)||b.id.localeCompare(a.id));
        const latest=history[0];
        return {budget:b,history,latest};
      })
      .filter(entry=>(filter==='all'||entry.history.length>0)
        && (!search||[
          entry.budget.name,entry.budget.ref,entry.budget.company?.name,
          entry.latest?.body,
        ].some(value=>(value||'').toLocaleLowerCase('pt-PT').includes(search))||entry.history.some(message=>message.body.toLocaleLowerCase('pt-PT').includes(search))))
      .sort((a,b)=>{
        const dateA=a.latest?.created_at||a.budget.created_at||a.budget.date||'';
        const dateB=b.latest?.created_at||b.budget.created_at||b.budget.date||'';
        return dateB.localeCompare(dateA);
      });
  },[availableBudgets,messages,query,filter]);
  const visibleThreads=threads.slice(threadPage*25,(threadPage+1)*25);

  // Do not auto-select a conversation that exists only in the untrusted URL,
  // or is absent from the authenticated list of accessible budgets.
  const selectedId=selected&&threads.some(entry=>entry.budget.id===selected)
    ?selected:(visibleThreads[0]?.budget.id??null);
  const currentBudget=availableBudgets.find(b=>b.id===selectedId);
  const conversation=useMemo(
    ()=>messages.filter(message=>message.budget_id===selectedId)
      .sort((a,b)=>a.created_at.localeCompare(b.created_at)),
    [messages,selectedId],
  );
  const draft=selectedId?drafts[selectedId]||'':'';
  const visibleConversation=conversation.slice(Math.max(0,conversation.length-(historyPage+1)*50),Math.max(0,conversation.length-historyPage*50));
  useEffect(()=>{setHistoryPage(0);},[selectedId]);
  const canSend=Boolean(!demoMode && profile?.active && currentBudget && selectedId &&
    currentBudget.company_id && !currentBudget.archived_at &&
    (profile.role==='admin'||profile.role==='company_admin'||
      (profile.role==='collaborator'&&profile.collaborator_type==='internal'&&
        (currentBudget.created_by===profile.id||currentBudget.assigned_to===profile.id))));

  function choose(id:string){
    if(!availableBudgets.some(b=>b.id===id))return;
    setSelected(id);
    setError('');
    setNotice('');
    setMobilePane('thread');
  }

  async function sendInternalMessage(){
    const id=selectedId;
    const text=draft.trim();
    if(!canSend||!id||!text||text.length>4000||sending)return;
    setSending(true);setError('');setNotice('');
    try{
      const {error:failure}=await supabase.rpc('tercis_send_internal_budget_message',{
        p_budget_id:id,p_body:text,
      });
      if(failure)throw failure;
      // Clear only the draft that was committed, and only if it was unchanged
      // while the request was in flight. Never erase another conversation.
      setDrafts(previous=>previous[id]===draft
        ?{...previous,[id]:''}:previous);
      const refreshed=await reload(true);
      if(!refreshed)setNotice('Nota guardada. O histórico será consultado novamente de forma automática.');
      else setNotice('Nota interna guardada no orçamento.');
    }catch(reason){
      setError(reason instanceof Error?reason.message:'Não foi possível guardar a nota interna.');
    }finally{setSending(false);}
  }

  return <div className="tercis-page budget-notes-workspace space-y-4">
    {consulting&&<BudgetConsultationDialog budgetId={consulting} demoBudget={demoMode?budgets.find(b=>b.id===consulting):undefined} onClose={()=>setConsulting(null)}/>}
    {error&&<p role="alert" className="rounded-xl border border-danger-border bg-danger-soft p-3 text-xs text-danger-ink">{error}</p>}
    {notice&&<p role="status" className="rounded-xl border border-border bg-selected-soft p-3 text-xs text-primary">{notice}</p>}

    <div className={'budget-notes-layout tercis-card overflow-hidden md:grid md:grid-cols-[minmax(275px,0.37fr)_minmax(0,1fr)] '+(selected?'has-conversation':'is-idle')}>
      <aside className={`bg-surface min-w-0 md:border-r border-border ${mobilePane==='thread'?'hidden md:block':'block'}`}>
        <div className="p-3.5 border-b border-border space-y-3">
          <div className="flex items-center justify-between"><strong className="text-xs text-ink">Propostas da equipa</strong></div>
          <label className="relative block">
            <Search size={16} className="absolute left-3 top-3 text-subtle"/>
            <span className="sr-only">Pesquisar conversas</span>
            <Input type="search" maxLength={100} placeholder="Pesquisar propostas ou mensagens…"
              value={query} onChange={event=>setQuery(event.target.value)}
              className="tercis-input pl-9 pr-9"/>
            {query&&<button type="button" onClick={()=>setQuery('')}
              aria-label="Limpar pesquisa" className="absolute right-2.5 top-2.5 rounded-md p-1 text-muted hover:bg-surface-subtle">
              <X size={15}/>
            </button>}
          </label>
          <div className="flex items-center gap-2">
            <div role="group" aria-label="Filtrar conversas" className="inline-flex rounded-lg bg-surface-subtle p-0.5">
              <button type="button" aria-pressed={filter==='all'} onClick={()=>setFilter('all')}
                className={'px-3 py-1.5 rounded-md text-[11px] font-semibold '+(filter==='all'?'bg-surface text-primary shadow-sm':'text-muted')}>
                Todas
              </button>
              <button type="button" aria-pressed={filter==='active'} onClick={()=>setFilter('active')}
                className={'px-3 py-1.5 rounded-md text-[11px] font-semibold '+(filter==='active'?'bg-surface text-primary shadow-sm':'text-muted')}>
                Com mensagens
              </button>
            </div>
            <span role="status" className="text-[11px] text-muted ml-auto tabular-nums">{threads.length}</span>
          </div>
        </div>
        {loading
          ? <div className="p-6 text-xs text-muted" role="status">A carregar conversas…</div>
          :threads.length===0
            ?<WorkspaceEmptyState icon={<Inbox size={23}/>}
              title={query?'Sem resultados':'Sem conversas disponíveis'}
              description={query?'Experimente pesquisar pela referência, cliente ou nome da proposta.':
                'Os orçamentos autorizados ficam disponíveis aqui, mesmo antes da primeira nota.'}
              action={query?<button type="button" onClick={()=>setQuery('')} className="tercis-button tercis-button-neutral">Limpar pesquisa</button>:undefined}/>
            :<div className="md:max-h-[620px] overflow-y-auto divide-y divide-border">
              {visibleThreads.map(({budget,history,latest})=><button type="button" key={budget.id}
                onClick={()=>choose(budget.id)} aria-current={selectedId===budget.id?'true':undefined}
                className={`w-full text-left px-4 py-3.5 border-l-[3px] transition-colors ${selectedId===budget.id
                  ?'border-primary bg-selected-soft/70'
                  :'border-transparent hover:bg-surface'}`}>
                <div className="flex items-center gap-2 min-w-0">
                  <span className="w-8 h-8 rounded-lg bg-surface border border-border grid place-items-center shrink-0 text-primary">
                    <FileText size={16}/>
                  </span>
                  <div className="min-w-0 flex-1">
                    <strong className="block text-xs text-ink truncate">{budget.name||budget.ref}</strong>
                    <span className="block text-[10px] text-muted truncate mt-0.5">
                      {budget.ref}{budget.company?.name?' · '+budget.company.name:''}
                    </span>
                  </div>
                  {history.length>0&&<span className="text-[10px] tabular-nums text-muted">{history.length}</span>}
                </div>
                <p className="text-[11px] text-muted mt-2 line-clamp-2 break-words">
                  {latest?.body||'Sem mensagens — pode iniciar uma nota interna autorizada.'}
                </p>
                <div className="flex items-center justify-between gap-2 mt-2">
                  <StatusBadge status={budget.status} size="sm"/>
                  <span className="text-[10px] text-subtle">
                    {latest?messageTime(latest.created_at):'Sem atividade'}
                  </span>
                </div>
              </button>)}
            </div>}
        {threads.length>25&&<div className="flex gap-2 p-3 flex-wrap">
          <button className="tercis-button tercis-button-neutral" disabled={loading||threadPage===0} onClick={()=>{setThreadPage(value=>value-1);setSelected(null);}}>Propostas anteriores</button>
          <span className="text-xs">{threadPage+1}/{Math.max(1,Math.ceil(threads.length/25))}</span>
          <button className="tercis-button tercis-button-neutral" disabled={loading||(threadPage+1)*25>=threads.length} onClick={()=>{setThreadPage(value=>value+1);setSelected(null);}}>Propostas seguintes</button>
        </div>}
      </aside>

      <section className={`flex-col min-w-0 bg-surface ${mobilePane==='list'?'hidden md:flex':'flex'}`}>
        <header className="p-4 border-b border-border flex items-center gap-3">
          <button type="button" onClick={()=>setMobilePane('list')}
            className="md:hidden tercis-button tercis-button-neutral" aria-label="Voltar às conversas">
            <ArrowLeft size={16}/>
          </button>
          <span className="w-10 h-10 bg-selected-soft border border-border text-primary rounded-xl grid place-items-center shrink-0">
            <MessageSquare size={19}/>
          </span>
          <div className="min-w-0 flex-1">
            <h2 className="font-bold text-[13px] text-ink truncate">
              {currentBudget?.name||'Selecione uma proposta'}
            </h2>
            <p className="text-[11px] text-muted truncate">
              {currentBudget?currentBudget.ref+(currentBudget.company?.name?' · '+currentBudget.company.name:''):'Histórico interno autorizado'}
            </p>
          </div>
          {currentBudget&&<StatusBadge status={currentBudget.status} size="sm"/>}
          {currentBudget&&<button type="button" onClick={()=>setConsulting(currentBudget.id)}
            className="tercis-button tercis-button-neutral tercis-chat-desktop-action">
            <ArrowUpRight size={14}/> Ver proposta
          </button>}
        </header>

        {!currentBudget
          ?<div className="flex-1 grid place-items-center"><WorkspaceEmptyState icon={<MessageSquare size={23}/>}
            title="Escolha uma proposta" description="Selecione um orçamento na lista para consultar o seu histórico."/></div>
          :conversation.length===0
            ?<div className="flex-1 flex items-center justify-center bg-surface p-4 sm:p-6">
              <div className="max-w-[460px] w-full">
                <WorkspaceEmptyState icon={<MessageSquare size={23}/>}
                  title={query?'Sem notas correspondentes à pesquisa':'Ainda não existem notas'}
                  description={canSend
                    ?'Este orçamento está pronto para receber a primeira nota interna da equipa.'
                    :'Este orçamento ainda não contém mensagens disponíveis para consulta.'}/>
                <div className="rounded-2xl border border-border bg-surface shadow-sm p-4 mt-2">
                  <div className="flex items-center justify-between gap-3">
                    <h3 className="text-[12px] font-bold text-ink">Contexto da proposta</h3>
                    <StatusBadge status={currentBudget.status} size="sm"/>
                  </div>
                  <div className="mt-3 grid grid-cols-2 gap-3 text-[11px]">
                    <div className="min-w-0">
                      <span className="block text-muted mb-1">Cliente</span>
                      <strong className="text-ink truncate block">
                        {currentBudget.company?.name||'Não associado'}
                      </strong>
                    </div>
                    <div>
                      <span className="block text-muted mb-1">Data</span>
                      <strong className="text-ink">{formatDatePt(currentBudget.date)}</strong>
                    </div>
                  </div>
                  <button type="button" onClick={()=>setConsulting(currentBudget.id)}
                    className="tercis-button tercis-button-neutral mt-4 w-full">
                    <FileText size={14}/> Consultar orçamento <ArrowUpRight size={14}/>
                  </button>
                </div>
              </div>
            </div>
            :<div role="log" aria-label="Histórico de mensagens"
              className="flex-1 px-4 sm:px-5 py-5 space-y-3 min-h-[220px] max-h-[540px] overflow-y-auto bg-surface">
              {visibleConversation.map(message=><article key={message.id}
                className={'w-fit min-w-[140px] max-w-[92%] sm:max-w-[78%] rounded-2xl border p-3.5 '+
                  (message.sender_id===profile?.id
                    ?'ml-auto bg-selected-soft border-border'
                    :'bg-surface border-border shadow-sm')}>
                <div className="flex items-center flex-wrap gap-1.5 text-[10px] text-muted mb-2">
                  <LockKeyhole size={12}/>
                  <span>{message.visibility==='internal'?'Nota interna':'Mensagem autorizada'}</span>
                  <span>·</span>
                  <time dateTime={message.created_at}>{messageTime(message.created_at)}</time>
                </div>
                <p className="text-[12px] text-ink leading-5 whitespace-pre-wrap break-words">{message.body}</p>
              </article>)}
            </div>}

        {canSend&&currentBudget
          ?<form onSubmit={event=>{event.preventDefault();void sendInternalMessage();}}
            className="p-3.5 sm:p-4 border-t border-border bg-surface space-y-2">
            <label htmlFor="chat-internal-note" className="flex gap-2 items-center text-[12px] font-semibold text-ink">
              <LockKeyhole size={14} className="text-primary"/> Nota interna · só para a equipa
            </label>
            <Textarea id="chat-internal-note" maxLength={4000} value={draft} rows={3}
              placeholder="Escreva uma nota sobre esta proposta…"
              className="tercis-input resize-y"
              onChange={event=>setDrafts(previous=>({...previous,[currentBudget.id]:event.target.value}))}
              onKeyDown={event=>{
                if((event.ctrlKey||event.metaKey)&&event.key==='Enter'&&!sending&&draft.trim()){
                  event.preventDefault();void sendInternalMessage();
                }
              }}/>
            <div className="flex flex-wrap justify-between items-center gap-2">
              <span className="text-[10px] text-muted">Ctrl/Cmd+Enter · {draft.length}/4000</span>
              <button type="submit" disabled={sending||!draft.trim()}
                className="tercis-button tercis-button-primary disabled:opacity-50">
                {sending?<RefreshCw size={14} className="animate-spin"/>:<Send size={14}/>}
                {sending?'A guardar…':'Guardar nota'}
              </button>
            </div>
          </form>
          :<div className="px-4 py-3 border-t border-border bg-surface text-[11px] text-muted">
            {demoMode?'Notas indisponíveis sem ligação ao servidor.'
              :isClientUser(profile)?'As notas internas são reservadas à equipa. Para falar com um contacto autorizado, use Conversas.'
              :'Escolha uma proposta não arquivada, com cliente associado, para guardar uma nota.'}
          </div>}
        <footer className="px-4 py-2 border-t border-border flex justify-between gap-2 text-[10px] text-subtle">
          <span>{lastUpdated?'Atualizado às '+lastUpdated.toLocaleTimeString('pt-PT',{hour:'2-digit',minute:'2-digit'}):'Sem atualização recente'}</span>
          <span>{conversation.length} {conversation.length===1?'mensagem':'mensagens'} carregadas</span>
          {conversation.length>50&&<><button className="tercis-button tercis-button-neutral" disabled={(historyPage+1)*50>=conversation.length} onClick={()=>setHistoryPage(value=>value+1)}>Notas anteriores</button>
          <button className="tercis-button tercis-button-neutral" disabled={historyPage===0} onClick={()=>setHistoryPage(value=>value-1)}>Notas mais recentes</button></>}
        </footer>
      </section>
    </div>

  </div>;
}

export function ChatView(props:Props) {
 const {profile}=useAuth();
 const [area,setArea]=useState<'people'|'budgets'>(props.initialBudgetId?'budgets':'people');
 function changeArea(next:'people'|'budgets'){if(next===area)return;if(confirmUnsavedChanges(()=>setArea(next)))setArea(next);}
 useEffect(()=>{if(props.initialBudgetId)setArea('budgets');},[props.initialBudgetId]);
 useEffect(()=>{if(props.initialPeerId||props.initialPeerRequest)setArea('people');},[props.initialPeerId,props.initialPeerRequest]);
 return <div className="tercis-page communication-page">
  <PageHeader className="tercis-head"><div><p className="tercis-eyebrow">Comunicação</p><h1 className="tercis-title">Mensagens</h1></div><SegmentedControl className="communication-tabs" label="Área de mensagens" value={area} onChange={changeArea} options={[{value:'people',label:'Conversas',icon:<MessageSquare size={16}/>},...(!isClientUser(profile)?[{value:'budgets' as const,label:'Notas de orçamentos',icon:<LockKeyhole size={16}/>}]:[])]}/></PageHeader>
  <section className={'communication-channel '+(area==='budgets'?'is-internal':'')} aria-label="Canal selecionado"><span>{area==='people'?<MessageSquare size={18}/>:<LockKeyhole size={18}/>}</span><div><strong>{area==='people'?'Conversa direta entre participantes':'Notas internas da proposta'}</strong><p>{area==='people'?'Mensagens e anexos para colegas e contactos externos autorizados. Voz e vídeo ficam disponíveis quando existe ligação às chamadas.':'Contexto técnico e decisões associados a um orçamento. Estas notas não são enviadas ao cliente; para contactar uma pessoa, use Conversas.'}</p></div></section>
  {area==='people'?<DirectChatView key={[profile?.id,profile?.organization_id].join(':')} onOpenTeam={props.onOpenTeam} initialPeerId={props.initialPeerId} initialPeerRequest={props.initialPeerRequest}/>:<BudgetNotesView {...props}/>}
 </div>;
}
export default ChatView;
