import type {VisualRequest} from './quotation/visualRequests';
import {uuidPattern} from './quotation/panelVisualExperience';
import {PageContainer} from './components/Layout';
import {useBudgetFeed} from './hooks/useBudgetFeed';
import {validateBudget} from './lib/budgetValidation';
import {transitionQuote} from './lib/quoteWorkflow';
import {BudgetConflictDialog} from './components/BudgetConflictDialog';
import {QuoteReuseDialog} from './quotation/QuoteReuseDialog';
import {applyDocumentTemplate} from './quotation/templateContent';
import type {TemplateReuse} from './quotation/templateContent';
import {WorkspaceDialog} from './components/WorkspaceDialog';
import {DEFAULT_BUDGET_FILTERS,budgetFilterArgs} from './lib/budgetFilters';
import type {BudgetFilters} from './lib/budgetFilters';
import {readDemoBudgets,saveDemoBudgets} from './lib/demoBudgets';
import {readPreference,writePreference} from './lib/browserStorage';
import {readQuoteFilters,saveQuoteFilters} from './lib/quotePreferences';
import {confirmUnsavedChanges,confirmUnsavedChangesAsync} from './lib/unsavedChanges';
import {UnsavedChangesDialog} from './components/UnsavedChangesDialog';
import { useState, useEffect, useCallback, useRef, useMemo, lazy, Suspense } from 'react';
import { AuthProvider } from './auth/AuthContext';
import {useAuth} from './auth/context';
import {PasswordRecoveryView} from './auth/PasswordRecoveryView';
import { MFAGate } from './auth/MFAGate';
import { PendingApprovalView } from './auth/PendingApprovalView';
import { Sidebar } from './components/Sidebar';
import { WorkspaceTopbar } from './components/WorkspaceTopbar';
import type { View } from './components/Sidebar';
import { Toast } from './components/Toast';
import { ConfirmActionDialog } from './components/ConfirmActionDialog';
import type { ToastType } from './components/Toast';
import { Dashboard } from './views/Dashboard';
import {downloadCompleteCsv} from './lib/budgetCsv';
import {parseWorkspaceExport} from './lib/budgetCsv';
import {useOperationScope} from './hooks/useOperationScope';
import { CallProvider } from './components/CallProvider';
import { isDemoAllowed, isSupabaseConfigured, supabase } from './lib/supabase';
import type { Budget, BudgetStatus, Company, Profile,CatalogItem } from './types';
import { DEMO_COMPANIES, DEMO_PROFILES } from './demoData';
import { isClientUser, nextBudgetStatuses } from './domain/workflow';
import { canAccessView } from './domain/access';
import { canCreateBudget, canEditBudget, canDeleteBudget, canDuplicateBudget,canWorkOnBudget } from './domain/budget-actions';
import { createBudgetDraft, duplicateBudgetDraft,createRealBudgetFromExample } from './domain/budget-drafts';
import {buildBudgetReference} from './domain/budget-list';
import { createRequestGuard } from './lib/requestGuard';
import { readBudgetForOpen } from './lib/budgetRead';
import {confirmBudgetSave,confirmBudgetArchive} from './lib/commercialReceipts';
import {saveBudgetCompatible} from './lib/budgetSave';
import {writeDraft,removeDraft} from './lib/draftRecovery';
import type {RecoveredDraft} from './lib/draftRecovery';
import {DraftRecovery} from './components/DraftRecovery';
import {NotificationCenter} from './components/NotificationCenter';
import {readAllCompanies} from './lib/directorySearch';
import {dataErrorMessage} from './lib/dataError';
import {WorkspaceDataStatus} from './components/WorkspaceDataStatus';
import {PageScene,StudioMotion} from './design/motion';
import {useWorkspaceSync} from './hooks/useWorkspaceSync';
import {settleWorkspaceReads} from './lib/workspaceSync';
import type {WorkspaceResourceState} from './components/WorkspaceDataStatus';

const VisualRequestsView=lazy(()=>import('./views/VisualRequestsView').then(module=>({default:module.VisualRequestsView})));
const BudgetEditor=lazy(()=>import('./views/BudgetEditor').then(module=>({default:module.BudgetEditor})));
const BudgetList=lazy(()=>import('./views/BudgetList').then(module=>({default:module.BudgetList})));
const BudgetDetail=lazy(()=>import('./views/BudgetDetail').then(module=>({default:module.BudgetDetail})));
const AccessView=lazy(()=>import('./views/AccessView').then(module=>({default:module.AccessView})));
const CatalogView=lazy(()=>import('./views/CatalogView').then(module=>({default:module.CatalogView})));
const CompaniesView=lazy(()=>import('./views/CompaniesView').then(module=>({default:module.CompaniesView})));
const TeamView=lazy(()=>import('./views/TeamView').then(module=>({default:module.TeamView})));
const ReportsView=lazy(()=>import('./views/ReportsView').then(module=>({default:module.ReportsView})));
const SettingsView=lazy(()=>import('./views/SettingsView').then(module=>({default:module.SettingsView})));
const ChatView=lazy(()=>import('./views/ChatView').then(module=>({default:module.ChatView})));
const PlatformAdminView=lazy(()=>import('./views/PlatformAdminView').then(module=>({default:module.PlatformAdminView})));
const PublicView=lazy(()=>import('./views/PublicView').then(module=>({default:module.PublicView})));

// ----------------------------------------------
// Helpers
// ----------------------------------------------
function newId() { return crypto.randomUUID(); }


function buildRef(budgets: Budget[]): string {
  return buildBudgetReference(budgets, new Date(), newId());
}

// ----------------------------------------------
// Inner app (requires auth)
// ----------------------------------------------
type ToastState = { message: string; type: ToastType } | null;
type PendingAction =
  | {kind:'leave'; target:View}
  | {kind:'delete'; budgetId:string; name:string; ref:string}
  | {kind:'archive'; budget:Budget; archive:boolean};

function AppInner() {
  const { profile, demoMode } = useAuth();
  const [view, setView] = useState<View>(()=>profile?.platform_admin&&readPreference('tercis:open-company',true)!==profile.organization_id?'platform':uuidPattern.test(new URLSearchParams(location.search).get('visual_request')??'')?'visual':'dashboard');
  const [visualId,setVisualId]=useState<string|undefined>(()=>{const id=new URLSearchParams(location.search).get('visual_request');return id&&uuidPattern.test(id)?id:undefined;});
  const visualHandled=useCallback(()=>{setVisualId(undefined);const url=new URL(location.href);if(url.searchParams.has('visual_request')){url.searchParams.delete('visual_request');history.replaceState(null,'',url.href);}},[]);
  const [searchedCompany,setSearchedCompany]=useState<Company|null>(null);
  const [cadActive,setCadActive]=useState(false);
  const [searchedProduct,setSearchedProduct]=useState<CatalogItem|null>(null);
  const companyWorkspace = !profile?.platform_admin || readPreference('tercis:open-company',true) === profile.organization_id;
  const {budgets,setBudgets,hasMoreBudgets,setHasMoreBudgets,budgetRequestRef,loadBudgets,budgetLoading,budgetLoadingMore,budgetError,budgetMoreError,budgetTotal,loadedFilterKey,budgetFailureKey,budgetUpdatedAt}=useBudgetFeed(profile,demoMode);
  const companyRequest=useRef(createRequestGuard());
  const teamRequest=useRef(createRequestGuard());
  const openRequest=useRef(createRequestGuard());
  const [openingBudget,setOpeningBudget]=useState(false);
  const [initialQuoteFilters]=useState(()=>readQuoteFilters(profile));
  const [budgetQuery,setBudgetQuery]=useState(initialQuoteFilters.query);
  const [chatBudgetId,setChatBudgetId]=useState<string|null>(null);
  const [chatPeerId,setChatPeerId]=useState<string|null>(null);
  const [chatOpenRequest,setChatOpenRequest]=useState(0);
  const [budgetStatus,setBudgetStatus]=useState<BudgetStatus|'todos'>(initialQuoteFilters.status);
  const [budgetArchived,setBudgetArchived]=useState(initialQuoteFilters.archived);
  const [budgetExtra,setBudgetExtra]=useState<BudgetFilters>(initialQuoteFilters);
  const budgetFilters=useMemo(()=>({...budgetExtra,query:budgetQuery,status:budgetStatus,archived:budgetArchived}),[budgetExtra,budgetQuery,budgetStatus,budgetArchived]);
  useEffect(()=>saveQuoteFilters(profile,budgetFilters),[profile,budgetFilters]);
  const [budgetRetry,setBudgetRetry]=useState(0);
  const [companies, setCompanies] = useState<Company[]>([]);
  const dashboardCompanies=useMemo(()=>companies.filter(c=>!c.is_example&&c.active!==false),[companies]);
  const [organizationName,setOrganizationName]=useState('');
  useEffect(()=>{let alive=true;if(profile?.platform_admin&&profile.organization_id)void supabase.from('organizations').select('name').eq('id',profile.organization_id).single().then(({data})=>{if(alive)setOrganizationName(data?.name||'Empresa selecionada');});return()=>{alive=false;};},[profile?.platform_admin,profile?.organization_id]);
  const [team, setTeam] = useState<Profile[]>([]);
  const [companyState,setCompanyState]=useState<WorkspaceResourceState>({loading:false,error:''});
  const [teamState,setTeamState]=useState<WorkspaceResourceState>({loading:false,error:''});
  const [duplicateSource,setDuplicateSource]=useState<Budget|null>(null);
  const [activeBudget, setActiveBudget] = useState<Budget | null>(null);
  const [conflictId,setConflictId]=useState<string|null>(null);
  const [conflictRemote,setConflictRemote]=useState<Budget|null>(null);
  const [conflictOpen,setConflictOpen]=useState(false);
  const [conflictLoading,setConflictLoading]=useState(false);
  const [conflictError,setConflictError]=useState('');
  const conflictReads=useRef(createRequestGuard());
  const [editorRevision,setEditorRevision]=useState(0);
  const budgetOrigin=useRef<View>('budgets');
  const [unsaved, setUnsaved] = useState(false);
  // A user can keep typing while a save is in flight. A committed snapshot
  // must never clear the dirty state of edits made after that save started.
  const draftRevisionRef = useRef(0);
  const serverVersions=useRef(new Map<string,number>());
  const draftWriter=useRef(crypto.randomUUID());
  const localCopy=useRef<RecoveredDraft|null>(null);
  const latestDraft=useRef<Budget|null>(null);
  const recoveredId=useRef<string|null>(null);
  const [backupError,setBackupError]=useState('');
  const draftScope=useMemo(()=>({userId:profile?.id??'',organizationId:profile?.organization_id??'',demo:demoMode}),[profile?.id,profile?.organization_id,demoMode]);
  function preserveDraft(budget:Budget){
    if(budget.status!=='rascunho')return true;
    latestDraft.current=budget;
    try{
      localCopy.current=writeDraft(localStorage,draftScope,draftWriter.current,budget,serverVersions.current.get(budget.id)??null);
      setBackupError('');return true;
    }catch{setBackupError('Não foi possível guardar a cópia de recuperação neste dispositivo. Mantenha a página aberta e guarde no servidor.');return false;}
  }
  function clearOwnDraft(){
    latestDraft.current=null;
    if(!localCopy.current)return;
    try{
      if(removeDraft(localStorage,localCopy.current)){localCopy.current=null;window.dispatchEvent(new Event('tercis:drafts-changed'));}
      else setBackupError('Existe uma cópia local mais recente; foi preservada.');
    }catch{setBackupError('Não foi possível remover a cópia local. Verifique-a na recuperação de rascunhos.');}
  }
  const [online,setOnline]=useState(()=>navigator.onLine);
  useEffect(()=>{
    const change=()=>setOnline(navigator.onLine);
    window.addEventListener('online',change);
    window.addEventListener('offline',change);
    return ()=>{
      window.removeEventListener('online',change);
      window.removeEventListener('offline',change);
    };
  },[]);
  useEffect(()=>{
    if(!unsaved||view!=='editor')return;
    const warn=(event:BeforeUnloadEvent)=>{
      event.preventDefault();
      event.returnValue='';
    };
    window.addEventListener('beforeunload',warn);
    return ()=>window.removeEventListener('beforeunload',warn);
  },[unsaved,view]);
  const [saving, setSaving] = useState(false);
  const saveInFlight=useRef(false);
  const [autosaveError,setAutosaveError]=useState('');
  const [lastSaved,setLastSaved]=useState('');
  useEffect(()=>{setAutosaveError('');setLastSaved('');},[activeBudget?.id]);
  const [toast, setToast] = useState<ToastState>(null);
  const [pendingAction,setPendingAction]=useState<PendingAction|null>(null);
  const [confirmingAction,setConfirmingAction]=useState(false);
  const confirmationInFlight=useRef(false);

  const notify = useCallback((message: string, type: ToastType = 'success') => setToast({ message, type }), []);

  // -- Load data ------------------------------------------------------
  const loadCompanies=useCallback(async() => {
    const request=companyRequest.current.begin();
    setCompanyState(previous=>({...previous,loading:true}));
    try{
    if (demoMode) {
      // Demo data must obey the same customer visibility as Supabase RLS.
      const visible = isClientUser(profile)
        ? DEMO_COMPANIES.filter(c => c.id === profile?.company_id)
        : profile?.role === 'collaborator'
          ? DEMO_COMPANIES.filter(c => readDemoBudgets().some(b =>
              b.company_id === c.id &&
              (b.created_by === profile.id || b.assigned_to === profile.id)))
          : DEMO_COMPANIES;
      setCompanies(visible);
      setCompanyState({loading:false,error:''});
      return;
    }
    const data=await readAllCompanies(supabase,true);
    if(!companyRequest.current.isCurrent(request))return;
    setCompanies(data);
    setCompanyState({loading:false,error:''});
    }catch(reason){
      if(!companyRequest.current.isCurrent(request))return;
      setCompanyState({loading:false,error:dataErrorMessage(reason,'Não foi possível consultar os clientes.')});
      throw reason;
    }
  },[demoMode,profile]);

  const loadTeam=useCallback(async() => {
    const request=teamRequest.current.begin();
    setTeamState(previous=>({...previous,loading:true}));
    try{
    // The company directory RPC intentionally rejects portal customers.
    if(isClientUser(profile)){setTeam([]);setTeamState({loading:false,error:''});return;}
    if (demoMode) {
      setTeam(profile?.role === 'admin' ? DEMO_PROFILES
        : DEMO_PROFILES.filter(member => member.id === profile?.id));
      setTeamState({loading:false,error:''});
      return;
    }
    // Approval would be impossible if the admin list filtered out inactive users.
    // RLS is the authority: only a trusted admin can read pending profiles.
    const {data,error}=await supabase.rpc('tercis_company_team');
    if(!teamRequest.current.isCurrent(request))return;
    if (error) throw error;
    if(!Array.isArray(data))throw new Error('O servidor não confirmou a lista da equipa.');
    setTeam(data as Profile[]);
    setTeamState({loading:false,error:''});
    }catch(reason){
      if(!teamRequest.current.isCurrent(request))return;
      setTeamState({loading:false,error:dataErrorMessage(reason,'Não foi possível consultar a equipa.')});
      throw reason;
    }
  },[demoMode,profile]);

  const workspaceSync=useWorkspaceSync(JSON.stringify([profile?.id,profile?.organization_id,profile?.role,profile?.company_id]),profile?.organization_id,Boolean(profile?.active&&!demoMode),async()=>{
    if(companyWorkspace){
      const tasks:Promise<unknown>[]=[loadCompanies(),loadTeam()];
      if(view==='budgets')tasks.push(loadBudgets(false,budgetFilters,true));
      await settleWorkspaceReads(tasks);
    }else if(isClientUser(profile)){
      // Confirm the authorized public feed before reporting synchronization.
      await loadBudgets(false,budgetFilters,true);
    }else if(view==='platform'){
      const {error}=await supabase.rpc('tercis_platform_organizations');if(error)throw error;
    }
    window.dispatchEvent(new Event('tercis:workspace-refresh'));
  },()=>!saving&&!unsaved&&!openingBudget&&!budgetLoading&&!budgetLoadingMore&&!['editor','viewer'].includes(view)
    &&!document.querySelector('[role="dialog"], [role="menu"]'));

  useEffect(() => {
    const companiesGuard=companyRequest.current,teamGuard=teamRequest.current,budgetRequests=budgetRequestRef;
    if (!profile?.active || !companyWorkspace) {
      budgetRequestRef.current++;
      setBudgets([]);setCompanies([]);setTeam([]);setHasMoreBudgets(false);
      setCompanyState({loading:false,error:''});setTeamState({loading:false,error:''});
      return;
    }
    // Each resource owns its failure and retry. One directory must not hide
    // valid proposals or replace the list's specific failure with a toast.
    void loadBudgets().catch(()=>{});
    void loadCompanies().catch(()=>{});
    void loadTeam().catch(()=>{});
    return()=>{budgetRequests.current++;companiesGuard.invalidate();teamGuard.invalidate();};
  }, [profile, companyWorkspace, loadBudgets, loadCompanies, loadTeam, budgetRequestRef, setBudgets, setHasMoreBudgets]);

  // Refresh server-side filters and use a token to discard stale results.
  useEffect(()=>{
    if(!companyWorkspace||view!=='budgets'||demoMode||isClientUser(profile))return;
    const requests=budgetRequestRef;
    requests.current++;
    if(budgetFilters.dateFrom&&budgetFilters.dateTo&&budgetFilters.dateFrom>budgetFilters.dateTo)return;
    const timeout=window.setTimeout(()=>{
      void loadBudgets(false,budgetFilters,true)
        .catch(()=>{}); // The feed renders the search failure and retry action inline.
    },250);
    return ()=>{window.clearTimeout(timeout);requests.current++;};
  },[view,budgetFilters,budgetRetry,profile,companyWorkspace,demoMode,loadBudgets,notify,budgetRequestRef]);
  useEffect(()=>{
    const refresh=()=>{void loadBudgets(false,budgetFilters,true).catch(()=>{});};
    window.addEventListener('tercis:quotes-changed',refresh);
    return()=>window.removeEventListener('tercis:quotes-changed',refresh);
  },[loadBudgets,budgetFilters]);

  const exportScope=useOperationScope();
    async function exportAllBudgets(){
    const isCurrent=exportScope.capture();
    if(demoMode||isClientUser(profile))throw new Error('Exportação disponível apenas para a equipa autorizada.');
    const {data,error}=await supabase.rpc('tercis_budget_workspace_export',budgetFilterArgs(budgetFilters));
    if(!isCurrent())return;
    if(error)throw error;
    const rows=parseWorkspaceExport(data);
    downloadCompleteCsv(rows);
    notify(rows.length+' propostas exportadas com os filtros atuais.','success');
  }

    // -- Budget CRUD ----------------------------
  async function compareConflict(id:string){
    const request=conflictReads.current.begin();
    setConflictId(id);setConflictOpen(true);setConflictLoading(true);setConflictError('');
    try{
      const remote=demoMode?readDemoBudgets().find(b=>b.id===id):await readBudgetForOpen(supabase,id,false);
      if(!remote)throw new Error('A proposta já não está disponível.');
      if(conflictReads.current.isCurrent(request))setConflictRemote(remote);
    }catch(error){if(conflictReads.current.isCurrent(request))setConflictError(dataErrorMessage(error,'Não foi possível consultar a versão do servidor.'));}
    finally{if(conflictReads.current.isCurrent(request))setConflictLoading(false);}
  }
  async function handleSave(automatic=false) {
    if (!activeBudget || !profile) return;
    // Recovery requires a manual confirmation, independently of its bell notice.
    if(automatic&&recoveredId.current===activeBudget.id)return;
    if(conflictId===activeBudget.id){if(!automatic)setConflictOpen(true);return;}
    const validation=validateBudget(activeBudget);
    if(validation.length){setAutosaveError(validation[0].message);if(!automatic)notify(validation[0].message,'error');return;}
    if(!demoMode&&!activeBudget.is_example&&companies.some(c=>c.id===activeBudget.company_id&&c.is_example)){
      setAutosaveError('O cliente selecionado é de demonstração. Selecione um cliente real antes de guardar esta proposta.');return;
    }
    if (!canEditBudget(profile, activeBudget)) { notify('Este orçamento não permite edição comercial pelo seu papel ou estado.', 'error'); return; }
    if (!activeBudget.name.trim()) { notify('Indique uma designação para o orçamento.', 'error'); return; }
    if (saving||saveInFlight.current) return;
    if ((activeBudget.items || []).some(item => !Number.isFinite(item.quantity) || item.quantity <= 0 ||
      !Number.isFinite(item.unit_cost ?? 0) || (item.unit_cost ?? 0) < 0 ||
      !Number.isFinite(item.margin ?? 0) || (item.margin ?? 0) < 0 ||
       !Number.isFinite(item.discount ?? 0) || (item.discount ?? 0) < 0 || (item.discount ?? 0) > 100)) {
      notify('Verifique as quantidades, custos e descontos dos itens.', 'error'); return;
    }

    const saveRevision = draftRevisionRef.current;
    saveInFlight.current=true;
    setSaving(true);
    let confirmedVersion: number | null = null;
    let confirmedRef: string | null = null;
    let confirmedBudget: Budget | null = null;
    let reconciliationError = '';
    try {
      if (demoMode) {
        const all = readDemoBudgets();
        const position = all.findIndex(b => b.id === activeBudget.id);
        if (position >= 0) all[position] = activeBudget;
        else all.push(activeBudget);
        saveDemoBudgets(all);
      } else {
        // One PostgreSQL transaction (migration 20261117112500_atomic_budget_save.sql).
        // Never delete line items in the client before the replacement succeeds.
        const { id, ref, name, company_id, assigned_to, status, sector, date, valid_until,
          notes, commercial_document, commercial_config, panels,studio,client_contact, client_email, include_tax, tax_rate, version } = activeBudget;
        const p_budget = { id, ref, name, company_id, assigned_to, status, sector, date,
          valid_until, notes, ...(commercial_config?{commercial_config}:{}), commercial_document:commercial_document??{},...(panels!==undefined?{panels}:{}),...(studio?{studio}:{}), client_contact, client_email, include_tax, tax_rate, version: version ?? 1 };
        const p_items = (activeBudget.items ?? []).map((item, index) => ({
          id: item.id, code: item.code ?? '', description: item.description ?? '',
          reference: item.reference ?? '', brand: item.brand ?? '',
          category: item.category ?? '', sector: item.sector ?? '',
          unit: item.unit ?? 'un', quantity: item.quantity,
          unit_cost: item.unit_cost ?? item.unit_price ?? 0,
          margin: item.margin ?? 0, discount: item.discount ?? 0,
          notes: item.notes ?? '', cost_source:item.cost_source?{id:item.cost_source.id,kind:item.cost_source.kind}:null, unit_sale:item.unit_sale??null, price_pending:item.price_pending===true, sort_order: index,
        }));
        const { data, error } = await saveBudgetCompatible(supabase,p_budget,p_items,commercial_document===undefined);
        if(error?.code==='40001'){void compareConflict(activeBudget.id);throw Object.assign(new Error('Existe uma versão mais recente. Compare as alterações antes de guardar.'),{code:'40001'});}
        if (error) throw new Error(error.code === 'PGRST202'
          ? 'A gravação deste documento ainda não está disponível nesta instalação. Contacte a administração.'
          : error.message);
        const saved = confirmBudgetSave(data,id,version??1,serverVersions.current.has(id));
        confirmedVersion = saved.version;
        confirmedRef = saved.ref;
      }
      // The database transaction has committed. A subsequent refresh failure
      // must not turn a successful save into an apparent failure or trigger
      // a dangerous retry with a stale optimistic-lock version.
      const savedVersion = demoMode ? (activeBudget.version ?? 1) : confirmedVersion;
      if (savedVersion === null)
        throw new Error('A versão do orçamento não foi confirmada. Reabra o documento.');
      serverVersions.current.set(activeBudget.id,savedVersion);
      if(!demoMode){
        try{
          const persisted=await readBudgetForOpen(supabase,activeBudget.id,false);
          if(persisted.version!==savedVersion)throw new Error('A proposta foi alterada noutra sessão após a gravação. Reabra-a para consultar a versão atual.');
          confirmedBudget=persisted;
        }catch(reason){
          reconciliationError=dataErrorMessage(reason,'Não foi possível confirmar os valores gravados. Reabra a proposta antes de continuar.');
        }
      }
      recoveredId.current=null;
      if(draftRevisionRef.current===saveRevision)clearOwnDraft();
      else if(latestDraft.current?.id===activeBudget.id)preserveDraft({...latestDraft.current,version:savedVersion,ref:confirmedRef??activeBudget.ref});
      setActiveBudget(current => current?.id === activeBudget.id
        ? draftRevisionRef.current===saveRevision&&confirmedBudget
          ? confirmedBudget : { ...current, version: savedVersion, ref: confirmedRef ?? current.ref }
        : current);
      setUnsaved(draftRevisionRef.current !== saveRevision);
      setAutosaveError(reconciliationError);setLastSaved(new Date().toLocaleTimeString('pt-PT',{hour:'2-digit',minute:'2-digit'}));
      if(!automatic)notify(demoMode
        ? 'Rascunho local guardado.'
        : 'Orçamento guardado com todos os itens.');
      if(automatic){
        setBudgets(previous=>{
          const saved=confirmedBudget??{...activeBudget,version:savedVersion,ref:confirmedRef??activeBudget.ref};
          return previous.some(b=>b.id===saved.id)?previous.map(b=>b.id===saved.id?saved:b):[saved,...previous];
        });
      }else try {
        await loadBudgets(false,budgetFilters);
      } catch {
        notify('Orçamento guardado. A lista não atualizou devido a um problema de ligação; pode voltar a carregar a página.', 'info');
      }
    } catch (error) {
      const message=dataErrorMessage(error,'Erro ao guardar orçamento.');
      setAutosaveError(message);
      if(!automatic&&(error as {code?:string})?.code!=='40001')notify(message,'error');
    } finally {
      saveInFlight.current=false;
      setSaving(false);
    }
  }

  // Debounce only valid, unpublished drafts. The server's atomic save retains
  // its optimistic version check; a conflict pauses autosave without retrying
  // or overwriting another session's changes.
  const latestSave=useRef(handleSave);latestSave.current=handleSave;
  useEffect(()=>{
    if(autosaveError||recoveredId.current===activeBudget?.id||!online||!unsaved||saving||pendingAction!==null||view!=='editor'
      ||!activeBudget?.name.trim()||activeBudget.status!=='rascunho'||activeBudget.sent_at
      ||!canEditBudget(profile,activeBudget))return;
    if(validateBudget(activeBudget).length)return;
    const timer=window.setTimeout(()=>{void latestSave.current(true);},1800);
    return()=>window.clearTimeout(timer);
  },[activeBudget,autosaveError,online,unsaved,saving,pendingAction,view,profile]);

  async function handleTransition(target: BudgetStatus,reason='',selections?:Record<string,string>): Promise<void> {
    if(!activeBudget || !profile) throw new Error('O orçamento não está disponível.');
    if(saveInFlight.current)throw new Error('Aguarde a confirmação da operação em curso.');
    if(activeBudget.is_example)throw new Error('Os orçamentos de demonstração não podem ser enviados ou submetidos.');
    if(unsaved) throw new Error('Guarde as alterações pendentes antes de mudar o estado.');
    if(['pendente_aprovacao','aprovado','enviado'].includes(target)){
      const issues=validateBudget(activeBudget,true);if(issues.length)throw new Error(issues[0].message);
    }
    if(!nextBudgetStatuses(profile,activeBudget.status).includes(target))
      throw new Error('Não tem permissão para esta transição de estado.');
    if(isClientUser(profile) && activeBudget.can_respond === false)
      throw new Error('Esta versão é histórica e já não pode receber uma resposta.');
    if(target === 'pendente_aprovacao' && !activeBudget.company_id)
      throw new Error('O orçamento precisa de um cliente associado antes de ser submetido. Solicite a atribuição à administração.');
    if(['pendente_aprovacao','aprovado','enviado','aceite'].includes(target)) {
      if(!activeBudget.date || !activeBudget.valid_until || activeBudget.valid_until < activeBudget.date)
        throw new Error('Corrija as datas de emissão e validade antes de continuar.');
      if(['pendente_aprovacao','aprovado','enviado'].includes(target) &&
          !(activeBudget.items ?? []).some(item => (item.description ?? '').trim().length>0))
        throw new Error('Adicione um item válido antes de submeter esta proposta.');
      if(['enviado','aceite'].includes(target)) {
        const local = new Date();
        const today = new Date(local.getTime()-local.getTimezoneOffset()*60000).toISOString().slice(0,10);
        if(activeBudget.valid_until < today)
          throw new Error('Esta proposta já expirou e não pode ser enviada nem aceite.');
      }
    }
    saveInFlight.current=true;setSaving(true);
    try {
      let version=(activeBudget.version??1)+1;
      if(demoMode) {
        const all=readDemoBudgets();
        const index=all.findIndex(b=>b.id===activeBudget.id);
        if(index<0) throw new Error('Guarde o orçamento antes de mudar o estado.');
        if((all[index].version??1)!==(activeBudget.version??1))
          throw new Error('O orçamento foi alterado noutra sessão. Reabra-o.');
        all[index]={...all[index],status:target,version};
        saveDemoBudgets(all);
      } else {
        version=(await transitionQuote(supabase,activeBudget,target,reason,selections)).version;
      }
      serverVersions.current.set(activeBudget.id,version);
      const confirmedConfiguration=selections&&!demoMode?await readBudgetForOpen(supabase,activeBudget.id,true).catch(()=>null):null;
      const transitioned:Budget={...(confirmedConfiguration??activeBudget),status:target,version:isClientUser(profile)?activeBudget.version:version,
        ...(isClientUser(profile)?{can_respond:false}:{}),
        ...(target==='enviado'?{sent_at:new Date().toISOString()}:{}),
      };
      setActiveBudget(transitioned);
      setView(canEditBudget(profile,transitioned)?'editor':'viewer');
      notify('O estado do orçamento foi atualizado.');
      try {
        await loadBudgets(false,budgetFilters);
      } catch {
        notify('Estado alterado com sucesso. A lista não atualizou por falha de ligação.', 'info');
      }
    } catch(reason) {
      if(reason instanceof Error&&reason.message.toLocaleLowerCase('pt-PT').includes('demonstração'))setActiveBudget(current=>current?.id===activeBudget.id?{...current,is_example:true}:current);
      notify(dataErrorMessage(reason,'Falha ao alterar o estado.'),'error');
      throw reason;
    } finally {saveInFlight.current=false;setSaving(false);}
  }

  async function openBudget(b: Pick<Budget,'id'>) {
    if(!confirmUnsavedChanges(()=>{void openBudget(b);}))return;
    const origin=view==='editor'||view==='viewer'?budgetOrigin.current:view;
    const request=openRequest.current.begin();
    setOpeningBudget(true);
    try {
      const loaded=demoMode
        ? budgets.find(record=>record.id===b.id)
        : await readBudgetForOpen(supabase,b.id,isClientUser(profile));
      if(!openRequest.current.isCurrent(request))return;
      if(!loaded)throw new Error('Este orçamento já não está disponível.');
      budgetOrigin.current=origin;
      serverVersions.current.set(loaded.id,loaded.version??1);recoveredId.current=null;
      setActiveBudget({...loaded,items:(loaded.items??[]).map(item=>({...item}))});
      conflictReads.current.invalidate();setConflictId(null);setConflictRemote(null);setConflictOpen(false);
      setUnsaved(false);
      setView(canEditBudget(profile,loaded) ? 'editor' : 'viewer');
    } catch(error) {
      if(openRequest.current.isCurrent(request))notify(dataErrorMessage(error,'Não foi possível abrir o orçamento.'),'error');
    } finally {
      if(openRequest.current.isCurrent(request))setOpeningBudget(false);
    }
  }

  useEffect(()=>{const guard=openRequest.current,conflicts=conflictReads.current;return()=>{guard.invalidate();conflicts.invalidate();};},[]);

  useEffect(()=>{
    const raw=readPreference('tercis:open-budget',true);if(!raw||view==='platform')return;
    let target:{organization:string;id:string};try{target=JSON.parse(raw);}catch{writePreference('tercis:open-budget',null,true);return;}
    if(target.organization!==profile?.organization_id)return;
    writePreference('tercis:open-budget',null,true);void openBudget({id:target.id});
    // The target is handled after the workspace is mounted, including same-company navigation.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  },[profile?.organization_id,view]);

  function openVisual(id:string){const proceed=()=>{if(!confirmUnsavedChanges(proceed))return;setVisualId(id);setView('visual');};proceed();}
  function prepareVisualBudget(request:VisualRequest){
    if(!profile||!canCreateBudget(profile)||request.organization_id!==profile.organization_id)return;
    const draft=createBudgetDraft(profile,newId(),buildRef(budgets)),panelId=newId(),document=request.document;
    const next:Budget={...draft,name:request.name,company_id:request.company_id,company:companies.find(c=>c.id===request.company_id),panels:[{id:panelId,name:request.name,serial_number:''}],studio:{schema:1,groups:[],assignments:{},panel_specs:{[panelId]:{assembly:document,width:document.cabinet.width,height:document.cabinet.height,depth:document.cabinet.depth,dimensions_verified:false,visual_request_id:request.id}}}};
    budgetOrigin.current='visual';setActiveBudget(next);setUnsaved(true);preserveDraft(next);setView('editor');
  }
  function openNew() {
    if (!canCreateBudget(profile) || !profile) { notify('Não tem permissão para criar orçamentos.', 'error'); return; }
    openRequest.current.invalidate();setOpeningBudget(false);
    budgetOrigin.current='budgets';
    setActiveBudget(createBudgetDraft(profile, newId(), buildRef(budgets)));
    setUnsaved(false);
    setView('editor');
  }
  function openNewForCompany(company:Company){
    if(!profile||!canCreateBudget(profile)||!['admin','company_admin'].includes(profile.role)||company.active===false||company.organization_id&&company.organization_id!==profile.organization_id)return;
    const create=()=>{
      if(!confirmUnsavedChanges(create))return;
      const draft=createBudgetDraft(profile,newId(),buildRef(budgets));
      openRequest.current.invalidate();setOpeningBudget(false);budgetOrigin.current='companies';
      const next={...draft,company_id:company.id,company,client_contact:'',client_email:company.email||'',is_example:Boolean(company.is_example)};
      setActiveBudget(next);setUnsaved(true);preserveDraft(next);setView('editor');
    };create();
  }

  function duplicateBudget(b: Budget) {
    if (!profile || !canDuplicateBudget(profile,b)) { notify('Sem permissão para duplicar.', 'error'); return; }
    setDuplicateSource(b);
  }
  function confirmDuplicate(reuse:TemplateReuse){
    if(!profile||!duplicateSource||!canDuplicateBudget(profile,duplicateSource))return;
    openRequest.current.invalidate();setOpeningBudget(false);
    const target=createBudgetDraft(profile,newId(),buildRef(budgets));
    const copy=applyDocumentTemplate({budget:duplicateSource,items:duplicateSource.items,studio:duplicateSource.studio},{...target,name:duplicateSource.name+' (cópia)'},profile,newId,reuse);
    setDuplicateSource(null);preserveDraft(copy);setActiveBudget(copy);setUnsaved(true);setView('editor');
    notify('Rascunho duplicado. Confirme custos e condições antes de guardar.','info');
  }

  async function deleteBudget(id: string): Promise<boolean> {
    const selected = budgets.find(b => b.id === id);
    if (!selected || !canDeleteBudget(profile, selected)) { notify('Só é possível eliminar rascunhos autorizados.', 'error'); return false; }
    try {
      if (demoMode) {
        const all = readDemoBudgets();
        const target = all.find(b => b.id === id);
        if (!target || !canDeleteBudget(profile,target)) throw new Error('Sem permissão para eliminar este rascunho.');
        saveDemoBudgets(all.filter(b => b.id !== id));
      } else {
        const { data, error } = await supabase.from('budgets').delete().eq('id', id).select('id');
        if (error) throw error;
        if (!data?.length) throw new Error('O orçamento não foi eliminado. Verifique as permissões.');
      }
      // The DELETE already committed. A refresh failure is not a failed delete.
      setBudgets(previous => previous.filter(record => record.id !== id));
      if (activeBudget?.id === id) { setActiveBudget(null); setUnsaved(false); }
      notify('Orçamento eliminado.', 'info');
      try {
        await loadBudgets(false,budgetFilters);
      } catch {
        notify('Orçamento eliminado, mas não foi possível atualizar a lista. Volte a carregar a página.', 'info');
      }
      return true;
    } catch (error) {
      notify(dataErrorMessage(error,'Erro ao eliminar.'), 'error');
      return false;
    }
  }

  async function archiveBudget(budget: Budget, archive: boolean): Promise<boolean> {
    if(demoMode || !profile?.active || !['admin','company_admin'].includes(profile.role)) return false;
    try {
      const {data,error}=await supabase.rpc('tercis_set_budget_archive',{
        p_budget_id:budget.id,p_expected_version:budget.version ?? 1,p_archive:archive,
      }).single();
      if(error)throw error;
      const result=confirmBudgetArchive(data,budget.id,budget.version??1,archive);
      setBudgets(previous=>previous.map(item=>item.id===budget.id
        ? {...item,version:result.version,archived_at:result.archived_at} : item));
      notify(archive?'Orçamento arquivado com sucesso.':'Orçamento recuperado do arquivo.');
      try {
        await loadBudgets(false,budgetFilters);
      } catch {
        notify('Arquivo atualizado. A lista pode estar desatualizada; atualize-a.','info');
      }
      return true;
    } catch(reason){
      notify(dataErrorMessage(reason,'Falha ao alterar o arquivo.'),'error');
      return false;
    }
  }

  function performNavigation(next:View){
    openRequest.current.invalidate();setOpeningBudget(false);
    if(next==='platform') {
      writePreference('tercis:open-company',null,true);
      writePreference('tercis:open-budget',null,true);
    }
    if(next!=='editor'&&next!=='viewer'){
      setActiveBudget(null);
      setUnsaved(false);
    }
    setView(next);
  }

  function handleBack(){
    if(saving){notify('Aguarde a confirmação da operação em curso.','info');return;}
    const target=canAccessView(profile,budgetOrigin.current)?budgetOrigin.current:'budgets';
    if(view==='editor'&&unsaved){
      setPendingAction({kind:'leave',target});
      return;
    }
    performNavigation(target);
    setActiveBudget(null);
    setUnsaved(false);
  }

  function changeActiveBudget(b: Budget) {
    draftRevisionRef.current++;
    preserveDraft(b);
    setActiveBudget(b);
    setUnsaved(true);
  }

  const isEditor = view === 'editor';

  function navigateTo(next:View) {
    if(next!==view&&!confirmUnsavedChanges(()=>navigateTo(next)))return;
    if(saving){notify('Aguarde a confirmação da operação em curso.','info');return;}
    if(!canAccessView(profile,next)){
      notify('Não tem acesso a esta página.','error');
      return;
    }
    if(view==='editor'&&unsaved&&next!==view){
      setPendingAction({kind:'leave',target:next});
      return;
    }
    performNavigation(next);
  }

  function requestDelete(id:string){
    const target=budgets.find(b=>b.id===id);
    if(!target||!canDeleteBudget(profile,target)){
      notify('Só é possível eliminar rascunhos autorizados.','error');
      return;
    }
    setPendingAction({kind:'delete',budgetId:id,name:target.name||'Sem designação',ref:target.ref});
  }

  function requestArchive(budget:Budget,archive:boolean){
    if(demoMode||!profile?.active||!['admin','company_admin'].includes(profile.role))return;
    setPendingAction({kind:'archive',budget,archive});
  }

  async function confirmAction(){
    const action=pendingAction;
    if(!action||confirmingAction||saving||confirmationInFlight.current)return;
    if(action.kind==='leave'){
      clearOwnDraft();
      setPendingAction(null);
      performNavigation(action.target);
      return;
    }
    confirmationInFlight.current=true;setConfirmingAction(true);
    try{
      const success=action.kind==='delete'
        ?await deleteBudget(action.budgetId)
        :await archiveBudget(action.budget,action.archive);
      if(success)setPendingAction(null);
    }finally{confirmationInFlight.current=false;setConfirmingAction(false);}
  }

  const confirmationTitle = pendingAction?.kind==='leave'
    ? 'Sair sem guardar alterações?'
    : pendingAction?.kind==='delete'
      ? 'Eliminar rascunho?'
      : pendingAction?.archive ? 'Arquivar proposta?' : 'Recuperar proposta do arquivo?';
  const confirmationDescription = pendingAction?.kind==='leave'
    ? 'As alterações deste orçamento que ainda não foram guardadas serão perdidas.'
    : pendingAction?.kind==='delete'
      ? 'A eliminação deste rascunho é definitiva e não pode ser anulada.'
      : pendingAction?.archive
        ? 'A proposta deixará de aparecer na lista normal e ficará disponível no arquivo.'
        : 'A proposta regressará à lista de documentos ativos.';

  function showDrafts(){setBudgetQuery('');setBudgetStatus('rascunho');setBudgetArchived(false);setBudgetExtra(DEFAULT_BUDGET_FILTERS);navigateTo('budgets');}

  return (
    <DraftRecovery scope={draftScope} writer={draftWriter.current} profile={profile} demoBudgets={budgets}
      enabled={Boolean(profile&&companyWorkspace&&canCreateBudget(profile))} backupError={backupError}
      current={unsaved&&activeBudget?.status==='rascunho'?{name:activeBudget.name||'Orçamento sem assunto',detail:recoveredId.current===activeBudget.id?'Rascunho recuperado. Reveja o documento e guarde manualmente para confirmar.':undefined,onOpen:()=>navigateTo('editor')}:undefined}
      onOpenServer={id=>{void openBudget({id});}}
      onRestore={async(budget,baseVersion,clone)=>{
        if(!profile||!await confirmUnsavedChangesAsync())return false;
        if(unsaved||saving){notify('Guarde ou descarte o trabalho atual antes de recuperar outro rascunho.','error');return false;}
        const source=clone?duplicateBudgetDraft(budget,profile,newId(),buildRef(budgets),newId):budget;
        const candidate={...source,company:companies.find(company=>company.id===source.company_id)??(source.company?.id===source.company_id?source.company:undefined)};
        if(baseVersion!==null&&!clone)serverVersions.current.set(candidate.id,baseVersion);
        if(!canEditBudget(profile,candidate)){notify('As permissões atuais não permitem editar este rascunho.','error');return false;}
        if(!preserveDraft(candidate))return false;
        recoveredId.current=candidate.id;draftRevisionRef.current++;
        setActiveBudget(candidate);setUnsaved(true);setAutosaveError('');setView('editor');return true;
      }}>
    <div className="tercis-app flex bg-canvas min-h-screen">
      {(!isEditor||cadActive) && (
        <Sidebar
          current={view}
          budgetCount={budgets.length}
          organizationName={organizationName}
          onChange={navigateTo}
        />
      )}

      <PageContainer className={'tercis-main flex-1 min-w-0'+(['editor','budgets'].includes(view)?'':' overflow-x-hidden')} data-view={view} data-redesigned="true">
        {!isEditor && <WorkspaceTopbar
          current={view} onChange={navigateTo} online={online} demoMode={demoMode} sync={demoMode?undefined:workspaceSync}
          onVisual={openVisual}
          onDrafts={showDrafts}
          budgets={budgets} companies={companies}
          onCompany={company=>{if(canAccessView(profile,'companies')){setSearchedCompany(company);navigateTo('companies');}}}
          onProduct={item=>{if(canAccessView(profile,'catalog')){setSearchedProduct(item);navigateTo('catalog');}}}
          onChat={peer=>{setChatPeerId(peer||null);setChatOpenRequest(value=>value+1);setChatBudgetId(null);navigateTo('chat');}}
          onBudget={id=>{void openBudget({id});}}/>}
        {openingBudget&&<p role="status" className="tercis-note">A abrir orçamento…</p>}
        {profile?.platform_admin&&companyWorkspace&&view!=='platform'&&<div className="platform-workspace-banner"><span><strong>Administração da plataforma</strong> · {organizationName}</span><button type="button" onClick={()=>navigateTo('platform')}>Mudar de empresa</button></div>}
        {!online && <div role="alert" className="px-5 py-3 bg-warning-soft border-b border-warning-border text-warning-ink text-xs font-semibold">
          Sem ligação à Internet. Não guarde nem altere estados de propostas até recuperar a ligação.
          As alterações em edição não são sincronizadas automaticamente.
        </div>}
        {companyWorkspace&&view!=='platform'&&<WorkspaceDataStatus resources={[
          {id:'companies',label:'Clientes',state:companyState,retry:()=>{void loadCompanies().catch(()=>{});}},
          {id:'team',label:'Equipa',state:teamState,retry:()=>{void loadTeam().catch(()=>{});}},
        ]}/>}
        <PageScene view={view}>
        <Suspense fallback={<div className="studio-skeleton" role="status" aria-label="A carregar página…"><span/><span/><span/><span/></div>}>
        {view === 'visual' && <VisualRequestsView companies={companies} initialId={visualId} onHandled={visualHandled} onBudget={id=>{void openBudget({id});}} onPrepare={prepareVisualBudget}/>}
        {view === 'dashboard' && (
          <Dashboard
            onShowMessages={()=>navigateTo('chat')}
            companies={dashboardCompanies}
            onShowCompanies={canAccessView(profile,'companies')?()=>navigateTo('companies'):undefined}
            onNew={openNew}
            onOpen={openBudget}
            onShowBudgets={() => {
              setBudgetQuery('');setBudgetStatus('todos');setBudgetArchived(false);setBudgetExtra(DEFAULT_BUDGET_FILTERS);
              navigateTo('budgets');
            }}
            onShortcut={shortcut=>{
              setBudgetQuery('');setBudgetArchived(false);
              setBudgetStatus(shortcut==='approval'?'pendente_aprovacao':'todos');
              setBudgetExtra({...DEFAULT_BUDGET_FILTERS,validity:shortcut==='soon'?'soon':'all',sort:shortcut==='soon'?'validity_asc':'date_desc'});
              navigateTo('budgets');
            }}
            canCreate={canCreateBudget(profile)}
          />
        )}
        {view === 'budgets' && (
          <BudgetList
            filters={budgetFilters}
            onFilters={next=>{setBudgetExtra(next);setBudgetQuery(next.query);setBudgetStatus(next.status);setBudgetArchived(next.archived);}}
            loading={budgetLoading||(!demoMode&&!isClientUser(profile)&&loadedFilterKey!==JSON.stringify(budgetFilters)&&budgetFailureKey!==JSON.stringify(budgetFilters))}
            loadingMore={budgetLoadingMore}
            error={demoMode||isClientUser(profile)||budgetFailureKey===JSON.stringify(budgetFilters)?budgetError:undefined}
            moreError={budgetMoreError}
            updatedAt={budgetUpdatedAt}
            total={budgetTotal}
            onRetry={()=>{if(demoMode||isClientUser(profile))void loadBudgets(false,budgetFilters).catch(()=>{});else setBudgetRetry(value=>value+1);}}
            budgets={budgets}
            companies={companies}
            team={team}
            onNew={openNew}
            onEdit={openBudget}
            onDelete={requestDelete}
            onDuplicate={duplicateBudget}
            canCreate={canCreateBudget(profile)}
            canDuplicate={b => canDuplicateBudget(profile,b)}
            canDelete={b => canDeleteBudget(profile,b)}
            canEdit={b => canEditBudget(profile,b)}
            canManage={b => canWorkOnBudget(profile,b)}
            canArchive={!demoMode && Boolean(profile?.active && ['admin','company_admin'].includes(profile.role))}
            onArchive={requestArchive}
            hasMore={hasMoreBudgets}
            serverFiltered={!demoMode&&!isClientUser(profile)}
            searchQuery={budgetQuery}
            onSearchQuery={setBudgetQuery}
            selectedStatus={demoMode?undefined:budgetStatus}
            onSelectedStatus={demoMode?undefined:setBudgetStatus}
            archivedOnly={demoMode?undefined:budgetArchived}
            onArchivedOnly={demoMode?undefined:setBudgetArchived}
            onExportAll={demoMode||isClientUser(profile)?undefined:exportAllBudgets}
            onLoadMore={()=>{void loadBudgets(true,budgetFilters).catch(()=>{});}}
          />
        )}
        {view === 'platform' && profile?.platform_admin && <PlatformAdminView onWorkspace={(id,budgetId)=>{writePreference('tercis:open-company',id,true);if(budgetId)writePreference('tercis:open-budget',JSON.stringify({organization:id,id:budgetId}),true);if(id===profile.organization_id)performNavigation(budgetId?'budgets':'dashboard');}}/>}
        {view === 'editor' && activeBudget && (
          <BudgetEditor key={activeBudget.id+':'+editorRevision}
            onCadActiveChange={setCadActive}
            budget={activeBudget}
            companies={companies}
            team={team}
            onChange={changeActiveBudget}
            onSave={handleSave}
            onTransition={handleTransition}
            onBack={handleBack}
            notifications={<NotificationCenter onVisual={openVisual} onDrafts={showDrafts} onChat={peer=>{setChatPeerId(peer||null);setChatOpenRequest(value=>value+1);setChatBudgetId(null);navigateTo('chat');}} onBudget={id=>{void openBudget({id});}}/>}
            saving={saving}
            unsaved={unsaved}
            canChangeAssignment={profile?.role === 'admin' || profile?.role === 'company_admin'}
            autosaveError={autosaveError}
            lastSaved={lastSaved}
            onCreateReal={profile&&activeBudget.is_example&&canDuplicateBudget(profile,activeBudget)?()=>{
              const copy=createRealBudgetFromExample(activeBudget,profile,newId(),buildRef(budgets),newId);
              clearOwnDraft();setActiveBudget(copy);setUnsaved(true);preserveDraft(copy);setEditorRevision(n=>n+1);
              setAutosaveError('Selecione um cliente real e confirme os custos de cada artigo antes de guardar.');
              setConflictId(null);setConflictOpen(false);
            }:undefined}
            onCompareConflict={conflictId===activeBudget.id?()=>{void compareConflict(activeBudget.id);}:undefined}
          />
        )}
        {view === 'catalog' && <CatalogView initialSelection={searchedProduct} onSelectionHandled={()=>setSearchedProduct(null)}/>}
        {view === 'companies' && (
          <CompaniesView
            initialSelection={searchedCompany}
            onSelectionHandled={()=>setSearchedCompany(null)}
            onNewBudget={profile&&['admin','company_admin'].includes(profile.role)&&canCreateBudget(profile)?openNewForCompany:undefined}
            companies={companies}
            budgets={budgets}
            onRefresh={async () => { await Promise.all([loadCompanies(), loadBudgets()]); }}
            onOpenInternalNotes={budgetId=>{
              setChatBudgetId(budgetId);
              navigateTo('chat');
            }}
            onSeeBudgets={companyId=>{
              setBudgetQuery('');
              setBudgetStatus('todos');
              setBudgetArchived(false);
              setBudgetExtra({...DEFAULT_BUDGET_FILTERS,companyId});
              navigateTo('budgets');
            }}
          />
        )}
        {view === 'team' && (
          <TeamView
            onOpenChat={(member)=>{setChatPeerId(member.id);setChatOpenRequest(value=>value+1);setChatBudgetId(null);navigateTo('chat');}}
            team={team}
            budgets={budgets}
            companies={companies}
            onRefresh={loadTeam}
          />
        )}
        {view === 'reports' && (
          <ReportsView
            budgets={budgets.filter(b=>!b.is_example)}
            companies={companies.filter(c=>!c.is_example)}
            team={team}
            partial={hasMoreBudgets}
          />
        )}
        {view === 'settings' && <SettingsView onOpenAccess={isClientUser(profile)?undefined:() => navigateTo('access')}/>}
        {view === 'access' && <AccessView/>}
        {view === 'viewer' && activeBudget && <BudgetDetail budget={activeBudget}
          onBack={handleBack} onTransition={handleTransition} transitionBusy={saving}/>}

        {view === 'chat' && (
          <ChatView
            initialPeerId={chatPeerId}
            initialPeerRequest={chatOpenRequest}
            onOpenTeam={()=>navigateTo('team')}
            budgets={budgets}
            initialBudgetId={chatBudgetId}
            onBack={() => {
              performNavigation('dashboard');
            }}
          />
        )}
        </Suspense>
        </PageScene>
      </PageContainer>

      {view==='editor'&&activeBudget&&conflictOpen&&conflictId===activeBudget.id&&(
        conflictRemote&&!conflictLoading&&!conflictError?<BudgetConflictDialog local={activeBudget} remote={conflictRemote} onClose={()=>setConflictOpen(false)} onRecoverLocal={profile&&canDuplicateBudget(profile,conflictRemote)?()=>{
          const copy=duplicateBudgetDraft(activeBudget,profile,newId(),buildRef(budgets),newId);
          draftRevisionRef.current++;setActiveBudget(copy);setUnsaved(true);preserveDraft(copy);setEditorRevision(value=>value+1);
          setConflictId(null);setConflictRemote(null);setConflictOpen(false);setAutosaveError('Alterações recuperadas num novo rascunho. Reveja e guarde manualmente.');
        }:undefined} onResolve={merged=>{
          if(!canEditBudget(profile,merged)){notify('A proposta já não permite edição. As suas alterações continuam no editor.','error');return;}
          clearOwnDraft();serverVersions.current.set(merged.id,merged.version??1);draftRevisionRef.current++;
          setActiveBudget(merged);setUnsaved(true);preserveDraft(merged);setEditorRevision(value=>value+1);
          setConflictId(null);setConflictRemote(null);setConflictOpen(false);setAutosaveError('Comparação concluída. Reveja e guarde manualmente a versão preparada.');
        }}/>:<WorkspaceDialog open onClose={()=>setConflictOpen(false)} title="Comparar alterações" size="lg"><p role={conflictError?'alert':'status'}>{conflictError||'A consultar a versão atual do servidor…'}</p>{conflictError&&<button type="button" className="tercis-button tercis-button-neutral mt-3" onClick={()=>{void compareConflict(activeBudget.id);}}>Tentar consultar novamente</button>}</WorkspaceDialog>
      )}
      {duplicateSource&&<QuoteReuseDialog key={duplicateSource.id} name={duplicateSource.name} onClose={()=>setDuplicateSource(null)} onConfirm={confirmDuplicate}/>}
      <ConfirmActionDialog open={pendingAction!==null}
        title={confirmationTitle} description={confirmationDescription}
        danger={pendingAction?.kind==='delete'||pendingAction?.kind==='leave'}
        busy={confirmingAction||saving}
        confirmLabel={pendingAction?.kind==='leave'?'Sair sem guardar':
          pendingAction?.kind==='delete'?'Eliminar rascunho':
          pendingAction?.archive?'Arquivar':'Recuperar'}
        onClose={()=>setPendingAction(null)} onConfirm={()=>{void confirmAction();}}>
        {pendingAction?.kind==='delete'
          ? <p><strong>{pendingAction.name}</strong> · {pendingAction.ref}</p>
          :pendingAction?.kind==='archive'
            ? <p><strong>{pendingAction.budget.name||pendingAction.budget.ref}</strong> · {pendingAction.budget.ref}</p>
            : <p>Pode cancelar e regressar ao editor para guardar o trabalho.</p>}
      </ConfirmActionDialog>
      {toast && (
        <Toast message={toast.message} type={toast.type} onDismiss={() => setToast(null)} />
      )}
    </div>
    </DraftRecovery>
  );
}

// ----------------------------------------------
// Root with auth guard
// ----------------------------------------------
function AppRoot() {
  const { session, profile, loading, demoMode,passwordRecovery,finishPasswordRecovery } = useAuth();
  if(session&&passwordRecovery)return <PasswordRecoveryView onComplete={finishPasswordRecovery}/>;

  if (!isSupabaseConfigured && !isDemoAllowed) {
    return <main className="min-h-screen flex items-center justify-center bg-inverse p-6" role="alert">
      <div className="max-w-xl bg-surface rounded-2xl p-8 shadow-xl text-ink space-y-3">
        <h1 className="text-xl font-bold">Tercis sem configuração de servidor</h1>
        <p className="text-sm">O TERCIS necessita de uma ligação ao Supabase para autenticar utilizadores e guardar os dados empresariais. Configure VITE_SUPABASE_URL e VITE_SUPABASE_ANON_KEY antes de publicar.</p>
      </div>
    </main>;
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-inverse flex items-center justify-center">
        <div className="text-center">
          <div className="w-10 h-10 border-2 border-primary border-t-transparent rounded-full animate-spin mx-auto mb-3" />
          <p className="text-muted text-sm">A carregar...</p>
        </div>
      </div>
    );
  }

  if (!session) return <Suspense fallback={<div className="studio-skeleton" role="status" aria-label="A abrir Tercis"><span/><span/></div>}><PublicView/></Suspense>;
  if (!demoMode && (!profile || profile.active !== true)) return <PendingApprovalView />;
  // Reset all cached customers, budgets and editor drafts when the identity
  // changes; a previous account must never flash on another account's screen.
  const workspaceKey=JSON.stringify([profile?.id,profile?.organization_id,profile?.company_id,
    profile?.role,profile?.collaborator_type,profile?.platform_admin,[...(profile?.permissions??[])].sort()]);
  return demoMode ? <AppInner key={workspaceKey} />
    : <MFAGate><CallProvider key={workspaceKey}><AppInner key={workspaceKey} /></CallProvider></MFAGate>;
}

export default function App() {
  return (
    <StudioMotion><AuthProvider>
      <AppRoot />
      <UnsavedChangesDialog />
    </AuthProvider></StudioMotion>
  );
}
