import {ArrowDownRight,ArrowRight,ArrowUpRight,Building2,CheckCircle2,Clock3,FileText,Plus,TrendingUp} from 'lucide-react';
import {STATUS_LABELS} from '../domain/workflow';
import {formatCurrency} from '../calc';
import type {DashboardSummary} from '../lib/dashboardSummary';
import type {Budget,Company} from '../types';
import {motion,useReducedMotion} from 'framer-motion';
import {AnimatedCount,Reveal} from './motion';
import {BrandMark} from './BrandMark';
import {ClientOverview} from './ClientOverview';
import {LoadingState} from '../components/Skeleton';

type Props={summary:DashboardSummary|null;loading:boolean;error:string;canCreate:boolean;clientPortal:boolean;companies:Company[];
 name?:string;onNew:()=>void;onOpen:(budget:Budget)=>void;onRefresh:()=>void;onShowBudgets?:()=>void;onShowCompanies?:()=>void;
 onShortcut?: (shortcut:'approval'|'soon')=>void;onShowMessages?:()=>void;stages:{label:string;count:number|null}[]};

export function OverviewSurface({summary,loading,error,canCreate,clientPortal,companies,name,onNew,onOpen,onRefresh,onShowBudgets,onShowCompanies,onShortcut,onShowMessages,stages}:Props){
 const reduced=useReducedMotion();
 if(clientPortal)return <ClientOverview summary={summary} loading={loading} error={error} name={name} onOpen={onOpen} onRefresh={onRefresh} onShowBudgets={onShowBudgets} onShowMessages={onShowMessages}/>;
 const recent=summary?.recent||[],featured=recent.find(b=>b.status==='pendente_aprovacao')||recent[0];
 const metrics=[
  {label:'Volume orçamentado',value:summary?formatCurrency(summary.quote_volume):'—',hint:'Estimativas, não faturação',icon:TrendingUp},
  {label:'Orçamentos',value:summary?.quote_count,hint:'Documentos ativos',icon:FileText},
  {label:'A tratar',value:summary?.pending_count,hint:'Aguardam ação',icon:Clock3},
  {label:'Aprovados',value:summary?.approved_count,hint:'Inclui aceites e concluídos',icon:CheckCircle2},
 ];
 return <div className="tercis-page overview-page" aria-busy={loading}>
  <header className="overview-heading"><div><p className="tercis-eyebrow">O SEU ESPAÇO DE TRABALHO</p><h1 className="tercis-title">Visão geral</h1><p>{name?'Bem-vindo, '+name.split(' ')[0]+'.':'Bem-vindo.'} Tudo pronto para o próximo passo.</p></div>
  </header>
  {loading&&!summary&&<p role="status" className="tercis-note">A carregar indicadores e propostas…</p>}
  {error&&<div role="alert" className="workspace-inline-error"><div><strong>Não foi possível carregar o painel.</strong><p>{error}</p></div><button type="button" onClick={onRefresh} className="tercis-button tercis-button-neutral">Tentar novamente</button></div>}
  <section className="overview-intro-grid" aria-label="O próximo passo">
   <div className="overview-hero">
    <div className="overview-hero-copy"><span className="overview-hero-tag"><span/> O SEU PRÓXIMO PROJETO</span><h2>Prepare a próxima proposta.</h2>
     {canCreate?<button type="button" onClick={onNew} className="overview-create"><Plus size={17}/> Novo orçamento<ArrowUpRight size={17}/></button>:onShowBudgets&&<button type="button" onClick={onShowBudgets} className="overview-create">Consultar propostas <ArrowUpRight size={17}/></button>}
    </div>
   </div>
   {featured?<motion.button type="button" className="overview-featured" aria-label={'Abrir documento em destaque '+featured.ref} onClick={()=>onOpen(featured)} whileHover={reduced?undefined:{y:-2}} whileTap={reduced?undefined:{scale:.99}}>
     <span className="overview-featured-top"><BrandMark className="overview-featured-mark"/><span>EM DESTAQUE<small>{featured.ref}</small></span><ArrowUpRight size={17}/></span>
     <strong>{featured.name||'Sem designação'}</strong><span className="overview-featured-client">{featured.company?.name||'Sem cliente associado'}</span>
     <span className="overview-featured-bottom"><small>{STATUS_LABELS[featured.status]??featured.status}</small><b>{formatCurrency(featured.amount)}</b></span>
    </motion.button>:<div className="overview-featured overview-featured-empty"><FileText size={25}/><strong>Todos os detalhes,<br/>num só documento.</strong><span>As suas propostas recentes aparecem aqui.</span></div>}
   {!clientPortal&&onShortcut?<div className="overview-priorities" aria-label="Ações prioritárias">
    {[{key:'approval' as const,count:summary?.approval_count,label:'A aguardar aprovação',hint:'A próxima decisão está aqui.',icon:CheckCircle2},{key:'soon' as const,count:summary?.expiring_count,label:'Validade a terminar',hint:'Hoje e nos próximos 7 dias.',icon:Clock3}].map(({key,count,label,hint,icon:Icon})=><button type="button" key={key} className={'overview-priority '+(key==='soon'?'is-deadline':'')} disabled={!summary||loading} onClick={()=>onShortcut(key)}>
     <span className="overview-priority-top"><span className="overview-priority-icon"><Icon size={19}/></span><ArrowUpRight size={17}/></span>
     <span className="overview-priority-count">{count===undefined?'—':<AnimatedCount value={count}/>}</span><strong>{label}</strong><span className="overview-priority-hint">{hint}</span>
    </button>)}
   </div>:<div className="overview-portal-note"><FileText size={27}/><h2>As suas propostas,<br/>num só lugar.</h2><p>Consulte os documentos publicados e acompanhe o estado de cada proposta.</p>{onShowBudgets&&<button className="tercis-button tercis-button-neutral" onClick={onShowBudgets}>Ver propostas <ArrowRight size={15}/></button>}</div>}
  </section>
  <Reveal className="overview-metrics">{metrics.map(({label,value,hint,icon:Icon},index)=><div className="overview-metric" key={label}><span className="overview-metric-label"><Icon size={15}/>{label}</span><strong>{index===0?value:typeof value==='number'?<AnimatedCount value={value}/>: '—'}</strong><small>{hint}</small></div>)}</Reveal>
  <Reveal className="overview-detail-grid">
   <section className="overview-recent"><header><div><span className="tercis-eyebrow">O TRABALHO EM CURSO</span><h2>Orçamentos recentes</h2></div>{onShowBudgets&&<button type="button" onClick={onShowBudgets}>Ver todos <ArrowRight size={15}/></button>}</header>
    {!summary?(loading?<LoadingState label="A carregar propostas…"/>:<div className="overview-no-documents">Propostas indisponíveis. Tente novamente.</div>):!recent.length?<div className="overview-no-documents"><span><FileText size={28}/></span><h3>A próxima proposta começa consigo.</h3><p>Ainda não existem orçamentos neste espaço de trabalho.</p>{canCreate&&<button onClick={onNew}>Criar orçamento <ArrowRight size={15}/></button>}</div>:<div className="overview-document-list">{recent.map((budget,index)=><button type="button" key={budget.id} onClick={()=>onOpen(budget)} className="overview-document"><span className="overview-document-index">{String(index+1).padStart(2,'0')}</span><span className="overview-document-identity"><strong>{budget.name||'Sem designação'}</strong><small>{budget.ref} <span>·</span> {budget.company?.name||'Sem cliente associado'}</small></span><span className={'overview-document-state is-'+budget.status}>{STATUS_LABELS[budget.status]??budget.status}</span><span className="overview-document-value">{formatCurrency(budget.amount)}</span><ArrowUpRight size={16}/></button>)}</div>}
    <footer><span className="overview-list-dot"/> Documentos disponíveis na sua organização<ArrowDownRight size={15}/></footer>
   </section>
   <div className="overview-context">
    <section className="overview-pipeline"><header><span className="tercis-eyebrow">UMA PERSPETIVA COMPLETA</span><h2>O percurso das propostas</h2><p>{summary?.quote_count??'—'} documentos ativos, do início à entrega.</p></header>
     <div className="overview-pipeline-chart" aria-hidden="true">{stages.map((stage,index)=><span key={stage.label} data-stage={index} style={{flex:stage.count||0}}/>)}</div>
     <div className="overview-pipeline-legend">{stages.map((stage,index)=><div key={stage.label}><span data-stage={index}/><span>{stage.label}</span><strong>{stage.count??'—'}</strong></div>)}</div>
    </section>
    <section className="overview-client-card"><header><span className="overview-client-icon"><Building2 size={20}/></span><div><span className="tercis-eyebrow">RELAÇÕES QUE CONTAM</span><h2>Os seus clientes</h2></div><strong>{summary?.companies_count??'—'}</strong></header><p>{summary?.client_count??'—'} com orçamentos associados</p>
     {companies.length>0&&<div className="overview-client-avatars" aria-label="Alguns clientes deste espaço">{companies.slice(0,4).map(company=><span title={company.name} key={company.id}>{company.name.split(/\s+/).slice(0,2).map(part=>part[0]).join('')}</span>)}{companies.length>4&&<span>+{companies.length-4}</span>}</div>}
     {onShowCompanies&&<button type="button" onClick={onShowCompanies}>Abrir diretório <ArrowUpRight size={15}/></button>}
    </section>
   </div>
  </Reveal>
 </div>;
}
