import {PageHeader} from '../components/Layout';
import {Input} from '../components/Input';
import {useCallback,useEffect,useState} from 'react';
import {MetricCard} from '../components/WorkspaceUI';
import {ArrowUpRight,Building2,FileText,Package,Plus,Search,ShieldCheck,Users,UserPlus} from 'lucide-react';
import {useAuth} from '../auth/context';
import {supabase} from '../lib/supabase';
import {WorkspaceDialog} from '../components/WorkspaceDialog';
import {useWorkspacePulse} from '../hooks/useWorkspaceSync';
import {CreateAccountDialog} from '../components/CreateAccountDialog';
import {PlatformDataPage} from './PlatformDataPage';
import {PlatformOperationsPage} from './PlatformOperationsPage';
import type {PlatformSection} from './PlatformDataPage';

type Organization={id:string;name:string;slug:string;users:number;budgets:number;components:number;companies:number};
export function PlatformAdminView({onWorkspace}:{onWorkspace:(id:string,budgetId?:string)=>void}){
 const pulse=useWorkspacePulse();
 const {profile,refreshProfile}=useAuth();const [organizations,setOrganizations]=useState<Organization[]>([]);
 const [error,setError]=useState('');const [loading,setLoading]=useState(true);const [busy,setBusy]=useState(false);const [query,setQuery]=useState('');
 const [create,setCreate]=useState(false);const [name,setName]=useState('');const [accountOrg,setAccountOrg]=useState<Organization|null>(null);
 const [section,setSection]=useState<PlatformSection|'services'>('overview');const [initialRole,setInitialRole]=useState<'collaborator'|'company_admin'>('company_admin');
 const sections:{id:PlatformSection|'services';label:string;description:string}[]=[{id:'overview',label:'Resumo',description:'Indicadores globais e acesso à administração.'},{id:'companies',label:'Empresas',description:'Empresas registadas e respetivas contas de administração.'},{id:'users',label:'Utilizadores',description:'Contas da plataforma, papéis e estado de acesso.'},{id:'budgets',label:'Orçamentos',description:'Orçamentos de todas as empresas e respetivos estados.'},{id:'catalog',label:'Catálogo',description:'Componentes e custos por empresa.'},{id:'activity',label:'Atividade',description:'Histórico das operações e respetivos responsáveis.'},{id:'services',label:'Serviços',description:'Configuração de email, pagamentos, anexos, chamadas e versão da plataforma.'}];
 const load=useCallback(async()=>{setLoading(true);const {data,error:failure}=await supabase.rpc('tercis_platform_organizations');if(failure)setError(failure.message);else setOrganizations(data||[]);setLoading(false);},[]);
 useEffect(()=>{void load();},[load,pulse]);
 async function enter(org:Organization,budgetId?:string){setBusy(true);setError('');try{const {error:failure}=await supabase.rpc('tercis_enter_organization',{p_organization_id:org.id});if(failure)throw failure;onWorkspace(org.id,budgetId);await refreshProfile();}catch(cause){setError(cause instanceof Error?cause.message:'Não foi possível abrir a empresa.');}finally{setBusy(false);}}
 async function createOrganization(){if(busy)return;setBusy(true);setError('');try{const {data:id,error:failure}=await supabase.rpc('tercis_platform_create_organization',{p_name:name});if(failure)throw failure;setCreate(false);setInitialRole('company_admin');setAccountOrg({id,name:name.trim(),slug:'',users:0,budgets:0,components:0,companies:0});setName('');setSection('companies');await load();}catch(cause){setError(cause instanceof Error?cause.message:'Não foi possível criar a empresa.');}finally{setBusy(false);}}
 const totals=organizations.reduce((n,o)=>({users:n.users+o.users,budgets:n.budgets+o.budgets,components:n.components+o.components}),{users:0,budgets:0,components:0});
 return <div className="tercis-page platform-page space-y-5">
  <PageHeader className="tercis-head"><div><p className="tercis-eyebrow">Tercis / Administração global</p><h1 className="tercis-title">A tua plataforma</h1><p className="tercis-subtitle">Empresas, contas e acesso a todos os espaços de trabalho.</p></div><button className="tercis-button tercis-button-primary" onClick={()=>setCreate(true)}><Plus size={17}/> Nova empresa</button></PageHeader>
  <nav className="platform-sections" aria-label="Páginas da administração">{sections.map(tab=><button key={tab.id} aria-current={section===tab.id?'page':undefined} onClick={()=>setSection(tab.id)}>{tab.label}</button>)}</nav>
  <div><h2 className="text-lg font-bold text-ink">{sections.find(s=>s.id===section)?.label}</h2><p className="text-sm text-muted mt-2">{sections.find(s=>s.id===section)?.description}</p></div>
  {section==='overview'&&<><section className="platform-owner-card"><span><ShieldCheck size={24}/></span><div><h2>Administração da plataforma</h2><p>{profile?.email} · Sessão protegida por dois fatores.</p><small>Empresas e contas globais, com acesso separado a cada espaço de trabalho.</small></div></section>
  <div className="platform-metrics">{[[Building2,organizations.length,'Empresas'],[Users,totals.users,'Contas'],[FileText,totals.budgets,'Orçamentos'],[Package,totals.components,'Componentes']].map(([Icon,count,label])=>{const Mark=Icon as typeof Building2;return <MetricCard key={String(label)} label={String(label)} value={Number(count)} icon={<Mark size={18}/>} compact/>;})}</div>
  </>}
  {error&&<p className="chat-error" role="alert">{error}</p>}
  {section==='services'&&<PlatformOperationsPage/>}
  {section!=='overview'&&section!=='companies'&&section!=='services'&&<PlatformDataPage key={section} section={section} organizations={organizations} onOpen={(id,budgetId)=>{const org=organizations.find(o=>o.id===id);if(org)void enter(org,budgetId);}}/>}
  {section==='companies'&&<section className="tercis-card"><header className="tercis-card-header"><div><h2 className="tercis-card-title">Empresas da plataforma</h2><p className="text-xs text-muted mt-2">1. Cria a empresa. 2. Define a conta do administrador. 3. O administrador cria os seus colaboradores.</p></div><label className="platform-search"><Search size={17}/><Input bare aria-label="Pesquisar empresas" value={query} onChange={e=>setQuery(e.target.value)} placeholder="Pesquisar empresa"/></label></header>
   {loading?<p className="p-6 text-sm text-muted">A carregar empresas…</p>:<div className="platform-organization-list">{organizations.filter(o=>o.name.toLocaleLowerCase('pt-PT').includes(query.toLocaleLowerCase('pt-PT'))).map(org=><article key={org.id}><span className="platform-organization-icon"><Building2 size={24}/></span><div><h3>{org.name}{org.id===profile?.organization_id&&<small>Empresa aberta</small>}</h3><p>{org.users} contas · {org.budgets} orçamentos · {org.components} componentes · {org.companies} clientes/fornecedores</p></div><div className="platform-organization-actions"><button className="tercis-button tercis-button-neutral" disabled={busy} onClick={()=>setAccountOrg(org)}><UserPlus size={16}/> Criar conta</button><button className="tercis-button tercis-button-primary" disabled={busy} onClick={()=>{void enter(org);}}>Abrir empresa <ArrowUpRight size={16}/></button></div></article>)}</div>}
  </section>}
  <WorkspaceDialog open={create} onClose={()=>setCreate(false)} title="Nova empresa na plataforma" description="Depois de criar, atribui um administrador próprio à empresa." busy={busy} footer={<><button className="tercis-button tercis-button-neutral" onClick={()=>setCreate(false)}>Cancelar</button><button className="tercis-button tercis-button-primary" disabled={busy||name.trim().length<2} onClick={()=>{void createOrganization();}}>Criar empresa</button></>}><label className="block text-sm font-semibold text-ink">Nome da empresa<Input className="tercis-input mt-2" maxLength={120} value={name} onChange={e=>setName(e.target.value)}/></label>{error&&<p className="chat-error mt-3">{error}</p>}</WorkspaceDialog>
  <CreateAccountDialog key={(accountOrg?.id||'closed')+initialRole} open={Boolean(accountOrg)} onClose={()=>setAccountOrg(null)} onCreated={load} organizationId={accountOrg?.id} organizationName={accountOrg?.name} allowAdministrator initialRole={initialRole}/>
 </div>;
}
