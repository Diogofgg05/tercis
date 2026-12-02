import {FileInput,Input,Textarea} from '../components/Input';
import {PremiumSelect} from '../components/PremiumSelect';
import {useUnsavedChanges} from '../lib/unsavedChanges';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowRight, Building2, FileText, Mail, MapPin, Pencil, Phone, Plus,
  Search, SlidersHorizontal, Users, X, UploadCloud, Loader2,
} from 'lucide-react';
import { useAuth } from '../auth/context';
import { hasPermission } from '../domain/workflow';
import { supabase } from '../lib/supabase';
import { WorkspaceDialog } from '../components/WorkspaceDialog';
import { FormSection, FormGrid, FormField } from '../components/FormLayout';
import { WorkspaceEmptyState, WorkspaceFilterBar } from '../components/WorkspacePrimitives';
import type { Budget, Company } from '../types';
import { StatusBadge } from '../components/StatusBadge';
import { formatCurrency, totalWithTax } from '../calc';
import { formatDatePt } from '../lib/formatDate';
import { BusinessLinksPanel } from '../components/BusinessLinksPanel';
import { ProfileImage } from '../components/ProfileImage';
import { errorMessage, normalizeProfileImage } from '../lib/messaging';
import {searchCompanies,searchCompanyBudgets} from '../lib/directorySearch';
import {BudgetConsultationDialog} from '../components/BudgetConsultation';
import {ConfirmActionDialog} from '../components/ConfirmActionDialog';
import {findCompanyDuplicates,normalizeTax,normalizeEmail} from '../lib/companyDuplicates';
import type {CompanyDuplicate} from '../lib/companyDuplicates';
import {CompanyCRMPanel} from '../components/CompanyCRMPanel';
import {CompanyMergeDialog} from '../components/CompanyMergeDialog';

type Props = {
  companies: Company[];
  budgets: Budget[];
  onRefresh: () => void | Promise<void>;
  onOpenInternalNotes?: (budgetId:string) => void;
  onSeeBudgets?: (companyId: string) => void;
  initialSelection?:Company|null;
  onSelectionHandled?:()=>void;
  onNewBudget?:(company:Company)=>void;
};
type Fields = {
  name:string;city:string;sector:string;email:string;phone:string;
  tax_id:string;address:string;website:string;notes:string;
};
const blank:Fields = {
  name:'',city:'',sector:'',email:'',phone:'',
  tax_id:'',address:'',website:'',notes:'',
};

export function CompaniesView({ companies, budgets, onRefresh, onOpenInternalNotes, onSeeBudgets,initialSelection,onSelectionHandled,onNewBudget }: Props) {
  const { profile, demoMode } = useAuth();
  const canManage = !demoMode && (profile?.role === 'admin' || profile?.role === 'company_admin') && hasPermission(profile, 'manage_clients');
  const [query, setQuery] = useState('');
  const [sectorFilter,setSectorFilter] = useState('all');
  const [sort,setSort] = useState<'name'|'recent'|'quotes'>('name');
  const [clientStatus,setClientStatus]=useState<'all'|'active'|'inactive'>('all');
  const [page,setPage]=useState(0),[serverPage,setServerPage]=useState<{items:Company[];total:number}>({items:[],total:0});
  const [searchLoading,setSearchLoading]=useState(false),[searchError,setSearchError]=useState('');
  const [historyPage,setHistoryPage]=useState(0),[history,setHistory]=useState<{items:Budget[];total:number}>({items:[],total:0});
  const [historyLoading,setHistoryLoading]=useState(false),[historyError,setHistoryError]=useState('');
  const [retry,setRetry]=useState(0);
  const [detailId,setDetailId] = useState<string|null>(null);
  const [consulting,setConsulting]=useState<string|null>(null);
  const [detailTab,setDetailTab] = useState<'overview'|'quotes'|'crm'>('overview');
  const [mergeTarget,setMergeTarget]=useState<Company|null>(null);
  const [selected, setSelected] = useState<Company | null>(null);
  const [form, setForm] = useState<Fields>(blank);
  const [isOpen, setIsOpen] = useState(false);
  const [initialForm,setInitialForm]=useState<Fields>(blank);
  const dirty=isOpen&&JSON.stringify(form)!==JSON.stringify(initialForm);
  useUnsavedChanges(dirty);
  const [discardTarget,setDiscardTarget]=useState<Company|'close'|null>(null);
  const [detailOverride,setDetailOverride]=useState<Company|null>(null);
  useEffect(()=>{if(initialSelection){setDetailOverride(initialSelection);setDetailId(initialSelection.id);setDetailTab('overview');onSelectionHandled?.();}},[initialSelection,onSelectionHandled]);
  const [duplicateReview,setDuplicateReview]=useState<CompanyDuplicate[]|null>(null);
  const [duplicateCheck,setDuplicateCheck]=useState<{key:string;matches:CompanyDuplicate[];error:string;loading:boolean}>({key:'',matches:[],error:'',loading:false});
  const duplicateKey=JSON.stringify([selected?.id,normalizeTax(form.tax_id),normalizeEmail(form.email)]);
  function closeForm(){if(saving)return;if(dirty)setDiscardTarget('close');else setIsOpen(false);}
  useEffect(()=>{
    if(!isOpen||!canManage)return;
    let active=true;setDuplicateCheck({key:duplicateKey,matches:[],error:'',loading:true});
    const timer=window.setTimeout(()=>{void findCompanyDuplicates(supabase,form.tax_id,form.email,selected?.id).then(matches=>{if(active)setDuplicateCheck({key:duplicateKey,matches,error:'',loading:false});}).catch(cause=>{if(active)setDuplicateCheck({key:duplicateKey,matches:[],error:errorMessage(cause),loading:false});});},350);
    return()=>{active=false;window.clearTimeout(timer);};
  },[isOpen,canManage,duplicateKey,form.tax_id,form.email,selected?.id]);
  function showDuplicate(company:Company){setDuplicateReview(null);if(dirty)setDiscardTarget(company);else{setIsOpen(false);setDetailOverride(company);setDetailId(company.id);setDetailTab('overview');}}
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [uploadingLogo,setUploadingLogo]=useState(false);
  const [logoError,setLogoError]=useState('');
  async function uploadLogo(company:Company,file:File) {
    if(!canManage||!company.organization_id||uploadingLogo)return;
    setUploadingLogo(true);setLogoError('');let path:string|null=null;let saved=false;
    try {
      const blob=await normalizeProfileImage(file);
      path=`${company.organization_id}/${company.id}/${crypto.randomUUID()}.webp`;
      const {error:failure}=await supabase.storage.from('tercis-company-media').upload(path,blob,{contentType:'image/webp',upsert:false});
      if(failure)throw failure;
      const {error:updateError}=await supabase.from('companies').update({logo_path:path}).eq('id',company.id).select('id').single();
      if(updateError)throw updateError;saved=true;await onRefresh();
    }catch(cause){setLogoError(saved?'Imagem guardada. Atualiza a lista para a visualizar.':errorMessage(cause));
      if(path&&!saved)await supabase.storage.from('tercis-company-media').remove([path]);
    }finally{setUploadingLogo(false);}
  }
  const [serverCounts,setServerCounts] = useState<Record<string,number>|null>(null);
  useEffect(()=>{
    if(demoMode){setServerCounts(null);return;}
    let active=true;
    void supabase.rpc('tercis_company_budget_counts').then(({data,error:failure})=>{
      if(!active)return;
      if(failure||!Array.isArray(data)){setServerCounts(null);return;}
      setServerCounts(Object.fromEntries(data.map((row:{company_id:string;quote_count:number})=>
        [row.company_id,Number(row.quote_count)])));
    });
    return ()=>{active=false;};
  },[demoMode,profile?.id,companies,retry]);

  const counts=useMemo(()=>{
    const result=new Map<string,number>();
    for(const budget of budgets)if(budget.company_id){
      result.set(budget.company_id,(result.get(budget.company_id)||0)+1);
    }
    return result;
  },[budgets]);
  const countFor=useCallback((id:string)=>serverCounts?.[id]??counts.get(id)??0,[serverCounts,counts]);
  const sectorOptions=useMemo(()=>[...new Set(companies.map(c=>c.sector||'').filter(Boolean))]
    .sort((a,b)=>a.localeCompare(b,'pt-PT')),[companies]);
  const localFiltered = useMemo(() => {
    const q=query.toLocaleLowerCase('pt-PT').trim();
    return [...companies].filter(company=>
      (clientStatus==='all'||(clientStatus==='active')===(company.active!==false))&&
      (sectorFilter==='all'||company.sector===sectorFilter)&&
      (!q||[company.name,company.city,company.sector,company.email,company.phone,company.tax_id]
        .some(value=>(value||'').toLocaleLowerCase('pt-PT').includes(q))))
      .sort((first,second)=>sort==='quotes'
        ?countFor(second.id)-countFor(first.id)||first.name.localeCompare(second.name,'pt-PT')
        :sort==='recent'
          ?(second.created_at||'').localeCompare(first.created_at||'')
          :first.name.localeCompare(second.name,'pt-PT'));
  },[companies,query,sectorFilter,sort,countFor,clientStatus]);
  useEffect(()=>{setPage(0);},[query,sectorFilter,sort,clientStatus]);
  useEffect(()=>{
    if(demoMode)return;
    let active=true;setSearchLoading(true);setSearchError('');
    const timer=window.setTimeout(()=>{
      void searchCompanies(supabase,{query,sector:sectorFilter,sort,page,status:clientStatus},serverCounts)
        .then(result=>{if(active)setServerPage(result);})
        .catch(cause=>{if(active){setServerPage({items:[],total:0});setSearchError(errorMessage(cause));}})
        .finally(()=>{if(active)setSearchLoading(false);});
    },200);
    return()=>{active=false;window.clearTimeout(timer);};
  },[demoMode,query,sectorFilter,sort,page,serverCounts,companies,retry,clientStatus]);
  const filtered=searchLoading&&!demoMode?[]:demoMode?localFiltered.slice(page*25,(page+1)*25):serverPage.items;
  const found=demoMode?localFiltered.length:serverPage.total;
  const pages=Math.max(1,Math.ceil(found/25));
  const detailCompany=companies.find(company=>company.id===detailId)??serverPage.items.find(company=>company.id===detailId)??(detailOverride?.id===detailId?detailOverride:null);
  const localDetailBudgets=useMemo(()=>budgets
    .filter(budget=>budget.company_id===detailId)
    .sort((first,second)=>(second.created_at||second.date||'')
      .localeCompare(first.created_at||first.date||'')),
    [budgets,detailId]);
  useEffect(()=>{setHistoryPage(0);},[detailId]);
  useEffect(()=>{
    if(demoMode||!detailId)return;
    let active=true;setHistoryLoading(true);setHistoryError('');setHistory({items:[],total:0});
      void searchCompanyBudgets(supabase,detailId,historyPage,10,true)
      .then(result=>{if(active)setHistory(result);})
      .catch(cause=>{if(active)setHistoryError(errorMessage(cause));})
      .finally(()=>{if(active)setHistoryLoading(false);});
    return()=>{active=false;};
  },[detailId,historyPage,demoMode,retry]);
  const detailBudgets=demoMode?localDetailBudgets.slice(historyPage*10,(historyPage+1)*10):history.items;
  const historyTotal=demoMode?localDetailBudgets.length:history.total;
  function openDetails(company:Company){
    setDetailOverride(company);
    setDetailId(company.id);
    setDetailTab('overview');
    setError(null);
  }

  function open(company: Company | null) {
    setDuplicateReview(null);setDiscardTarget(null);
    setSelected(company);
    const next=company ? {
      name: company.name, city: company.city || '', sector: company.sector || '',
      email: company.email || '', phone: company.phone || '',
      tax_id:company.tax_id||'',address:company.address||'',
      website:company.website||'',notes:company.notes||'',
    } : blank;
    setForm(next);setInitialForm(next);
    setError(null);
    setIsOpen(true);
  }

  async function save(duplicatesAccepted=false) {
    if (!canManage || !profile || saving) return;
    const name = form.name.trim();
    if (!name) { setError('Indique o nome do cliente.'); return; }
    if (form.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) {
      setError('Introduza um endereço de email válido.'); return;
    }
    const website=form.website.trim();
    if(website){
      try {
        const parsed=new URL(website);
        if(!['http:','https:'].includes(parsed.protocol))throw new Error('unsupported');
      }catch{
        setError('Introduza um website válido com https:// ou http://.');
        return;
      }
    }
    if(form.notes.length>2000){setError('As notas não podem ultrapassar 2000 caracteres.');return;}
    setSaving(true);
    setError(null);
    try {
      if(!duplicatesAccepted){
        const matches=await findCompanyDuplicates(supabase,form.tax_id,form.email,selected?.id);
        if(matches.length){setDuplicateReview(matches);return;}
      }
      const fields = {
        name, city:form.city.trim(), sector:form.sector.trim(),
        email:form.email.trim().toLowerCase(), phone:form.phone.trim(),
        tax_id:form.tax_id.trim(),address:form.address.trim(),
        website,notes:form.notes.trim(),
      };
      const result = selected
        ? await supabase.from('companies').update(fields).eq('id',selected.id).select('id').single()
        : await supabase.from('companies').insert({ ...fields, created_by:profile.id }).select('id').single();
      if (result.error) throw result.error;
      setDuplicateReview(null);
      setIsOpen(false);
      try {
        await onRefresh();
      } catch {
        // A successful write must not be reported as a failed write.
        setError('Cliente guardado. A lista não atualizou devido a uma falha de ligação.');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível guardar este cliente.');
    } finally {
      setSaving(false);
    }
  }

  return <div className="tercis-page clients-page space-y-4">
    {mergeTarget&&<CompanyMergeDialog target={mergeTarget} onClose={()=>setMergeTarget(null)} onMerged={async()=>{setRetry(v=>v+1);await onRefresh();}}/>}
    {consulting&&<BudgetConsultationDialog budgetId={consulting} demoBudget={demoMode?budgets.find(b=>b.id===consulting):undefined} onClose={()=>setConsulting(null)}/>}
    <header className="tercis-head">
      <div>
        <p className="tercis-eyebrow">Tercis / CRM</p>
        <h1 className="tercis-title">Clientes</h1>
        <p className="tercis-subtitle mt-2">Relações que crescem. Contactos, propostas e histórico numa única ficha.</p>
      </div>
      {canManage && <button onClick={()=>open(null)} className="tercis-button tercis-button-primary inline-flex items-center gap-2"><Plus size={17}/> Novo cliente</button>}
    </header>

    {error && !isOpen && <p role="status" className="tercis-note">{error}</p>}
    {searchError&&<div role="alert" className="chat-error">{searchError}<button className="tercis-button tercis-button-neutral ml-2" onClick={()=>setRetry(value=>value+1)}>Tentar pesquisar novamente</button></div>}
    {searchLoading&&<p role="status" className="tercis-note">A pesquisar clientes no servidor…</p>}

    <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
      <div className="tercis-stat"><div className="text-[11px] text-slate-500">Clientes encontrados</div>
        <strong className="block mt-1 text-[23px] tracking-tight tabular-nums">{searchLoading?'…':found}</strong></div>
      <div className="tercis-stat"><div className="text-[11px] text-slate-500">Com email nesta página</div>
        <strong className="block mt-1 text-[23px] tracking-tight tabular-nums">
          {searchLoading?'…':filtered.filter(c=>Boolean(c.email)).length}</strong></div>
      <div className="tercis-stat col-span-2 sm:col-span-1"><div className="text-[11px] text-slate-500">Com telefone nesta página</div>
        <strong className="block mt-1 text-[23px] tracking-tight tabular-nums">{searchLoading?'…':filtered.filter(c=>Boolean(c.phone)).length}</strong></div>
    </div>
    <div className="tercis-card overflow-hidden">
      <WorkspaceFilterBar count={searchLoading?'A pesquisar…':`${found} clientes`}>
        <label className="tercis-filterbar-search">
          <Search size={16} className="absolute top-[13px] left-3 text-slate-400"/>
          <span className="sr-only">Pesquisar clientes</span>
          <Input className="tercis-input pl-9" type="search" maxLength={100}
            placeholder="Nome, NIF, email ou telefone…"
            value={query} onChange={event=>setQuery(event.target.value)}/>
        </label>
        <PremiumSelect className="tercis-input tercis-filterbar-select" aria-label="Estado dos clientes" value={clientStatus} onChange={event=>setClientStatus(event.target.value as typeof clientStatus)}><option value="all">Todos os clientes</option><option value="active">Ativos</option><option value="inactive">Inativos</option></PremiumSelect>
        <label className="tercis-filterbar-select">
          <span className="sr-only">Filtrar por setor</span>
          <PremiumSelect aria-label="Filtrar por setor" value={sectorFilter}
            onChange={e=>setSectorFilter(e.target.value)} className="tercis-input">
            <option value="all">Todos os setores</option>
            {sectorOptions.map(sector=><option key={sector} value={sector}>{sector}</option>)}
          </PremiumSelect>
        </label>
        <label className="tercis-filterbar-select inline-flex gap-2 items-center">
          <SlidersHorizontal size={15} className="text-slate-400 shrink-0"/>
          <span className="sr-only">Ordenar clientes</span>
          <PremiumSelect aria-label="Ordenar clientes" value={sort}
            onChange={e=>setSort(e.target.value as typeof sort)} className="tercis-input">
            <option value="name">Nome (A–Z)</option>
            <option value="recent">Mais recentes</option>
            <option value="quotes">Mais orçamentos</option>
          </PremiumSelect>
        </label>
        {(query||sectorFilter!=='all'||sort!=='name'||clientStatus!=='all')&&<button type="button"
          onClick={()=>{setQuery('');setSectorFilter('all');setSort('name');setClientStatus('all');}}
          className="tercis-button tercis-button-neutral"><X size={14}/> Limpar</button>}
      </WorkspaceFilterBar>
    </div>

    {!filtered.length&&!searchLoading&&!searchError ? <div className="tercis-card">
      <WorkspaceEmptyState icon={<Building2 size={23}/>}
        title={query||sectorFilter!=='all'||clientStatus!=='all' ? 'Nenhum cliente para estes filtros' : 'Ainda não existem clientes'}
        description={query||sectorFilter!=='all'||clientStatus!=='all' ? 'Altere os filtros ou procure por nome, NIF ou contacto.' : 'Adicione um cliente para começar a gerir as propostas.'}/>
    </div> : <div className="client-directory-grid" aria-busy={searchLoading}>
      {filtered.map(company => <article key={company.id} className="client-directory-card tercis-card tercis-workspace-interactive min-w-0">
        <div className="client-row-tools">
          <ProfileImage path={company.logo_path} bucket="tercis-company-media" name={company.name}/>
          <span className={'client-state '+(company.active===false?'is-inactive':'')}>{company.active===false?'Inativo':'Ativo'}</span>
          <div className="flex items-center gap-1">
            {canManage && <button type="button" aria-label={'Editar ' + company.name}
              onClick={()=>open(company)}
              className="rounded-lg p-2 text-slate-500 hover:bg-blue-50 hover:text-blue-700">
              <Pencil size={16}/></button>}
            <button type="button" onClick={()=>openDetails(company)}
              aria-label={'Abrir ficha de ' + company.name}
              className="rounded-lg p-2 text-blue-700 hover:bg-blue-50"><ArrowRight size={17}/></button>
          </div>
        </div>
        <div className="client-row-identity">
          <button type="button" title={company.name} onClick={()=>openDetails(company)}
            className="font-bold text-[15px] text-slate-900 hover:text-blue-700 truncate block max-w-full text-left">
            {company.name}
          </button>
          <p className="text-xs text-slate-500 mt-1">{company.sector || 'Setor não definido'}</p>
          {company.tax_id&&<small className="client-tax-id">NIF / VAT · {company.tax_id}</small>}
          {company.is_example&&<span className="example-record-badge">Demonstração · empresa fictícia</span>}
        </div>
        <div className="client-row-contacts text-sm text-slate-600">
          <p className="flex items-center gap-2 truncate"><MapPin size={14} className="text-slate-400 shrink-0"/>{company.city || 'Localização não definida'}</p>
          {company.email && <a href={'mailto:'+company.email}
            className="flex items-center gap-2 truncate hover:text-blue-700"
            title={'Enviar email para '+company.email}>
            <Mail size={14} className="text-slate-400 shrink-0"/>{company.email}</a>}
          {company.phone && <a href={'tel:'+company.phone.replace(/[^0-9+]/g,'')}
            className="flex items-center gap-2 truncate hover:text-blue-700">
            <Phone size={14} className="text-slate-400 shrink-0"/>{company.phone}</a>}
        </div>
        <div className="client-row-history text-xs">
          <span className="text-slate-500">{serverCounts?'Orçamentos associados':'Orçamentos carregados'}</span>
          <button className="client-history-link" type="button" aria-label={'Histórico comercial de '+company.name} onClick={()=>{openDetails(company);setDetailTab('quotes');}}><strong>{countFor(company.id)}</strong> <ArrowRight size={14}/></button>
        </div>
      </article>)}
    </div>}

    {pages>1&&<div className="client-directory-pagination flex items-center justify-between gap-3 py-3" aria-label="Paginação de clientes">
      <button className="tercis-button tercis-button-neutral" disabled={searchLoading||page===0} onClick={()=>setPage(value=>value-1)}>Clientes anteriores</button>
      <span className="text-xs">Página {page+1} de {pages} · {found} resultados</span>
      <button className="tercis-button tercis-button-neutral" disabled={searchLoading||page+1>=pages} onClick={()=>setPage(value=>value+1)}>Clientes seguintes</button>
    </div>}
    <BusinessLinksPanel companies={companies}/>
    <WorkspaceDialog open={Boolean(detailCompany)} onClose={()=>setDetailId(null)}
      title={detailCompany?.name||'Ficha do cliente'} size="xl" presentation="drawer" className="client-record-drawer"
      description="Informação comercial e orçamentos associados à conta."
      footer={<>
        <button type="button" onClick={()=>setDetailId(null)}
          className="tercis-button tercis-button-neutral">Fechar</button>
        {detailCompany&&canManage&&<button type="button" className="tercis-button tercis-button-neutral" onClick={()=>setMergeTarget(detailCompany)}>Juntar duplicado</button>}
        {detailCompany&&canManage&&<button type="button" onClick={()=>{
          const target=detailCompany;setDetailId(null);open(target);
        }} className="tercis-button tercis-button-primary"><Pencil size={14}/> Editar cliente</button>}
      </>}>
      {detailCompany&&<>
        <section className="company-record-hero"><ProfileImage path={detailCompany.logo_path} bucket="tercis-company-media" name={detailCompany.name}/><div><span>CLIENTE · {detailCompany.tax_id||'NIF por indicar'}</span><h3>{detailCompany.sector||'Setor por definir'}</h3><p>{detailCompany.city||'Localidade por definir'}</p></div><strong>{detailCompany.active!==false?'Ativo':'Inativo'}</strong>{canManage&&<label className="company-logo-upload" title="JPG, PNG ou WebP · até 5 MB">{uploadingLogo?<Loader2 size={16} className="animate-spin"/>:<UploadCloud size={16}/>}<span>{uploadingLogo?'A enviar…':'Alterar logótipo'}</span><FileInput type="file" className="sr-only" accept="image/png,image/jpeg,image/webp" disabled={uploadingLogo} onChange={event=>{const file=event.target.files?.[0];event.target.value='';if(file)void uploadLogo(detailCompany,file);}}/></label>}</section>
        <div className="company-record-metrics"><div><small>Propostas associadas</small><strong>{serverCounts?.[detailCompany.id]??counts.get(detailCompany.id)??0}</strong></div><div><small>Dados preenchidos</small><strong>{[detailCompany.name,detailCompany.tax_id,detailCompany.email,detailCompany.phone,detailCompany.address,detailCompany.city,detailCompany.website].filter(Boolean).length} / 7</strong></div><div><small>Identificação fiscal</small><strong>{detailCompany.tax_id||'Por preencher'}</strong></div></div>
        <div className="company-quick-actions" aria-label="Ações rápidas do cliente">
          {detailCompany.email&&<a href={'mailto:'+detailCompany.email}><Mail size={16}/><span>Enviar email<small>{detailCompany.email}</small></span></a>}
          {detailCompany.phone&&<a href={'tel:'+detailCompany.phone.replace(/[^0-9+]/g,'')}><Phone size={16}/><span>Telefonar<small>{detailCompany.phone}</small></span></a>}
          {onNewBudget&&detailCompany.active!==false&&<button type="button" onClick={()=>{const company=detailCompany;setDetailId(null);onNewBudget(company);}}><Plus size={16}/><span>Novo orçamento<small>Preparar para este cliente</small></span><ArrowRight size={14}/></button>}
        </div>
        <div className="flex flex-wrap gap-2 border-b border-slate-100 pt-4 pb-3" role="group"
          aria-label="Secções da ficha de cliente">
          <button type="button" aria-pressed={detailTab==='overview'}
            className="tercis-client-tab"
            onClick={()=>setDetailTab('overview')}><Users size={14}/> Visão geral</button>
          <button type="button" aria-pressed={detailTab==='quotes'}
            className="tercis-client-tab"
            onClick={()=>setDetailTab('quotes')}><FileText size={14}/> Orçamentos ({countFor(detailCompany.id)})</button>
          <button type="button" className="tercis-client-tab" aria-pressed={detailTab==='crm'} onClick={()=>setDetailTab('crm')}>Contactos e tarefas</button>
        </div>
        {detailTab==='crm'&&<CompanyCRMPanel company={detailCompany} canManage={canManage} onRefresh={async()=>{setRetry(v=>v+1);await onRefresh();}}/>}
        {detailTab==='overview'&&<div className="pt-4 space-y-4">
          {logoError&&<p role="alert" className="text-sm text-rose-700">{logoError}</p>}
          <div className="client-overview-fields grid grid-cols-1 sm:grid-cols-2 gap-3">
            {([
              ['Setor',detailCompany.sector||'Não definido'],
              ['Localidade',detailCompany.city||'Não definida'],
              ['Telefone',detailCompany.phone||'Não indicado'],
              ['Email',detailCompany.email||'Não indicado'],
              ['Morada',detailCompany.address||'Não indicada'],
              ['Data de registo',formatDatePt(detailCompany.created_at)],
            ] as const).map(([label,value])=><div key={label}
              className="rounded-xl border border-slate-100 bg-slate-50 px-3.5 py-3 min-w-0">
              <span className="block text-[11px] text-slate-500">{label}</span>
              <strong className="block text-[12px] font-semibold text-slate-800 mt-1 break-words">{value}</strong>
            </div>)}
          </div>
          {detailCompany.website&&/^https?:\/\//i.test(detailCompany.website)&&
            <a href={detailCompany.website} target="_blank" rel="noopener noreferrer"
              className="tercis-button tercis-button-neutral" aria-label="Abrir website do cliente">
              Website do cliente <ArrowRight size={14}/>
            </a>}
          {detailCompany.notes&&<section className="rounded-xl border border-slate-100 p-3.5">
            <h3 className="text-[12px] font-bold">Notas do cliente</h3>
            <p className="text-[12px] whitespace-pre-wrap break-words text-slate-600 mt-2">{detailCompany.notes}</p>
          </section>}
        </div>}
        {detailTab==='quotes'&&<div className="pt-4">
          {historyLoading&&<p role="status">A consultar o histórico completo…</p>}
          {historyError&&<div role="alert" className="chat-error">{historyError}<button className="tercis-button tercis-button-neutral ml-2" onClick={()=>setRetry(value=>value+1)}>Repetir histórico</button></div>}
          {detailBudgets.length===0&&!historyLoading&&!historyError
            ?<WorkspaceEmptyState icon={<FileText size={23}/>}
              title="Sem orçamentos nesta página"
              description="A pesquisa consulta todos os orçamentos autorizados deste cliente."/>
            :<div className="divide-y divide-slate-100">
              {detailBudgets.map(budget=><article key={budget.id}
                className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 py-3">
                <div className="min-w-0 w-full sm:w-auto sm:flex-1">
                  <p className="text-[12px] font-semibold text-slate-900">{budget.name||budget.ref}</p>
                  <p className="mt-1 text-[11px] text-slate-500">{budget.ref} · {formatDatePt(budget.date)}</p>
                  <div className="mt-1.5"><StatusBadge status={budget.status} size="sm"/></div>
                </div>
                <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto sm:justify-end">
                  <strong className="text-[12px] tabular-nums">{formatCurrency(totalWithTax(budget,budget.items||[]))}</strong>
                  {onOpenInternalNotes&&<button type="button"
                    onClick={()=>{setDetailId(null);onOpenInternalNotes(budget.id);}}
                    className="tercis-button tercis-button-neutral">
                    Notas internas
                  </button>}
                  <button type="button" onClick={()=>setConsulting(budget.id)}
                    className="tercis-button tercis-button-neutral">Consultar orçamento</button>
                </div>
              </article>)}
            </div>}
          <p className="mt-3 text-[11px] text-slate-500">
            {historyTotal} orçamentos autorizados · página {historyPage+1} de {Math.max(1,Math.ceil(historyTotal/10))}.
          </p>
          <div className="flex gap-2 mt-2">
            <button className="tercis-button tercis-button-neutral" disabled={historyLoading||historyPage===0} onClick={()=>setHistoryPage(value=>value-1)}>Orçamentos anteriores</button>
            <button className="tercis-button tercis-button-neutral" disabled={historyLoading||(historyPage+1)*10>=historyTotal} onClick={()=>setHistoryPage(value=>value+1)}>Orçamentos seguintes</button>
          </div>
          {onSeeBudgets&&<button type="button" onClick={()=>{
            const id=detailCompany.id;setDetailId(null);onSeeBudgets(id);
          }} className="tercis-button tercis-button-primary mt-3">
            Consultar orçamentos do cliente <ArrowRight size={14}/>
          </button>}
        </div>}
      </>}
    </WorkspaceDialog>

    <WorkspaceDialog open={isOpen && canManage} onClose={closeForm} busy={saving}
      title={selected ? 'Editar cliente' : 'Novo cliente'} size="lg" presentation="drawer"
      description="Identificação e contactos do cliente, organizados por assunto."
      footer={<>
        <button type="button" disabled={saving} onClick={closeForm}
          className="tercis-button tercis-button-neutral">Cancelar</button>
        <button type="button" disabled={saving} onClick={() => { void save(); }}
          className="tercis-button tercis-button-primary">
          {saving ? 'A guardar…' : 'Guardar cliente'}
        </button>
      </>}>
      <fieldset disabled={saving} className="min-w-0">
      {duplicateCheck.key===duplicateKey&&duplicateCheck.loading&&(form.tax_id.trim()||form.email.trim())&&<p role="status" className="crm-duplicate-status">A verificar NIF e email…</p>}
      {duplicateCheck.key===duplicateKey&&duplicateCheck.error&&<p role="alert" className="crm-duplicate-notice">{duplicateCheck.error}</p>}
      {duplicateCheck.key===duplicateKey&&duplicateCheck.matches.length>0&&<section className="crm-duplicate-notice" aria-label="Possíveis clientes repetidos"><strong>Já existem clientes com estes dados</strong><p>Reveja a ficha existente antes de criar outro registo.</p>{duplicateCheck.matches.map(company=><button key={company.id} type="button" onClick={()=>showDuplicate(company)}><Building2 size={15}/><span>{company.name}<small>{[company.matched_tax&&'Mesmo NIF',company.matched_email&&'Mesmo email',!company.active&&'Inativo'].filter(Boolean).join(' · ')}</small></span><ArrowRight size={14}/></button>)}</section>}
      <div className="company-editor-identity"><ProfileImage path={selected?.logo_path} bucket="tercis-company-media" name={form.name||'Empresa'}/><div><h3>{form.name||'Nova ficha comercial'}</h3><p>{selected?'Identificação, imagem e contactos da empresa.':'Preenche os dados da empresa. A imagem pode ser carregada na ficha guardada.'}</p></div></div>
      <FormSection title="Identificação" description="Dados usados nas propostas e nas pesquisas.">
        <FormGrid>
          <FormField label="Nome da empresa" required wide>
            <Input data-autofocus className="tercis-input" required maxLength={200}
              value={form.name} onChange={event => setForm(prev => ({ ...prev, name:event.target.value }))}
              placeholder="Ex.: Empresa Industrial, Lda."/>
          </FormField>
          <FormField label="Setor">
            <Input className="tercis-input" value={form.sector} maxLength={120}
              onChange={event => setForm(prev => ({ ...prev, sector:event.target.value }))}
              placeholder="Ex.: Automação industrial"/>
          </FormField>
          <FormField label="Localidade">
            <Input className="tercis-input" value={form.city} maxLength={120}
              onChange={event => setForm(prev => ({ ...prev, city:event.target.value }))}
              placeholder="Ex.: Aveiro"/>
          </FormField>
        </FormGrid>
      </FormSection>
      <FormSection title="Contactos" description="Informação para comunicar com a empresa.">
        <FormGrid>
          <FormField label="Email comercial" size="lg">
            <Input className="tercis-input" type="email" autoComplete="email" value={form.email}
              onChange={event => setForm(prev => ({ ...prev, email:event.target.value }))}
              placeholder="contacto@empresa.pt"/>
          </FormField>
          <FormField label="Telefone" size="sm">
            <Input className="tercis-input" type="tel" autoComplete="tel" value={form.phone}
              onChange={event => setForm(prev => ({ ...prev, phone:event.target.value }))}
              placeholder="+351 234 000 000"/>
          </FormField>
        </FormGrid>
      </FormSection>
      <FormSection title="Identificação fiscal e morada" description="Informação adicional para os documentos comerciais.">
        <FormGrid>
          <FormField label="NIF / identificação fiscal" size="sm">
            <Input className="tercis-input" value={form.tax_id} maxLength={36}
              placeholder="NIF ou VAT ID" onChange={event=>setForm(prev=>({...prev,tax_id:event.target.value}))}/>
          </FormField>
          <FormField label="Morada completa" wide>
            <Input className="tercis-input" autoComplete="street-address" maxLength={250}
              value={form.address} placeholder="Rua, número, edifício…"
              onChange={event=>setForm(prev=>({...prev,address:event.target.value}))}/>
          </FormField>
        </FormGrid>
      </FormSection>
      <FormSection title="Website e notas" description="Dados úteis para acompanhamento comercial.">
        <FormGrid>
          <FormField label="Website" wide hint="Indique um endereço completo com https:// ou http://.">
            <Input className="tercis-input" type="url" maxLength={250}
              placeholder="https://empresa.pt" value={form.website}
              onChange={event=>setForm(prev=>({...prev,website:event.target.value}))}/>
          </FormField>
          <FormField label="Notas comerciais" wide>
            <Textarea className="tercis-input resize-y min-h-[88px]" maxLength={2000} rows={3}
              value={form.notes} placeholder="Informações e condições relevantes sobre este cliente…"
              onChange={event=>setForm(prev=>({...prev,notes:event.target.value}))}/>
          </FormField>
        </FormGrid>
      </FormSection>
      {error && <p role="alert" className="bg-rose-50 border border-rose-200 rounded-xl px-3 py-2 text-xs text-rose-700">{error}</p>}
    </fieldset>
    </WorkspaceDialog>
    <ConfirmActionDialog open={discardTarget!==null} title="Descartar alterações do cliente?" description="Os dados que alterou ainda não foram guardados." confirmLabel={discardTarget==='close'?'Descartar alterações':'Descartar e abrir ficha'} danger onClose={()=>setDiscardTarget(null)} onConfirm={()=>{
      const target=discardTarget;setDiscardTarget(null);setIsOpen(false);setDuplicateReview(null);
      if(target&&target!=='close'){setDetailOverride(target);setDetailId(target.id);setDetailTab('overview');}
    }}><p>Pode cancelar para continuar a editar a ficha do cliente.</p></ConfirmActionDialog>
    <WorkspaceDialog open={duplicateReview!==null} onClose={()=>{if(!saving)setDuplicateReview(null);}} busy={saving} title="Rever possível cliente repetido" size="md" description="O NIF ou email coincide com uma ficha existente. Pode consultar essa ficha ou guardar um registo separado."
      footer={<><button type="button" disabled={saving} className="tercis-button tercis-button-neutral" onClick={()=>setDuplicateReview(null)}>Voltar à edição</button><button type="button" disabled={saving} className="tercis-button tercis-button-primary" onClick={()=>{void save(true);}}>Guardar mesmo assim</button></>}>
      <div className="crm-duplicate-notice">{duplicateReview?.map(company=><button key={company.id} type="button" onClick={()=>showDuplicate(company)}><Building2 size={16}/><span>{company.name}<small>{[company.matched_tax&&'Mesmo NIF',company.matched_email&&'Mesmo email'].filter(Boolean).join(' · ')}</small></span><ArrowRight size={15}/></button>)}</div>{error&&<p role="alert" className="text-sm text-rose-700 mt-3">{error}</p>}
    </WorkspaceDialog>
  </div>;
}
