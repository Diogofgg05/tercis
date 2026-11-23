import {useCallback,useEffect,useRef,useState} from 'react';
import {Bell,MessageSquare,FileText,UserPlus,RefreshCw} from 'lucide-react';
import {useAuth} from '../auth/context';
import {supabase} from '../lib/supabase';
import {createRequestGuard} from '../lib/requestGuard';
import {WorkspaceDialog} from './WorkspaceDialog';
import {isClientUser} from '../domain/workflow';
import {emptyNotificationFeed,readNotificationFeed} from '../lib/notifications';

export function NotificationCenter({onChat,onBudget}:{onChat:(peer?:string)=>void;onBudget:(id:string)=>void}){
  const {profile,demoMode}=useAuth();const [open,setOpen]=useState(false);
  const [feed,setFeed]=useState(emptyNotificationFeed);
  const {messages,quotes,unread,requests}=feed;
  const [error,setError]=useState('');const [loading,setLoading]=useState(false);
  const userId=profile?.id;const active=profile?.active;const clientPortal=isClientUser(profile);
  const loadRequest=useRef(createRequestGuard());
  const load=useCallback(async()=>{
    if(demoMode||!active||!userId)return;
    const request=loadRequest.current.begin();
    const isCurrent=()=>loadRequest.current.isCurrent(request);
    setLoading(true);
    try {
      const next=await readNotificationFeed(supabase,userId,clientPortal);
      if(!isCurrent())return;
      setFeed(next);setError('');
    } catch {if(isCurrent())setError('Não foi possível atualizar as notificações.');}
    finally{if(isCurrent())setLoading(false);}
  },[demoMode,active,userId,clientPortal]);
  useEffect(()=>{
    const requestGuard=loadRequest.current;
    setFeed(emptyNotificationFeed());setError('');setLoading(false);setOpen(false);
    if(demoMode||!active||!userId)return()=>{requestGuard.invalidate();};
    let alive=true;const refresh=()=>{if(alive&&document.visibilityState==='visible')void load();};refresh();
    const timer=window.setInterval(refresh,15000);window.addEventListener('focus',refresh);
    const channel=supabase.channel('notifications:'+userId)
      .on('postgres_changes',{event:'*',schema:'public',table:'tercis_direct_messages',filter:'recipient_id=eq.'+userId},refresh)
      .on('postgres_changes',{event:'*',schema:'public',table:'tercis_contact_links'},refresh).subscribe();
    return()=>{alive=false;requestGuard.invalidate();window.clearInterval(timer);window.removeEventListener('focus',refresh);if(channel)void supabase.removeChannel(channel);};
  },[load,demoMode,active,userId,profile?.organization_id]);
  const count=unread+requests+quotes.length;
  return <><button type="button" className="notification-trigger" aria-label={'Notificações'+(count?': '+count+' por consultar':'')} onClick={()=>{setOpen(true);void load();}}><Bell size={18}/>{count>0&&<span>{count>99?'99+':count}</span>}</button>
    <WorkspaceDialog open={open} onClose={()=>setOpen(false)} title="Notificações" description="Mensagens por ler, contactos e propostas que precisam da tua atenção." size="lg" footer={<button disabled={loading} className="tercis-button tercis-button-neutral" onClick={()=>{void load();}}><RefreshCw size={14}/> Atualizar</button>}>
      {error&&<p role="alert" className="chat-error">{error}</p>}
      {loading&&!count?<p className="text-sm text-slate-500">A consultar…</p>:<div className="notification-list">
        {requests>0&&<button onClick={()=>{setOpen(false);onChat();}}><UserPlus size={19}/><span><strong>{requests} pedidos de contacto</strong><small>Abre os contactos nas mensagens para aceitar ou recusar.</small></span></button>}
        {messages.map(message=><button key={message.id} onClick={()=>{setOpen(false);onChat(message.sender_id);}}><MessageSquare size={19}/><span><strong>Nova mensagem</strong><small>{message.body||message.attachment_name||'Anexo privado'}</small></span><time>{new Date(message.created_at).toLocaleDateString('pt-PT')}</time></button>)}
        {unread>messages.length&&<button onClick={()=>{setOpen(false);onChat();}}>Ver as {unread} mensagens por ler</button>}
        {quotes.map(quote=><button key={quote.id} onClick={()=>{setOpen(false);onBudget(quote.id);}}><FileText size={19}/><span><strong>{quote.ref} · {quote.name}</strong><small>{quote.status==='pendente_aprovacao'?'A aguardar revisão':'Validade: '+new Date(quote.valid_until+'T12:00:00').toLocaleDateString('pt-PT')}</small></span></button>)}
        {!count&&!error&&<p className="text-sm text-slate-500 py-5">{demoMode?'As notificações de dados reais estão indisponíveis no modo demonstração.':'Tudo em dia. Não existem notificações pendentes.'}</p>}
      </div>}
    </WorkspaceDialog></>;
}
