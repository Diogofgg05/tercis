import {useEffect,useState} from 'react';
import {Command} from 'cmdk';
import {ArrowUpRight,Building2,FileText,Loader2,Package,Search} from 'lucide-react';
import {useAuth} from '../auth/context';
import type {Budget,CatalogItem,Company} from '../types';
import type {View} from '../domain/access';
import {VIEW_LABELS} from '../domain/access';
import {isClientUser} from '../domain/workflow';
import {supabase} from '../lib/supabase';
import {searchBudgetWorkspace} from '../lib/budgetWorkspace';
import {DEFAULT_BUDGET_FILTERS} from '../lib/budgetFilters';
import {readBudgetPage} from '../lib/budgetRead';
import {searchCompanies} from '../lib/directorySearch';
import {DEMO_REFERENCE_CATALOG,loadOrganizationCatalogPage} from '../lib/commercialCatalog';
import {WorkspaceDialog} from './WorkspaceDialog';

type Props={open:boolean;onClose:()=>void;links:View[];onNavigate:(view:View)=>void;budgets:Budget[];companies:Company[];onBudget?:(id:string)=>void;onCompany?:(company:Company)=>void;onProduct?:(item:CatalogItem)=>void};
type Results={budgets:Budget[];companies:Company[];products:CatalogItem[];errors:string[]};
const empty=():Results=>({budgets:[],companies:[],products:[],errors:[]});

/** Queries use the existing authenticated/RLS endpoints; no cross-tenant index. */
export function GlobalSearch({open,onClose,links,onNavigate,budgets,companies,onBudget,onCompany,onProduct}:Props){
  const {profile,demoMode}=useAuth();
  const [query,setQuery]=useState('');
  const [results,setResults]=useState<Results>(empty);
  const [loading,setLoading]=useState(false);
  const term=query.trim().toLocaleLowerCase('pt-PT');
  const canQuotes=links.includes('budgets')&&Boolean(onBudget),canCompanies=links.includes('companies')&&Boolean(onCompany),canProducts=links.includes('catalog')&&Boolean(onProduct);
  useEffect(()=>{
    setResults(empty());setLoading(false);
    if(!open||term.length<2||!profile?.active)return;
    let current=true;setLoading(true);
    const timer=window.setTimeout(()=>{
      async function search(){
        const matches=(value:string)=>value.toLocaleLowerCase('pt-PT').includes(term);
        const quotes=async()=>{
          if(demoMode||isClientUser(profile))return budgets.filter(b=>matches([b.ref,b.name,b.company?.name].join(' '))).slice(0,5);
          const page=await searchBudgetWorkspace(supabase,{...DEFAULT_BUDGET_FILTERS,query:term},null);
          return readBudgetPage(supabase,page.items.slice(0,5).map(b=>b.id));
        };
        const requests=await Promise.allSettled([
          canQuotes?quotes():Promise.resolve([]),
          canCompanies?demoMode?Promise.resolve(companies.filter(c=>matches([c.name,c.tax_id,c.email].join(' '))).slice(0,5)):searchCompanies(supabase,{query:term,sector:'all',sort:'name',status:'all',page:0,pageSize:5}).then(page=>page.items):Promise.resolve([]),
          canProducts?demoMode?Promise.resolve(DEMO_REFERENCE_CATALOG.filter(p=>matches([p.code,p.reference,p.description,p.brand].join(' '))).slice(0,5)):loadOrganizationCatalogPage({search:term,pageSize:5,extended:true}).then(page=>page.items):Promise.resolve([]),
        ]);
        if(!current)return;
        const [quotesResult,companyResult,productResult]=requests;
        setResults({budgets:quotesResult.status==='fulfilled'?quotesResult.value:[],companies:companyResult.status==='fulfilled'?companyResult.value:[],products:productResult.status==='fulfilled'?productResult.value:[],errors:requests.flatMap((result,index)=>result.status==='rejected'?[['Orçamentos','Clientes','Catálogo'][index]+': pesquisa temporariamente indisponível.']:[])});setLoading(false);
      }
      void search();
    },220);
    return()=>{current=false;window.clearTimeout(timer);};
  },[term,open,profile,demoMode,canQuotes,canCompanies,canProducts,budgets,companies]);
  const pageResults=links.filter(link=>VIEW_LABELS[link].toLocaleLowerCase('pt-PT').includes(term));
  function choose(action:()=>void){onClose();action();}
  return <WorkspaceDialog open={open} onClose={onClose} title="Pesquisar no espaço de trabalho" size="lg" icon={<Search size={20}/>} eyebrow="TERCIS · Pesquisa global" className="tercis-command-dialog">
    <Command label="Pesquisar páginas e registos" shouldFilter={false} loop>
      <div className="command-search-line"><Search size={18}/><Command.Input data-autofocus value={query} onValueChange={setQuery} maxLength={100} placeholder="Páginas, propostas, clientes, produtos…" aria-label="Pesquisar páginas e registos"/></div>
      <Command.List>
        {pageResults.length>0&&<Command.Group heading="Navegar">{pageResults.map(target=><Command.Item key={target} value={'page:'+target} onSelect={()=>choose(()=>onNavigate(target))}><span className="command-result-copy"><strong>{VIEW_LABELS[target]}</strong></span><ArrowUpRight size={14}/></Command.Item>)}</Command.Group>}
        {term.length>=2&&<>
          {results.budgets.length>0&&<Command.Group heading="Orçamentos">{results.budgets.map(budget=><Command.Item key={budget.id} value={'quote:'+budget.id} onSelect={()=>choose(()=>onBudget?.(budget.id))}><FileText size={17}/><span className="command-result-copy"><strong>{budget.name||budget.ref}</strong><small>{budget.ref} · {budget.company?.name||'Sem cliente'}</small></span><ArrowUpRight size={14}/></Command.Item>)}</Command.Group>}
          {results.companies.length>0&&<Command.Group heading="Clientes">{results.companies.map(company=><Command.Item key={company.id} value={'company:'+company.id} onSelect={()=>choose(()=>onCompany?.(company))}><Building2 size={17}/><span className="command-result-copy"><strong>{company.name}</strong><small>{company.tax_id||company.email||'Ficha do cliente'}</small></span><ArrowUpRight size={14}/></Command.Item>)}</Command.Group>}
          {results.products.length>0&&<Command.Group heading="Produtos e serviços">{results.products.map(item=><Command.Item key={item.id} value={'product:'+item.id} onSelect={()=>choose(()=>onProduct?.(item))}><Package size={17}/><span className="command-result-copy"><strong>{item.description}</strong><small>{item.brand} · {item.reference||item.code}</small></span><ArrowUpRight size={14}/></Command.Item>)}</Command.Group>}
        </>}
        {!loading&&<Command.Empty>{term.length<2?'Escreva pelo menos dois caracteres para pesquisar registos.':'Nenhum resultado autorizado para esta pesquisa.'}</Command.Empty>}
      </Command.List>
      {loading&&<p role="status" className="command-search-state"><Loader2 className="animate-spin inline mr-2" size={14}/>A pesquisar registos autorizados…</p>}
      {results.errors.map(message=><p key={message} role="status" className="command-search-state is-error">{message}</p>)}
      <div className="command-footer"><span>↑ ↓ Escolher · Enter Abrir · Esc Fechar</span><span>{term.length>=2?'Até 5 resultados por área':'No seu espaço de trabalho'}</span></div>
    </Command>
  </WorkspaceDialog>;
}
