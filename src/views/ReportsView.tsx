import {PageHeader} from '../components/Layout';
import {MetricCard,SegmentedControl} from '../components/WorkspaceUI';
import {Checkbox,Input} from '../components/Input';
import {PremiumSelect} from '../components/PremiumSelect';
import {LoadingState} from '../components/Skeleton';
import {MonthlyTrend} from '../design/MonthlyTrend';
import {useEffect,useMemo,useState} from 'react';
import {BarChart3,Building2,CalendarDays,Download,FileText,TrendingUp,ArrowUpRight} from 'lucide-react';
import {useAuth} from '../auth/context';
import {supabase} from '../lib/supabase';
import {formatCurrency} from '../calc';
import {formatDatePt} from '../lib/formatDate';
import {STATUS_LABELS} from '../domain/workflow';
import {StatusBadge} from '../components/StatusBadge';
import {WorkspaceDialog} from '../components/WorkspaceDialog';
import {WorkspaceEmptyState,WorkspaceFilterBar} from '../components/WorkspacePrimitives';
import {BudgetConsultationDialog} from '../components/BudgetConsultation';
import {downloadCompleteCsv,downloadCsv} from '../lib/budgetCsv';
import {localReportDocuments,parseReportComparison,parseReportDocuments,presetReportRange,previousReportRange,reportVariation,summarizeLocalDocuments,validateReportRange} from '../lib/reporting';
import type {ReportComparison,ReportRange,ReportDocument} from '../lib/reporting';
import type {Budget,BudgetStatus,Company,Profile} from '../types';
import {useWorkspacePulse} from '../hooks/useWorkspaceSync';
import {useOperationScope} from '../hooks/useOperationScope';

type Props={budgets:Budget[];companies:Company[];team:Profile[];partial?:boolean};
type Drill=ReportRange&{status:string;companyId:string|null;withoutCompany:boolean;label:string};
const rangeLabel=(range:ReportRange)=>formatDatePt(range.from)+' — '+formatDatePt(range.to);
export function ReportsView({budgets,companies}:Props){
 const exportScope=useOperationScope();
 const pulse=useWorkspacePulse();
 const {demoMode,profile}=useAuth();
 const [period,setPeriod]=useState<'6'|'12'|'custom'>('6');
 const [customFrom,setCustomFrom]=useState(()=>presetReportRange(6).from),[customTo,setCustomTo]=useState(()=>presetReportRange(6).to);
 const [status,setStatus]=useState<BudgetStatus|''>(''),[companyId,setCompanyId]=useState('');
 const [compare,setCompare]=useState(true),[metric,setMetric]=useState<'value'|'count'>('value');
 const [data,setData]=useState<ReportComparison|null>(null),[loading,setLoading]=useState(true),[error,setError]=useState('');
 const [revision,setRevision]=useState(0),[exporting,setExporting]=useState(false),[exportError,setExportError]=useState('');
 const [drill,setDrill]=useState<Drill|null>(null),[page,setPage]=useState(0),[documents,setDocuments]=useState<{items:ReportDocument[];total:number;value:number}|null>(null);
 const [documentsLoading,setDocumentsLoading]=useState(false),[documentsError,setDocumentsError]=useState(''),[consulting,setConsulting]=useState<string|null>(null);
 const rangeState=useMemo(()=>{try{return {range:period==='custom'?validateReportRange(customFrom,customTo):presetReportRange(Number(period) as 6|12),error:''};}catch(reason){return {range:null,error:reason instanceof Error?reason.message:'Intervalo inválido.'};}},[period,customFrom,customTo]);
 const range=rangeState.range;
 const queryKey=JSON.stringify([range,status,companyId,compare,profile?.id,profile?.organization_id]);
 const [loadedKey,setLoadedKey]=useState('');
 useEffect(()=>{
  let alive=true;setData(null);setError('');setExportError('');
  if(!range){setLoading(false);return;}
  setLoading(true);
  const local=(r:ReportRange)=>summarizeLocalDocuments(localReportDocuments(budgets,r,status,companyId||null),r);
  const read=demoMode?Promise.resolve({current:local(range),previous:compare?local(previousReportRange(range)):null}):Promise.resolve(supabase.rpc('tercis_report_range',{p_from:range.from,p_to:range.to,p_status:status,p_company_id:companyId||null,p_compare:compare})).then(({data,error})=>{if(error)throw error;return parseReportComparison(data,range,compare);});
  void read.then(result=>{if(alive){setData(result);setLoadedKey(queryKey);}}).catch(reason=>{if(alive)setError(reason instanceof Error?reason.message:'Não foi possível calcular o relatório.');}).finally(()=>{if(alive)setLoading(false);});
  return()=>{alive=false;};
 },[range,status,companyId,compare,demoMode,profile?.id,profile?.organization_id,budgets,revision,queryKey,pulse]);
 const report=loadedKey===queryKey?data?.current:null,previous=data?.previous;
 function showDocuments(extra:Partial<Drill>={}){if(!range)return;setDocuments(null);setDocumentsError('');setPage(0);setDrill({...range,status,companyId:companyId||null,withoutCompany:false,label:'Todos os documentos do período',...extra});}
 const documentArgs=(scope:Drill,all=false)=>({p_from:scope.from,p_to:scope.to,p_status:scope.status,p_company_id:scope.companyId,p_without_company:scope.withoutCompany,p_page:all?0:page,p_page_size:25,p_export:all});
 useEffect(()=>{
  if(!drill)return;
  let alive=true;setDocuments(null);setDocumentsError('');setDocumentsLoading(true);
  const read=demoMode?Promise.resolve().then(()=>{const rows=localReportDocuments(budgets,drill,drill.status,drill.companyId,drill.withoutCompany);return {items:rows.slice(page*25,(page+1)*25),total:rows.length,value:rows.reduce((n,row)=>n+row.amount,0)};}):Promise.resolve(supabase.rpc('tercis_report_documents_page',{p_from:drill.from,p_to:drill.to,p_status:drill.status,p_company_id:drill.companyId,p_without_company:drill.withoutCompany,p_page:page,p_page_size:25,p_export:false})).then(({data,error})=>{if(error)throw error;return parseReportDocuments(data,drill,page);});
  void read.then(result=>{if(alive)setDocuments(result);}).catch(reason=>{if(alive)setDocumentsError(reason instanceof Error?reason.message:'Não foi possível consultar os documentos.');}).finally(()=>{if(alive)setDocumentsLoading(false);});
  return()=>{alive=false;};
 },[drill,page,revision,demoMode,budgets,pulse]);
 async function exportDocuments(scope:Drill){
  const isCurrent=exportScope.capture();
  if(exporting)return;setExporting(true);setExportError('');
  try{
   let rows:ReportDocument[];
   if(demoMode)rows=localReportDocuments(budgets,scope,scope.status,scope.companyId,scope.withoutCompany);
   else{const {data,error}=await supabase.rpc('tercis_report_documents_page',documentArgs(scope,true));if(error)throw error;rows=parseReportDocuments(data,scope,0,true).items;}
   if(!isCurrent())return;
   downloadCompleteCsv(rows.map(row=>({...row,company:row.company_name||'',valid_until:row.valid_until||''})),'tercis-relatorio-documentos-'+scope.from+'-'+scope.to+'.csv');
  }catch(reason){if(isCurrent())setExportError(reason instanceof Error?reason.message:'Não foi possível exportar.');}finally{if(isCurrent())setExporting(false);}
 }
 function exportSummary(){
  if(!report)return;
  const rows:(string|number)[][]=[['Secção','Desde','Até','Indicador','Documentos','Valor (EUR)']];
  for(const [label,value] of [['Atual',report],['Comparação',compare?previous:null]] as const){if(!value)continue;rows.push([label,value.from,value.to,'Total',value.count,value.value.toFixed(2)]);for(const m of value.months)rows.push([label,value.from,value.to,m.key,m.count,m.value.toFixed(2)]);for(const s of value.by_status)rows.push([label,value.from,value.to,STATUS_LABELS[s.status],s.count,s.value.toFixed(2)]);for(const c of value.by_company)rows.push([label,value.from,value.to,c.company_name||(c.company_id?'Cliente indisponível':'Sem cliente associado'),c.count,c.value.toFixed(2)]);}
  downloadCsv(rows,'tercis-resumo-'+report.from+'-'+report.to+'.csv');
 }
 const companyName=(id:string|null,name:string|null)=>name||companies.find(c=>c.id===id)?.name||(id?'Cliente indisponível':'Sem cliente associado');
 const comparing=compare&&previous&&report;
 const reset=()=>{setPeriod('6');setStatus('');setCompanyId('');setCompare(true);};
 return <div className="tercis-page reports-page space-y-5">
  <PageHeader className="tercis-head"><div><p className="tercis-eyebrow">Tercis / Analytics</p><h1 className="tercis-title">Relatórios</h1><p className="tercis-subtitle">Propostas reais, não arquivadas. Volume orçamentado, não faturação ou receitas recebidas.</p></div><div className="report-actions"><button className="tercis-button tercis-button-neutral" disabled={!report} onClick={exportSummary}><Download size={15}/> Exportar resumo</button><button className="tercis-button tercis-button-primary" disabled={!report||exporting} onClick={()=>{if(range)void exportDocuments({...range,status,companyId:companyId||null,withoutCompany:false,label:'Todos os documentos'});}}><Download size={15}/>{exporting?'A exportar…':'Exportar documentos'}</button></div></PageHeader>
  <section className="tercis-card overflow-hidden"><WorkspaceFilterBar>
   <label>Período<PremiumSelect aria-label="Período" className="tercis-input mt-1" value={period} onChange={event=>setPeriod(event.target.value as typeof period)}><option value="6">Últimos 6 meses</option><option value="12">Últimos 12 meses</option><option value="custom">Intervalo personalizado</option></PremiumSelect></label>
   {period==='custom'&&<><label>Desde<Input aria-label="Data inicial do relatório" type="date" className="tercis-input mt-1" value={customFrom} max={customTo||undefined} onChange={event=>setCustomFrom(event.target.value)}/></label><label>Até<Input aria-label="Data final do relatório" type="date" className="tercis-input mt-1" value={customTo} min={customFrom||undefined} onChange={event=>setCustomTo(event.target.value)}/></label></>}
   <label>Estado<PremiumSelect aria-label="Estado" className="tercis-input mt-1" value={status} onChange={event=>setStatus(event.target.value as typeof status)}><option value="">Todos os estados</option>{Object.entries(STATUS_LABELS).map(([key,label])=><option key={key} value={key}>{label}</option>)}</PremiumSelect></label>
   <label>Cliente<PremiumSelect aria-label="Cliente" className="tercis-input mt-1" value={companyId} onChange={event=>setCompanyId(event.target.value)}><option value="">Todos os clientes</option>{companies.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</PremiumSelect></label>
   <button className="tercis-button tercis-button-neutral self-end" onClick={reset}>Limpar filtros</button>
  </WorkspaceFilterBar><div className="report-period-context"><CalendarDays size={17}/><span>{range?rangeLabel(range):'Selecione um intervalo válido'}</span><label><Checkbox type="checkbox" checked={compare} onChange={event=>setCompare(event.target.checked)}/> Comparar com período anterior</label></div>{range&&compare&&<p className="report-comparison-explanation">Comparação: {rangeLabel(previousReportRange(range))} · igual número de dias, imediatamente antes do período selecionado.</p>}</section>
  {(rangeState.error||error)&&<div role="alert" className="report-error">{rangeState.error||'Relatório indisponível: '+error}{!rangeState.error&&<button className="tercis-button tercis-button-neutral" onClick={()=>setRevision(v=>v+1)}>Tentar novamente</button>}</div>}
  {exportError&&<p role="alert" className="report-error">{exportError}</p>}
  {loading&&range&&<LoadingState label="A calcular todos os documentos autorizados no servidor…" variant="metrics"/>}
  {report&&<>
   {demoMode&&<p className="tercis-note">Demonstração: análise dos documentos locais disponíveis.</p>}
   <div className="report-kpis grid grid-cols-2 lg:grid-cols-4 gap-3">{[
    {title:'Orçamentos',value:String(report.count),before:previous?.count,current:report.count,icon:FileText},
    {title:'Volume orçamentado',value:formatCurrency(report.value),before:previous?.value,current:report.value,icon:TrendingUp},
    {title:'Clientes',value:String(report.client_count),before:previous?.client_count,current:report.client_count,icon:Building2},
    {title:'Valor médio por proposta',value:formatCurrency(report.count?report.value/report.count:0),before:previous&&previous.count?previous.value/previous.count:0,current:report.count?report.value/report.count:0,icon:BarChart3},
   ].map(({title,value,before,current,icon:Icon})=><MetricCard key={title} className="tercis-stat report-kpi-link" label={title} value={value} icon={<Icon size={17}/>} tone={title==='Volume orçamentado'?'primary':'neutral'} onClick={()=>showDocuments()} hint={comparing&&before!==undefined?<>{reportVariation(current,before)} <span>· anterior: {title==='Volume orçamentado'||title==='Valor médio por proposta'?formatCurrency(before):before}</span></>:<>Ver documentos <ArrowUpRight size={12}/></>}/>)}</div>
   <div className="report-drill-toolbar"><p>Clique num indicador, mês, estado ou cliente para consultar os documentos que compõem o valor.</p><button className="tercis-button tercis-button-neutral" onClick={()=>showDocuments()}>Ver documentos</button>{comparing&&<button className="tercis-button tercis-button-neutral" onClick={()=>showDocuments({...previous,label:'Documentos do período anterior'})}>Ver período anterior</button>}</div>
   {report.count===0?<section className="tercis-card report-empty"><WorkspaceEmptyState icon={<BarChart3 size={25}/>} title="Sem propostas neste período" description="Ajuste o intervalo ou os filtros para consultar outros documentos."/></section>:<div className="reports-analysis">
    <div className="reports-main-grid"><section className="tercis-card report-monthly overflow-hidden"><div className="tercis-card-header report-chart-heading"><div><h2 className="tercis-card-title">Evolução mensal</h2><p>Valores conforme o IVA de cada proposta.</p></div><SegmentedControl label="Métrica do gráfico" value={metric} onChange={setMetric} options={[{value:'value',label:'Valor (€)'},{value:'count',label:'Quantidade'}]}/></div><div className="report-chart-scroll"><MonthlyTrend months={report.months} metric={metric} onSelect={month=>{const end=new Date(Date.UTC(Number(month.key.slice(0,4)),Number(month.key.slice(5,7)),0)).toISOString().slice(0,10);showDocuments({from:month.key+'-01'>report.from?month.key+'-01':report.from,to:end<report.to?end:report.to,label:'Documentos de '+month.key});}}/></div></section>
    <section className="tercis-card report-statuses"><div className="tercis-card-header"><h2 className="tercis-card-title">Por estado</h2><p>Documentos que compõem cada montante.</p></div><div className="report-state-buttons">{report.by_status.map(row=><button key={row.status} onClick={()=>showDocuments({status:row.status,label:'Estado: '+STATUS_LABELS[row.status]})}><StatusBadge status={row.status} size="sm"/><span><strong>{row.count} propostas</strong><small>{formatCurrency(row.value)}</small></span><ArrowUpRight size={15}/></button>)}</div></section></div>
    <section className="tercis-card report-ranking overflow-hidden"><div className="tercis-card-header"><h2 className="tercis-card-title">Clientes por volume de orçamento</h2><p>Todos os clientes do período. Selecione uma linha para abrir os documentos.</p></div><div className="report-client-rows">{[...report.by_company].sort((a,b)=>b.value-a.value).map(row=><button key={row.company_id||'none'} onClick={()=>showDocuments({companyId:row.company_id,withoutCompany:row.company_id===null,label:companyName(row.company_id,row.company_name)})}><span><Building2 size={17}/><strong>{companyName(row.company_id,row.company_name)}</strong></span><small>{row.count} propostas</small><b>{formatCurrency(row.value)}</b><ArrowUpRight size={15}/></button>)}</div></section>
   </div>}
  </>}
  <WorkspaceDialog open={drill!==null} title="Documentos do relatório" description={drill?drill.label+' · '+rangeLabel(drill):''} size="xl" onClose={()=>{setDrill(null);setExportError('');}} footer={<><button className="tercis-button tercis-button-neutral" onClick={()=>setDrill(null)}>Fechar</button><button className="tercis-button tercis-button-primary" disabled={!documents||exporting} onClick={()=>{if(drill)void exportDocuments(drill);}}>{exporting?'A exportar…':'Exportar estes documentos'}</button></>}>
   {documentsLoading&&<p role="status">A consultar documentos…</p>}{documentsError&&<p role="alert" className="report-error">{documentsError}</p>}{exportError&&<p role="alert" className="report-error">{exportError}</p>}
   {documents&&<><div className="report-documents-total"><span>{documents.total} documentos autorizados</span><strong>{formatCurrency(documents.value)}</strong></div><div className="report-document-list">{documents.items.map(row=><button key={row.id} onClick={()=>setConsulting(row.id)}><span><strong>{row.ref||'Sem referência'}</strong><small>{row.name} · {row.company_name||'Sem cliente associado'}</small></span><time>{formatDatePt(row.date)}</time><StatusBadge status={row.status} size="sm"/><b>{formatCurrency(row.amount)}</b><ArrowUpRight size={15}/></button>)}</div>{!documents.total&&<WorkspaceEmptyState title="Sem documentos para esta seleção" description="Altere o período ou a seleção." icon={<FileText size={20}/>}/>}<div className="report-document-pagination"><button className="tercis-button tercis-button-neutral" disabled={page===0} onClick={()=>setPage(p=>p-1)}>Anteriores</button><span>Página {page+1} de {Math.max(1,Math.ceil(documents.total/25))}</span><button className="tercis-button tercis-button-neutral" disabled={(page+1)*25>=documents.total} onClick={()=>setPage(p=>p+1)}>Seguintes</button></div></>}
  </WorkspaceDialog>
  {consulting&&<BudgetConsultationDialog budgetId={consulting} demoBudget={demoMode?budgets.find(b=>b.id===consulting):undefined} onClose={()=>setConsulting(null)}/>}
 </div>;
}
