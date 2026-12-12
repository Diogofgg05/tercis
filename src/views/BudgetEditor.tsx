import {Input,Textarea} from '../components/Input';
import {Button} from '../components/Button';
import {PremiumSelect} from '../components/PremiumSelect';
import {StatusBadge,ComponentSelect,QuantityField} from '../components/budget-editor/EditorFields';
import React, { useState, useCallback, useMemo, useEffect, useReducer } from 'react';
import {motion,useReducedMotion} from 'framer-motion';
import {
  ArrowLeft, Save, Download, Plus, Info, ReceiptText, FileText, Eye, ChevronRight, PackagePlus, PanelRightClose,PanelRightOpen,FileSpreadsheet,
} from 'lucide-react';
import { exportToPDF } from '../pdf';
import { BudgetAttachments } from '../components/BudgetAttachments';
import { DemoAttachmentPreview } from '../components/DemoAttachmentPreview';
import { ConfirmActionDialog } from '../components/ConfirmActionDialog';
import { FormSection, FormGrid, FormField } from '../components/FormLayout';
import {calcItem as sharedCalcItem,formatCurrency} from '../calc';
import type { Budget as SharedBudget } from '../types';
import { useAuth } from '../auth/context';
import { nextBudgetStatuses, STATUS_LABELS } from '../domain/workflow';
import { DEMO_REFERENCE_CATALOG, loadOrganizationCatalogPage } from '../lib/commercialCatalog';
import {QuotePreview} from '../components/QuotePreview';
import {CommercialDocumentFields} from '../components/CommercialDocumentFields';
import {FinancialSummary} from '../components/budget-editor/FinancialSummary';
import {WorkspaceDialog} from '../components/WorkspaceDialog';
import {prepareBudgetItem} from '../lib/budgetItems';
import {useOrganizationCommercial} from '../hooks/useOrganizationCommercial';
import {withIssuerDefaults} from '../lib/organizationCommercial';
import {QuotePanels} from '../components/QuotePanels';
import {QuoteActionsMenu} from '../components/QuoteActionsMenu';
import {hasPermission} from '../domain/workflow';
import {StudioItems} from '../quotation/StudioItems';
import {IndustrialCosts} from '../quotation/IndustrialCosts';
import {IndustrialGovernance} from '../quotation/IndustrialGovernance';
import {Profitability} from '../quotation/Profitability';
import {StudioHistory} from '../quotation/StudioHistory';
import {PanelSpecifications} from '../quotation/PanelSpecifications';
import {BomImport} from '../quotation/BomImport';
import {MaterialSets} from '../quotation/MaterialSets';
import {DocumentTemplates} from '../quotation/DocumentTemplates';
import {CommercialComposition} from '../quotation/CommercialComposition';
import {ItemTechnicalDetails} from '../quotation/ItemTechnicalDetails';
import {completeCatalogCandidates} from '../quotation/catalogLookup';
import {emptyStudio,groupKinds,pruneStudio,quotationAnalysis} from '../quotation/studio';
import {useStudio} from '../quotation/useStudio';
import {insertPanelItems,panelItems} from '../quotation/panelWorkspace';
import '../quotation/panels.css';
import '../quotation/panel-configurator.css';
import '../quotation/industrial.css';


export type {BudgetStatus} from '../types';
import type {BudgetStatus,QuoteGroupKind,EditorCatalogItem as CatalogItem,EditorBudgetItem as BudgetItem,EditorBudget as Budget} from '../types';
export type {EditorCatalogItem as CatalogItem,EditorBudgetItem as BudgetItem,EditorBudget as Budget,EditorCalculatedItem as CalculatedItem} from '../types';
import {normaliseEditorBudget,validateBudget} from '../lib/budgetValidation';
import type {BudgetIssue} from '../lib/budgetValidation';

// ==================== DADOS EXTERNOS ====================
type ExternalCompany = Omit<Partial<NonNullable<SharedBudget['company']>>,'id'> & {
  id?: string | number;
  ID?: string | number;
  name?: string;
  nome?: string;
  designacao?: string;
};
type ExternalTeamMember = {
  id?: string | number;
  ID?: string | number;
  full_name?: string;
  active?:boolean;
  nome_completo?: string;
  name?: string;
  nome?: string;
};

// ==================== CATÁLOGO ====================
const SECTORS = [
  { id: 'eletricidade', label: 'Eletricidade' },
  { id: 'iluminacao', label: 'Iluminação' },
  { id: 'automacao', label: 'Automação' },
];
// Editorial reference catalog; prices must be verified before quoting clients.
const ALL_CATALOG_ITEMS: CatalogItem[] = DEMO_REFERENCE_CATALOG;

// ==================== COMPONENTES AUXILIARES ====================
const inputCls = "tercis-input";

// ==================== HOOKS ====================
const useBudgetCalculations = (items: BudgetItem[], budget: Budget) => {
  const {include_tax,tax_rate,studio}=budget;
  return useMemo(() => {
    const analysis=quotationAnalysis({items,include_tax,tax_rate,studio});
    return {analysis,totalTax:analysis.gross,itemCount:items.length};
  }, [items,include_tax,tax_rate,studio]);
};

// ==================== COMPONENTE PRINCIPAL ====================
interface BudgetEditorProps {
  onCadActiveChange?:(active:boolean)=>void;
  notifications?:React.ReactNode;
  budget: SharedBudget;
  companies?: ExternalCompany[];
  team?: ExternalTeamMember[];
  onChange: (b: SharedBudget) => void;
  onBack: () => void;
  onSave: () => Promise<void> | void;
  onTransition?: (status:BudgetStatus,reason?:string)=>Promise<void>;
  saving?: boolean;
  unsaved?: boolean;
  canChangeAssignment?: boolean;
  autosaveError?: string;
  lastSaved?: string;
  onCompareConflict?:()=>void;
  onCreateReal?:()=>void;
}

export const BudgetEditor: React.FC<BudgetEditorProps> = ({
  onCadActiveChange,
  notifications,
  budget: initialBudget,
  companies: externalCompanies,
  team: externalTeam=[],
  onChange,
  onBack,
  onSave,
  onTransition,
  saving = false,
  unsaved = false,
  canChangeAssignment = false,
  autosaveError = '',
  lastSaved = '',
  onCompareConflict,
  onCreateReal,
}) => {
  const { profile, demoMode } = useAuth();
  const reducedMotion=useReducedMotion();
  const studio=useStudio();
  const canSeeProfit=hasPermission(profile,'view_reports');
  const readOnly=initialBudget.status!=='rascunho'||Boolean(initialBudget.archived_at);
  const [railOpen,setRailOpen]=useState(()=>window.matchMedia('(min-width:1181px)').matches),[importOpen,setImportOpen]=useState(false),[setsOpen,setSetsOpen]=useState(false),[previewZoom,setPreviewZoom]=useState(100);
  const [templateSelection,setTemplateSelection]=useState<string[]|null>(null);
  const [documentTemplatesOpen,setDocumentTemplatesOpen]=useState(false);
  const [technicalItem,setTechnicalItem]=useState<BudgetItem|null>(null);
  const [selectedPanel,setSelectedPanel]=useState('');
  const [designerPanel,setDesignerPanel]=useState('');
  const consumeDesignerRequest=useCallback(()=>setDesignerPanel(''),[]);
  const [panelTarget,setPanelTarget]=useState<{id:string;kind:QuoteGroupKind}|null>(null);
  useEffect(()=>{const media=window.matchMedia('(min-width:1181px)'),collapse=(event:MediaQueryListEvent)=>{if(!event.matches)setRailOpen(false);};media.addEventListener('change',collapse);return()=>media.removeEventListener('change',collapse);},[]);
  const [previewOpen,setPreviewOpen]=useState(false);
  const [validationMode,setValidationMode]=useState<'save'|'submit'|null>(null);
  const [statusError, setStatusError] = useState('');
  const [confirmStatus,setConfirmStatus] = useState<BudgetStatus|null>(null);
  const [transitionReason,setTransitionReason]=useState('');
  const [transitioning,setTransitioning] = useState(false);
  // Normalise the shared database model once at the editor boundary.
  // The local editor needs concrete defaults, whereas Supabase rows can be nullable.
  const [budget, setBudget] = useState<Budget>(() => normaliseEditorBudget(initialBudget));
  const persisted=Boolean(initialBudget.created_at||lastSaved);
  const currentPanelId=budget.panels?.some(panel=>panel.id===selectedPanel)?selectedPanel:budget.panels?.[0]?.id;
  const issuer=useOrganizationCommercial();
  useEffect(()=>{
    if(!issuer.source||initialBudget.sent_at||budget.status!=='rascunho')return;
    const document=withIssuerDefaults(budget.commercial_document,issuer.source.document);
    if(JSON.stringify(document)===JSON.stringify(budget.commercial_document??{}))return;
    const updated={...budget,commercial_document:document,...(studio.available&&!budget.studio?{studio:emptyStudio()}: {})};
    setBudget(normaliseEditorBudget(updated));onChange(normaliseEditorBudget(updated));
  },[issuer.source,budget,initialBudget.sent_at,onChange,studio.available]);

  const [activeSection, setActiveSection] = useState<'info' | 'items' | 'composition' | 'panels' | 'industrial' | 'costs' | 'files' | 'history'>('info');
  useEffect(()=>{if((activeSection==='items'||activeSection==='panels')&&window.matchMedia('(max-width:1599px)').matches)setRailOpen(false);},[activeSection]);
  const [selectedComponent, setSelectedComponent] = useState<CatalogItem | null>(null);
  const [pendingCost,setPendingCost]=useState('');
  const [itemError,setItemError]=useState('');
  const [catalogRetry,setCatalogRetry]=useState(0);
  const [itemForm, dispatchItemForm] = useReducer(
    (s: { quantity: number; margin: number; discount: number; notes: string },
     a: { type: 'RESET' } | { type: 'SET_FIELD'; field: 'quantity'|'margin'|'discount'|'notes'; value: string | number }) => {
      if (a.type === 'RESET') return { quantity: 1, margin: 30, discount: 0, notes: '' };
      return { ...s, [a.field]: a.value };
    },
    { quantity: 1, margin: 30, discount: 0, notes: '' }
  );
  const [catalogItems, setCatalogItems] = useState<CatalogItem[]>([]);
  const [isLoadingCatalog, setIsLoadingCatalog] = useState(true);
  const [catalogLoadError,setCatalogLoadError] = useState('');
  const [catalogSearch,setCatalogSearch] = useState('');

  useEffect(() => {
    let active=true;
    setCatalogLoadError('');setIsLoadingCatalog(true);
    const load=async()=>{
      setIsLoadingCatalog(true);
      try {
        if(demoMode) {
          if(active) {setCatalogItems(ALL_CATALOG_ITEMS.filter(item=>!catalogSearch||[item.code,item.reference,item.description,item.brand,item.category].join(' ').toLowerCase().includes(catalogSearch.toLowerCase())));setCatalogLoadError('');}
          return;
        }
        const result=await loadOrganizationCatalogPage({search:catalogSearch,page:0,pageSize:50,extended:true});
        if(active) {
          setCatalogLoadError('');
          setCatalogItems(result.items);
        }
      } catch (cause) {
        if(active) {
          setCatalogItems([]);
          setCatalogLoadError(cause instanceof Error ? cause.message : 'Não foi possível carregar o catálogo seguro.');
        }
      } finally {if(active)setIsLoadingCatalog(false);}
    };
    const timer=window.setTimeout(()=>{void load();},demoMode?0:200);
    return ()=>{active=false;window.clearTimeout(timer);};
  }, [demoMode,profile?.id,profile?.organization_id,catalogSearch,catalogRetry]);

  useEffect(() => {
    // Adopt confirmed server fields only when no edits were made during save.
    setBudget(current => current.id === initialBudget.id &&
      (current.version !== initialBudget.version || current.status !== initialBudget.status || current.ref !== initialBudget.ref || current.is_example!==initialBudget.is_example)
      ? !unsaved ? normaliseEditorBudget(initialBudget)
        : { ...current, version: initialBudget.version, status: initialBudget.status, ref:initialBudget.ref,is_example:initialBudget.is_example }
      : current
    );
    setStatusError('');
    setConfirmStatus(null);
  }, [initialBudget,unsaved]);

  // Save to the authenticated source of truth via App.handleSave.
  // No simulated approvals or delayed status transitions.
  const saveBudget = () => {
    if(saving||transitioning||readOnly)return;
    if(studio.available&&!budget.studio){const updated={...budget,studio:emptyStudio()};setBudget(normaliseEditorBudget(updated));onChange(normaliseEditorBudget(updated));requestAnimationFrame(()=>shortcutSave.current());return;}
    setValidationMode('save');
    const issues=validateBudget(budget);
    if(issues.length){focusIssue(issues[0],'save');return;}
    void onSave();
  };
  const shortcutSave=React.useRef(saveBudget);shortcutSave.current=saveBudget;
  useEffect(()=>{
    function shortcut(event:KeyboardEvent){
      if(event.key.toLowerCase()==='s'&&(event.ctrlKey||event.metaKey)){
        event.preventDefault();
        if(!saving&&!transitioning&&!document.querySelector('[role="dialog"]')){
          if(document.activeElement instanceof HTMLElement)document.activeElement.blur();
          requestAnimationFrame(()=>shortcutSave.current());
        }
      }
      if(event.altKey&&event.key.toLowerCase()==='i'&&!document.querySelector('[role="dialog"]')){
        event.preventDefault();setActiveSection('items');
        requestAnimationFrame(()=>document.getElementById('quote-catalog-component')?.focus());
      }
    }
    document.addEventListener('keydown',shortcut);return()=>document.removeEventListener('keydown',shortcut);
  });

  const effectiveCompanies = useMemo(() => (externalCompanies||[]).filter(c=>(c.active!==false||c.id===budget.company_id)&&(demoMode||budget.is_example||!c.is_example)).map(c => ({
    ...c,id: String(c.id ?? c.ID), name:c.name ?? c.nome ?? c.designacao ?? 'Cliente',created_at:c.created_at??'',
  })),[externalCompanies,demoMode,budget.is_example,budget.company_id]);
  const selectedCustomer=effectiveCompanies.find(company=>company.id===budget.company_id)
    ??(budget.company?.id===budget.company_id?budget.company:undefined);
  const customerDetails=([
    ['NIF',selectedCustomer?.tax_id],['Email',selectedCustomer?.email],['Telefone',selectedCustomer?.phone],
    ['Morada',[selectedCustomer?.address,selectedCustomer?.city,selectedCustomer?.country].filter(Boolean).join(' · ')],
  ] as const).filter(([,value])=>value);

  const {analysis,totalTax,itemCount} = useBudgetCalculations(budget.items, budget);
  const hasItems = itemCount > 0;
  const submissionIssues=validateBudget(budget,true);

  const issues=validationMode||autosaveError?validateBudget(budget,validationMode==='submit'):[];
  const fieldErrors=Object.fromEntries(issues.filter(issue=>!issue.itemId).map(issue=>[issue.field,issue.message]));
  function focusIssue(issue:BudgetIssue,mode:'save'|'submit'='submit'){
    setValidationMode(mode);setActiveSection(issue.field.startsWith('panel-')?'panels':issue.section);
    requestAnimationFrame(()=>requestAnimationFrame(()=>{
      const field=document.querySelector(`[data-validation-field="${issue.itemId?'item-'+issue.itemId:issue.field}"]`);
      field?.scrollIntoView({behavior:'smooth',block:'center'});
      (field?.querySelector<HTMLElement>('[aria-invalid="true"]')??field?.querySelector<HTMLElement>('input,select,textarea'))?.focus();
    }));
  }




  const updateBudget = useCallback(<K extends keyof Budget>(key: K, value: Budget[K]) => {
    if(readOnly)return;
    let updated = { ...budget, [key]: value,...(studio.available&&!budget.studio?{studio:emptyStudio()}: {}) };
    if(updated.studio)updated={...updated,studio:pruneStudio(updated.studio,updated.items,updated.panels)};
    setBudget(updated);
    onChange(updated);
  }, [budget, onChange,readOnly,studio.available]);
  function replaceBudget(value:SharedBudget){if(readOnly)return;const next=normaliseEditorBudget({...value,...(studio.available&&!value.studio?{studio:emptyStudio()}: {})});setBudget(next);onChange(next);}
  function appendItems(items:BudgetItem[],group?:{name:string;kind:QuoteGroupKind}){if(readOnly||budget.items.length+items.length>5000)return;try{let next={...budget,items:[...budget.items,...items]};if(panelTarget)next=insertPanelItems(budget,panelTarget.id,items,group?.kind??panelTarget.kind);else if(group){const data=budget.studio??emptyStudio();if(data.groups.length>=100)throw Error('Limite de 100 grupos atingido.');const id=crypto.randomUUID();next={...next,studio:{...data,groups:[...data.groups,{id,name:group.name,kind:group.kind}],assignments:{...data.assignments,...Object.fromEntries(items.map(i=>[i.id,id]))}}};}replaceBudget(next);setActiveSection(panelTarget?'panels':'items');}catch(cause){setItemError((cause as Error).message);}}
  async function searchCatalog(query:string){return demoMode?ALL_CATALOG_ITEMS.filter(i=>[i.code,i.reference,i.description,i.brand,i.category].join(' ').toLowerCase().includes(query.toLowerCase())):completeCatalogCandidates(await loadOrganizationCatalogPage({search:query,page:0,pageSize:50,extended:true}));}

  function selectCustomer(id:string){
    if(!canChangeAssignment||id===budget.company_id)return;
    const company=effectiveCompanies.find(row=>row.id===id);
    // One selection supplies the customer snapshot; never retain the previous
    // customer's contact/email when associating a different company.
    const updated={...budget,company_id:id||null,company,client_contact:'',client_email:company?.email??'',...(studio.available&&!budget.studio?{studio:emptyStudio()}: {})};
    setBudget(normaliseEditorBudget(updated));onChange(normaliseEditorBudget(updated));
  }

  const addItem = useCallback(() => {
    if(readOnly||budget.items.length>=5000){setItemError('Esta proposta admite no máximo 5000 linhas.');return;}
    if(!selectedComponent){setItemError('Seleciona primeiro um artigo ou serviço.');return;}
    let newItem:BudgetItem;
    try{newItem=prepareBudgetItem(selectedComponent,itemForm,pendingCost,crypto.randomUUID());}
    catch(cause){setItemError(cause instanceof Error?cause.message:'Verifica os dados do produto.');return;}
    let updated:Budget;
    try{updated=panelTarget?insertPanelItems(budget,panelTarget.id,[newItem],panelTarget.kind):{ ...budget, items: [...budget.items, newItem],...(studio.available&&!budget.studio?{studio:emptyStudio()}: {}) };}catch(cause){setItemError((cause as Error).message);return;}
    setBudget(updated);
    onChange(updated);
    setSelectedComponent(null);
    setPendingCost('');setItemError('');
    dispatchItemForm({ type: 'RESET' });
    setActiveSection(panelTarget?'panels':'items');
  }, [selectedComponent, itemForm, pendingCost, budget, onChange,readOnly,studio.available,panelTarget]);

  function selectComponent(component:CatalogItem|null){
    setSelectedComponent(component);setPendingCost('');setItemError('');
  }


  const previewPrice = useMemo(() => {
    if (!selectedComponent) return null;
    try {
      const price=sharedCalcItem(prepareBudgetItem(selectedComponent,itemForm,pendingCost,'preview'));
      return {pvp:price.pvp,final:price.totalPrice};
    } catch {return null;}
  }, [selectedComponent, itemForm, pendingCost]);

  const exportDocument=()=>{
    setStatusError('');
    try{exportToPDF({...budget,company:selectedCustomer});}catch(cause){setStatusError(cause instanceof Error?cause.message:'Não foi possível exportar o orçamento.');}
  };
  const availableStatuses=nextBudgetStatuses(profile,budget.status);
  const transitionLabel=(target:BudgetStatus)=>target==='pendente_aprovacao'?'Submeter para aprovação':target==='enviado'?'Publicar no portal do cliente':target==='aprovado'?'Aprovar proposta':target==='em_analise_tecnica'?'Enviar para análise técnica':STATUS_LABELS[target];
  function requestTransition(target:BudgetStatus){if(saving||transitioning||unsaved)return;setStatusError('');if(['pendente_aprovacao','aprovado','enviado'].includes(target)&&submissionIssues.length){focusIssue(submissionIssues[0]);setStatusError('Complete os campos assinalados antes de continuar.');return;}setConfirmStatus(target);}

  return (
    <div className="budget-editor quotation-studio" data-rail={railOpen?'open':'closed'}>
      {budget.is_example&&<div className="example-record-notice"><Info size={18}/><span>Este é um exemplo e não pode ser enviado. Crie uma proposta real, associe um cliente real e confirme os custos.</span>{onCreateReal&&<button type="button" className="tercis-button tercis-button-neutral" onClick={onCreateReal}>Criar proposta real a partir deste exemplo</button>}</div>}
      <header className="quote-editor-header">
        <div className="quote-editor-heading">
          <div className="quote-editor-title">
            <nav className="quote-breadcrumbs" aria-label="Localização do orçamento"><button type="button" aria-label="Voltar" onClick={onBack}><ArrowLeft size={12}/> Orçamentos</button><ChevronRight size={12}/><span>{persisted?'Editar orçamento':'Novo orçamento'}</span></nav>
            <div className="quote-title-line"><h1>{budget.name||'Nova proposta'}</h1><StatusBadge status={budget.status} size="sm"/></div>
            <p><span className="qs-reference">{budget.ref||'Referência após gravação'}</span> <span>· v{budget.version||1}</span> <span className="qs-studio-mark">Quotation Studio</span></p>
          </div>
          <div className="quote-editor-actions">
            {notifications}
            <button type="button" onClick={()=>setPreviewOpen(true)} className="tercis-button tercis-button-neutral"><Eye size={16}/><span>Pré-visualizar</span></button>
            {onTransition&&availableStatuses.length>0&&!budget.is_example&&<div className="quote-workflow-actions">{availableStatuses.slice(0,1).map(target=><button key={target} type="button" disabled={saving||transitioning||unsaved} className={'tercis-button '+(readOnly?'tercis-button-primary':'tercis-button-neutral')} title={unsaved?'Aguarde a gravação das alterações.':undefined} onClick={()=>requestTransition(target)}>{transitionLabel(target)}</button>)}</div>}
            {!readOnly&&<button type="button" onClick={saveBudget} disabled={saving} className="tercis-button tercis-button-primary"><Save size={16}/><span>{saving?'A guardar…':'Guardar'}</span></button>}
            <QuoteActionsMenu reference={budget.ref||'proposta'} actions={[...(!readOnly?[{label:'Modelos de orçamento',icon:<FileText size={16}/>,onSelect:()=>setDocumentTemplatesOpen(true)}]:[]),{label:'Exportar PDF',icon:<Download size={16}/>,onSelect:exportDocument,disabled:!hasItems},...(onTransition&&!budget.is_example?availableStatuses.slice(1).map(target=>({label:transitionLabel(target),icon:<ChevronRight size={16}/>,onSelect:()=>requestTransition(target),disabled:saving||transitioning||unsaved})):[])]}/>
          </div>
        </div>
        <div className="quote-editor-meta">
        <div className="quote-editor-status">
          <span className={saving?'is-saving':unsaved?'is-unsaved':'is-saved'} role="status">{saving?'A guardar…':unsaved?'Alterações por guardar':demoMode?'Documento disponível neste dispositivo':lastSaved?'Guardado às '+lastSaved+' · confirmado no servidor':persisted?'Versão '+(initialBudget.version||1)+' carregada do servidor':'Novo documento'}</span>
        </div>
        {!['history','files'].includes(activeSection)&&<div className="qs-summary-toggle"><button type="button" className="tercis-button tercis-button-neutral" aria-expanded={railOpen} aria-controls={railOpen?'qs-financial-rail':undefined} onClick={()=>setRailOpen(value=>!value)}>{railOpen?<PanelRightClose size={15}/>:<PanelRightOpen size={15}/>} {railOpen?'Recolher resumo':'Mostrar resumo'}</button></div>}
        </div>
        {onCompareConflict&&<button type="button" className="tercis-button tercis-button-neutral" onClick={onCompareConflict}>Comparar com a versão do servidor</button>}
        {autosaveError&&<p role="alert" className="quote-editor-alert">Gravação automática em pausa: {autosaveError} As alterações continuam no editor. Revê o documento antes de guardar.</p>}
        {statusError&&<p role="alert" className="quote-editor-alert">{statusError}</p>}
        {readOnly&&<p className="qs-notice" role="status">A proposta está em consulta. Os dados comerciais estão bloqueados neste estado.</p>}
        {studio.error&&<p className="qs-notice" role="status">{studio.error}</p>}
        <nav className="quote-editor-tabs" aria-label="Secções do orçamento">
          {([['info','Visão geral'],['items','Artigos e serviços'],['composition','Composição comercial'],['panels','Quadros elétricos'],['industrial','Motor industrial'],...(canSeeProfit?[['costs','Rentabilidade'] as const]:[]),['files','Documentos'],['history','Histórico']] as const).map(([section,label],index)=><button key={section} type="button" aria-pressed={activeSection===section} onClick={()=>setActiveSection(section)}>
            {activeSection===section&&<motion.span className="quote-tab-highlight" aria-hidden="true" layoutId="quote-editor-active-tab" transition={reducedMotion?{duration:0}:{type:'spring',stiffness:450,damping:36}}/>}
            <span className="quote-tab-step" aria-hidden="true">{index+1}</span>{label}{section==='items'&&hasItems&&<small>{itemCount}</small>}
          </button>)}
        </nav>
      </header>

      <fieldset disabled={transitioning||readOnly&&!['history','files','panels','industrial'].includes(activeSection)} className="contents">
      <div key={activeSection} className="quote-composer" data-section={activeSection}>
        <div className="quote-composer-fields">
          {activeSection==='info'&&<div className="quote-data-stack" aria-label="Dados do orçamento">
            <section className="quote-editor-card quote-information" aria-labelledby="quote-information-heading">
              <header className="quote-information-heading">
                <div className="quote-information-title">
                  <span className="quote-section-mark" aria-hidden="true"><ReceiptText size={19}/></span>
                  <div><h2 id="quote-information-heading">Informações do orçamento</h2><p>Identificação, cliente e prazos do documento.</p></div>
                </div>
              </header>
              <FormGrid className="quote-information-fields">
                <FormField size="sm" className="quote-date-field" field="date" error={fieldErrors.date} label="Data de emissão"><Input type="date" className={inputCls} value={budget.date.slice(0,10)} onChange={event=>updateBudget('date',event.target.value)}/></FormField>
                <FormField size="sm" className="quote-date-field" field="valid_until" error={fieldErrors.valid_until} label="Válido até"><Input type="date" className={inputCls} value={budget.valid_until.slice(0,10)} onChange={event=>updateBudget('valid_until',event.target.value)}/></FormField>
                <FormField size="lg" field="name" error={fieldErrors.name} label="Referência / assunto" required><Input type="text" value={budget.name} onChange={event=>updateBudget('name',event.target.value)} placeholder="Ex.: Quadro geral de baixa tensão" className={inputCls}/></FormField>
                <FormField size="lg" field="company_id" error={fieldErrors.company_id} label="Selecionar cliente"><PremiumSelect value={budget.company_id??''} onChange={event=>selectCustomer(event.target.value)} disabled={!canChangeAssignment}
                  optionKeywords={id=>{const c=effectiveCompanies.find(c=>c.id===id);return [c?.tax_id,c?.email,c?.city].join(' ');}}
                  renderOption={id=>{const c=effectiveCompanies.find(c=>c.id===id);return c?<span className="qs-rich-option"><span className="qs-company-avatar">{c.name.slice(0,2).toUpperCase()}</span><span><strong>{c.name}</strong><small>{c.tax_id?'NIF '+c.tax_id:'NIF não indicado'} · {c.city||'Localidade não indicada'}{c.active===false?' · Inativo':''}</small><small>{c.email||'Email não indicado'}</small></span></span>:undefined;}}
                  title={!canChangeAssignment?'A associação do cliente é definida pela administração.':undefined} className={inputCls}>
                  <option value="">Selecionar cliente…</option>
                  {budget.company_id&&!effectiveCompanies.some(company=>company.id===budget.company_id)&&<option value={budget.company_id} disabled>Cliente indisponível para propostas reais</option>}
                  {effectiveCompanies.map(company=><option key={company.id} value={company.id}>{company.name}</option>)}
                </PremiumSelect></FormField>
                <FormField size="md" label="Setor"><PremiumSelect value={budget.sector} onChange={event=>updateBudget('sector',event.target.value)} className={inputCls}>
                  <option value="">Selecionar setor…</option>
                  {budget.sector&&!SECTORS.some(sector=>sector.id===budget.sector)&&<option value={budget.sector}>{budget.sector}</option>}
                  {SECTORS.map(sector=><option key={sector.id} value={sector.id}>{sector.label}</option>)}
                </PremiumSelect></FormField>
              </FormGrid>
              {customerDetails.length>0&&<dl className="quote-customer-data" aria-label="Dados do cliente selecionado">
                {customerDetails.map(([label,value])=><div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
              </dl>}
              {!canChangeAssignment&&<p className="quote-field-note">A associação ao cliente é gerida pela administração.</p>}
              {!demoMode&&!budget.is_example&&!effectiveCompanies.length&&<p role="status" className="quote-field-note">Ainda não existem clientes reais disponíveis. Crie o cliente na página Clientes ou peça à administração que o associe.</p>}
            </section>
            <section className="quote-editor-card qs-panel-entry" aria-labelledby="quote-panel-entry-heading">
              <header className="quote-information-heading"><div className="quote-information-title"><span className="quote-section-mark" aria-hidden="true"><PackagePlus size={19}/></span><div><h2 id="quote-panel-entry-heading">Configurador de quadros elétricos</h2><p>Prepare o armário, componentes, carris DIN, calhas e organização visual da proposta.</p></div></div></header>
              <div className="qs-toolbar"><Button variant="primary" onClick={()=>{setActiveSection('panels');setRailOpen(false);}}>Abrir configurador de quadros</Button><span>{budget.panels?.length??0} quadro(s) nesta proposta</span></div>
              {studio.loading?<p role="status">A verificar disponibilidade do configurador…</p>:!studio.panels?<p className="qs-notice" role="status">A configuração técnica ainda não está disponível na base de dados ligada. Pode identificar os quadros; a organização visual exige o workspace industrial atualizado.</p>:<p>Importe materiais, confirme dimensões e organize o quadro em vista frontal ou 2.5D.</p>}
            </section>
            <CommercialDocumentFields value={budget.commercial_document??{}} onChange={value=>updateBudget('commercial_document',value)}
              errors={fieldErrors} sourceName={issuer.source?.name} onUseDefaults={issuer.source?()=>updateBudget('commercial_document',{...budget.commercial_document,...issuer.source!.document}):undefined}/>
          </div>}

          {activeSection==='composition'&&<CommercialComposition budget={budget} onChange={replaceBudget} readOnly={readOnly}/>}
          {activeSection==='panels'&&studio.loading&&<p className="qs-notice" role="status">A verificar disponibilidade do configurador…</p>}
          {activeSection==='panels'&&!studio.loading&&!studio.panels&&<p className="qs-notice" role="status">O configurador técnico está indisponível neste ambiente: o servidor não confirmou o workspace industrial. A identificação dos quadros continua disponível. Confirme as migrações industrial_panel_workspace e industrial_panel_configurator no Supabase ligado antes de guardar uma configuração visual.</p>}
          {activeSection==='panels'&&<div className="quote-data-stack qs-panel-workspace"><QuotePanels panels={budget.panels??[]} submission={validationMode==='submit'} onChange={value=>updateBudget('panels',value)} readOnly={readOnly} selectedId={currentPanelId} onSelect={setSelectedPanel} onOpenDesigner={id=>{setSelectedPanel(id);setDesignerPanel(id);}} specs={budget.studio?.panel_specs}/>{studio.panels&&<PanelSpecifications requestOpen={designerPanel===currentPanelId} onOpenConsumed={consumeDesignerRequest} onCadOpenChange={onCadActiveChange} key={currentPanelId} budget={budget} onChange={replaceBudget} selectedId={currentPanelId} onSelect={setSelectedPanel} readOnly={readOnly} showCosts={canSeeProfit} canSave={persisted&&!unsaved&&!saving} persistedBudget={persisted?initialBudget:undefined} onInspect={setTechnicalItem} team={externalTeam.filter(p=>p.active!==false).map(p=>({id:String(p.id??p.ID??''),name:p.full_name??p.nome_completo??p.name??p.nome??'Responsável'}))} onImport={id=>{setPanelTarget({id,kind:'materials'});setImportOpen(true);}} onCatalog={(id,kind)=>{setPanelTarget({id,kind});setActiveSection('items');}} onMaterials={(id,kind)=>{setPanelTarget({id,kind});setTemplateSelection(null);setSetsOpen(true);}}/>}</div>}
          {activeSection==='industrial'&&<div className="quote-data-stack"><IndustrialCosts budget={budget} onChange={replaceBudget} readOnly={readOnly}/><IndustrialGovernance budget={budget} persisted={persisted&&!unsaved&&!saving}/></div>}
          {activeSection==='costs'&&canSeeProfit&&<Profitability budget={budget} onApply={replaceBudget}/>}
          {activeSection==='history'&&<StudioHistory budget={budget} available={studio.available} demo={demoMode}/>}

          {activeSection==='files'&&<div className="quote-files-panel">
            {demoMode?<DemoAttachmentPreview/>:unsaved||!persisted||!initialBudget.company_id
              ?<section className="quote-editor-card quote-file-notice"><span className="file-empty-mark"><FileText size={30}/></span><div><h2>Ficheiros e fotografias</h2><p>Guarda a proposta com um cliente associado para organizar os documentos técnicos e as fotografias.</p><dl className="file-setup-steps"><div data-complete={Boolean(budget.company_id)}><dt>01 · Cliente</dt><dd>{selectedCustomer?.name||'Selecionar cliente'}</dd></div><div data-complete={!unsaved&&Boolean(initialBudget.created_at)}><dt>02 · Proposta</dt><dd>{unsaved?'Alterações por guardar':'Confirmar gravação'}</dd></div></dl><button type="button" className="tercis-button tercis-button-primary" disabled={saving} onClick={()=>{if(!budget.company_id)setActiveSection('info');else saveBudget();}}>{budget.company_id?<Save size={16}/>:<ArrowLeft size={16}/>} {budget.company_id?'Guardar e abrir anexos':'Selecionar cliente'}</button></div></section>
              :<BudgetAttachments budget={initialBudget}/>}
          </div>}

          {activeSection==='items'&&<>
            {panelTarget&&<p className="qs-notice">Os novos artigos serão associados a {budget.panels?.find(p=>p.id===panelTarget.id)?.name} · {groupKinds[panelTarget.kind]}. As quantidades introduzidas são totais para esta configuração. <button type="button" onClick={()=>setPanelTarget(null)}>Adicionar sem quadro</button></p>}
            <section className="quote-editor-card quote-item-entry">
              <header className="quote-card-heading quote-entry-heading"><span className="quote-entry-icon" aria-hidden="true"><PackagePlus size={21}/></span><div><h2>Adicionar artigo ou serviço</h2><p>Catálogo autorizado · pesquise por referência, nome, marca ou categoria.</p></div><button type="button" className="tercis-button tercis-button-neutral qs-import-trigger" onClick={()=>setImportOpen(true)} disabled={itemCount>=5000}><FileSpreadsheet size={16}/> Importar BOM</button></header>
              {isLoadingCatalog&&<p className="quote-field-note" role="status">A pesquisar catálogo…</p>}
              {catalogLoadError&&<div role="alert" className="quote-editor-alert">Não foi possível consultar o catálogo. <button type="button" onClick={()=>setCatalogRetry(value=>value+1)} className="underline">Tentar novamente</button></div>}
              <div className="quote-item-entry-grid" data-needs-cost={selectedComponent?.price_pending||undefined}>
                <div className="quote-item-picker">
                  <div className="quote-catalog-fields">
                    <FormField label="Artigo ou serviço"><ComponentSelect options={catalogItems} value={selectedComponent} loading={isLoadingCatalog} unavailable={Boolean(catalogLoadError)} onSearch={setCatalogSearch} onChange={selectComponent}/></FormField>
                  </div>


                </div>
                {selectedComponent?.price_pending&&<FormField size="sm" className="quote-pending-cost" label="Custo de compra (€)">
                  <Input type="text" inputMode="decimal" aria-required="true" aria-invalid={Boolean(itemError)&&!pendingCost.trim()} placeholder="Ex.: 24,50" value={pendingCost} onChange={event=>{setPendingCost(event.target.value);setItemError('');}} className={inputCls}/>
                </FormField>}
                <div className="tercis-form-field" data-field-size="xs"><span className="tercis-form-label">Quantidade</span><QuantityField value={itemForm.quantity} label="Quantidade do novo item" onCommit={next=>dispatchItemForm({type:'SET_FIELD',field:'quantity',value:next})} className={inputCls}/></div>
                <FormField size="xs" label="Acréscimo (%)"><Input type="number" title="Percentagem de acréscimo sobre o custo de compra" min="0" step="0.0001" value={itemForm.margin} onChange={event=>dispatchItemForm({type:'SET_FIELD',field:'margin',value:+event.target.value||0})} className={inputCls}/></FormField>
                <FormField size="xs" label="Desconto (%)"><Input type="number" min="0" max="100" step="0.5" value={itemForm.discount} onChange={event=>dispatchItemForm({type:'SET_FIELD',field:'discount',value:Math.min(100,+event.target.value||0)})} className={inputCls}/></FormField>
                <button type="button" onClick={addItem} disabled={isLoadingCatalog||!selectedComponent} className="tercis-button tercis-button-primary quote-item-add"><Plus size={15}/> Adicionar</button>
                {selectedComponent?.price_pending&&<p className="quote-cost-hint">Custo válido para este orçamento. O custo do catálogo mantém-se por confirmar.</p>}
              </div>
              {itemError&&<p role="alert" className="quote-editor-alert">{itemError}</p>}
              {selectedComponent&&previewPrice&&<div className="quote-item-price"><div className="quote-item-selected"><small>{selectedComponent.code}</small><strong>{selectedComponent.description}</strong></div><dl><div><dt>PVP</dt><dd>{formatCurrency(previewPrice.pvp)}</dd></div><div><dt>Total do item</dt><dd>{formatCurrency(previewPrice.final)}</dd></div></dl></div>}
            </section>
            <StudioItems budget={budget} onChange={replaceBudget} issues={issues} studioAvailable={studio.available} onTemplates={items=>{setPanelTarget(null);setTemplateSelection(items.map(i=>i.id));setSetsOpen(true);}} onInspect={setTechnicalItem}/>
          </>}
        </div>

        {activeSection!=='files'&&activeSection!=='history'&&railOpen&&<aside id="qs-financial-rail" className="quote-editor-sidebar" aria-label="Resumo e opções do orçamento">

          <FinancialSummary budget={budget} analysis={analysis} showInternal={canSeeProfit} taxError={fieldErrors.tax_rate}
            onTaxRate={rate=>updateBudget('tax_rate',rate)} onIncludeTax={include=>updateBudget('include_tax',include)}>
          {activeSection==='info'&&<details className="qs-notes"><summary>Notas internas</summary><FormSection title="Observações da equipa" description="Visíveis apenas à tua equipa." className="quote-editor-card quote-internal-notes">
            <Textarea aria-label="Observações internas" rows={4} value={budget.notes} onChange={event=>updateBudget('notes',event.target.value)} placeholder="Adicionar uma nota interna…" className={inputCls}/>
          </FormSection></details>}
          {activeSection==='items'&&<details className="qs-notes"><summary>Nota para o próximo artigo</summary><FormSection title="Notas do item" description="Esta nota acompanha o próximo artigo ou serviço adicionado." className="quote-editor-card quote-item-notes-card">
            <Textarea aria-label="Notas do item" maxLength={4000} rows={4} value={itemForm.notes} onChange={event=>dispatchItemForm({type:'SET_FIELD',field:'notes',value:event.target.value})} placeholder="Detalhes, montagem ou observações sobre este item…" className={inputCls}/>
          </FormSection></details>}
          </FinancialSummary>
        </aside>}
      </div>
      </fieldset>
      {documentTemplatesOpen&&<DocumentTemplates budget={budget} canSave={persisted&&!unsaved&&!saving} onApply={replaceBudget} onClose={()=>setDocumentTemplatesOpen(false)}/>}
      {importOpen&&<BomImport open onClose={()=>setImportOpen(false)} onImport={appendItems} search={searchCatalog} remaining={5000-itemCount}/>}
      {setsOpen&&<MaterialSets key={profile?.id+':'+profile?.organization_id} open onClose={()=>setSetsOpen(false)} items={panelTarget?panelItems(budget,panelTarget.id) as BudgetItem[]:budget.items.filter(i=>!templateSelection||templateSelection.includes(i.id))} onInsert={appendItems} remaining={5000-itemCount}/>}
      {technicalItem&&<ItemTechnicalDetails key={technicalItem.id} item={technicalItem} search={searchCatalog} onClose={()=>setTechnicalItem(null)}/>}
      <p className="quote-editor-keyboard">Ctrl / ⌘ S · Guardar &nbsp; Alt I · Pesquisar artigos &nbsp; Os valores usam o mesmo cálculo da proposta e do PDF.</p>
      <WorkspaceDialog open={previewOpen} onClose={()=>setPreviewOpen(false)} title="Pré-visualização do orçamento" size="wide" icon={<FileText size={23}/>} eyebrow="Documento comercial · A4"
        description="Confere a identificação, os artigos e as condições antes de exportar a proposta."
        className="quote-document-dialog"
        meta={[{label:'Referência',value:budget.ref||'Rascunho'},{label:'Cliente',value:selectedCustomer?.name||'Por selecionar'},{label:'Artigos',value:itemCount},{label:'Total da proposta',value:formatCurrency(totalTax)}]}
        footer={<><button type="button" className="tercis-button tercis-button-neutral" onClick={()=>setPreviewOpen(false)}>Fechar pré-visualização</button><button type="button" className="tercis-button tercis-button-primary" onClick={exportDocument} disabled={!hasItems}><Download size={15}/> Exportar PDF</button></>}>
        {previewOpen&&<><div className="qs-preview-controls"><label>Ampliação <PremiumSelect aria-label="Ampliação do documento" value={previewZoom} onChange={e=>setPreviewZoom(Number(e.target.value))}>{[75,100,125,150,200].map(z=><option key={z} value={z}>{z}%</option>)}</PremiumSelect></label><span>Documento comercial · sem custos, margens ou notas internas</span></div><div className="quote-preview-dialog qs-preview-scroll" role="region" aria-label="Documento comercial ampliado" tabIndex={0}><div style={{zoom:previewZoom/100}}><QuotePreview budget={budget} customer={selectedCustomer}/></div></div></>}
      </WorkspaceDialog>
      <ConfirmActionDialog open={confirmStatus!==null}
        title="Confirmar alteração de estado"
        description="Esta ação altera o fluxo comercial do orçamento e pode afetar o acesso do cliente."
        confirmLabel="Confirmar estado" busy={saving||transitioning}
        onClose={()=>setConfirmStatus(null)}
        onConfirm={()=>{
          if(!confirmStatus||!onTransition||saving||unsaved||transitioning)return;
          setTransitioning(true);
          setStatusError('');
          if(['rejeitado','pedido_alteracoes'].includes(confirmStatus)&&!transitionReason.trim()){setStatusError('Indique o motivo da resposta.');setTransitioning(false);return;}
          void onTransition(confirmStatus,transitionReason).then(()=>{
            setConfirmStatus(null);
            setTransitionReason('');
          }).catch(cause=>{
            setStatusError(cause instanceof Error?cause.message:'Não foi possível alterar o estado.');
          }).finally(()=>setTransitioning(false));
        }}>
        <p>Proposta <strong>{budget.ref}</strong></p>
        <p className="mt-2">De <strong>{STATUS_LABELS[budget.status]}</strong>
          {' '}para <strong>{confirmStatus?STATUS_LABELS[confirmStatus]:''}</strong>.</p>
        {statusError&&<p role="alert" className="mt-2 text-danger-ink">{statusError}</p>}
        {confirmStatus&&['rejeitado','pedido_alteracoes'].includes(confirmStatus)&&<label className="block mt-3 text-sm">Motivo da resposta<Textarea aria-label="Motivo da resposta" maxLength={2000} className="tercis-input mt-2" value={transitionReason} onChange={event=>setTransitionReason(event.target.value)}/></label>}
      </ConfirmActionDialog>
    </div>
  );
};

export default BudgetEditor;
