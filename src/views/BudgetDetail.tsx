import {CustomerConfiguration} from '../quotation/CustomerConfiguration';
import {PageHeader} from '../components/Layout';
import {Textarea} from '../components/Input';
import { useEffect,useRef,useState } from 'react';
import { ArrowLeft, FileText, PackageOpen, ShieldCheck } from 'lucide-react';
import { useAuth } from '../auth/context';
import { StatusBadge } from '../components/StatusBadge';
import { BudgetAttachments } from '../components/BudgetAttachments';
import { ConfirmActionDialog } from '../components/ConfirmActionDialog';
import { QuoteEmailDelivery } from '../components/QuoteEmailDelivery';
import { isClientUser,nextBudgetStatuses, STATUS_LABELS } from '../domain/workflow';
import {QuoteHistory} from '../components/QuoteHistory';
import {QuotePanelsDetails} from '../components/QuotePanels';
import { calcItem, formatCurrency, formatUnitPrice, grandTotal, totalWithTax } from '../calc';
import { WorkspaceEmptyState } from '../components/WorkspacePrimitives';
import { formatDatePt } from '../lib/formatDate';
import type { Budget, BudgetStatus } from '../types';
import {CommercialDocumentDetails} from '../components/CommercialDocumentFields';
import {StudioHistory} from '../quotation/StudioHistory';
import {useStudio} from '../quotation/useStudio';
import {hasPermission} from '../domain/workflow';
import {supabase} from '../lib/supabase';
import {addCents} from '../domain/decimal';

function AuthorizedFinancialSummary({budget}:{budget:Budget}){
 const {profile,demoMode}=useAuth();const key=JSON.stringify([budget.id,budget.version,profile?.id,profile?.organization_id,profile?.role,profile?.permissions]);
 const [state,setState]=useState<{key:string;net:number;costs:number;profit:number;margin:number|null}|null>(null);
 const authorized=!demoMode&&hasPermission(profile,'view_reports')&&!isClientUser(profile);
 const incomplete=Boolean(budget.items?.some(i=>i.price_pending));
 useEffect(()=>{let alive=true;if(!authorized||incomplete)return;void Promise.resolve(supabase.rpc('tercis_industrial_financials',{p_budget_id:budget.id})).then(({data,error})=>{
  if(alive&&!error&&data&&[data.net,data.costs,data.profit].every(n=>typeof n==='number'&&Number.isFinite(n))&&data.net>=0&&data.costs>=0&&addCents([data.net,-data.costs])===data.profit&&(data.margin===null||typeof data.margin==='number'&&Number.isFinite(data.margin)))setState({key,...data});
 });return()=>{alive=false;};
 // eslint-disable-next-line react-hooks/exhaustive-deps
 },[key,authorized,incomplete]);
 if(authorized&&incomplete)return <p className="text-xs text-muted">Rentabilidade indisponível: existem preços por confirmar.</p>;
 if(!authorized||state?.key!==key)return null;
 return <section className="tercis-card p-4 space-y-3"><h2 className="tercis-card-title">Rentabilidade estimada · interna</h2><dl className="quote-detail-meta">{[['Venda sem IVA',formatCurrency(state.net)],['Custo',formatCurrency(state.costs)],['Lucro bruto',formatCurrency(state.profit)],['Margem',state.margin==null?'—':state.margin.toLocaleString('pt-PT',{maximumFractionDigits:2})+'%']].map(([label,value])=><div key={label} className="flex justify-between gap-3 text-xs"><dt>{label}</dt><dd>{value}</dd></div>)}</dl></section>;
}

function InternalHistory({budget}:{budget:Budget}){
  const studio=useStudio();
  return studio.available?<StudioHistory budget={budget} available demo={false}/>:<QuoteHistory budgetId={budget.id} version={budget.version} status={budget.status}/>;
}

type Props={
  budget:Budget;onBack:()=>void;onTransition?:(status:BudgetStatus,reason?:string,selections?:Record<string,string>)=>Promise<void>;transitionBusy?:boolean;readOnly?:boolean;embedded?:boolean;workflow?:boolean;responsibleName?:string;
};

export function BudgetDetail({budget:originalBudget,onBack,onTransition,transitionBusy=false,readOnly=false,embedded=false,workflow=false,responsibleName}:Props) {
  const [configuration,setConfiguration]=useState<{quote:Budget|null;choices:Record<string,string>|undefined;pending:boolean}>({quote:null,choices:undefined,pending:false});
  useEffect(()=>setConfiguration({quote:null,choices:undefined,pending:false}),[originalBudget.id,originalBudget.version,originalBudget.status]);
  const budget=configuration.quote??originalBudget;
  const {profile,demoMode} = useAuth();
  const showAttachments = !demoMode && Boolean(profile?.active && budget.organization_id &&
    (profile.role==='admin'||profile.role==='company_admin'||
      (profile.role==='collaborator'&&profile.collaborator_type==='internal')));
  const showDelivery = !readOnly && !demoMode && !budget.is_example && !budget.archived_at && Boolean(profile?.active &&
    (profile.role==='admin'||profile.role==='company_admin'));
  const [error,setError]=useState('');
  const [pendingStatus,setPendingStatus]=useState<BudgetStatus|null>(null);
  const [pendingDocument,setPendingDocument]=useState<{id:string;version:number|undefined}|null>(null);
  const [changing,setChanging]=useState(false);
  const [reason,setReason]=useState('');
  const changingRef=useRef(false),mounted=useRef(true);
  useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;};},[]);
  const portal=isClientUser(profile);
  const allowed=nextBudgetStatuses(profile,budget.status)
    .filter(() => !budget.archived_at&&!budget.is_example)
    .filter(to => !(['aceite','rejeitado','pedido_alteracoes'].includes(to) && budget.can_respond === false));
  const lines=(budget.items||[]).map(calcItem);
  const net=grandTotal(lines);
  const gross=totalWithTax(budget,lines);
  const contactFields=[
    ['Empresa',budget.company?.name],['Identificação fiscal',budget.company?.tax_id],['Morada',budget.company?.address],['Localidade',budget.company?.city],['Contacto',budget.client_contact],['Email',budget.client_email||budget.company?.email],['Telefone',budget.company?.phone],['Setor',budget.sector],
  ].filter(([,value])=>Boolean(value));
  const hasCommercialData=Object.values(budget.commercial_document??{}).some(value=>value?.trim());
  async function applyStatus(){
    if(readOnly&&!workflow||!onTransition||!pendingStatus||changingRef.current||transitionBusy)return;
    if(!allowed.includes(pendingStatus)){setError('Esta resposta já não está disponível. Atualize a proposta antes de continuar.');return;}
    changingRef.current=true;setChanging(true);setError('');
    try {
      if(pendingDocument?.id!==budget.id||pendingDocument.version!==budget.version)
        throw new Error('A versão da proposta mudou. Feche a confirmação e reveja o documento antes de responder.');
      if(['rejeitado','pedido_alteracoes'].includes(pendingStatus)&&!reason.trim())throw new Error('Indique o motivo da resposta.');
      await onTransition(pendingStatus,reason,pendingStatus==='aceite'?configuration.choices:undefined);
      if(mounted.current){setPendingStatus(null);setReason('');}
    } catch(reason){
      if(mounted.current)setError(reason instanceof Error?reason.message:'Não foi possível mudar o estado.');
    } finally {changingRef.current=false;if(mounted.current)setChanging(false);}
  }
  return <div className={embedded?'budget-consultation quote-detail space-y-4':'tercis-page quote-detail space-y-4'}>
    {budget.is_example&&<div className="example-record-notice"><FileText size={18}/><span>Demonstração · empresa fictícia e valores ilustrativos. Este orçamento não pode ser enviado.</span></div>}
    <PageHeader className="tercis-head quote-detail-header">
      <div className="quote-detail-identity"><p className="tercis-eyebrow">Tercis / Orçamentos / {budget.ref}</p>
        <h1 className="tercis-title">{budget.name||'Orçamento'}</h1>
        <p className="tercis-subtitle">Visualização de consulta · versão {budget.version||1}</p></div>
      <div className="flex items-center gap-2 flex-wrap">
        <StatusBadge status={budget.status}/>
        {!embedded&&<button onClick={onBack} className="tercis-button tercis-button-neutral"><ArrowLeft size={15}/> Voltar</button>}
      </div>
    </PageHeader>

    {budget.can_respond === false && budget.status==='enviado' && <p role="status" className="rounded-xl border border-warning-border bg-warning-soft p-3 text-xs text-warning-ink">Esta versão já não está disponível para resposta. Consulte a proposta mais recente e confirme a validade.</p>}
    {error && <p role="alert" className="bg-danger-soft border border-danger-border text-danger-ink text-xs p-3 rounded-xl">{error}</p>}
    {portal&&!readOnly&&onTransition&&<section className="tercis-card p-4 space-y-3 quote-detail-response" aria-label="Responder à proposta"><h2 className="tercis-card-title">Responder à proposta</h2>{allowed.length?<><p className="text-sm text-muted">Reveja a proposta ou exporte o PDF antes de responder. A resposta fica registada no histórico.</p><div className="flex flex-wrap gap-2">{allowed.map(to=><button key={to} type="button" disabled={changing||transitionBusy||to==='aceite'&&configuration.pending} className={'tercis-button '+(to==='aceite'?'tercis-button-primary':'tercis-button-neutral')} onClick={()=>{setReason('');setError('');setPendingDocument({id:budget.id,version:budget.version});setPendingStatus(to);}}>{to==='aceite'?'Aceitar proposta':to==='rejeitado'?'Rejeitar proposta':'Pedir alterações'}</button>)}</div></>:<p className="text-sm text-muted">{budget.status==='enviado'?'Esta versão está disponível apenas para consulta.':'Estado atual: '+STATUS_LABELS[budget.status]+'. Não existem respostas pendentes.'}</p>}</section>}

    {portal&&!readOnly&&!demoMode&&originalBudget.status==='enviado'&&originalBudget.can_respond!==false&&<CustomerConfiguration budget={originalBudget} onPreview={(quote,choices,pending=false)=>setConfiguration({quote,choices,pending})}/>}
    <QuotePanelsDetails panels={budget.panels}/>
    <div className="grid lg:grid-cols-[minmax(0,1.5fr)_minmax(280px,.6fr)] gap-4 items-start quote-detail-grid">
      <section id="budget-items" className="tercis-card overflow-hidden quote-detail-items">
        <div className="tercis-card-header"><h2 className="tercis-card-title">Itens do orçamento</h2>
          <p className="text-[11px] text-muted mt-1">Valores finais por artigo, antes de eventual IVA</p></div>
        {lines.length===0 ? <WorkspaceEmptyState icon={<PackageOpen size={23}/>}
          title="Sem artigos nesta proposta"
          description="Ainda não existem linhas de material ou serviços neste orçamento."/> :
          <>
          <div className="md:hidden divide-y divide-border">
            {lines.map((item,i)=><article key={item.id||i} className="p-4 space-y-3">
              <div className="flex justify-between gap-2 items-start">
                <div className="min-w-0 flex-1">
                  <p className="font-bold text-[13px] text-ink break-words">{item.description||'Sem descrição'}</p>{item.commercial_section&&<small>{item.commercial_section}</small>}{item.commercial_included===false&&<p className="qs-warning">{item.commercial_kind==='alternative'?'Alternativa não selecionada':'Opcional não selecionado'} · não incluído no total</p>}
                  <p className="text-[11px] font-mono text-muted mt-1">{item.reference||item.code||'Sem referência'}</p>
                </div>
                <strong className="text-[13px] whitespace-nowrap tabular-nums">{formatCurrency(item.subtotal)}</strong>
              </div>
              <div className="grid grid-cols-2 gap-3 text-[11px]">
                <div><span className="block text-muted mb-1">Quantidade</span>
                  <strong>{item.quantity} {item.unit||'un'}</strong></div>
                <div><span className="block text-muted mb-1">Preço unitário</span>
                  <strong className="tabular-nums">{formatUnitPrice(item.finalPrice)}</strong></div>
              </div>
            </article>)}
          </div>
          <div className="hidden md:block overflow-x-auto"><table className="tercis-table min-w-[590px]">
            <thead><tr><th>Descrição</th><th>Quantidade</th><th>Preço unitário</th><th className="text-right">Subtotal</th></tr></thead>
            <tbody>{lines.map((item,i)=><tr key={item.id||i}>
              <td><div className="font-semibold text-ink">{item.description||'Sem descrição'}</div>{item.commercial_section&&<small>{item.commercial_section}</small>}{item.commercial_included===false&&<p className="qs-warning">{item.commercial_kind==='alternative'?'Alternativa não selecionada':'Opcional não selecionado'} · não incluído no total</p>}
                <p className="text-[11px] text-muted">{item.reference||item.code||''}</p></td>
              <td className="tabular-nums">{item.quantity} {item.unit||'un'}</td>
              <td className="tabular-nums">{formatUnitPrice(item.finalPrice)}</td>
              <td className="text-right font-semibold tabular-nums">{formatCurrency(item.subtotal)}</td>
            </tr>)}</tbody>
          </table></div></>}
        <div className="p-4 border-t border-border space-y-2 max-w-md ml-auto quote-detail-totals">
          <div className="flex justify-between text-xs text-muted"><span>Subtotal</span><span>{formatCurrency(net)}</span></div>
          {budget.include_tax && <div className="flex justify-between text-xs text-muted"><span>IVA ({budget.tax_rate}%)</span><span>{formatCurrency(gross-net)}</span></div>}
          <div className="flex justify-between text-base font-bold pt-2 border-t border-border"><span>Total</span><span>{formatCurrency(gross)}</span></div>
        </div>
      </section>
      <aside className="space-y-3 min-w-0 quote-detail-sidebar">
        <section className="tercis-card p-4 space-y-3 quote-detail-summary">
          <h2 className="tercis-card-title">Resumo da proposta</h2>
          <div className="rounded-xl bg-canvas border border-border px-3.5 py-3 quote-detail-amount">
            <span className="text-[11px] text-primary">Total estimado</span>
            <strong className="block text-[24px] tracking-tight text-ink tabular-nums mt-0.5">{formatCurrency(gross)}</strong>
            <small className="text-[10px] text-muted">{budget.include_tax?'IVA incluído conforme a taxa definida':'Sem IVA incluído'}</small>
          </div>
          <dl className="quote-detail-meta">{[
            ['Referência',budget.ref],
            ['Cliente',budget.company?.name||'Não associado'],
            ...(!portal?[['Responsável',responsibleName||(budget.assigned_to?'Responsável atribuído':'Sem responsável')]]:[]),
            ['Data',formatDatePt(budget.date)],
            ['Válido até',formatDatePt(budget.valid_until)],
          ].map(([label,value])=><div key={label} className="flex justify-between gap-3 text-xs border-b border-border pb-2 last:border-0">
            <dt className="text-muted">{label}</dt><dd className="text-right font-medium">{value}</dd>
          </div>)}</dl>
        </section>
        {!portal&&<AuthorizedFinancialSummary budget={budget}/>}
        {!portal&&(!readOnly||workflow)&&onTransition&&<section className="tercis-card p-4 space-y-3">
          <h2 className="tercis-card-title">{workflow?'Próxima ação permitida':'Fluxo de aprovação'}</h2>
          {allowed.length===0 ? <p className="text-xs text-muted">Não há transições disponíveis para o teu papel neste estado.</p> :
            <div className="flex flex-wrap gap-2">{allowed.map(to=>
              <button type="button" key={to} disabled={changing||transitionBusy||to==='aceite'&&configuration.pending} onClick={()=>{setError('');setReason('');setPendingDocument({id:budget.id,version:budget.version});setPendingStatus(to);}}
                className="tercis-button tercis-button-neutral">{STATUS_LABELS[to]}</button>)}
            </div>}
          <p className="text-[11px] text-muted flex items-start gap-2">
            <ShieldCheck size={14} className="shrink-0 mt-0.5"/>Mudanças de estado em contas reais são verificadas e auditadas pelo servidor.</p>
        </section>}
        <section className="tercis-card p-4 space-y-3 quote-detail-contacts"><h2 className="tercis-card-title">Cliente e contactos</h2>
          {contactFields.length?<dl className="quote-detail-contact-fields">{contactFields.map(([label,value])=><div key={label} className="text-xs"><dt className="block text-muted mb-1">{label}</dt><dd className="block font-medium break-words">{value}</dd></div>)}</dl>:<p className="text-xs text-muted">Cliente por associar.</p>}
        </section>
        {hasCommercialData&&<section className="tercis-card p-4 space-y-3 quote-detail-commercial"><h2 className="tercis-card-title">Condições comerciais</h2><CommercialDocumentDetails value={budget.commercial_document}/></section>}
        {!portal&&budget.notes && <section className="tercis-card p-4 quote-detail-note">
          <h2 className="tercis-card-title">Notas internas</h2>
          <p className="text-xs text-muted leading-5 mt-2 whitespace-pre-wrap">{budget.notes}</p></section>}
      </aside>
    </div>
    {(showAttachments||showDelivery) && <div
      className={showAttachments&&showDelivery
        ? 'grid lg:grid-cols-2 gap-4 items-start'
        : 'grid grid-cols-1 gap-4'}>
      {showAttachments && <BudgetAttachments budget={budget} readOnly={readOnly}/>}
      {showDelivery && <QuoteEmailDelivery budget={budget}/>}
    </div>}
    {!demoMode&&(portal?<QuoteHistory budgetId={budget.id} version={budget.version} status={budget.status}/>:<InternalHistory key={budget.id} budget={budget}/>)}
    <ConfirmActionDialog open={pendingStatus!==null}
      onClose={()=>setPendingStatus(null)} busy={changing||transitionBusy}
      title="Confirmar alteração de estado"
      description={portal?'A resposta e a configuração apresentada ficam registadas na proposta.':'Esta ação será registada na proposta e poderá afetar o acesso do cliente.'}
      confirmLabel="Alterar estado"
      onConfirm={()=>{void applyStatus();}}>
      <p className="text-muted">
        Estado atual: <strong>{STATUS_LABELS[budget.status]}</strong>
      </p>
      <p className="mt-2 text-muted">
        Novo estado: <strong>{pendingStatus?STATUS_LABELS[pendingStatus]:''}</strong>
      </p>
      {portal&&pendingStatus==='aceite'&&<p className="mt-2">Total a aceitar: <strong>{formatCurrency(gross)}</strong> · {configuration.choices?'Configuração pré-visualizada':'Configuração publicada'}</p>}
      {pendingStatus&&['rejeitado','pedido_alteracoes'].includes(pendingStatus)&&<label className="block mt-3 text-sm font-semibold">Motivo da resposta<Textarea aria-label="Motivo da resposta" aria-required="true" maxLength={2000} rows={4} className="tercis-input mt-2" value={reason} onChange={event=>setReason(event.target.value)}/><span className="text-xs font-normal">Obrigatório · até 2000 caracteres</span></label>}
      {error&&<p role="alert" className="text-xs text-danger-ink mt-2">{error}</p>}
    </ConfirmActionDialog>
  </div>;
}
