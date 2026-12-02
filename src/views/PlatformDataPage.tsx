import {Input} from '../components/Input';
import {PremiumSelect} from '../components/PremiumSelect';
import {LoadingState} from '../components/Skeleton';
import {useEffect,useState} from 'react';
import {ChevronLeft,ChevronRight,Search,ArrowUpRight} from 'lucide-react';
import {supabase} from '../lib/supabase';
import {WorkspaceDialog} from '../components/WorkspaceDialog';
import {formatCurrency} from '../calc';
export type PlatformSection='overview'|'companies'|'users'|'budgets'|'catalog'|'activity';
type Row=Record<string,string|boolean|number|null>;
const columns={users:[['full_name','Pessoa'],['email','Email'],['role','Papel'],['active','Estado']],budgets:[['ref','Referência'],['name','Orçamento'],['status','Estado']],catalog:[['code','Código'],['description','Componente'],['brand','Marca'],['unit_cost','Custo']],activity:[['created_at','Data'],['actor_name','Pessoa'],['action','Operação'],['entity_type','Registo']]} as const;
const roles:Record<string,string>={app_admin:'Administrador da plataforma',company_admin:'Administrador da empresa',admin:'Administrador',collaborator:'Colaborador',client:'Cliente'};
export function PlatformDataPage({section,organizations,onOpen}:{section:Exclude<PlatformSection,'overview'|'companies'>;organizations:{id:string;name:string}[];onOpen:(id:string,budgetId?:string)=>void}){
 const [selectedRecord,setSelectedRecord]=useState<Row|null>(null);
 const [rows,setRows]=useState<Row[]>([]);const [total,setTotal]=useState(0);const [page,setPage]=useState(0);const [organization,setOrganization]=useState('');const [query,setQuery]=useState('');const [loading,setLoading]=useState(true);const [error,setError]=useState('');
 useEffect(()=>{
  let alive=true;setLoading(true);setError('');setSelectedRecord(null);
  const timer=window.setTimeout(()=>{
   void Promise.resolve(supabase.rpc('tercis_platform_data_page',{p_section:section,p_organization_id:organization||null,p_query:query,p_page:page}))
    .then(({data,error:failure})=>{
     if(!alive)return;
     if(failure)throw failure;
     if(!data||!Array.isArray(data.items)||!Number.isInteger(data.total)||data.total<0)throw new Error('Resposta inválida da administração.');
     setRows(data.items);setTotal(data.total);
    }).catch(cause=>{
     if(alive){setRows([]);setTotal(0);setError(cause instanceof Error?cause.message:'Não foi possível carregar os registos.');}
    }).finally(()=>{if(alive)setLoading(false);});
  },200);
  return()=>{alive=false;window.clearTimeout(timer);};
 },[section,organization,query,page]);
 function value(row:Row,key:string){if(key==='role')return roles[String(row[key])]||String(row[key]);if(key==='active')return row.active?'Ativa':'Pendente/inativa';if(key==='created_at')return new Date(String(row[key])).toLocaleString('pt-PT');if(key==='unit_cost')return row.price_pending?'Por confirmar':formatCurrency(Number(row[key]));return String(row[key]??'—');}
 return <section className="tercis-card"><WorkspaceDialog open={Boolean(selectedRecord)} onClose={()=>setSelectedRecord(null)} title={section==='users'?'Dados do utilizador':'Dados do componente'} size="lg">{selectedRecord&&<dl className="team-member-fields">{(section==='users'?[['full_name','Nome'],['email','Email'],['role','Papel'],['active','Estado'],['organization_name','Empresa'],['created_at','Registo']]:[['code','Código'],['description','Componente'],['brand','Marca'],['category','Categoria'],['unit_cost','Custo'],['organization_name','Empresa']]).map(([key,label])=><div key={key}><dt>{label}</dt><dd>{value(selectedRecord,key)}</dd></div>)}</dl>}</WorkspaceDialog><header className="tercis-card-header platform-data-filters"><label className="platform-search"><Search size={17}/><Input bare value={query} onChange={e=>{setQuery(e.target.value);setPage(0);}} aria-label="Pesquisar registos da plataforma" placeholder="Pesquisar nesta página"/></label><PremiumSelect className="tercis-input" aria-label="Filtrar por empresa" value={organization} onChange={e=>{setOrganization(e.target.value);setPage(0);}}><option value="">Todas as empresas</option>{organizations.map(o=><option key={o.id} value={o.id}>{o.name}</option>)}</PremiumSelect><span className="text-xs text-slate-500">{total} registos</span></header>
 {error&&<p className="chat-error m-5" role="alert">{error}</p>}{loading?<LoadingState label="A carregar registos…"/>:!rows.length?<p className="p-8 text-sm text-slate-500">Não existem registos para estes filtros.</p>:<div className="overflow-x-auto"><table className="tercis-table"><thead><tr>{columns[section].map(([key,label])=><th key={key}>{label}</th>)}<th>Empresa</th>{section!=='activity'&&<th>Abrir</th>}</tr></thead><tbody>{rows.map(row=><tr key={String(row.id)}>{columns[section].map(([key])=><td key={key}>{value(row,key)}{key==='name'&&row.is_example===true&&<small className="example-record-badge">Demonstração</small>}</td>)}<td>{row.organization_name||'Sem empresa'}</td>{section!=='activity'&&<td>{(section==='users'||row.organization_id)&&<button className="chat-icon-button" aria-label={section==='users'?'Consultar utilizador':section==='budgets'?'Abrir orçamento':'Consultar componente'} onClick={()=>['users','catalog'].includes(section)?setSelectedRecord(row):onOpen(String(row.organization_id),section==='budgets'?String(row.id):undefined)}><ArrowUpRight size={17}/></button>}</td>}</tr>)}</tbody></table></div>}
 <footer className="platform-pagination"><button className="tercis-button tercis-button-neutral" disabled={loading||page===0} onClick={()=>setPage(page-1)}><ChevronLeft size={15}/> Anterior</button><span>Página {page+1} de {Math.max(1,Math.ceil(total/30))}</span><button className="tercis-button tercis-button-neutral" disabled={loading||(page+1)*30>=total} onClick={()=>setPage(page+1)}>Seguinte <ChevronRight size={15}/></button></footer></section>;
}
