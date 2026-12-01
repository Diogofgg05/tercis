import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BookOpen, PackagePlus, Search, SlidersHorizontal, Upload, Package, ExternalLink, Tags, CheckCircle2, BadgeEuro, LayoutGrid, List, Clock3,ChevronDown } from 'lucide-react';
import {AnimatePresence,motion,useReducedMotion} from 'framer-motion';
import {studioMotion} from '../design/motionTokens';
import { DEMO_REFERENCE_CATALOG, loadOrganizationCatalogPage, loadOrganizationCatalogCategories } from '../lib/commercialCatalog';
import { readCatalogImport } from '../lib/catalogImport';
import type { ImportedCatalogRow } from '../lib/catalogCsv';
import { formatCurrency } from '../calc';
import { useAuth } from '../auth/context';
import { supabase } from '../lib/supabase';
import { WorkspaceDialog } from '../components/WorkspaceDialog';
import { FormSection, FormGrid, FormField } from '../components/FormLayout';
import { WorkspaceEmptyState } from '../components/WorkspacePrimitives';
import type { CatalogItem } from '../types';
import { ProductDetails, ProductPhoto } from '../components/ProductDetails';
import {createRequestGuard} from '../lib/requestGuard';
import {useUnsavedChanges} from '../lib/unsavedChanges';
import {ConfirmActionDialog} from '../components/ConfirmActionDialog';
import {useWorkspacePulse} from '../hooks/useWorkspaceSync';
import {CatalogCost} from '../components/CatalogCost';
import {browseCatalog} from '../lib/catalogBrowse';
import {priceReviewState,needsVariantReview,technicalHighlights} from '../lib/catalogQuality';
import {CatalogSpecificationsEditor} from '../components/CatalogSpecificationsEditor';
const ManufacturerLibrary=lazy(()=>import('../components/ManufacturerLibrary').then(module=>({default:module.ManufacturerLibrary})));

type EditableItem = { id?:string; code:string;description:string;reference:string;brand:string;category:string;sector:string;unit:string;unit_cost:number;supplier:string;source_url?:string;price_pending?:boolean;specifications?:Record<string,string> };
const empty:EditableItem={code:'',description:'',reference:'',brand:'',category:'',sector:'',unit:'un',unit_cost:0,supplier:''};


export function CatalogView({initialSelection,onSelectionHandled}:{initialSelection?:CatalogItem|null;onSelectionHandled?:()=>void}={}) {
  const pulse=useWorkspacePulse();
  const [priceFiltersOpen,setPriceFiltersOpen]=useState(false);
  const priceFiltersRef=useRef<HTMLDivElement>(null);
  useEffect(()=>{const panel=priceFiltersRef.current;if(panel){panel.inert=!priceFiltersOpen;if(priceFiltersOpen)panel.removeAttribute('aria-hidden');else panel.setAttribute('aria-hidden','true');}},[priceFiltersOpen]);
  const reducedMotion=useReducedMotion();
  const [libraryOpen,setLibraryOpen]=useState(false);
  const {profile,demoMode} = useAuth();
  const canWrite = !demoMode && profile?.active && (profile.role==='admin'||profile.role==='company_admin');
  const [custom,setCustom]=useState<CatalogItem[]>([]);
  const [query,setQuery]=useState('');
  const [category,setCategory]=useState('all');
  const [brand,setBrand]=useState('');
  const [layout,setLayout]=useState<'grid'|'list'>('grid');
  const [sort,setSort]=useState<'balanced'|'code'|'brand'|'recent'>('balanced');
  const [supplier,setSupplier]=useState('');
  const [priceStatus,setPriceStatus]=useState<'all'|'pending'|'confirmed'|'stale'>('all');
  const [staleCount,setStaleCount]=useState<number|null>(null);
  const [revalidate,setRevalidate]=useState<CatalogItem|null>(null);
  const [specRows,setSpecRows]=useState<{key:string;value:string}[]>([]);
  const initialSpecs=useRef('[]');
  const [updatedFrom,setUpdatedFrom]=useState(''),[updatedTo,setUpdatedTo]=useState('');
  const invalidDates=Boolean(updatedFrom&&updatedTo&&updatedFrom>updatedTo);
  const [summary,setSummary]=useState<{total:number;pending_prices:number;verified_references:number;brands:string[]}|null>(null);
  const [summaryError,setSummaryError]=useState('');
  const summaryReads=useRef(createRequestGuard());
  const [confirmCost,setConfirmCost]=useState(false);
  const [costText,setCostText]=useState('');
  const initialCostText=useRef('');
  const [source,setSource]=useState<'all'|'reference'|'custom'>('all');
  const [page,setPage]=useState(0);
  const [loading,setLoading]=useState(!demoMode);
  const [total,setTotal]=useState(0);
  const [serverCategories,setServerCategories]=useState<string[]>([]);
  const [error,setError]=useState('');
  const [selected,setSelected]=useState<EditableItem|null>(null);
  const initialItem=useRef('');
  const initialConfirmCost=useRef(false);
  const dirty=selected!==null&&(JSON.stringify(selected)!==initialItem.current||confirmCost!==initialConfirmCost.current||costText!==initialCostText.current||JSON.stringify(specRows)!==initialSpecs.current);
  useUnsavedChanges(dirty);
  const [discardOpen,setDiscardOpen]=useState(false);
  function closeEditor(){if(busy)return;if(dirty)setDiscardOpen(true);else setSelected(null);}
  function createItem(){const next={...empty};initialSpecs.current='[]';setSpecRows([]);initialItem.current=JSON.stringify(next);initialConfirmCost.current=false;initialCostText.current='';setCostText('');setSelected(next);setConfirmCost(false);setError('');}
  const [detail,setDetail]=useState<CatalogItem|null>(null);
  useEffect(()=>{if(initialSelection){setDetail(initialSelection);onSelectionHandled?.();}},[initialSelection,onSelectionHandled]);
  const [busy,setBusy]=useState(false);
  const [priceHistory,setPriceHistory]=useState<{old_cost:number;new_cost:number;old_supplier:string|null;new_supplier:string|null;changed_at:string}[]>([]);
  const [historyError,setHistoryError]=useState('');
  const [historyLoading,setHistoryLoading]=useState(false);
  const [notice,setNotice]=useState('');
  const [pendingImport,setPendingImport]=useState<{name:string;rows:ImportedCatalogRow[]}|null>(null);
  const latestRequest=useRef(0);

  const reload = useCallback(async () => {
    const token=++latestRequest.current;
    if(demoMode){setCustom([]);setLoading(false);return;}
    if(invalidDates){setCustom([]);setLoading(false);setTotal(0);return;}
    setLoading(true);setError('');
    try {
      const result=await loadOrganizationCatalogPage({
        search:query,category:category==='all'?'':category,brand,page,pageSize:20,extended:true,supplier,priceStatus,updatedFrom,updatedTo,sort,
      });
      // A slow old response must never replace a later server search.
      if(token!==latestRequest.current)return;
      setCustom(result.items);
      setTotal(result.total);
    } catch(cause){
      if(token===latestRequest.current) {
        setCustom([]);
        setTotal(0);
        setError(cause instanceof Error?cause.message:'Falha ao carregar produtos.');
      }
    } finally{if(token===latestRequest.current)setLoading(false);}
  },[demoMode,query,category,brand,page,supplier,priceStatus,updatedFrom,updatedTo,invalidDates,sort]);
  const loadSummary=useCallback(async()=>{
    const request=summaryReads.current.begin();
    if(demoMode)return;
    const [{data,error:failure},quality]=await Promise.all([supabase.rpc('tercis_catalog_summary'),loadOrganizationCatalogPage({extended:true,priceStatus:'stale',pageSize:1})]);
    if(!summaryReads.current.isCurrent(request))return;
    if(failure)throw failure;
    if(!data||!Array.isArray(data.brands)||!Number.isFinite(data.total))throw new Error('Indicadores de catálogo inválidos.');
    setSummary(data);setStaleCount(quality.total);setSummaryError('');
  },[demoMode]);
  useEffect(()=>{
    const guard=summaryReads.current;
    void loadSummary().catch(()=>setSummaryError('Não foi possível consultar os indicadores do catálogo.'));
    return()=>{guard.invalidate();};
  },[loadSummary,profile?.id,pulse]);
  useEffect(()=>{
    if(demoMode)return;
    let active=true;
    void loadOrganizationCatalogCategories().then(values=>{
      if(active)setServerCategories(values);
    }).catch(cause=>{if(active)setError(cause instanceof Error?cause.message:'Erro de categorias.');});
    return ()=>{active=false;};
  },[demoMode,profile?.id]);
  useEffect(()=>{
    const requests=latestRequest;
    if(!demoMode&&!invalidDates)setLoading(true);
    const timer=window.setTimeout(()=>{void reload();},250);
    return ()=>{window.clearTimeout(timer);requests.current++;};
  },[reload,profile?.id,demoMode,invalidDates,pulse]);

  const all=useMemo(()=>demoMode ? DEMO_REFERENCE_CATALOG : custom,[custom,demoMode]);
  const categories=useMemo(()=>demoMode
    ? [...new Set(all.map(item=>item.category).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'pt-PT'))
    : serverCategories,[all,demoMode,serverCategories]);
  const filtered=useMemo(()=>{
    // The tenant catalog RPC already filters and paginates on the server.
    // Filtering its returned page again can silently hide matching results,
    // producing "0 nesta página" despite a positive server total.
    if(!demoMode)return all;
    const q=query.trim().toLocaleLowerCase('pt-PT');
    return browseCatalog(all.filter(item=>(category==='all'||item.category===category) && (!brand||item.brand===brand) &&
      (!supplier.trim()||(item.supplier||'').toLocaleLowerCase('pt-PT').includes(supplier.trim().toLocaleLowerCase('pt-PT'))) &&
      (priceStatus==='all'||priceStatus==='stale'&&['stale','missing_date'].includes(priceReviewState(item))||priceStatus==='pending'&&item.price_pending||priceStatus==='confirmed'&&!item.price_pending) &&
      (!updatedFrom||Boolean(item.price_updated_at&&item.price_updated_at.slice(0,10)>=updatedFrom)) &&
      (!updatedTo||Boolean(item.price_updated_at&&item.price_updated_at.slice(0,10)<=updatedTo)) &&
      (source==='all'||(source==='custom')===Boolean(item.is_custom)) &&
      (!q || [item.code,item.description,item.reference,item.brand,item.category,item.sector]
        .some(field=>(field||'').toLocaleLowerCase('pt-PT').includes(q)))),sort);
  },[all,query,category,source,demoMode,supplier,priceStatus,updatedFrom,updatedTo,brand,sort]);
  const shown=demoMode?filtered.slice(page*20,(page+1)*20):filtered;
  const pages=Math.max(1,Math.ceil((demoMode?filtered.length:total)/20));
  // A narrower search can invalidate the previously selected page.
  // Reset to the first result instead of showing a misleading empty catalog.
  useEffect(() => setPage(0), [query, category, source,brand,supplier,priceStatus,updatedFrom,updatedTo,sort]);

  function edit(item:CatalogItem) {
    if(!canWrite || !item.is_custom) return;
    const next={id:item.id,code:item.code,description:item.description,reference:item.reference,
      brand:item.brand,category:item.category,sector:item.sector,unit:item.unit,
      unit_cost:item.unit_cost,supplier:item.supplier||'',source_url:item.source_url||'',price_pending:item.price_pending,specifications:item.specifications||{}};
    const specifications=Object.entries(item.specifications||{}).map(([key,value])=>({key,value:String(value)}));setSpecRows(specifications);initialSpecs.current=JSON.stringify(specifications);
    initialItem.current=JSON.stringify(next);setSelected(next);
    initialCostText.current=String(item.unit_cost);setCostText(initialCostText.current);
    initialConfirmCost.current=!item.price_pending;
    setConfirmCost(!item.price_pending);
  }
  useEffect(()=>{
    setHistoryError('');setPriceHistory([]);
    if(!selected?.id){setHistoryLoading(false);return;}
    setHistoryLoading(true);
    let active=true;
    void Promise.resolve(supabase.rpc('tercis_catalog_price_history',{p_item_id:selected.id}))
      .then(({data,error})=>{
        if(!active)return;
        if(error){setHistoryError(error.message);return;}
        if(Array.isArray(data))setPriceHistory(data.map(entry=>({
          old_cost:Number(entry.old_cost),new_cost:Number(entry.new_cost),
          old_supplier:entry.old_supplier,new_supplier:entry.new_supplier,
          changed_at:entry.changed_at,
        })));
      }).catch(()=>{if(active)setHistoryError('Não foi possível consultar o histórico de preços.');})
      .finally(()=>{if(active)setHistoryLoading(false);});
    return()=>{active=false;};
  },[selected?.id]);
  async function save() {
    if(!selected || !canWrite || !profile || busy) return;
    if(selected.price_pending&&!confirmCost){setError('Confirma o custo de compra antes de guardar este artigo.');return;}
    const cost=Number(costText.trim().replace(',','.'));
    const specifications=specRows.filter(row=>row.key.trim()||row.value.trim());
    if(specifications.some(row=>!row.key.trim()||!row.value.trim())||new Set(specifications.map(row=>row.key.trim().toLowerCase())).size!==specifications.length){setError('Preencha o nome e o valor de cada característica, sem nomes repetidos.');return;}
    if(!selected.code.trim() || !selected.description.trim() || !/^(?:\d+(?:[.,]\d*)?|[.,]\d+)$/.test(costText.trim()) || !Number.isFinite(cost)||cost<0){
      setError('Preencha o código, a descrição e um custo válido.');return;
    }
    setBusy(true);setError('');
    try {
      const {id,...fields}=selected;
      const cleaned={...fields,specifications:Object.fromEntries(specifications.map(row=>[row.key.trim(),row.value.trim()])),unit_cost:cost,code:fields.code.trim(),description:fields.description.trim(),supplier:fields.supplier.trim(),price_pending:false};
      const response=id
        ? await supabase.from('custom_catalog_items').update(cleaned).eq('id',id).select('id').single()
        : await supabase.from('custom_catalog_items').insert({...cleaned,created_by:profile.id}).select('id').single();
      if(response.error)throw response.error;
      // The write is committed even if refreshing the table fails.
      setSelected(null);
      void loadSummary().catch(()=>setNotice('Alterações guardadas. Não foi possível atualizar os indicadores do catálogo.'));
      try {await reload();}
      catch {setError('Artigo guardado. A lista não atualizou; volte a pesquisar.');}
    } catch(cause){setError(cause instanceof Error?cause.message:'Não foi possível guardar.');}
    finally{setBusy(false);}
  }

  async function confirmCurrentCost(){if(!revalidate||busy)return;setBusy(true);setError('');try{const {data,error}=await supabase.rpc('tercis_confirm_catalog_price',{p_item:revalidate.id,p_expected_version:revalidate.price_review_version??0});if(error)throw error;if(data!==revalidate.id)throw new Error('A revisão não foi confirmada.');setRevalidate(null);setNotice('Custo atual revisto e data de confirmação atualizada.');await Promise.all([reload(),loadSummary()]);}catch(cause){setError(cause instanceof Error?cause.message:(cause as {message?:string})?.message||'Não foi possível confirmar o custo.');}finally{setBusy(false);}}

  async function prepareCsvFile(file:File){
    if(!canWrite||busy)return;
    setError('');setNotice('');setBusy(true);
    try {
      const rows=await readCatalogImport(file);
      setPendingImport({name:file.name,rows});
    }catch(cause){
      setError(cause instanceof Error?cause.message:'Não foi possível ler o ficheiro.');
    }finally{setBusy(false);}
  }

  async function confirmCsvImport(){
    if(!canWrite||busy||!pendingImport)return;
    const rows=pendingImport.rows;
    setBusy(true);setError('');setNotice('');
    try {
      const {data,error:failure}=await supabase.rpc('tercis_import_catalog_batch',{p_items:rows});
      if(failure)throw failure;
      setPendingImport(null);
      setNotice(String(data||rows.length)+' artigos importados ou atualizados. Os preços anteriores foram preservados no histórico.');
      void loadSummary().catch(()=>setNotice('Alterações guardadas. Não foi possível atualizar os indicadores do catálogo.'));
      await reload();
    }catch(cause){
      setError(cause instanceof Error?cause.message:'Erro ao importar o CSV.');
    }finally{setBusy(false);}
  }

    return <div className="tercis-page catalog-page space-y-5">
    {libraryOpen&&canWrite&&<Suspense fallback={<p role="status">A abrir biblioteca de fabricantes…</p>}><ManufacturerLibrary onClose={()=>setLibraryOpen(false)} onRegistered={async()=>{await reload();await loadSummary();}}/></Suspense>}
    <header className="tercis-head">
      <div><p className="tercis-eyebrow">Tercis / Produtos</p><h1 className="tercis-title">Catálogo</h1>
        <p className="tercis-subtitle">As peças certas para o seu próximo projeto.</p></div>
      {canWrite && <div className="flex gap-2 flex-wrap">
        <button className="tercis-button tercis-button-neutral" onClick={()=>setLibraryOpen(true)}><BookOpen size={16}/> Biblioteca de fabricantes</button>
        <label className="workspace-icon-action cursor-pointer" title="Importar Excel / CSV">
          <Upload size={16}/><span className="sr-only">Importar Excel / CSV</span>
          <input type="file" accept=".csv,.xlsx,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" className="sr-only"
            disabled={busy} onChange={event=>{
              const file=event.target.files?.[0];
              event.target.value='';
              if(file)void prepareCsvFile(file);
            }}/>
        </label>
        <button onClick={createItem} type="button"
          className="tercis-button tercis-button-primary"><PackagePlus size={16}/> Novo artigo</button>
      </div>}
    </header>
    {summary&&<div className="catalog-metrics">
      <div><span className="catalog-metric-icon"><Package size={21}/></span><span><strong>{summary.total}</strong><small>Componentes no catálogo</small></span></div>
      <div><span className="catalog-metric-icon"><Tags size={21}/></span><span><strong>{summary.brands.length}</strong><small>Marcas de referência</small></span></div>
      <div><span className="catalog-metric-icon"><CheckCircle2 size={21}/></span><span><strong>{summary.verified_references}</strong><small>Com fonte do fabricante</small></span></div>
      <div><span className="catalog-metric-icon pending"><BadgeEuro size={21}/></span><span><strong>{summary.pending_prices}</strong><small>Custos por confirmar</small></span></div>
    </div>}
    <div className="catalog-brands" role="group" aria-label="Filtrar por marca"><button onClick={()=>{setBrand('');setPage(0);}} aria-pressed={!brand}>Todas as marcas</button>{[...(summary?.brands||[])].sort((a,b)=>a.localeCompare(b)).map(value=><button key={value} data-brand={value} aria-pressed={brand===value} onClick={()=>{setBrand(value);setPage(0);}}>{value}</button>)}</div>
    <div className="catalog-reference-note"><BookOpen size={17}/><span>{demoMode?'Catálogo de demonstração com preços ilustrativos.':'As referências incluem ligações aos fabricantes. Define o teu custo de compra para usar um artigo num orçamento.'}</span></div>
    {!demoMode&&staleCount!==null&&staleCount>0&&<section className="catalog-price-alert" role="status"><Clock3 size={19}/><div><strong>{staleCount} custos precisam de revisão</strong><p>Sem data confirmada ou registados há mais de 180 dias. Os valores existentes são preservados.</p></div><button className="tercis-button tercis-button-neutral" onClick={()=>{setPriceStatus('stale');setPage(0);}}>Rever custos</button></section>}
    {!demoMode && !canWrite && <p className="text-xs text-slate-500">Catálogo em modo consulta. A escrita requer um administrador autorizado e as políticas RLS correspondentes.</p>}

    {notice && <div role="status" className="tercis-note">{notice}</div>}
    {summaryError&&<p role="status" className="tercis-note">{summaryError}</p>}
        {error && <div role="alert" className="bg-rose-50 text-rose-700 border border-rose-200 p-3 rounded-xl text-xs">{error}</div>}

    <section className="tercis-card overflow-hidden">
      <div className="tercis-filterbar">
        <label className="tercis-filterbar-search">
          <Search size={16} className="absolute left-3 top-3 text-slate-400"/>
          <span className="sr-only">Pesquisar artigos</span>
          <input type="search" value={query} onChange={e=>{setQuery(e.target.value);setPage(0)}}
            className="tercis-input pl-9" placeholder="Código, descrição, marca…"/>
        </label>
        <label className="tercis-filterbar-select inline-flex gap-2 items-center">
          <span className="sr-only">Categoria</span>
          <select className="tercis-input" value={category} onChange={e=>{setCategory(e.target.value);setPage(0)}}>
            <option value="all">Todas as categorias</option>
            {categories.map(c=><option key={c} value={c}>{c}</option>)}
          </select></label>
        {demoMode&&<select aria-label="Origem" value={source}
          onChange={e=>{setSource(e.target.value as typeof source);setPage(0)}}
          className="tercis-input tercis-filterbar-select">
          <option value="all">Todas as origens</option>
          <option value="reference">Referência</option>
          <option value="custom">Personalizados</option>
        </select>}
        <button type="button" className={'catalog-refine-button'+(priceFiltersOpen?' is-open':'')} aria-expanded={priceFiltersOpen} aria-controls="catalog-price-filters" onClick={()=>setPriceFiltersOpen(value=>!value)}><SlidersHorizontal size={15}/> Fornecedor e custo <ChevronDown size={13}/>{(supplier||priceStatus!=='all'||updatedFrom||updatedTo)&&<span className="catalog-filter-dot" aria-label="Filtros de custo ativos"/>}</button>
        {(query||brand||sort!=='balanced'||category!=='all'||supplier||priceStatus!=='all'||updatedFrom||updatedTo||(demoMode&&source!=='all'))&&
          <button type="button" className="tercis-button tercis-button-neutral"
            onClick={()=>{setQuery('');setBrand('');setSort('balanced');setCategory('all');setSource('all');setSupplier('');setPriceStatus('all');setUpdatedFrom('');setUpdatedTo('');setPage(0);}}>
            Limpar filtros
          </button>}
      <div className="catalog-browse-toolbar">
        <label><span>Ordenar</span><select className="tercis-input" aria-label="Ordenar catálogo" value={sort} onChange={event=>{setSort(event.target.value as typeof sort);setPage(0);}}><option value="balanced">Explorar todas as marcas</option><option value="brand">Fabricante (A–Z)</option><option value="code">Código (A–Z)</option><option value="recent">Custo atualizado recentemente</option></select></label>
        <div className="catalog-layout-toggle" role="group" aria-label="Apresentação do catálogo"><button type="button" aria-label="Galeria de componentes" aria-pressed={layout==='grid'} onClick={()=>setLayout('grid')}><LayoutGrid size={16}/> Galeria</button><button type="button" aria-label="Lista de componentes" aria-pressed={layout==='list'} onClick={()=>setLayout('list')}><List size={16}/> Lista</button></div>
      </div>
      </div>
      <AnimatePresence initial={false}>{priceFiltersOpen&&<motion.div ref={priceFiltersRef} id="catalog-price-filters" className="catalog-price-filters" aria-label="Filtros de fornecedor e preço" initial={reducedMotion?false:{opacity:0,height:0}} animate={{opacity:1,height:'auto'}} exit={{opacity:0,height:0}} transition={reducedMotion?{duration:0}:studioMotion}>
        <label>Fornecedor<input type="search" className="tercis-input" maxLength={120} aria-label="Filtrar por fornecedor" placeholder="Nome do fornecedor…" value={supplier} onChange={event=>{setSupplier(event.target.value);setPage(0);}}/></label>
        <label>Estado do custo<select className="tercis-input" aria-label="Estado do custo" value={priceStatus} onChange={event=>{setPriceStatus(event.target.value as typeof priceStatus);setPage(0);}}><option value="all">Todos os custos</option><option value="confirmed">Confirmados</option><option value="pending">Por confirmar</option><option value="stale">A rever · mais de 180 dias / sem data</option></select></label>
        <label>Preço atualizado desde<input type="date" className="tercis-input" aria-label="Preço atualizado desde" aria-invalid={invalidDates} value={updatedFrom} max={updatedTo||undefined} onChange={event=>{setUpdatedFrom(event.target.value);setPage(0);}}/></label>
        <label>Preço atualizado até<input type="date" className="tercis-input" aria-label="Preço atualizado até" aria-invalid={invalidDates} value={updatedTo} min={updatedFrom||undefined} onChange={event=>{setUpdatedTo(event.target.value);setPage(0);}}/></label>
        <p>Data do último registo ou alteração do custo/fornecedor. Os artigos pendentes não têm uma data de custo confirmado.</p>
      </motion.div>}</AnimatePresence>
      {invalidDates&&<p role="alert" className="crm-duplicate-notice">A data inicial deve ser anterior ou igual à data final.</p>}
      <div className="catalog-result-count px-4 py-2.5 text-[11px] text-slate-500 flex gap-3 justify-between">
        <span>{invalidDates?'Corrija o intervalo de datas para pesquisar.':loading?'A pesquisar artigos…':error?'Pesquisa indisponível.':`${demoMode?filtered.length:total} artigos encontrados · ${shown.length} nesta página`}</span>
        {loading&&<span>A atualizar catálogo…</span>}
      </div>
      {invalidDates?null:loading?<p role="status" className="p-8 text-center text-sm text-slate-500">A pesquisar artigos…</p>:error
        ?<div className="p-5 text-xs text-rose-700">
            Não foi possível atualizar o catálogo. Verifique a ligação e tente novamente.
            <button type="button" onClick={()=>{void reload();}}
              className="tercis-button tercis-button-neutral ml-3">Tentar novamente</button>
          </div>
        :!shown.length && !loading ? <WorkspaceEmptyState icon={<Package size={23}/>}
        title="Nenhum artigo encontrado" description="Altere os filtros para pesquisar outras referências ou materiais."/> :
      <>
      <div className={layout==='grid'?'catalog-gallery':'md:hidden divide-y divide-slate-100'}>
        {shown.map(item=><motion.article layout="position" key={item.id} initial={reducedMotion?false:{opacity:0,y:10}} animate={{opacity:1,y:0}} transition={reducedMotion?{duration:0}:studioMotion} className="catalog-component-card px-4 py-3.5 space-y-3">
          <div className="flex justify-between items-start gap-2">
            <div className="flex gap-3 min-w-0">
              <button type="button" onClick={()=>setDetail(item)} aria-label={`Ver informação de ${item.reference||item.code}`}><ProductPhoto item={item} shared/></button>
              <div className="min-w-0">
                <span className="catalog-card-brand">{item.brand||'Sem marca'}</span>
                <button type="button" title={item.description} onClick={()=>setDetail(item)} className="text-left text-[13px] font-bold text-slate-900 break-words hover:text-blue-700">{item.description}</button>
                <p className="mt-1 text-[11px] text-slate-500 font-mono">{item.code}</p>
              </div>
            </div>
          </div>
          <p className="catalog-card-category">{item.category||'Outros'}{item.reference&&item.reference!==item.code?' · '+item.reference:''}</p>
          {needsVariantReview(item)&&<p className="catalog-variant-warning">Variante a confirmar na ficha técnica</p>}
          {technicalHighlights(item).length>0&&<dl className="catalog-technical-highlights">{technicalHighlights(item).slice(0,2).map(([key,value])=><div key={key}><dt>{key}</dt><dd>{value}</dd></div>)}</dl>}
          {technicalHighlights(item).length>2&&<details className="catalog-card-specs"><summary>Mais características <span>{technicalHighlights(item).length-2}</span></summary><dl className="catalog-technical-highlights">{technicalHighlights(item).slice(2).map(([key,value])=><div key={key}><dt>{key}</dt><dd>{value}</dd></div>)}</dl></details>}
          <div className="catalog-component-footer pt-3 border-t border-slate-100 flex justify-between items-center gap-2">
            <CatalogCost item={item} demo={demoMode}/>
            {canWrite&&item.is_custom&&<button type="button" onClick={()=>edit(item)}
              className="tercis-button tercis-button-neutral">Editar artigo</button>}
          </div>
          {canWrite&&['stale','missing_date'].includes(priceReviewState(item))&&<button type="button" className="catalog-revalidate-button" onClick={()=>setRevalidate(item)}>Confirmar custo atual</button>}
          {item.source_url&&/^https:\/\//i.test(item.source_url)&&<a href={item.source_url} target="_blank" rel="noopener noreferrer" className="catalog-source-link"><ExternalLink size={13}/> Ficha do fabricante</a>}
        </motion.article>)}
      </div>
      <div className={layout==='list'?'hidden md:block overflow-x-auto':'hidden'}><table className="tercis-table min-w-[660px]">
        <thead><tr><th>Artigo</th><th>Marca / Referência</th><th>Categoria</th><th>Origem</th><th className="text-right">Custo base</th><th className="text-right">Ação</th></tr></thead>
        <tbody>{shown.map(item=><tr key={item.id}>
          <td><button type="button" className="catalog-product-identity" onClick={()=>setDetail(item)} aria-label={`Ver informação de ${item.reference||item.code}`}><ProductPhoto item={item}/><span><strong>{item.description}</strong><small>{item.code}</small></span></button></td>
          <td><div>{item.brand||'—'}</div><div className="text-[11px] text-slate-400">{item.reference||'—'}</div></td>
          <td className="text-slate-600">{item.category||'Outros'}</td>
          <td>{item.source_url&&/^https:\/\//i.test(item.source_url)?<a href={item.source_url} target="_blank" rel="noopener noreferrer" className="catalog-source-link"><ExternalLink size={13}/> Fabricante</a>:<span className="tercis-badge bg-slate-100 text-slate-600">Personalizado</span>}</td>
          <td className="text-right"><CatalogCost item={item} demo={demoMode}/></td>
          <td className="text-right"><button type="button" onClick={()=>setDetail(item)} className="tercis-button tercis-button-neutral">Ver ficha</button></td>
        </tr>)}</tbody>
      </table></div></>}
      {pages>1&&!invalidDates&&!error&&<footer className="p-3 border-t border-slate-100 flex items-center justify-between gap-3">
        <span className="text-xs text-slate-500">Página {Math.min(page+1,pages)} de {pages}</span>
        <div className="flex gap-2">
          <button disabled={loading||page===0} onClick={()=>setPage(p=>Math.max(0,p-1))} className="tercis-button tercis-button-neutral">Anterior</button>
          <button disabled={loading||page>=pages-1} onClick={()=>setPage(p=>p+1)} className="tercis-button tercis-button-neutral">Seguinte</button>
        </div>
      </footer>}
    </section>

    <ProductDetails demo={demoMode} item={detail} onClose={()=>setDetail(null)} onEdit={canWrite?(item)=>{setDetail(null);edit(item);}:undefined}/>
    <ConfirmActionDialog open={revalidate!==null} busy={busy} title="Confirmar o custo de compra atual?" description="Confirme apenas depois de rever o valor e o fornecedor. A revisão atualiza a data, sem alterar o custo." confirmLabel="Confirmar custo atual" onClose={()=>setRevalidate(null)} onConfirm={()=>void confirmCurrentCost()}><p>{revalidate?.description}</p><strong>{formatCurrency(revalidate?.unit_cost||0)}</strong><p>Fornecedor: {revalidate?.supplier||'Por indicar'}</p>{error&&<p role="alert" className="text-rose-700 mt-3">{error}</p>}</ConfirmActionDialog>
    <ConfirmActionDialog open={discardOpen} title="Descartar alterações do artigo?" description="As alterações ao artigo ainda não foram guardadas." confirmLabel="Descartar alterações" danger onClose={()=>setDiscardOpen(false)} onConfirm={()=>{setDiscardOpen(false);setSelected(null);}}><p>Pode cancelar para continuar a editar o artigo e o seu custo.</p></ConfirmActionDialog>
    <WorkspaceDialog open={Boolean(pendingImport)} onClose={() => setPendingImport(null)}
      busy={busy} title="Rever importação do catálogo" size="lg"
      description={pendingImport ? pendingImport.name + ' · ' + pendingImport.rows.length + ' artigos' : undefined}
      footer={<>
        <button type="button" disabled={busy} onClick={() => setPendingImport(null)}
          className="tercis-button tercis-button-neutral">Cancelar</button>
        <button type="button" disabled={busy} onClick={() => {void confirmCsvImport();}}
          className="tercis-button tercis-button-primary">{busy?'A importar…':'Confirmar importação'}</button>
      </>}>
      {pendingImport && <>
        <p className="text-xs text-slate-500 mb-3">Excel: primeira folha, até 100 artigos e 500 KB. Colunas obrigatórias: codigo, descricao, custo. Formata os códigos como texto para preservar zeros iniciais.</p>
        <p className="tercis-note mt-3">Verifique os primeiros artigos. Códigos já existentes serão atualizados; o histórico dos preços anteriores será preservado.</p>
        <div className="overflow-x-auto mt-4 rounded-xl border border-slate-200">
          <table className="tercis-table min-w-[480px]">
            <thead><tr><th>Código</th><th>Descrição</th><th className="text-right">Custo</th></tr></thead>
            <tbody>{pendingImport.rows.slice(0,6).map(row => <tr key={row.code}>
              <td className="font-mono text-[11px]">{row.code}</td>
              <td>{row.description}</td>
              <td className="text-right tabular-nums">{formatCurrency(row.unit_cost)}</td>
            </tr>)}</tbody>
          </table>
        </div>
        {pendingImport.rows.length>6 && <p className="text-[11px] text-slate-500 mt-2">
          A apresentar 6 de {pendingImport.rows.length} artigos.
        </p>}
        {error && <p role="alert" className="text-xs p-3 mt-3 bg-rose-50 rounded-lg text-rose-700">{error}</p>}
      </>}
    </WorkspaceDialog>

    <WorkspaceDialog open={Boolean(selected && canWrite)} busy={busy}
      onClose={closeEditor} title={selected?.id ? 'Editar artigo' : 'Novo artigo'}
      size="lg" presentation="drawer" description="Complete os dados do produto por grupos. Os custos são internos e sujeitos a permissões."
      footer={<>
        <button type="button" disabled={busy} className="tercis-button tercis-button-neutral"
          onClick={closeEditor}>Cancelar</button>
        <button type="button" disabled={busy} className="tercis-button tercis-button-primary"
          onClick={() => { void save(); }}>{busy ? 'A guardar…' : 'Guardar artigo'}</button>
      </>}>
      <fieldset disabled={busy} className="min-w-0">
      {selected && <>
        <FormSection title="Artigo" description="Identificação comercial do material.">
          {selected.source_url&&/^https:\/\//i.test(selected.source_url)&&<a href={selected.source_url} target="_blank" rel="noopener noreferrer" className="catalog-source-link mb-4"><ExternalLink size={15}/> Consultar ficha do fabricante</a>}
          <FormGrid>
            <FormField label="Código" required>
              <input data-autofocus required className="tercis-input" value={selected.code}
                onChange={e => setSelected(p => p ? {...p,code:e.target.value} : p)}/>
            </FormField>
            <FormField label="Referência do fabricante">
              <input className="tercis-input" value={selected.reference}
                onChange={e => setSelected(p => p ? {...p,reference:e.target.value} : p)}/>
            </FormField>
            <FormField label="Descrição" required wide>
              <input required className="tercis-input" value={selected.description}
                onChange={e => setSelected(p => p ? {...p,description:e.target.value} : p)}/>
            </FormField>
          </FormGrid>
        </FormSection>
        <FormSection title="Classificação" description="Organize a pesquisa e a utilização nos orçamentos.">
          <FormGrid>
            {([['category','Categoria'],['sector','Setor'],['brand','Marca'],['supplier','Fornecedor']] as const)
              .map(([key,label]) => <FormField key={key} label={label}>
                <input className="tercis-input" value={selected[key]}
                  onChange={e => setSelected(p => p ? {...p,[key]:e.target.value} : p)}/>
              </FormField>)}
          </FormGrid>
        </FormSection>
        <FormSection title="Unidade e custo" description="Valor de compra, não preço de venda ao cliente.">
          <CatalogSpecificationsEditor rows={specRows} onChange={setSpecRows}/>
          {selected.price_pending&&<label className="flex items-start gap-3 p-4 mb-4 rounded-xl bg-amber-50 border border-amber-200 text-sm text-amber-900"><input type="checkbox" className="mt-1" checked={confirmCost} onChange={e=>setConfirmCost(e.target.checked)}/><span>Confirmo que o custo introduzido foi validado para a minha empresa. O valor inicial não é um preço de compra.</span></label>}
          <FormGrid>
            <FormField label="Unidade" size="xs">
              <input className="tercis-input" value={selected.unit}
                onChange={e => setSelected(p => p ? {...p,unit:e.target.value} : p)}/>
            </FormField>
            <FormField label="Custo unitário (€)" size="sm" required>
              <input type="text" inputMode="decimal" required placeholder="Ex.: 24,50" value={costText}
                onChange={e=>setCostText(e.target.value)}
                className="tercis-input"/>
            </FormField>
          </FormGrid>
        </FormSection>
        {selected.id && <FormSection title="Histórico de preços"
          description="Registo de alterações ao custo de compra e respetivo fornecedor.">
          {historyError && <p role="alert" className="text-xs text-rose-700">{historyError}</p>}
          {historyLoading&&<p role="status">A consultar histórico de preços…</p>}
          {!historyLoading && !historyError && !priceHistory.length && <p className="text-xs text-slate-500">Sem alterações de custo registadas.</p>}
          <div className="max-h-36 overflow-y-auto space-y-2">
            {priceHistory.map((item,i) => <p key={i} className="text-xs text-slate-600">
              <time dateTime={item.changed_at}>{new Date(item.changed_at).toLocaleDateString('pt-PT')}</time>
              {' · '}{formatCurrency(item.old_cost)} → {formatCurrency(item.new_cost)}
              {item.new_supplier && ' · ' + item.new_supplier}
            </p>)}
          </div>
        </FormSection>}
        {error && <p role="alert" className="text-rose-700 text-xs p-3 bg-rose-50 rounded-lg">{error}</p>}
      </>}
    </fieldset>
    </WorkspaceDialog>
  </div>;
}
