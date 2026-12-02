import {useCallback,useEffect,useRef,useState} from 'react';
import {Bell,MessageSquare,FileText,UserPlus,FolderClock,ShieldAlert} from 'lucide-react';
import {useAuth} from '../auth/context';
import {supabase} from '../lib/supabase';
import {createRequestGuard} from '../lib/requestGuard';
import {WorkspaceDialog} from './WorkspaceDialog';
import {isClientUser} from '../domain/workflow';
import {emptyNotificationFeed,readNotificationFeed} from '../lib/notifications';
import {useDraftRecoveryNotice} from './draftRecoveryContext';
import {LoadingState} from './Skeleton';
import {WorkspaceEmptyState} from './WorkspacePrimitives';

export function NotificationCenter({onChat,onBudget,onDrafts}:{onChat:(peer?:string)=>void;onBudget:(id:string)=>void;onDrafts?:()=>void}){
  const {profile,demoMode}=useAuth();const [open,setOpen]=useState(false);
  const recovery=useDraftRecoveryNotice();
  const [feed,setFeed]=useState(emptyNotificationFeed);
  const {messages,quotes,drafts,draftCount:serverDrafts,unread,requests}=feed;
  const [error,setError]=useState('');const [loading,setLoading]=useState(false);
  const userId=profile?.id;const active=profile?.active;const clientPortal=isClientUser(profile);
  const organizationId=profile?.organization_id;
  const loadRequest=useRef(createRequestGuard());
  const load=useCallback(async()=>{
    if(demoMode||!active||!userId)return;
    const request=loadRequest.current.begin();
    const isCurrent=()=>loadRequest.current.isCurrent(request);
    setLoading(true);
    try {
      const next=await readNotificationFeed(supabase,userId,clientPortal,new Date(),organizationId);
      if(!isCurrent())return;
      setFeed(next);setError('');
    } catch {if(isCurrent())setError('Não foi possível atualizar as notificações.');}
    finally{if(isCurrent())setLoading(false);}
  },[demoMode,active,userId,clientPortal,organizationId]);
  useEffect(()=>{
    const requestGuard=loadRequest.current;
    setFeed(emptyNotificationFeed());setError('');setLoading(false);setOpen(false);
    if(demoMode||!active||!userId)return()=>{requestGuard.invalidate();};
    let alive=true;const refresh=()=>{if(alive&&document.visibilityState==='visible'&&navigator.onLine!==false)void load();};refresh();
    const timer=window.setInterval(refresh,15000);window.addEventListener('focus',refresh);window.addEventListener('online',refresh);window.addEventListener('tercis:quotes-changed',refresh);document.addEventListener('visibilitychange',refresh);
    const channel=supabase.channel('notifications:'+userId+':'+(organizationId||'portal'))
      .on('postgres_changes',{event:'*',schema:'public',table:'tercis_direct_messages',filter:'recipient_id=eq.'+userId},refresh)
      .on('postgres_changes',{event:'*',schema:'public',table:'tercis_contact_links'},refresh).subscribe();
    return()=>{alive=false;requestGuard.invalidate();window.clearInterval(timer);window.removeEventListener('focus',refresh);window.removeEventListener('online',refresh);window.removeEventListener('tercis:quotes-changed',refresh);document.removeEventListener('visibilitychange',refresh);if(channel)void supabase.removeChannel(channel);};
  },[load,demoMode,active,userId,organizationId]);
  const draftCount=(recovery?.count||0)+(recovery?.current?1:0)+(recovery?.error?1:0);
  const count=unread+requests+quotes.length+draftCount+serverDrafts;
  return <><button type="button" className="notification-trigger" aria-label={'Notificações'+(count?': '+count+' por consultar':'')} onClick={()=>{setOpen(true);void load();}}><Bell size={18}/>{count>0&&<span>{count>99?'99+':count}</span>}</button>
    <WorkspaceDialog open={open} onClose={()=>setOpen(false)} title="Notificações" icon={<Bell size={21}/>} description="Mensagens, propostas e rascunhos que precisam da tua atenção." size="lg">
      {error&&<p role="alert" className="chat-error">{error}<button type="button" disabled={loading} className="tercis-button tercis-button-neutral ml-2" onClick={()=>{void load();}}>Tentar novamente</button></p>}
      {loading&&!count&&<LoadingState label="A consultar notificações…"/>}
      <div className="notification-list">
        {(draftCount>0||serverDrafts>0)&&<h3 className="notification-group-title">Rascunhos <span>{draftCount+serverDrafts}</span></h3>}
        {recovery&&recovery.count>0&&<button type="button" onClick={()=>{setOpen(false);recovery.onOpen();}}><FolderClock size={19}/><span><strong>Recuperar rascunhos ({recovery.count})</strong><small>Cópias locais deste utilizador e empresa, neste dispositivo.</small></span></button>}
        {recovery?.error&&<button type="button" onClick={()=>{setOpen(false);if(recovery.current)recovery.current.onOpen();else recovery.onOpen();}}><ShieldAlert size={19}/><span><strong>A cópia de recuperação precisa de atenção</strong><small>{recovery.error}</small></span></button>}
        {recovery?.current&&<button type="button" onClick={()=>{setOpen(false);recovery.current?.onOpen();}}><FileText size={19}/><span><strong>Rascunho em edição · {recovery.current.name}</strong><small>{recovery.error?'Guarde no servidor antes de fechar a página.':recovery.current.detail||'Alterações protegidas por uma cópia local neste dispositivo.'}</small></span></button>}
        {drafts.map(draft=><button type="button" key={'draft:'+draft.id} onClick={()=>{setOpen(false);onBudget(draft.id);}}><FileText size={19}/><span><strong>{draft.name||'Orçamento sem assunto'}</strong><small>{draft.ref} · Rascunho guardado · continuar a preparar</small></span></button>)}
        {serverDrafts>0&&onDrafts&&<button type="button" className="notification-group-link" onClick={()=>{setOpen(false);onDrafts();}}>Ver todos os rascunhos guardados ({serverDrafts})</button>}
        {(requests>0||unread>0)&&<h3 className="notification-group-title">Comunicação <span>{requests+unread}</span></h3>}
        {requests>0&&<button onClick={()=>{setOpen(false);onChat();}}><UserPlus size={19}/><span><strong>{requests} pedidos de contacto</strong><small>Abre os contactos nas mensagens para aceitar ou recusar.</small></span></button>}
        {messages.map(message=><button key={message.id} onClick={()=>{setOpen(false);onChat(message.sender_id);}}><MessageSquare size={19}/><span><strong>Nova mensagem</strong><small>{message.body||message.attachment_name||'Anexo privado'}</small></span><time>{new Date(message.created_at).toLocaleDateString('pt-PT')}</time></button>)}
        {unread>messages.length&&<button onClick={()=>{setOpen(false);onChat();}}>Ver as {unread} mensagens por ler</button>}
        {quotes.length>0&&<h3 className="notification-group-title">Propostas a acompanhar <span>{quotes.length}</span></h3>}
        {quotes.map(quote=><button key={quote.id} onClick={()=>{setOpen(false);onBudget(quote.id);}}><FileText size={19}/><span><strong>{quote.ref} · {quote.name}</strong><small>{quote.status==='pendente_aprovacao'?'A aguardar revisão':'Validade: '+new Date(quote.valid_until+'T12:00:00').toLocaleDateString('pt-PT')}</small></span></button>)}
        {!loading&&!count&&!error&&<WorkspaceEmptyState icon={<Bell size={24}/>} title="Tudo em dia" description={demoMode?'As notificações de dados reais estão indisponíveis no modo demonstração.':'Não existem notificações pendentes.'}/>}
      </div>
    </WorkspaceDialog></>;
}
