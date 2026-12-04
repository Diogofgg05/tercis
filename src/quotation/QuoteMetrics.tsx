import {useEffect,useState} from 'react';
import {supabase} from '../lib/supabase';
import {useAuth} from '../auth/context';
import type {Budget} from '../types';
import {MetricCard} from '../components/Card';
import type {BudgetFilters} from '../lib/budgetFilters';
import {budgetFilterArgs,localDate} from '../lib/budgetFilters';
import {addCents} from '../domain/decimal';
import {formatCurrency,totalWithTax} from '../calc';
import {parseQuoteMetrics} from '../lib/quoteMetrics';
import type {QuoteMetricsData} from '../lib/quoteMetrics';
export type {QuoteMetricsData} from '../lib/quoteMetrics';
function localQuoteMetrics(budgets:Budget[]):QuoteMetricsData{
 const amount=(statuses?:string[])=>addCents(budgets.filter(b=>!statuses||statuses.includes(b.status)).map(b=>totalWithTax(b,b.items??[])));
 const count=budgets.length,today=localDate();
 return {count,total:amount(),negotiation:amount(['enviado','pedido_alteracoes']),approved:amount(['aprovado','aceite','em_execucao','concluido']),pending:budgets.filter(b=>['pendente_aprovacao','em_analise_tecnica'].includes(b.status)).length,expired:budgets.filter(b=>b.status==='expirado'||b.valid_until<today&&['rascunho','pendente_aprovacao','em_analise_tecnica','aprovado','enviado','pedido_alteracoes'].includes(b.status)).length,conversion:count?100*budgets.filter(b=>['aceite','em_execucao','concluido'].includes(b.status)).length/count:null};
}
export function QuoteMetrics({filters,budgets,serverFiltered,updatedAt}:{filters:BudgetFilters;budgets:Budget[];serverFiltered:boolean;updatedAt?:number|null}){
 const {profile,demoMode}=useAuth();const [data,setData]=useState<QuoteMetricsData|null>(null),[error,setError]=useState(''),[loading,setLoading]=useState(false);
 useEffect(()=>{let active=true;if(demoMode||!serverFiltered){setData(localQuoteMetrics(demoMode?budgets:budgets.filter(b=>!b.is_example)));setLoading(false);setError('');return;}
 setData(null);setLoading(true);setError('');const timer=setTimeout(()=>{const scope=Object.fromEntries(Object.entries(budgetFilterArgs(filters)).filter(([key])=>key!=='p_sort'));void Promise.resolve(supabase.rpc('tercis_quote_studio_metrics',scope)).then(({data,error})=>{if(!active)return;if(error)throw Error(error.code==='PGRST202'?'Os indicadores completos precisam da migração Quotation Studio.':'Não foi possível consultar os indicadores.');setData(parseQuoteMetrics(data));}).catch(e=>{if(active)setError(e instanceof Error?e.message:'Indicadores indisponíveis.');}).finally(()=>{if(active)setLoading(false);});},200);return()=>{active=false;clearTimeout(timer);};},[filters,budgets,serverFiltered,updatedAt,demoMode,profile?.id,profile?.organization_id]);
 const values=[['Valor total',data?formatCurrency(data.total):'—','Todos os documentos filtrados; IVA conforme definido em cada proposta.'],['Em negociação',data?formatCurrency(data.negotiation):'—','Enviados ou com pedido de alterações.'],['Aprovados',data?formatCurrency(data.approved):'—','Aprovados, aceites, em execução ou concluídos.'],['A aguardar decisão',data?.pending.toLocaleString('pt-PT')??'—','Pendentes de aprovação ou em análise técnica.'],['Expirados',data?.expired.toLocaleString('pt-PT')??'—','Estado expirado ou prazo ultrapassado num estado ainda acionável.'],['Conversão',data?.conversion==null?'—':data.conversion.toLocaleString('pt-PT',{maximumFractionDigits:1})+'%','Documentos aceites, em execução ou concluídos / todos os documentos filtrados.']];
 return <section className="qs-list-metrics" aria-label="Indicadores dos orçamentos" aria-busy={loading}><div>{values.map(([label,value,description])=><MetricCard key={label} label={label} value={value} title={description} loading={loading}/>)}</div><p role={error?'alert':undefined}>{error||`${demoMode?'Demonstração · valores ilustrativos':'Documentos reais · acesso autorizado'} · filtros atuais · ${data?.count??'—'} propostas · valores com IVA quando aplicado`}</p>
 <details className="quote-metric-criteria"><summary>Período e critérios dos indicadores</summary><p>Data de emissão: {filters.dateFrom||'sem limite inicial'} a {filters.dateTo||'sem limite final'}, inclusive. Aplicam-se todos os filtros atuais, incluindo pesquisa, estado, cliente, responsável, validade e {filters.archived?'arquivo':'documentos não arquivados'}. As métricas abrangem todos os resultados autorizados, independentemente da página carregada. {demoMode?'Demonstração identificada com dados ilustrativos.':'Registos de demonstração excluídos.'}</p><dl>{values.map(([label,,description])=><div key={label}><dt>{label}</dt><dd>{description}</dd></div>)}</dl></details></section>;
}
