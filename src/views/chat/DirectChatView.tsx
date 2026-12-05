import {IconButton} from '../../components/IconButton';
import {FileInput,Input,Textarea} from '../../components/Input';
import { Fragment,useCallback,useEffect,useRef,useState } from 'react';
import { ArrowLeft,Building2,Check,CheckCheck,Download,FileText,Info,Loader2,MessageCircle,Paperclip,Phone,Search,Send,ShieldCheck,Users,Video,X } from 'lucide-react';
import { useAuth } from '../../auth/context';
import {useOperationScope} from '../../hooks/useOperationScope';
import { supabase } from '../../lib/supabase';
import { CHAT_BUCKET,downloadChatFile,errorMessage,FILE_TYPES } from '../../lib/messaging';
import type { ChatContact,DirectMessage } from '../../lib/messaging';
import { ProfileImage } from '../../components/ProfileImage';
import { useCalls } from '../../auth/CallContext';
import { mergeMessages } from '../../lib/chatSync';
import { ChatContactsDialog } from '../../components/ChatContactsDialog';
import {readConversationPreviews} from '../../lib/messageSearch';
import {readChatDraft,writeChatDraft,clearSentChatDraft} from '../../lib/chatDrafts';
import {useUnsavedChanges} from '../../lib/unsavedChanges';
import {ConfirmActionDialog} from '../../components/ConfirmActionDialog';
import {WorkspaceDialog} from '../../components/WorkspaceDialog';

const PAGE_SIZE=50;
function dayLabel(value:string){return new Date(value).toLocaleDateString('pt-PT',{day:'numeric',month:'long',year:'numeric'});}
function previewTime(value:string){return new Date(value).toLocaleDateString('pt-PT')===new Date().toLocaleDateString('pt-PT')?new Date(value).toLocaleTimeString('pt-PT',{hour:'2-digit',minute:'2-digit'}):new Date(value).toLocaleDateString('pt-PT',{day:'2-digit',month:'short'});}
export function DirectChatView({onOpenTeam,initialPeerId,initialPeerRequest=0}:{onOpenTeam?:()=>void;initialPeerId?:string|null;initialPeerRequest?:number}) {
 const downloadScope=useOperationScope();
 const {profile,demoMode}=useAuth();const calls=useCalls();
 const [contacts,setContacts]=useState<ChatContact[]>([]);const [selected,setSelected]=useState<string|null>(null);
 const [draftFailures,setDraftFailures]=useState<Record<string,boolean>>({});
 const [draftWarning,setDraftWarning]=useState('');
 const [messages,setMessages]=useState<DirectMessage[]>([]);const [drafts,setDrafts]=useState<Record<string,string>>({});
 const [file,setFile]=useState<File|null>(null);const [query,setQuery]=useState('');
 const [scope,setScope]=useState<'all'|'internal'|'external'>('all');const [loading,setLoading]=useState(true);
 const [historyLoading,setHistoryLoading]=useState(false);const [more,setMore]=useState(false);
 const [olderLoading,setOlderLoading]=useState(false);
 const [messageQuery,setMessageQuery]=useState('');
 const [sending,setSending]=useState(false);const [error,setError]=useState('');const [connected,setConnected]=useState(false);
 const [previews,setPreviews]=useState<Record<string,DirectMessage>>({});
 const [contactsOpen,setContactsOpen]=useState(false);
 const [contextOpen,setContextOpen]=useState(false);
 const directorySearch=useRef<HTMLInputElement>(null);
 const recentKey=profile?.id&&profile.organization_id?`tercis:recent-chat:${profile.organization_id}:${profile.id}`:null;
 const [recentPeer,setRecentPeer]=useState<string|null>(()=>{try{return recentKey?sessionStorage.getItem(recentKey):null;}catch{return null;}});
 const [discard,setDiscard]=useState<{action:()=>void;kind:'leave'|'switch'|'remove'|'replace';cancel?:()=>void}|null>(null);
 const [contactRequests,setContactRequests]=useState(0);
 const endRef=useRef<HTMLDivElement>(null);const selectedRef=useRef(selected);selectedRef.current=selected;
 const inputRef=useRef<HTMLInputElement>(null);const request=useRef(0);const contactRequest=useRef(0);
 const olderRequest=useRef(0);const historyInitialized=useRef(false);
 const historyRef=useRef<HTMLDivElement>(null);
 const userId=profile?.id;
 const current=contacts.find(c=>c.id===selected);const draft=selected?drafts[selected]||'':'';
 const draftScope={userId:profile?.id??'',organizationId:profile?.organization_id??''};
 useEffect(()=>{
  if(!selected||!recentKey||demoMode||!current)return;
  setRecentPeer(selected);
  try{sessionStorage.setItem(recentKey,selected);}catch{/* The inbox also works without browser storage. */}
 },[selected,recentKey,demoMode,current]);
 function requestDiscard(action:()=>void,kind:'leave'|'switch'|'remove'|'replace',cancel?:()=>void){
  if(sending){setError('Aguarde a conclusão do envio antes de mudar de conversa.');cancel?.();return;}
  if(file||kind==='leave'&&Object.keys(draftFailures).some(peer=>draftFailures[peer]&&Boolean(drafts[peer])))setDiscard({action,kind,cancel});else action();
 }
 useUnsavedChanges(Boolean(file)||Object.keys(draftFailures).some(peer=>draftFailures[peer]&&Boolean(drafts[peer])),(resume,cancel)=>requestDiscard(resume,'leave',cancel));
 useEffect(()=>{
  if(!selected||demoMode||!profile?.organization_id||!profile.id)return;
  try {
   const recovered=readChatDraft(localStorage,{userId:profile.id,organizationId:profile.organization_id},selected);
   setDrafts(previous=>previous[selected]!==undefined?previous:{...previous,[selected]:recovered});
  }catch{setDraftFailures(previous=>({...previous,[selected]:true}));setDraftWarning('Não foi possível recuperar o rascunho deste dispositivo.');}
 },[selected,demoMode,profile?.id,profile?.organization_id]);
 function changeDraft(peer:string,body:string){
  setDrafts(previous=>({...previous,[peer]:body}));
  try{writeChatDraft(localStorage,draftScope,peer,body);setDraftFailures(previous=>({...previous,[peer]:false}));setDraftWarning('');}
  catch{setDraftFailures(previous=>({...previous,[peer]:true}));setDraftWarning('A cópia local da mensagem falhou. Mantenha esta página aberta até enviar ou copiar o texto.');}
 }
 const appliedPeer=useRef<string|null>(null);
 const contactsLoadedAt=useRef(0);
 useEffect(()=>{
  if(initialPeerId&&appliedPeer.current!==initialPeerId+':'+initialPeerRequest&&contacts.some(contact=>contact.id===initialPeerId)){
   appliedPeer.current=initialPeerId+':'+initialPeerRequest;setSelected(initialPeerId);
  }
 },[initialPeerId,initialPeerRequest,contacts]);

 const loadContacts=useCallback(async()=>{
  const token=++contactRequest.current;
  if(demoMode||!userId){setLoading(false);return;}
  try {
   const {data,error:failure}=await supabase.rpc('tercis_chat_contacts');if(failure)throw failure;
   if(token!==contactRequest.current)return;
   const rows=(data||[]) as ChatContact[];setContacts(rows);
   const {data:pending,error:pendingError}=await supabase.rpc('tercis_chat_contact_requests');
   if(token!==contactRequest.current)return;
   if(pendingError)throw pendingError;
   setContactRequests(((pending||[]) as {direction:string;status:string}[]).filter(r=>r.direction==='incoming'&&r.status==='pending').length);
   // Remove an open conversation immediately if its relationship was revoked.
   setSelected(previous=>previous&&rows.some(c=>c.id===previous)?previous:null);
   const index=await readConversationPreviews(supabase,userId,rows.map(row=>row.id));
   if(token!==contactRequest.current)return;
   setPreviews(index);contactsLoadedAt.current=Date.now();
  }catch(cause){if(token===contactRequest.current)setError(errorMessage(cause));}
  finally{if(token===contactRequest.current)setLoading(false);}
 },[demoMode,userId]);

 const loadHistory=useCallback(async(peer:string,before?:DirectMessage,scroll=true)=>{
  if(!userId)return;
  const counter=before?olderRequest:request;
  const token=++counter.current;if(before)setOlderLoading(true);else setHistoryLoading(true);
  try {
   let result=supabase.from('tercis_direct_messages').select('*')
    .in('sender_id',[userId,peer]).in('recipient_id',[userId,peer])
    .order('created_at',{ascending:false}).order('id',{ascending:false}).limit(PAGE_SIZE);
   if(messageQuery.trim())result=result.ilike('body','%'+messageQuery.trim().replace(/\\/g,'\\\\').replace(/[%_]/g,'\\$&')+'%');
   if(before)result=result.or(`created_at.lt.${before.created_at},and(created_at.eq.${before.created_at},id.lt.${before.id})`);
   const {data,error:failure}=await result;if(failure)throw failure;
   if(token!==counter.current||selectedRef.current!==peer)return;
   const rows=((data||[]) as DirectMessage[]).reverse();
   if(before||!historyInitialized.current)setMore(rows.length===PAGE_SIZE);
   if(!before)historyInitialized.current=true;
   setMessages(previous=>mergeMessages(previous,rows));
   if(!before&&scroll)window.requestAnimationFrame(()=>endRef.current?.scrollIntoView({block:'nearest'}));
  }catch(cause){if(token===counter.current)setError(errorMessage(cause));}
  finally{if(token===counter.current){if(before)setOlderLoading(false);else setHistoryLoading(false);}}
 },[userId,messageQuery]);

 useEffect(()=>{const counter=contactRequest;void loadContacts();return()=>{counter.current++;};},[loadContacts]);
 useEffect(()=>{
  historyInitialized.current=false;
  setOlderLoading(false);
  setMessages([]);setFile(null);setError('');setMore(false);setHistoryLoading(Boolean(selected));
  const timer=window.setTimeout(()=>{if(selected)void loadHistory(selected);},messageQuery?200:0);
  const counter=request,older=olderRequest;return()=>{window.clearTimeout(timer);counter.current++;older.current++;};
 },[selected,loadHistory,messageQuery]);
 useEffect(()=>{setMessageQuery('');},[selected]);
 useEffect(()=>{
  if(demoMode||!profile?.id)return;
  const channel=supabase.channel(`tercis-inbox:${profile.id}`)
   .on('postgres_changes',{event:'*',schema:'public',table:'tercis_direct_messages'},payload=>{
    const row=payload.new as DirectMessage;const peer=row.sender_id===profile.id?row.recipient_id:row.sender_id;
    if(!row.id)return;
    setPreviews(previous=>!previous[peer]||previous[peer].created_at<=row.created_at?{...previous,[peer]:mergeMessages(previous[peer]?[previous[peer]]:[],[row]).slice(-1)[0]}:previous);
    if(selectedRef.current===peer&&!messageQuery.trim()){const history=historyRef.current;const atBottom=history&&history.scrollHeight-history.scrollTop-history.clientHeight<120;setMessages(previous=>mergeMessages(previous,[row]));if(payload.eventType==='INSERT'&&atBottom)window.requestAnimationFrame(()=>endRef.current?.scrollIntoView({block:'nearest',behavior:'smooth'}));}
   }).subscribe(status=>{setConnected(status==='SUBSCRIBED');if(status==='SUBSCRIBED'){void loadContacts();if(selectedRef.current)void loadHistory(selectedRef.current,undefined,false);}});
  const onFocus=()=>{void loadContacts();if(selectedRef.current)void loadHistory(selectedRef.current,undefined,false);};
  window.addEventListener('focus',onFocus);
  const poll=window.setInterval(()=>{if(document.visibilityState==='visible'){if(Date.now()-contactsLoadedAt.current>30000)void loadContacts();if(selectedRef.current)void loadHistory(selectedRef.current,undefined,false);}},5000);
  return()=>{window.clearInterval(poll);void supabase.removeChannel(channel);window.removeEventListener('focus',onFocus);};
 },[profile?.id,demoMode,loadContacts,loadHistory,messageQuery]);

 // A receipt means the received bubble entered the visible conversation while
 // this window had focus; merely loading history in a background tab is not a read.
 useEffect(()=>{
  if(!selected||!userId||demoMode||calls.busy||!historyRef.current)return;
  const peer=selected;let alive=true;let timer:number|undefined;let writing=false;
  const visible=new Set<string>();const pending=new Set(messages.filter(m=>m.sender_id===peer&&m.recipient_id===userId&&!m.read_at).map(m=>m.id));
  if(!pending.size)return;
  async function flush(){
   if(!alive||writing||document.visibilityState!=='visible'||!document.hasFocus())return;
   const ids=[...visible].filter(id=>pending.has(id)).slice(0,100);if(!ids.length)return;
   writing=true;
   try{
    const {data,error:failure}=await supabase.rpc('tercis_mark_direct_messages_read',{p_peer:peer,p_message_ids:ids});
    if(failure||!alive)return;
    const receipts=new Map(((data||[]) as {id:string;read_at:string}[]).map(r=>[r.id,r.read_at]));
    ids.forEach(id=>pending.delete(id));
    if(selectedRef.current===peer)setMessages(previous=>previous.map(m=>receipts.has(m.id)?{...m,read_at:receipts.get(m.id)!}:m));
    setPreviews(previous=>previous[peer]&&receipts.has(previous[peer].id)?{...previous,[peer]:{...previous[peer],read_at:receipts.get(previous[peer].id)!}}:previous);
   }catch{/* Retry on the next visible history update or focus event. */}finally{writing=false;}
  }
  const schedule=()=>{window.clearTimeout(timer);timer=window.setTimeout(()=>{void flush();},120);};
  const observer=new IntersectionObserver(entries=>{for(const entry of entries){const id=(entry.target as HTMLElement).dataset.messageId;if(id){if(entry.isIntersecting)visible.add(id);else visible.delete(id);}}schedule();},{root:historyRef.current,threshold:0.01});
  historyRef.current.querySelectorAll<HTMLElement>('[data-message-id]').forEach(el=>{if(el.dataset.messageId&&pending.has(el.dataset.messageId))observer.observe(el);});
  window.addEventListener('focus',schedule);document.addEventListener('visibilitychange',schedule);
  return()=>{alive=false;observer.disconnect();window.clearTimeout(timer);window.removeEventListener('focus',schedule);document.removeEventListener('visibilitychange',schedule);};
 },[selected,userId,messages,demoMode,calls.busy]);

 async function send() {
  if(!current||!profile||sending||(!draft.trim()&&!file))return;
  const recipient=current.id;const text=draft;const attachment=file;let path:string|null=null;let committed=false;
  setSending(true);setError('');
  try {
   if(attachment){
    if(!FILE_TYPES.includes(attachment.type)||attachment.size>10*1024*1024)throw new Error('Envia PDF, JPG, PNG, WebP ou TXT até 10 MB.');
    path=`${profile.id}/${recipient}/${crypto.randomUUID()}/${attachment.name.replace(/[^a-zA-Z0-9._-]/g,'_').slice(-100)||'ficheiro'}`;
    const {error:uploadError}=await supabase.storage.from(CHAT_BUCKET).upload(path,attachment,{contentType:attachment.type,upsert:false});if(uploadError)throw uploadError;
   }
   const {error:failure}=await supabase.rpc('tercis_send_direct_message',{p_recipient:recipient,p_body:text,p_attachment_path:path,p_attachment_name:attachment?.name||null,p_attachment_type:attachment?.type||null});
   if(failure)throw failure;committed=true;setMessageQuery('');
   setDrafts(previous=>previous[recipient]===text?{...previous,[recipient]:''}:previous);
   try{clearSentChatDraft(localStorage,draftScope,recipient,text);}catch{setDraftFailures(previous=>({...previous,[recipient]:true}));setDraftWarning('Mensagem enviada. Não foi possível limpar o rascunho deste dispositivo.');}
   if(selectedRef.current===recipient){setFile(previous=>previous===attachment?null:previous);void loadHistory(recipient);}
   void loadContacts();
  }catch(cause){
   if(selectedRef.current===recipient)setError(errorMessage(cause));
   if(path&&!committed)await supabase.storage.from(CHAT_BUCKET).remove([path]);
  }finally{setSending(false);}
 }
 function chooseFile(candidate?:File){
  if(!candidate)return;
  if(!FILE_TYPES.includes(candidate.type)||candidate.size>10*1024*1024){setError('Envia PDF, JPG, PNG, WebP ou TXT até 10 MB.');return;}
  requestDiscard(()=>{setFile(candidate);setError('');},'replace');
 }
 const unread=(id:string)=>Boolean(previews[id]&&previews[id].sender_id!==userId&&!previews[id].read_at);
 const filtered=contacts.filter(c=>(scope==='all'||scope==='internal'&&!c.external||scope==='external'&&c.external)&&`${c.full_name} ${c.organization_name}`.toLocaleLowerCase('pt-PT').includes(query.toLocaleLowerCase('pt-PT')))
  .sort((a,b)=>(previews[b.id]?.created_at||'').localeCompare(previews[a.id]?.created_at||''));
 const recent=contacts.filter(c=>previews[c.id]).sort((a,b)=>previews[b.id].created_at.localeCompare(previews[a.id].created_at)).slice(0,3);
 const resume=contacts.find(contact=>contact.id===recentPeer);
 const attachments=messages.filter(message=>message.attachment_path);
 const emptyInbox=!loading&&!error&&contacts.length===0;
 return <div className={'direct-chat '+(emptyInbox?'is-empty-inbox':current?'has-conversation':'is-idle')}>
  <ConfirmActionDialog open={discard!==null} busy={sending} title={file?'Descartar anexo por enviar?':'Sair sem guardar a mensagem?'} description={file?'Este ficheiro ainda não foi enviado e será retirado desta conversa.':'A cópia local falhou. Copie ou envie o texto antes de sair para o preservar.'} confirmLabel={discard?.kind==='replace'?'Substituir anexo':discard?.kind==='remove'?'Retirar anexo':'Descartar e continuar'} danger onClose={()=>{discard?.cancel?.();setDiscard(null);}} onConfirm={()=>{if(sending)return;const action=discard?.action;setDiscard(null);setFile(null);action?.();}}><p>{file?.name||'O texto não guardado pode perder-se ao sair.'}</p><p className="mt-2">Cancelar mantém a conversa e o anexo atuais.</p></ConfirmActionDialog>
  <ChatContactsDialog open={contactsOpen} onClose={()=>setContactsOpen(false)} onChanged={loadContacts}/>
  <WorkspaceDialog open={contextOpen&&Boolean(current)} onClose={()=>setContextOpen(false)} title="Informação da conversa" description={current?.organization_name} icon={<Info size={20}/>} eyebrow="Contacto autorizado" size="lg" presentation="drawer" className="chat-context-dialog">
    {current&&<div className="chat-context"><div className="chat-context-identity"><ProfileImage path={current.avatar_url} name={current.full_name}/><div><h3>{current.full_name}</h3><p>{current.job_title||'Contacto da empresa'}</p></div></div><dl><div><dt>Empresa</dt><dd>{current.organization_name}</dd></div><div><dt>Ligação</dt><dd>{current.external?'Empresa parceira':'A tua empresa'}</dd></div></dl><section><h3><Paperclip size={17}/> Ficheiros da conversa</h3>{attachments.length?<ul>{attachments.map(message=><li key={message.id}><button type="button" className="chat-context-file" onClick={()=>{const isCurrent=downloadScope.capture();void downloadChatFile(message,isCurrent).catch(cause=>{if(isCurrent())setError(errorMessage(cause));});}}><FileText size={20}/><span><strong>{message.attachment_name||'Ficheiro partilhado'}</strong><time dateTime={message.created_at}>{dayLabel(message.created_at)}</time></span><Download size={16}/></button></li>)}</ul>:<p className="chat-context-empty">Ainda não existem ficheiros no histórico aberto.</p>}</section><p className="chat-context-privacy"><ShieldCheck size={17}/> Apenas os dois participantes têm acesso a esta conversa e aos seus anexos.</p></div>}
  </WorkspaceDialog>
  <aside className={`chat-directory ${selected?'chat-mobile-hide':''}`}>
   <div className="chat-directory-heading"><div><h2>A tua caixa de entrada</h2><p>{contacts.length} contactos disponíveis</p></div></div>
   <button type="button" className="chat-add-contact" disabled={demoMode} onClick={()=>setContactsOpen(true)}><Users size={16}/> Contactos e pedidos{contactRequests>0&&<strong className="chat-contact-count">{contactRequests}</strong>}</button>
   <label className="chat-search"><Search size={18}/><Input bare ref={directorySearch} type="search" placeholder="Procurar pessoa ou empresa" aria-label="Procurar contactos" value={query} onChange={e=>setQuery(e.target.value)}/></label>
   <div className="chat-filters" role="group" aria-label="Filtrar contactos">{([['all','Todos'],['internal','Equipa'],['external','Parceiros']] as const).map(([value,label])=><button key={value} aria-pressed={scope===value} onClick={()=>setScope(value)}>{label}</button>)}</div>
   <div className="chat-contacts">
    {loading?<p className="chat-placeholder" role="status">A carregar contactos…</p>:filtered.length===0?<div className="chat-placeholder"><Users size={28}/><strong>{query||scope!=='all'?'Nenhum contacto neste filtro':'Ainda sem contactos'}</strong><p>{query||scope!=='all'?'Altera a pesquisa ou escolhe outro filtro.':'Os colegas ativos aparecem aqui. Para conversar com outra empresa, um administrador deve aceitar a ligação em Clientes e fornecedores.'}</p></div>:
     filtered.map(contact=><button key={contact.id} type="button" aria-current={selected===contact.id?'true':undefined} onClick={()=>{if(selected!==contact.id)requestDiscard(()=>setSelected(contact.id),'switch');}} className={`chat-contact ${selected===contact.id?'is-selected':''}`}>
      <ProfileImage path={contact.avatar_url} name={contact.full_name}/><span className="chat-contact-copy"><strong>{contact.full_name}</strong><span>{contact.external?<Building2 size={12}/>:<Users size={12}/>} {contact.organization_name}</span><small>{previews[contact.id]?.sender_id===userId&&<CheckCheck size={12} aria-label={previews[contact.id].read_at?'Vista':'Enviada'}/>} {previews[contact.id]?.body|| (previews[contact.id]?.attachment_name?`Anexo: ${previews[contact.id].attachment_name}`:contact.job_title||'Iniciar conversa')}</small></span><span className="chat-contact-meta">{previews[contact.id]&&<time dateTime={previews[contact.id].created_at}>{previewTime(previews[contact.id].created_at)}</time>}{unread(contact.id)&&<span className="chat-unread-dot" aria-label="Mensagem por ler"/>}</span>
     </button>)}
   </div>
   <div className="chat-connection"><span className={connected?'is-connected':''}/>{demoMode?'Disponível na conta real':connected?'Mensagens em tempo real':'A ligar às mensagens…'}</div>
  </aside>
  <section className={`chat-conversation ${!selected&&!emptyInbox?'chat-mobile-hide':''}`}>
   {current?<>
    <header className="chat-conversation-heading"><button className="chat-icon-button md:hidden" aria-label="Voltar aos contactos" onClick={()=>requestDiscard(()=>setSelected(null),'switch')}><ArrowLeft size={20}/></button><ProfileImage path={current.avatar_url} name={current.full_name}/><div className="min-w-0 flex-1"><h2>{current.full_name}</h2><p>{current.organization_name} · {current.external?'Empresa parceira':'A tua empresa'}</p></div>
     <IconButton className="chat-icon-button" tooltip={calls.available?'Chamada de voz':'A aguardar ligação às chamadas'} label="Iniciar chamada de voz" disabled={!calls.available||calls.busy} onClick={()=>{void calls.start(current,'audio');}}><Phone size={20}/></IconButton>
     <IconButton className="chat-icon-button" tooltip="Videochamada" label="Iniciar videochamada" disabled={!calls.available||calls.busy} onClick={()=>{void calls.start(current,'video');}}><Video size={21}/></IconButton>
     <IconButton className="chat-icon-button" label="Informação da conversa" tooltip="Informação e ficheiros" aria-expanded={contextOpen} onClick={()=>setContextOpen(true)}><Info size={20}/></IconButton>
    </header>
    <label className="chat-search"><Search size={16}/><Input bare type="search" maxLength={100} aria-label="Pesquisar todo o histórico da conversa" placeholder="Pesquisar mensagens, incluindo antigas…" value={messageQuery} onChange={event=>setMessageQuery(event.target.value)}/></label>
    <div ref={historyRef} className="chat-history" role="log" aria-label="Histórico da conversa" aria-live="polite">
     <div className="chat-history-intro"><span>Uma conversa, trabalho em conjunto.</span><p>As mensagens e os ficheiros são partilhados apenas entre os dois participantes.</p></div>
     {messageQuery.trim()&&!historyLoading&&!messages.length&&<p role="status">Sem mensagens encontradas neste histórico.</p>}
     {more&&<button type="button" className="chat-load-more" disabled={historyLoading||olderLoading} onClick={()=>{void loadHistory(current.id,messages[0]);}}>Carregar mensagens anteriores</button>}
     {historyLoading&&messages.length===0?<p className="chat-placeholder" role="status">A carregar mensagens…</p>:messages.map((message,index)=><Fragment key={message.id}>{(index===0||dayLabel(messages[index-1].created_at)!==dayLabel(message.created_at))&&<div className="chat-day-divider"><time dateTime={message.created_at.slice(0,10)}>{dayLabel(message.created_at)}</time></div>}<article data-message-id={message.id} className={`chat-message ${message.sender_id===profile?.id?'is-own':''}`}>
      <div className="chat-message-bubble">{message.body&&<p>{message.body}</p>}{message.attachment_path&&<button type="button" className="chat-attachment" onClick={()=>{const isCurrent=downloadScope.capture();void downloadChatFile(message,isCurrent).catch(cause=>{if(isCurrent())setError(errorMessage(cause));});}}><FileText size={24}/><span><strong>{message.attachment_name}</strong><small>Descarregar ficheiro</small></span><Download size={18}/></button>}</div>
      <div className="chat-message-meta"><time dateTime={message.created_at}>{new Date(message.created_at).toLocaleString('pt-PT',{day:'2-digit',month:'short',hour:'2-digit',minute:'2-digit'})}</time>{message.sender_id===profile?.id&&<span className={`chat-read-receipt ${message.read_at?'is-read':''}`} title={message.read_at?`Vista em ${new Date(message.read_at).toLocaleString('pt-PT')}`:'Mensagem enviada'}>{message.read_at?<CheckCheck size={14}/>:<Check size={13}/>} {message.read_at?'Visto':'Enviada'}</span>}</div>
     </article></Fragment>)}<div ref={endRef}/>
    </div>
    <form className="chat-composer" onSubmit={e=>{e.preventDefault();void send();}} onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();chooseFile(e.dataTransfer.files[0]);}}>
     {draftWarning&&<p role="alert" className="chat-error">{draftWarning}</p>}
   {error&&<p className="chat-error" role="alert">{error}</p>}
     {file&&<div className="chat-file-selection"><FileText size={18}/><span>{file.name} · {(file.size/1024).toFixed(0)} KB</span><button type="button" aria-label="Retirar anexo" onClick={()=>requestDiscard(()=>setFile(null),'remove')} disabled={sending}><X size={17}/></button></div>}
     <div className="chat-composer-row"><FileInput ref={inputRef} type="file" aria-label="Ficheiro a anexar à mensagem" className="sr-only" tabIndex={-1} accept={FILE_TYPES.join(',')} onChange={e=>{chooseFile(e.target.files?.[0]);e.target.value='';}}/>
      <button type="button" disabled={sending} className="chat-icon-button" aria-label="Anexar ficheiro" onClick={()=>inputRef.current?.click()}><Paperclip size={21}/></button>
      <Textarea bare aria-label="Mensagem" placeholder="Escreve uma mensagem…" rows={2} maxLength={4000} disabled={demoMode} value={draft} onChange={e=>changeDraft(current.id,e.target.value)} onKeyDown={e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.nativeEvent.isComposing){e.preventDefault();void send();}}}/>
      <button type="submit" aria-label="Enviar mensagem" disabled={sending||(!draft.trim()&&!file)||demoMode} className="chat-send">{sending?<Loader2 size={20} className="animate-spin"/>:<Send size={20}/>}</button>
     </div><div className="chat-composer-hint"><span>Enter para enviar · Shift + Enter para nova linha</span><span>{draft.length}/4000</span></div>
    </form>
   </>:<div className="chat-welcome"><div className="chat-welcome-art" aria-hidden="true"><span><MessageCircle size={32}/></span><i><Paperclip size={19}/></i><i><Users size={20}/></i></div><span className="tercis-eyebrow">A tua caixa de entrada</span><h2>{contacts.length?'Escolhe uma conversa.':'O trabalho começa em equipa.'}</h2><p>{contacts.length?'Mensagens, ficheiros e decisões, reunidos com as pessoas certas.':'Os colegas ativos e as ligações aceites entre empresas ficam disponíveis aqui.'}</p>{resume&&<button type="button" className="tercis-button tercis-button-primary chat-resume" onClick={()=>setSelected(resume.id)}><MessageCircle size={16}/> Continuar com {resume.full_name}</button>}{recent.length>0&&<div className="chat-recent-contacts"><h3>Conversas recentes</h3>{recent.map(contact=><button type="button" key={contact.id} onClick={()=>setSelected(contact.id)}><ProfileImage path={contact.avatar_url} name={contact.full_name}/><span><strong>{contact.full_name}</strong><small>{contact.organization_name}</small></span><MessageCircle size={17}/></button>)}</div>}{!loading&&<div className="chat-start-actions"><button type="button" disabled={demoMode} className={'tercis-button '+(!contacts.length?'tercis-button-primary':'tercis-button-neutral')} onClick={()=>{if(contacts.length){directorySearch.current?.focus();}else setContactsOpen(true);}}><Users size={17}/>{contacts.length?'Procurar contacto':'Contactos e pedidos'}</button>{!contacts.length&&onOpenTeam&&['admin','company_admin'].includes(profile?.role||'')&&<button type="button" className="tercis-button tercis-button-neutral" onClick={onOpenTeam}>Gerir colegas e convites</button>}</div>}<p className="chat-welcome-privacy"><ShieldCheck size={15}/> Visível apenas aos participantes.</p>{error&&<p role="alert" className="chat-error">{error}</p>}</div>}
  </section>
 </div>;
}
