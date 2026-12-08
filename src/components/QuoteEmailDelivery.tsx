import { useCallback, useEffect, useRef, useState } from 'react';
import { Mail } from 'lucide-react';
import { useAuth } from '../auth/context';
import { supabase } from '../lib/supabase';
import type { Budget } from '../types';
import {WorkspaceDialog} from './WorkspaceDialog';
import {Input,Textarea,Checkbox} from './Input';
import {FormField} from './FormLayout';
import {QuotePreview} from './QuotePreview';
import {useStudio} from '../quotation/useStudio';
import {quoteEmailEnabled} from '../lib/features';
import {useAutomaticRead} from '../hooks/useWorkspaceSync';
import {createRequestGuard} from '../lib/requestGuard';

type Delivery = {
  id: string;
  recipient_email: string;
  state: string;
  created_at: string;
  delivered_at: string | null;
  last_error: string | null;
};
const STATUS: Record<string,string> = {
  queued:'Na fila — por enviar',
  processing:'A processar',
  accepted:'Aceite pelo fornecedor (entrega não confirmada)',
  delivered:'Entregue ao servidor de email do destinatário',
  bounced:'Devolvido pelo destinatário',
  failed:'Falha na tentativa de envio',
};
export function QuoteEmailDelivery({ budget }: { budget: Budget }) {
  const { profile, demoMode } = useAuth();
  const [events,setEvents] = useState<Delivery[]>([]);
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState('');
  const [notice,setNotice] = useState('');
  const [confirmedRecipient,setConfirmedRecipient] = useState('');
  const [subject,setSubject]=useState(''),[message,setMessage]=useState(''),[reviewed,setReviewed]=useState(false);
  const studio=useStudio();
  const reads=useRef(createRequestGuard());
  const manager = Boolean(!demoMode && profile?.active
    && ['admin','company_admin'].includes(profile.role));

  const load = useCallback(async () => {
    if (!manager) return;
    const request=reads.current.begin();
    const {data,error:failure}=await supabase.from('quote_email_outbox')
      .select('id,recipient_email,state,created_at,delivered_at,last_error')
      .eq('budget_id',budget.id).order('created_at',{ascending:false}).limit(5);
    if(!reads.current.isCurrent(request))return;
    if (failure) setError(failure.message);
    else {setEvents((data||[]) as Delivery[]);setError('');}
  },[budget.id,manager]);
  useEffect(()=>{const guard=reads.current;setEvents([]);void load();return()=>{guard.invalidate();};},[load]);
  useAutomaticRead(JSON.stringify([budget.id,profile?.id,profile?.organization_id]),load,manager,()=>!busy&&!confirmedRecipient);

  function promptDelivery() {
    if (!manager || busy || budget.archived_at || budget.status!=='enviado' || !budget.version) return;
    const recipient=(budget.company?.email||'').trim().toLowerCase();
    if(!recipient){setError('A ficha da empresa não tem email. Atualize-a antes de enviar.');return;}
    setError('');
    setSubject('Proposta '+budget.ref+' — Tercis');setMessage('');setReviewed(false);
    setConfirmedRecipient(recipient);
  }

  async function requestDelivery() {
    const recipient=confirmedRecipient;
    if (!quoteEmailEnabled || !manager || !reviewed || !recipient || recipient!==(budget.company?.email||'').trim().toLowerCase()
      || busy || budget.archived_at || budget.status!=='enviado' || !budget.version) return;
    setBusy(true); setError(''); setNotice('');
    try {
      if(!subject.trim()||subject.trim().length>200||/[\r\n]/.test(subject)||message.length>5000)throw Error('Verifique o assunto e a mensagem.');
      const {error:failure}=await supabase.rpc(studio.available?'tercis_queue_studio_email':'tercis_queue_quote_email',{
        p_budget_id:budget.id,p_expected_version:budget.version,
        p_confirmed_recipient:recipient,
        ...(studio.available?{p_subject:subject.trim(),p_message:message}:{}),
      });
      if (failure) throw failure;
      setConfirmedRecipient('');
      setNotice('Pedido registado. O estado «Entregue» só será mostrado após confirmação do fornecedor.');
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Não foi possível preparar o envio.');
    } finally {setBusy(false);}
  }

  if (!manager) return null;
  return <section className="tercis-card p-4 space-y-3">
    <div className="flex items-center justify-between gap-2 flex-wrap">
      <h2 className="font-semibold text-ink flex items-center gap-2">
        <Mail size={17}/> Email ao cliente
      </h2>
    </div>
    <p className="text-xs text-muted">A publicação no portal não significa que o email foi entregue.</p>
    {!quoteEmailEnabled&&<p role="status" className="text-xs text-muted">O envio de email ainda não está configurado. A proposta continua disponível no portal.</p>}
    <p className="text-xs text-muted">
      Destinatário confirmado na ficha da empresa: <strong>{budget.company?.email || 'Não definido'}</strong>.
    </p>
    {budget.client_email && budget.company?.email &&
      budget.client_email.trim().toLowerCase()!==budget.company.email.trim().toLowerCase() &&
      <p role="alert" className="text-xs text-warning-ink">
        O email de contacto do orçamento é diferente do email comercial da empresa.
        O envio utiliza apenas o email da ficha da empresa.
      </p>}
    <button type="button" className="tercis-button tercis-button-primary"
      disabled={busy || studio.loading || budget.status!=='enviado' || Boolean(budget.archived_at)}
      onClick={promptDelivery}>
      <Mail size={15}/>{busy?'A registar…':'Preparar email'}
    </button>
    {error && <p role="alert" className="text-xs text-danger-ink">{error}</p>}
    {notice && <p role="status" className="text-xs text-success-ink">{notice}</p>}
    {!events.length ? <p className="text-xs text-muted">Sem envios registados.</p> :
      <ul className="divide-y divide-border">
        {events.map(item=><li key={item.id} className="text-xs py-2 space-y-1">
          <p className="font-semibold break-all">{item.recipient_email}</p>
          <p>{STATUS[item.state] || item.state}</p>
          <p>{new Date(item.created_at).toLocaleString('pt-PT')}{item.delivered_at?' · Entrega confirmada: '+new Date(item.delivered_at).toLocaleString('pt-PT'):''}</p>
          {item.last_error && <p className="text-danger-ink">{item.last_error}</p>}
        </li>)}
      </ul>}
    <WorkspaceDialog open={Boolean(confirmedRecipient)} busy={busy} title="Preparar envio da proposta" description="Reveja o destinatário, a versão publicada e a mensagem antes de colocar o pedido na fila." size="lg" icon={<Mail size={22}/>} className="qs-email-composer" onClose={()=>setConfirmedRecipient('')}
      footer={<><button type="button" className="tercis-button tercis-button-neutral" disabled={busy} onClick={()=>setConfirmedRecipient('')}>Cancelar</button><button type="button" className="tercis-button tercis-button-primary" disabled={busy||!quoteEmailEnabled||!reviewed||!subject.trim()} onClick={()=>void requestDelivery()}>{busy?'A registar…':'Confirmar e colocar na fila'}</button></>}>
      <p className="qs-email-version">Proposta <strong>{budget.ref}</strong> · versão publicada <strong>{budget.version}</strong></p>
      <FormField label="Destinatário da ficha do cliente"><Input type="email" value={confirmedRecipient} readOnly/></FormField>
      {studio.available&&<><FormField label="Assunto"><Input maxLength={200} value={subject} onChange={e=>{setSubject(e.target.value);setReviewed(false);}}/></FormField><FormField label="Mensagem"><Textarea rows={4} maxLength={5000} value={message} onChange={e=>{setMessage(e.target.value);setReviewed(false);}} placeholder="Mensagem que acompanha a proposta comercial…"/></FormField></>}
      <div className="qs-email-attachments"><strong>Documentos incluídos</strong><p>A proposta comercial é apresentada no corpo do email e fica acessível no portal. Os anexos técnicos internos não são enviados.</p></div>
      <details className="qs-email-preview" tabIndex={0}><summary>Rever proposta comercial</summary><QuotePreview budget={budget} customer={budget.company}/></details>
      <label className="qs-email-confirm"><Checkbox checked={reviewed} onChange={e=>setReviewed(e.target.checked)}/> Confirmei o destinatário e a versão da proposta.</label>
      {!quoteEmailEnabled&&<p role="status" className="qs-warning">O envio ainda não está configurado. É necessário configurar o fornecedor e o remetente antes de colocar emails na fila.</p>}
      {error&&<p role="alert" className="qs-danger">{error}</p>}
      <p className="qs-email-note">A entrega só será confirmada após resposta do fornecedor de email.</p>
    </WorkspaceDialog>
  </section>;
}
