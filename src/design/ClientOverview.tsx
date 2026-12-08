import {ArrowRight,ArrowUpRight,FileText,MessageSquare} from 'lucide-react';
import type {Budget} from '../types';
import type {DashboardSummary} from '../lib/dashboardSummary';
import {formatCurrency} from '../calc';
import {StatusBadge} from '../components/StatusBadge';
import {WorkspaceEmptyState} from '../components/WorkspacePrimitives';
import {formatDatePt} from '../lib/formatDate';
import {Reveal} from './motion';
import {MetricCard} from '../components/WorkspaceUI';

/** Published amounts only; client RPCs never provide supplier costs or margins. */
export function ClientOverview({summary,loading,error,name,onOpen,onRefresh,onShowBudgets,onShowMessages}:{summary:DashboardSummary|null;loading:boolean;error:string;name?:string;onOpen:(budget:Budget)=>void;onRefresh:()=>void;onShowBudgets?:()=>void;onShowMessages?:()=>void}){
  return <div className="tercis-page portal-page" aria-busy={loading}>
    <header className="tercis-head"><div><p className="tercis-eyebrow">PORTAL DO CLIENTE</p><h1 className="tercis-title">Visão geral</h1><p className="tercis-subtitle">{name?'Olá, '+name.split(' ')[0]+'. ':''}As propostas partilhadas consigo, num só lugar.</p></div>{onShowMessages&&<button type="button" className="tercis-button tercis-button-neutral" onClick={onShowMessages}><MessageSquare size={16}/> Mensagens</button>}</header>
    {error&&<div role="alert" className="workspace-inline-error"><span>{error}</span><button type="button" className="tercis-button tercis-button-neutral" onClick={onRefresh}>Tentar novamente</button></div>}
    <section className="portal-welcome"><span className="portal-document-mark"><FileText size={28}/></span><div><h2>O próximo passo,<br/> com todos os detalhes.</h2><p>Consulte as propostas publicadas, reveja os documentos e responda quando estiver pronto.</p></div>{onShowBudgets&&<button type="button" onClick={onShowBudgets}>Ver propostas <ArrowUpRight size={17}/></button>}</section>
    <div className="portal-metrics" role="group" aria-label="Indicadores das propostas"><MetricCard label="Propostas disponíveis" value={summary?.quote_count??'—'}/><MetricCard label="Valor das propostas" value={summary?formatCurrency(summary.quote_volume):'—'} hint="Valor orçamentado, sem representar pagamentos." tone="primary"/><MetricCard label="Estado aceite" value={summary?summary.by_status.aceite??0:'—'} tone="success"/></div>
    <section className="portal-proposals"><header><div><span className="tercis-eyebrow">OS SEUS DOCUMENTOS</span><h2>Propostas recentes</h2></div>{onShowBudgets&&<button type="button" onClick={onShowBudgets}>Ver todas <ArrowRight size={14}/></button>}</header>
      {!summary?<p role="status" className="portal-loading">{loading?'A consultar as suas propostas…':'Não foi possível consultar os documentos.'}</p>:!summary.recent.length?<WorkspaceEmptyState icon={<FileText size={24}/>} title="Ainda não foram partilhadas propostas" description="Os documentos publicados pela empresa ficam disponíveis aqui."/>:<Reveal className="portal-proposal-grid">{summary.recent.map(budget=><button type="button" className="portal-proposal" key={budget.id} onClick={()=>onOpen(budget)}><span className="portal-proposal-top"><span>{budget.ref}</span><ArrowUpRight size={16}/></span><strong>{budget.name||'Proposta comercial'}</strong><StatusBadge status={budget.status} size="sm"/><span className="portal-proposal-value">{formatCurrency(budget.amount)}</span><span className="portal-proposal-bottom"><span>Validade · {formatDatePt(budget.valid_until)}</span><span>Consultar <ArrowRight size={13}/></span></span></button>)}</Reveal>}
    </section>
  </div>;
}
