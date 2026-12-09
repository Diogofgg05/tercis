import {IconButton} from '../components/IconButton';
import {Checkbox,Input} from '../components/Input';
import {PremiumSelect} from '../components/PremiumSelect';
import {useEffect,useMemo,useRef,useState} from 'react';
import {Archive,ArrowDownWideNarrow,CalendarDays,CheckCheck,ChevronDown,Columns3,Copy,Eye,FileDown,FileText,LayoutGrid,List,Loader2,Pencil,Plus,RefreshCw,RotateCcw,Search,SlidersHorizontal,Trash2,WifiOff,X} from 'lucide-react';
import type {Budget,BudgetStatus,Company,Profile} from '../types';
import {formatCurrency,totalWithTax} from '../calc';
import {StatusBadge} from '../components/StatusBadge';
import {STATUS_LABELS as labels} from '../domain/workflow';
import {isClientUser} from '../domain/workflow';
import {WorkspaceEmptyState} from '../components/WorkspacePrimitives';
import {formatDatePt} from '../lib/formatDate';
import {BudgetConsultationDialog} from '../components/BudgetConsultation';
import {QuoteActionsMenu} from '../components/QuoteActionsMenu';
import type {QuoteAction} from '../components/QuoteActionsMenu';
import {DEFAULT_BUDGET_FILTERS,filterBudgets,hasBudgetFilters,validityWindow} from '../lib/budgetFilters';
import type {BudgetFilters,BudgetSort} from '../lib/budgetFilters';
import {dataErrorMessage} from '../lib/dataError';
import {downloadCompleteCsv} from '../lib/budgetCsv';
import {useAuth} from '../auth/context';
import {ViewSwitcher} from '../components/ViewSwitcher';
import {readPreference,writePreference} from '../lib/browserStorage';
import {QuoteMetrics} from '../quotation/CommercialCenter';
import {useCommercialOperations} from '../hooks/useCommercialOperations';
import {quotePreferenceKey,readQuotePresets} from '../lib/quotePreferences';
import type {SavedQuoteFilter} from '../lib/quotePreferences';

interface Props {
  filters?:BudgetFilters;onFilters?:(filters:BudgetFilters)=>void;
  loading?:boolean;loadingMore?:boolean;error?:string;moreError?:string;updatedAt?:number|null;
  total?:number|null;onRetry?:()=>void;
  budgets:Budget[];companies:Company[];team:Profile[];
  onNew:()=>void;onEdit:(budget:Budget)=>void;onDelete:(id:string)=>void;onDuplicate:(budget:Budget)=>void;
  canCreate?:boolean;canDelete?:(budget:Budget)=>boolean;canDuplicate?:(budget:Budget)=>boolean;canEdit?:(budget:Budget)=>boolean;canManage?:(budget:Budget)=>boolean;
  canArchive?:boolean;onArchive?:(budget:Budget,archive:boolean)=>void;
  hasMore?:boolean;onLoadMore?:()=>void;onExportAll?:()=>Promise<void>;
  searchQuery?:string;onSearchQuery?:(query:string)=>void;
  selectedStatus?:BudgetStatus|'todos';onSelectedStatus?:(status:BudgetStatus|'todos')=>void;
  archivedOnly?:boolean;onArchivedOnly?:(archived:boolean)=>void;serverFiltered?:boolean;
}

const sorts:[BudgetSort,string][]=[['date_desc','Mais recentes'],['date_asc','Mais antigos'],['value_desc','Maior valor'],['value_asc','Menor valor'],['client_asc','Cliente: A a Z'],['client_desc','Cliente: Z a A'],['validity_asc','Validade mais próxima'],['validity_desc','Validade mais distante']];
const quickStatuses:[BudgetStatus|'todos',string][]=[['todos','Todos'],['pendente_aprovacao','A aprovar'],['enviado','Enviados'],['aceite','Aceites']];
const validityLabels={all:'Todas as validades',soon:'A terminar em 7 dias',expired:'Prazo ultrapassado',valid:'Dentro do prazo',none:'Sem validade definida'};
const portalStatuses=new Set(['enviado','aceite','rejeitado','pedido_alteracoes','expirado','em_execucao','concluido']);

function Validity({budget}:{budget:Budget}){
  const {today,soon}=validityWindow(),date=budget.valid_until?.slice(0,10);
  const actionable=['rascunho','pendente_aprovacao','em_analise_tecnica','aprovado','enviado','pedido_alteracoes'].includes(budget.status);
  const tone=date&&actionable&&!budget.is_example?(date<today?'overdue':date<=soon?'soon':'normal'):'normal';
  return <span className={'quote-validity '+tone} title={tone==='overdue'?'Validade ultrapassada':tone==='soon'?'Validade a terminar nos próximos 7 dias':undefined}>
    <CalendarDays size={13} aria-hidden="true"/>{date?formatDatePt(date):'Sem prazo'}
    {tone!=='normal'&&<span className="sr-only"> · {tone==='soon'?'Validade a terminar':'Validade ultrapassada'}</span>}
  </span>;
}

export function BudgetList(props:Props){const {profile}=useAuth();return <BudgetListSession key={quotePreferenceKey(profile,'view')} {...props}/>;}
function BudgetListSession({budgets,companies,team,filters,onFilters,loading=false,loadingMore=false,error,moreError,updatedAt,total,onRetry,onNew,onEdit,onDelete,onDuplicate,canCreate=true,canDelete=()=>false,canDuplicate=()=>false,canEdit=()=>false,canManage=()=>false,canArchive=false,onArchive,hasMore=false,onLoadMore,onExportAll,searchQuery,onSearchQuery,selectedStatus,onSelectedStatus,archivedOnly,onArchivedOnly,serverFiltered=false}:Props){
  const {demoMode,profile}=useAuth();
  const clientPortal=isClientUser(profile);
  const viewScope=quotePreferenceKey(profile,'view');
  const [presets,setPresets]=useState<SavedQuoteFilter[]>(()=>readQuotePresets(profile));
  const [presetName,setPresetName]=useState('');
  const [preferenceNotice,setPreferenceNotice]=useState('');
  const columnScope='tercis:quotes:columns:'+JSON.stringify([profile?.organization_id,profile?.id,clientPortal]);
  const [hiddenColumns,setHiddenColumns]=useState<string[]>(()=>{try{const value=JSON.parse(readPreference(columnScope)||'[]');return Array.isArray(value)?value.filter(k=>['client','status','validity','date','margin'].includes(k)):[];}catch{return [];}});
  function toggleColumn(key:string){const next=hiddenColumns.includes(key)?hiddenColumns.filter(c=>c!==key):[...hiddenColumns,key];setHiddenColumns(next);writePreference(columnScope,JSON.stringify(next));}
  const [local,setLocal]=useState(DEFAULT_BUDGET_FILTERS);
  const [advancedOpen,setAdvancedOpen]=useState(false);
  const [exporting,setExporting]=useState(false),[exportError,setExportError]=useState('');
  const [consulting,setConsulting]=useState<string|null>(null);
  const [layout,setLayout]=useState<'table'|'cards'|'board'>(()=>{const saved=readPreference(viewScope);return saved==='cards'||saved==='board'?saved:'table';});
  const [selection,setSelection]=useState<Set<string>>(new Set());
  const selectAllRef=useRef<HTMLInputElement>(null);
  const pageRef=useRef<HTMLDivElement>(null);
  function closeMenus(){pageRef.current?.querySelectorAll<HTMLDetailsElement>('.qs-columns[open]').forEach(menu=>{menu.open=false;});}
  const active=useMemo(()=>filters??{...local,query:searchQuery??local.query,status:selectedStatus??local.status,archived:archivedOnly??local.archived},[filters,local,searchQuery,selectedStatus,archivedOnly]);
  const filtered=useMemo(()=>serverFiltered?budgets:filterBudgets(budgets,active),[budgets,active,serverFiltered]);
  const operations=useCommercialOperations(active,filtered,updatedAt);
  const financialRows=operations.data?.can_financial?operations.data.rows:{};
  const teamNames=useMemo(()=>new Map(team.map(member=>[member.id,member.full_name])),[team]);
  const invalidDates=Boolean(active.dateFrom&&active.dateTo&&active.dateFrom>active.dateTo);
  const searching=loading&&!invalidDates&&!error;
  const hasFilters=hasBudgetFilters(active);
  const extraCount=[active.companyId,active.assigneeId,active.dateFrom||active.dateTo,active.validity!=='all'].filter(Boolean).length;
  const count=serverFiltered?total:filtered.length;
  const selected=filtered.filter(budget=>selection.has(budget.id));
  const allSelected=filtered.length>0&&selected.length===filtered.length;
  const selectionScope=JSON.stringify(active);
  useEffect(()=>{if(selectAllRef.current)selectAllRef.current.indeterminate=selected.length>0&&!allSelected;},[selected.length,allSelected]);
  useEffect(()=>{setSelection(new Set());},[selectionScope]);
  const groups=useMemo(()=>Object.entries(labels).map(([status,label])=>({status,label,items:filtered.filter(budget=>budget.status===status)})).filter(group=>group.items.length),[filtered]);
  function changeLayout(value:typeof layout){setLayout(value);writePreference(viewScope,value);}
  function savePresets(next:SavedQuoteFilter[]){setPresets(next);const saved=writePreference(quotePreferenceKey(profile,'presets'),JSON.stringify(next));setPreferenceNotice(saved?'Filtros guardados neste navegador, para este utilizador e empresa.':'Não foi possível guardar a preferência neste navegador.');}
  function savePreset(){const name=presetName.trim();if(!name)return;savePresets([{name,filters:{...active}},...presets.filter(p=>p.name.toLocaleLowerCase('pt-PT')!==name.toLocaleLowerCase('pt-PT'))].slice(0,20));setPresetName('');closeMenus();}
  function toggle(id:string){setSelection(current=>{const next=new Set(current);if(next.has(id))next.delete(id);else next.add(id);return next;});}

  function update(patch:Partial<BudgetFilters>){
    const next={...active,...patch};
    if(onFilters)onFilters(next);
    else {setLocal(next);onSearchQuery?.(next.query);onSelectedStatus?.(next.status);onArchivedOnly?.(next.archived);}
  }
  function clear(){update(DEFAULT_BUDGET_FILTERS);}
  function open(budget:Budget){if(canEdit(budget)||canManage(budget))onEdit(budget);else setConsulting(budget.id);}
  function actions(budget:Budget):QuoteAction[]{
    const items:QuoteAction[]=[];
    if(canDuplicate(budget))items.push({label:'Duplicar',icon:<Copy size={15}/>,onSelect:()=>onDuplicate(budget)});
    if(canArchive&&onArchive)items.push({label:budget.archived_at?'Recuperar':'Arquivar',icon:budget.archived_at?<RotateCcw size={15}/>:<Archive size={15}/>,onSelect:()=>onArchive(budget,!budget.archived_at)});
    if(canDelete(budget))items.push({label:'Eliminar',icon:<Trash2 size={15}/>,onSelect:()=>onDelete(budget.id),danger:true});
    return items;
  }
  function exportSelection(){downloadCompleteCsv(selected.map(budget=>({ref:budget.ref,name:budget.name,company:budget.company?.name||'',status:budget.status,date:budget.date,valid_until:budget.valid_until,amount:totalWithTax(budget,budget.items||[])})),'tercis-orcamentos-selecionados.csv');}
  function documentCard(budget:Budget){return <article key={budget.id} className="quote-document-card" data-status={budget.status}>
    <header><Checkbox type="checkbox" className="quote-select" aria-label={'Selecionar '+budget.ref} checked={selection.has(budget.id)} onChange={()=>toggle(budget.id)}/><p className="quote-reference">{budget.ref}</p><QuoteActionsMenu reference={budget.ref} actions={actions(budget)}/></header>
    <button type="button" className="quote-name" onClick={()=>setConsulting(budget.id)}>{budget.name||'Sem nome'}</button><p className="quote-card-client">{budget.company?.name||'Cliente por associar'}</p>
    {budget.is_example&&<span className="example-record-badge">Demonstração · valores ilustrativos</span>}
    <div className="quote-card-value"><strong>{formatCurrency(totalWithTax(budget,budget.items||[]))}</strong><StatusBadge status={budget.status} size="sm"/></div>
    <footer><Validity budget={budget}/><button type="button" aria-label={'Abrir '+budget.ref} onClick={()=>open(budget)}>{canEdit(budget)?'Editar':canManage(budget)?'Gerir':'Consultar'}<Eye size={14}/></button></footer>
  </article>;}
  async function exportCsv(){
    if(exporting)return;
    setExportError('');setExporting(true);
    try{
      if(onExportAll)await onExportAll();
      else downloadCompleteCsv(filtered.map(budget=>({ref:budget.ref,name:budget.name,company:budget.company?.name||'',status:budget.status,date:budget.date,valid_until:budget.valid_until,amount:totalWithTax(budget,budget.items||[])})),'tercis-orcamentos.csv');
    }catch(cause){setExportError(dataErrorMessage(cause,'Não foi possível exportar os orçamentos.'));}
    finally{setExporting(false);}
  }
  const chips:{key:string;label:string;remove:()=>void}[]=[];
  if(active.query.trim())chips.push({key:'query',label:'Pesquisa: '+active.query,remove:()=>update({query:''})});
  if(active.status!=='todos')chips.push({key:'status',label:labels[active.status],remove:()=>update({status:'todos'})});
  if(active.companyId)chips.push({key:'company',label:active.companyId==='none'?'Sem cliente':companies.find(company=>company.id===active.companyId)?.name||'Cliente selecionado',remove:()=>update({companyId:''})});
  if(active.assigneeId)chips.push({key:'assignee',label:active.assigneeId==='none'?'Sem responsável':teamNames.get(active.assigneeId)||'Responsável selecionado',remove:()=>update({assigneeId:''})});
  if(active.dateFrom||active.dateTo)chips.push({key:'dates',label:[active.dateFrom&&'Desde '+formatDatePt(active.dateFrom),active.dateTo&&'até '+formatDatePt(active.dateTo)].filter(Boolean).join(' '),remove:()=>update({dateFrom:'',dateTo:''})});
  if(active.validity!=='all')chips.push({key:'validity',label:validityLabels[active.validity],remove:()=>update({validity:'all'})});

  return <div ref={pageRef} className="tercis-page quotes-workspace quotes-operations" aria-busy={searching||loadingMore} onKeyDown={event=>{if(event.key==='Escape'){const menu=(event.target as HTMLElement).closest('details.qs-columns');closeMenus();menu?.querySelector<HTMLElement>('summary')?.focus();}}}>
    {consulting&&<BudgetConsultationDialog presentation="drawer" responsible={(()=>{const id=budgets.find(b=>b.id===consulting)?.assigned_to;return id&&teamNames.has(id)?{id,name:teamNames.get(id)!}:undefined;})()} budgetId={consulting} demoBudget={demoMode?budgets.find(budget=>budget.id===consulting):undefined} onClose={()=>setConsulting(null)} onOpenEditor={budget=>{setConsulting(null);onEdit(budget);}}/>}
    <header className="quotes-header">
      <div className="quotes-heading"><span className="quotes-heading-mark" aria-hidden="true"><FileText size={24}/></span><div><p className="quotes-eyebrow">{clientPortal?'PORTAL DO CLIENTE':'ESPAÇO COMERCIAL'}</p><h1>Orçamentos</h1><p className="quotes-subtitle">{clientPortal?'Documentos partilhados consigo, com o estado atualizado.':'Da primeira ideia à proposta aprovada.'}</p></div></div>
      <div className="quotes-header-actions">
        <details className="qs-columns quotes-presets"><summary>Filtros guardados{presets.length?' · '+presets.length:''}</summary><div><label>Nome do filtro<Input aria-label="Nome do filtro guardado" maxLength={60} value={presetName} onChange={e=>setPresetName(e.target.value)}/></label><button type="button" className="tercis-button tercis-button-neutral" disabled={!presetName.trim()} onClick={savePreset}>Guardar filtros atuais</button>{presets.map(preset=><div className="quote-preset-row" key={preset.name}><button type="button" className="tercis-button tercis-button-neutral" onClick={()=>{update(preset.filters);closeMenus();}}>{preset.name}</button><button type="button" aria-label={'Eliminar filtro '+preset.name} onClick={()=>savePresets(presets.filter(p=>p.name!==preset.name))}><X size={14}/></button></div>)}</div></details>
        <details className="qs-columns"><summary><Columns3 size={15}/> Colunas</summary><div>{Object.entries({client:'Cliente / responsável',status:'Estado',date:'Emissão',validity:'Validade',...(operations.data?.can_financial?{margin:'Margem autorizada'}:{})}).map(([key,label])=><label key={key}><Checkbox checked={!hiddenColumns.includes(key)} onChange={()=>toggleColumn(key)}/>{label}</label>)}</div></details>
        <button type="button" className="tercis-button tercis-button-neutral" disabled={exporting||searching||invalidDates||Boolean(error)||(!onExportAll&&!filtered.length)} onClick={()=>{void exportCsv();}}>
          {exporting?<Loader2 size={15} className="animate-spin"/>:<FileDown size={15}/>}<span>{exporting?'A exportar…':onExportAll?'Exportar CSV completo':'Exportar CSV'}</span>
        </button>
        {canCreate&&<button type="button" onClick={onNew} className="tercis-button tercis-button-primary"><Plus size={17}/> Novo orçamento</button>}
      </div>
    </header>
    {preferenceNotice&&<p role="status" className="quotes-preference-notice">{preferenceNotice}</p>}



    <section className="quotes-command-center" aria-label="Pesquisa e filtros dos orçamentos">
      <div className="quotes-searchbar">
        <label className="quotes-search"><Search size={18} aria-hidden="true"/><span className="sr-only">Pesquisar orçamentos</span>
          <Input bare maxLength={100} value={active.query} onChange={event=>update({query:event.target.value})} placeholder="Pesquisar referência, nome, cliente…"/>
          {active.query&&<button type="button" aria-label="Limpar pesquisa" onClick={()=>update({query:''})}><X size={15}/></button>}
        </label>
        <label className="quotes-sort"><ArrowDownWideNarrow size={15} aria-hidden="true"/><span className="sr-only">Ordenar orçamentos</span><PremiumSelect value={active.sort} onChange={event=>update({sort:event.target.value as BudgetSort})}>{sorts.map(([value,label])=><option key={value} value={value}>{label}</option>)}</PremiumSelect></label>
        <button type="button" className={'quotes-filter-toggle '+(advancedOpen?'is-active':'')} aria-label="Filtros e ordenação" aria-expanded={advancedOpen} aria-controls="budget-advanced-filters" onClick={()=>setAdvancedOpen(value=>!value)}><SlidersHorizontal size={16}/><span>Filtros e ordenação</span>{extraCount>0&&<small aria-hidden="true">{extraCount}</small>}<ChevronDown size={13}/></button>
      </div>
      <div className="quotes-scopebar">
        <nav className="quotes-status-tabs" aria-label="Atalhos por estado">{quickStatuses.filter(([value])=>!clientPortal||value==='todos'||portalStatuses.has(value)).map(([value,label])=><button key={value} type="button" aria-pressed={active.status===value} onClick={()=>update({status:value})}>{label}</button>)}</nav>
        <div className="quotes-scope-options">
          <label><span className="sr-only">Filtrar estado</span><PremiumSelect aria-label="Filtrar estado" value={active.status} onChange={event=>update({status:event.target.value as BudgetStatus|'todos'})}><option value="todos">Todos os estados</option>{Object.entries(labels).filter(([value])=>!clientPortal||portalStatuses.has(value)).map(([value,label])=><option key={value} value={value}>{label}</option>)}</PremiumSelect></label>
          {!clientPortal&&<label className={'quotes-archive-toggle '+(active.archived?'is-active':'')}><Archive size={14}/><Checkbox type="checkbox" checked={active.archived} onChange={event=>update({archived:event.target.checked})}/> Mostrar arquivo</label>}
        </div>
      </div>
      <div id="budget-advanced-filters" className="quotes-advanced-filters" hidden={!advancedOpen}>
        {!clientPortal&&<><label>Cliente<PremiumSelect aria-label="Filtrar por cliente" value={active.companyId} onChange={event=>update({companyId:event.target.value})}><option value="">Todos os clientes</option><option value="none">Sem cliente</option>{companies.map(company=><option key={company.id} value={company.id}>{company.name}</option>)}</PremiumSelect></label>
        <label>Responsável<PremiumSelect aria-label="Filtrar por responsável" value={active.assigneeId} onChange={event=>update({assigneeId:event.target.value})}><option value="">Todos os responsáveis</option><option value="none">Sem responsável</option>{team.map(member=><option key={member.id} value={member.id}>{member.full_name}</option>)}</PremiumSelect></label></>}
        <label>Validade<PremiumSelect aria-label="Filtrar validade" value={active.validity} onChange={event=>update({validity:event.target.value as BudgetFilters['validity']})}>{Object.entries(validityLabels).map(([value,label])=><option key={value} value={value}>{label}</option>)}</PremiumSelect></label>
        <label>Data desde<Input bare type="date" aria-label="Data do orçamento desde" aria-invalid={invalidDates} value={active.dateFrom} max={active.dateTo||undefined} onChange={event=>update({dateFrom:event.target.value})}/></label>
        <label>Data até<Input bare type="date" aria-label="Data do orçamento até" aria-invalid={invalidDates} value={active.dateTo} min={active.dateFrom||undefined} onChange={event=>update({dateTo:event.target.value})}/></label>
      </div>
      {(chips.length>0||active.archived)&&<div className="quotes-filter-chips" aria-label="Filtros ativos">{chips.map(chip=><button key={chip.key} type="button" aria-label={'Remover filtro: '+chip.label} onClick={chip.remove}>{chip.label}<X size={12}/></button>)}<button type="button" className="quotes-clear-filters" onClick={clear}>Limpar filtros</button></div>}
    </section>

    {!clientPortal&&<QuoteMetrics filters={active} operations={operations} onOpen={setConsulting}/>}
    <div className="quotes-results-heading"><p role="status">{searching?'A pesquisar orçamentos…':invalidDates?'Reveja o intervalo de datas.':error?'Pesquisa indisponível':count==null?'Orçamentos':serverFiltered&&count>filtered.length?`Mostrados ${filtered.length} de ${count} orçamentos`:`${filtered.length} ${filtered.length===1?'orçamento':'orçamentos'}`}</p>
      <div className="quote-results-tools">{!searching&&!error&&updatedAt&&<span><CheckCheck size={13}/> {new Date(updatedAt).toLocaleTimeString('pt-PT',{hour:'2-digit',minute:'2-digit'})}</span>}<ViewSwitcher value={layout} onChange={changeLayout} label="Vista dos orçamentos" options={[{value:'table',label:'Tabela',icon:<List size={15}/>},{value:'cards',label:'Cartões',icon:<LayoutGrid size={15}/>},{value:'board',label:'Por estado',icon:<Columns3 size={15}/>} ]}/></div>
    </div>
    {selected.length>0&&!searching&&!error&&<div className="quotes-selection-bar" role="status"><strong>{selected.length} {selected.length===1?'orçamento selecionado':'orçamentos selecionados'}</strong><div><button type="button" className="tercis-button tercis-button-neutral" onClick={exportSelection}><FileDown size={14}/> Exportar seleção</button><button type="button" className="quote-icon-button" aria-label="Limpar seleção" onClick={()=>setSelection(new Set())}><X size={15}/></button></div></div>}
    {exportError&&<p role="alert" className="quotes-inline-error">{exportError}</p>}
    {invalidDates?<div role="alert" className="quotes-message is-error"><CalendarDays size={24}/><h2>Reveja as datas da pesquisa</h2><p>A data inicial deve ser anterior ou igual à data final.</p><button type="button" className="tercis-button tercis-button-neutral" onClick={()=>{setAdvancedOpen(true);requestAnimationFrame(()=>document.getElementById('budget-advanced-filters')?.querySelector<HTMLInputElement>('input')?.focus());}}>Rever intervalo</button></div>
      :error?<div role="alert" className="quotes-message is-error"><WifiOff size={25}/><h2>Não foi possível carregar os orçamentos</h2><p>{error}</p><button type="button" className="tercis-button tercis-button-primary" onClick={onRetry}><RefreshCw size={15}/> Tentar novamente</button></div>
      :searching?<div className="quotes-loading" role="status" aria-label="A pesquisar orçamentos"><div className="quotes-loading-label"><Loader2 size={17} className="animate-spin"/> A pesquisar orçamentos…</div><div aria-hidden="true" className="quotes-skeletons">{[0,1,2,3].map(index=><div key={index}><span/><div><span/><span/></div><span/></div>)}</div></div>
      :!filtered.length?<div className="quotes-empty"><WorkspaceEmptyState icon={<FileText size={26}/>} title={hasFilters?'Nenhum resultado para estes filtros':'Ainda não existem orçamentos'} description={hasFilters?'Experimente outros critérios ou volte a ver todos os documentos.':'Crie uma proposta, associe o cliente e transforme os seus artigos num orçamento.'} action={hasFilters?<button type="button" className="tercis-button tercis-button-neutral" onClick={clear}>Limpar filtros</button>:canCreate?<button type="button" className="tercis-button tercis-button-primary" onClick={onNew}><Plus size={16}/> Criar orçamento</button>:undefined}/></div>
      :<>
        {layout==='board'?<><p className="quotes-board-hint">Agrupado por estado · {filtered.length} documentos carregados{hasMore?' · carregue mais para completar a vista':''}. As alterações de estado são confirmadas na proposta.</p><div className="quotes-board" aria-label="Orçamentos por estado">{groups.map(group=><section className="quotes-board-column" key={group.status} aria-label={group.label}><header><i aria-hidden="true"/>{group.label}<span>{group.items.length}</span></header>{group.items.map(documentCard)}</section>)}</div></>:layout==='cards'?<div className="quotes-card-grid">{filtered.map(documentCard)}</div>:<>
        <div className="quotes-desktop-list"><table className="quotes-table"><thead><tr><th scope="col"><Checkbox ref={selectAllRef} type="checkbox" className="quote-select" aria-label="Selecionar todos os orçamentos carregados" checked={allSelected} onChange={()=>setSelection(allSelected?new Set():new Set(filtered.map(budget=>budget.id)))}/></th><th scope="col" className="quote-cell-document">Orçamento</th>{!hiddenColumns.includes('client')&&<th scope="col" className="quote-cell-client">Cliente / responsável</th>}{!hiddenColumns.includes('status')&&<th scope="col">Estado</th>}{!hiddenColumns.includes('validity')&&<th scope="col">Validade</th>}{!hiddenColumns.includes('date')&&<th scope="col" className="quote-cell-date">Emissão</th>}{operations.data?.can_financial&&!hiddenColumns.includes('margin')&&<th scope="col" className="quote-row-total">Margem</th>}<th scope="col" className="quote-row-total quote-cell-total">Total</th><th scope="col"><span className="sr-only">Ações</span></th></tr></thead><tbody>
          {filtered.map(budget=><tr key={budget.id} data-selected={selection.has(budget.id)}>
            <td><Checkbox type="checkbox" className="quote-select" aria-label={'Selecionar '+budget.ref} checked={selection.has(budget.id)} onChange={()=>toggle(budget.id)}/></td>
            <td className="quote-cell-document"><div className="quote-row-document"><span className="quote-row-icon" aria-hidden="true"><FileText size={18}/></span><div><button type="button" onClick={()=>setConsulting(budget.id)} className="quote-name">{budget.name||'Sem nome'}</button><p className="quote-reference">{budget.ref}<span>·</span>{formatDatePt(budget.date)}{Boolean(budget.panels?.length)&&<span>{budget.panels!.length} quadros</span>}</p>{budget.is_example&&<span className="example-record-badge">Demonstração</span>}</div></div></td>
            {!hiddenColumns.includes('client')&&<td className="quote-cell-client"><strong className="quote-client-name">{budget.company?.name||'Cliente por associar'}</strong><small className="quote-assignee">{teamNames.get(budget.assigned_to??'')||'Sem responsável'}</small></td>}
            {!hiddenColumns.includes('status')&&<td><StatusBadge status={budget.status} size="sm"/></td>}{!hiddenColumns.includes('validity')&&<td><Validity budget={budget}/></td>}
            {!hiddenColumns.includes('date')&&<td className="quote-cell-date"><time dateTime={budget.date}>{formatDatePt(budget.date)}</time><small className="quote-assignee">Versão {budget.version??1}</small></td>}{operations.data?.can_financial&&!hiddenColumns.includes('margin')&&<td className="quote-row-total">{financialRows[budget.id]?.margin==null?'—':financialRows[budget.id].margin!.toLocaleString('pt-PT',{maximumFractionDigits:2})+'%'}</td>}<td className="quote-row-total quote-cell-total">{formatCurrency(totalWithTax(budget,budget.items||[]))}<small>{budget.include_tax?'IVA incluído':'Sem IVA'}</small></td>
            <td><div className="quote-row-actions"><IconButton className="quote-icon-button is-open" label={'Abrir '+budget.ref} tooltip={canEdit(budget)?'Editar orçamento':canManage(budget)?'Gerir proposta':'Consultar orçamento'} onClick={()=>open(budget)}>{canEdit(budget)?<Pencil size={16}/>:<Eye size={16}/>}</IconButton><QuoteActionsMenu reference={budget.ref} actions={actions(budget)}/></div></td>
          </tr>)}
        </tbody></table></div>
        <div className="quotes-mobile-list">{filtered.map(documentCard)}</div></>}
      </>}
    {!searching&&!invalidDates&&!error&&hasMore&&onLoadMore&&<div className="quotes-pagination">
      {moreError&&<p role="alert" className="quotes-inline-error">{moreError} Os documentos já carregados continuam disponíveis.</p>}
      <button type="button" disabled={loadingMore} className="tercis-button tercis-button-neutral" onClick={onLoadMore}>{loadingMore?<Loader2 size={15} className="animate-spin"/>:<ChevronDown size={15}/>} {loadingMore?'A carregar mais orçamentos…':moreError?'Tentar carregar mais':'Carregar mais orçamentos'}</button>
    </div>}
    <p className="quotes-disclaimer">Valores das propostas, sem representar faturação recebida. {onExportAll?'O CSV inclui todos os resultados autorizados pelos filtros, até 5000 propostas.':'O CSV inclui os documentos desta vista.'}</p>
  </div>;
}
