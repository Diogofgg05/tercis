import {visualNotifications} from '../quotation/visualRequests';
import type {VisualNotice} from '../quotation/visualRequests';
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
import {IconButton} from './IconButton';
import {NotificationItem} from './WorkspaceUI';
import {commercialReasonLabels} from '../lib/commercialOperations';

type Props={onVisual?:(id:string)=>void;onChat:(peer?:string)=>void;onBudget:(id:string)=>void;onDrafts?:()=>void};
export function NotificationCenter(props:Props){const {profile,demoMode}=useAuth();return <NotificationSession key={JSON.stringify([profile?.id,profile?.organization_id,profile?.role,profile?.permissions,profile?.collaborator_type,profile?.company_id,profile?.active,demoMode])} {...props}/>;}
function NotificationSession({onChat,onBudget,onDrafts,onVisual}:Props){
  const {profile,demoMode}=useAuth();const [open,setOpen]=useState(false);
  const [visual,setVisual]=useState<{items:VisualNotice[];total:number}>({items:[],total:0}),[visualError,setVisualError]=useState('');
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
  const visualEnabled=Boolean(onVisual);
  useEffect(()=>{
    if(!visualEnabled||demoMode||!active||!userId)return;
    let cancelled=false,loading=false;
    const refresh=async()=>{if(cancelled||loading||document.visibilityState!=='visible')return;loading=true;try{const next=await visualNotifications(supabase);if(!cancelled){setVisual(next);setVisualError('');}}catch{if(!cancelled)setVisualError('Não foi possível consultar os pedidos visuais.');}finally{loading=false;}};
    void refresh();const timer=window.setInterval(()=>void refresh(),30000);window.addEventListener('tercis:visual-changed',refresh);
    return()=>{cancelled=true;window.clearInterval(timer);window.removeEventListener('tercis:visual-changed',refresh);};
  },[visualEnabled,demoMode,active,userId,organizationId]);
  const draftCount=(recovery?.count||0)+(recovery?.current?1:0)+(recovery?.error?1:0);
  const count=visual.total+unread+requests+feed.quoteCount+draftCount+serverDrafts;
  return <><IconButton variant="secondary" className="notification-trigger" label={'Notificações'+(count?': '+count+' por consultar':'')} tooltip="Notificações e rascunhos" onClick={()=>{setOpen(true);void load();}}><Bell size={18}/>{count>0&&<span>{count>99?'99+':count}</span>}</IconButton>
    <WorkspaceDialog open={open} onClose={()=>setOpen(false)} title="Notificações" icon={<Bell size={21}/>} description="Mensagens, propostas e rascunhos que precisam da tua atenção." size="lg">
      {error&&<p role="alert" className="chat-error">{error}<button type="button" disabled={loading} className="tercis-button tercis-button-neutral ml-2" onClick={()=>{void load();}}>Tentar novamente</button></p>}
      {loading&&!count&&<LoadingState label="A consultar notificações…"/>}
      <div className="notification-list">
        {onVisual&&visualError&&<p role="alert" className="chat-error">{visualError}</p>}
        {onVisual&&visual.total>0&&<h3 className="notification-group-title">Pedidos visuais <span>{visual.total}</span></h3>}
        {onVisual&&visual.items.map(item=><NotificationItem key={'visual:'+item.id} icon={<FileText size={19}/>} title={item.title} detail="Configuração e comunicação sobre o quadro" onClick={()=>{setOpen(false);onVisual(item.request_id);}}/>)}
        {(draftCount>0||serverDrafts>0)&&<h3 className="notification-group-title">Rascunhos <span>{draftCount+serverDrafts}</span></h3>}
        {recovery&&recovery.count>0&&<NotificationItem icon={<FolderClock size={19}/>} tone="warning" title={`Recuperar rascunhos (${recovery.count})`} detail="Cópias locais deste utilizador e empresa, neste dispositivo." onClick={()=>{setOpen(false);recovery.onOpen();}}/>}
        {recovery?.error&&<NotificationItem icon={<ShieldAlert size={19}/>} tone="warning" title="A cópia de recuperação precisa de atenção" detail={recovery.error} onClick={()=>{setOpen(false);if(recovery.current)recovery.current.onOpen();else recovery.onOpen();}}/>}
        {recovery?.current&&<NotificationItem icon={<FileText size={19}/>} tone="neutral" title={'Rascunho em edição · '+recovery.current.name} detail={recovery.error?'Guarde no servidor antes de fechar a página.':recovery.current.detail||'Alterações protegidas por uma cópia local neste dispositivo.'} onClick={()=>{setOpen(false);recovery.current?.onOpen();}}/>}
        {drafts.map(draft=><NotificationItem key={'draft:'+draft.id} icon={<FileText size={19}/>} tone="neutral" title={draft.name||'Orçamento sem assunto'} detail={draft.ref+' · Rascunho guardado · continuar a preparar'} onClick={()=>{setOpen(false);onBudget(draft.id);}}/>)}
        {serverDrafts>0&&onDrafts&&<button type="button" className="notification-group-link" onClick={()=>{setOpen(false);onDrafts();}}>Ver todos os rascunhos guardados ({serverDrafts})</button>}
        {(requests>0||unread>0)&&<h3 className="notification-group-title">Comunicação <span>{requests+unread}</span></h3>}
        {requests>0&&<NotificationItem icon={<UserPlus size={19}/>} title={requests+' pedidos de contacto'} detail="Abre os contactos nas mensagens para aceitar ou recusar." onClick={()=>{setOpen(false);onChat();}}/>}
        {messages.map(message=><NotificationItem key={message.id} icon={<MessageSquare size={19}/>} title="Nova mensagem" detail={message.body||message.attachment_name||'Anexo privado'} meta={<time dateTime={message.created_at}>{new Date(message.created_at).toLocaleDateString('pt-PT')}</time>} onClick={()=>{setOpen(false);onChat(message.sender_id);}}/>)}
        {unread>messages.length&&<button onClick={()=>{setOpen(false);onChat();}}>Ver as {unread} mensagens por ler</button>}
        {quotes.length>0&&<h3 className="notification-group-title">Propostas a acompanhar <span>{feed.quoteCount}</span></h3>}
        {quotes.map(quote=><NotificationItem key={quote.id} icon={<FileText size={19}/>} tone={quote.status==='pendente_aprovacao'?'warning':'info'} title={quote.ref+' · '+quote.name} detail={quote.reasons?.map(reason=>commercialReasonLabels[reason.kind]).join(' · ')||(quote.status==='pendente_aprovacao'?'A aguardar revisão':quote.valid_until?'Validade: '+new Date(quote.valid_until+'T12:00:00').toLocaleDateString('pt-PT'):'Sem prazo definido')} onClick={()=>{setOpen(false);onBudget(quote.id);}}/>)}
        {feed.quoteCount>quotes.length&&<p className="notification-group-title">Mostradas {quotes.length} de {feed.quoteCount}. Consulte os filtros nos orçamentos.</p>}
        {!loading&&!count&&!error&&<WorkspaceEmptyState icon={<Bell size={24}/>} title="Tudo em dia" description={demoMode?'As notificações de dados reais estão indisponíveis no modo demonstração.':'Não existem notificações pendentes.'}/>}
      </div>
    </WorkspaceDialog></>;
}
