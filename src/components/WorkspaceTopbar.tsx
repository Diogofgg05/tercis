import {readPreference} from '../lib/browserStorage';
import {lazy,Suspense,useEffect,useState} from 'react';
import {ChevronRight,Search,WifiOff,RefreshCw} from 'lucide-react';
import type {SyncState} from '../lib/workspaceSync';
import {useAuth} from '../auth/context';
import {canAccessView,VIEW_LABELS} from '../domain/access';
import type {View} from '../domain/access';
import type {Budget,Company,CatalogItem} from '../types';
import {isClientUser} from '../domain/workflow';
import {NotificationCenter} from './NotificationCenter';
const GlobalSearch=lazy(()=>import('./GlobalSearch').then(module=>({default:module.GlobalSearch})));

type Props={current:View;onChange:(view:View)=>void;online:boolean;demoMode:boolean;onChat?:(peer?:string)=>void;onBudget?:(id:string)=>void;onDrafts?:()=>void;sync?:SyncState;budgets?:Budget[];companies?:Company[];onCompany?:(company:Company)=>void;onProduct?:(item:CatalogItem)=>void};
const TARGETS:View[]=['platform','dashboard','budgets','companies','catalog','chat','team','reports','access','settings'];
const EMPTY_BUDGETS:Budget[]=[],EMPTY_COMPANIES:Company[]=[];

export function WorkspaceTopbar({current,onChange,online,onChat,onBudget,onDrafts,sync,budgets=EMPTY_BUDGETS,companies=EMPTY_COMPANIES,onCompany,onProduct}:Props){
 const {profile}=useAuth();
 const [open,setOpen]=useState(false);
 const page=current==='editor'||current==='viewer'?'budgets':current;
 const platformOnly=profile?.platform_admin&&readPreference('tercis:open-company',true)!==profile.organization_id;
 const links=TARGETS.filter(target=>canAccessView(profile,target)&&(!isClientUser(profile)||target!=='access')&&(!platformOnly||['platform','settings','access'].includes(target)));
 const scope=JSON.stringify([profile?.id,profile?.organization_id,profile?.company_id,profile?.role,profile?.permissions,platformOnly]);
 useEffect(()=>{
   function shortcut(event:KeyboardEvent){
     if((event.ctrlKey||event.metaKey)&&event.key.toLowerCase()==='k'){
       if(!open&&document.querySelector('[role="dialog"]'))return;
       event.preventDefault();setOpen(value=>!value);
     }
   }
   document.addEventListener('keydown',shortcut);return()=>document.removeEventListener('keydown',shortcut);
 },[open]);
 return <>
  <header className="tercis-topbar">
   <div className="tercis-topbar-trail" aria-label="Localização atual"><span className="hidden sm:inline text-slate-400">Área de trabalho</span><ChevronRight aria-hidden="true" size={13} className="hidden sm:block text-slate-300"/><span className="truncate font-semibold text-slate-800">{VIEW_LABELS[page]}</span></div>
   <div className="tercis-topbar-actions">
    <time className="workspace-today" dateTime={new Date().toLocaleDateString('sv-SE')}>{new Intl.DateTimeFormat('pt-PT',{day:'numeric',month:'long'}).format(new Date())}</time>
    {online&&sync&&<span className="studio-sync" data-state={sync.phase} title={sync.checkedAt?'Última consulta: '+new Date(sync.checkedAt).toLocaleTimeString('pt-PT'):'As listas são atualizadas em segundo plano. A edição aberta é preservada.'}>{sync.phase==='syncing'?<RefreshCw size={12} aria-hidden="true"/>:<span className="studio-sync-dot" aria-hidden="true"/>}{sync.phase==='syncing'?'A sincronizar…':sync.phase==='error'?'A recuperar ligação':sync.phase==='paused'?'Em pausa':'Sincronizado'}</span>}
    <button type="button" className="tercis-search-trigger" onClick={()=>setOpen(true)} aria-label="Pesquisar páginas e registos" aria-haspopup="dialog" aria-expanded={open}><Search size={16} aria-hidden="true"/><span className="hidden sm:inline">Pesquisar no Tercis</span><kbd className="hidden md:inline">⌘ K</kbd></button>
    {!platformOnly&&onChat&&onBudget&&<NotificationCenter onChat={onChat} onBudget={onBudget} onDrafts={onDrafts}/>}
    {!online&&<span className="tercis-topbar-state text-amber-700"><WifiOff size={13}/> Sem rede</span>}
   </div>
  </header>
  {open&&<Suspense fallback={null}><GlobalSearch key={scope} open onClose={()=>setOpen(false)} links={links} onNavigate={onChange} budgets={budgets} companies={companies} onBudget={onBudget} onCompany={onCompany} onProduct={onProduct}/></Suspense>}
 </>;
}
