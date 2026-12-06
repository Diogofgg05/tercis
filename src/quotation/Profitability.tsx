import {useMemo,useState} from 'react';
import {ArrowRight,FlaskConical,ShieldCheck} from 'lucide-react';
import type {Budget} from '../types';
import {formatCurrency} from '../calc';
import {saleForMargin} from '../../supabase/functions/_shared/decimal';
import {Input} from '../components/Input';
import {FormField,FormGrid} from '../components/FormLayout';
import {ConfirmActionDialog} from '../components/ConfirmActionDialog';
import {groupKinds,quotationAnalysis,simulateQuotation} from './studio';
const percentage=(value:number|null)=>value===null?'—':value.toLocaleString('pt-PT',{maximumFractionDigits:2})+'%';
export function Profitability({budget,onApply}:{budget:Budget;onApply:(budget:Budget)=>void}){
 const [targetMargin,setTargetMargin]=useState(25);
 const [markup,setMarkup]=useState(30),[discount,setDiscount]=useState(0),[confirm,setConfirm]=useState(false);
 const a=useMemo(()=>quotationAnalysis(budget),[budget]);
 const targetCandidate=Number.isFinite(a.costs)&&a.costs>=0&&Number.isFinite(targetMargin)&&targetMargin>=0&&targetMargin<100?saleForMargin(a.costs,targetMargin):null;
 const target=targetCandidate!==null&&Number.isFinite(targetCandidate)?targetCandidate:null;
 const valid=Number.isFinite(markup)&&markup>=0&&Number.isFinite(discount)&&discount>=0&&discount<=100;
 const simulation=useMemo(()=>valid?quotationAnalysis(simulateQuotation(budget,markup,discount)):null,[budget,markup,discount,valid]);
 return <div className="qs-profitability">
  <section className="quote-editor-card"><header className="quote-card-heading"><div><span className="qs-eyebrow">Análise interna · sem IVA</span><h2>Custos e rentabilidade</h2></div><ShieldCheck size={18}/></header>
   <div className="qs-profit-metrics">{[['Venda líquida',formatCurrency(a.net)],['Custos diretos',formatCurrency(a.directCosts)],['Custos indiretos',formatCurrency(a.indirectCosts)],['Custo total',formatCurrency(a.costs)],['Lucro bruto',formatCurrency(a.profit)],['Margem sobre venda',percentage(a.margin)]].map(([label,value])=><div key={label}><span>{label}</span><strong>{value}</strong></div>)}</div>
   {a.profit<0&&<p role="alert" className="qs-danger">Esta proposta tem prejuízo: a venda líquida é inferior ao custo dos artigos.</p>}
   {a.pending>0&&<p role="status" className="qs-warning">{a.pending} artigos com custo por confirmar. Confirme-os antes de submeter.</p>}
   <div className="qs-cost-analysis"><div><h3>Distribuição de custos</h3><dl>{Object.entries(groupKinds).map(([key,label])=><div key={key}><dt>{label}</dt><dd>{formatCurrency(a.distribution[key as keyof typeof groupKinds])}</dd></div>)}</dl></div><div><h3>Como interpretar</h3><p>A margem divide o lucro pela venda líquida. O acréscimo divide o lucro pelo custo: <strong>{percentage(a.markup)}</strong>.</p><p>Os encargos e a mão de obra entram no cálculo quando constam dos artigos. Classifique os grupos para distinguir cada parcela.</p><p>Os custos sem classificação permanecem visíveis.</p></div></div>
  </section>
  <section className="quote-editor-card qs-simulation"><header className="quote-card-heading"><div><span className="qs-eyebrow">Cenário independente</span><h2><FlaskConical size={18}/> Simular condições</h2><p>Experimente percentagens para todos os artigos. A proposta só muda após confirmação.</p></div></header>
   <FormGrid><FormField size="sm" label="Acréscimo sobre base (%)"><Input type="number" min="0" step="0.0001" value={Number.isNaN(markup)?'':markup} onChange={e=>setMarkup(e.target.value===''?NaN:Number(e.target.value))}/></FormField><FormField size="sm" label="Desconto (%)"><Input type="number" min="0" max="100" step="0.0001" value={Number.isNaN(discount)?'':discount} onChange={e=>setDiscount(e.target.value===''?NaN:Number(e.target.value))}/></FormField></FormGrid>
   {simulation?<div className="qs-scenario-comparison">{[['Venda líquida',a.net,simulation.net],['Lucro bruto',a.profit,simulation.profit]].map(([label,before,after])=><div key={label}><span>{label}</span><strong>{formatCurrency(Number(before))}</strong><ArrowRight size={14}/><strong>{formatCurrency(Number(after))}</strong></div>)}<p>Margem resultante: <strong>{percentage(simulation.margin)}</strong></p></div>:<p role="alert">Indique percentagens válidas.</p>}
   <button type="button" className="tercis-button tercis-button-primary" disabled={!valid||!budget.items?.length} onClick={()=>setConfirm(true)}>Aplicar cenário à proposta</button>
  </section>
  <section className="quote-editor-card"><header className="quote-card-heading"><div><span className="qs-eyebrow">Preço mínimo sem IVA</span><h2>Objetivo de margem</h2><p>Calculado sobre o custo das linhas incluídas. O resultado sobe ao cêntimo seguinte para atingir a margem pedida.</p></div></header><FormField size="sm" label="Margem pretendida sobre venda (%)"><Input type="number" min="0" max="99.9999" step="0.0001" value={Number.isNaN(targetMargin)?'':targetMargin} onChange={e=>setTargetMargin(e.target.value===''?NaN:Number(e.target.value))}/></FormField>{target===null?<p role="alert">Indique uma margem entre 0 e menos de 100% e um custo que permita calcular o valor sem perda de precisão.</p>:<p>Venda necessária: <strong>{formatCurrency(target)}</strong> · custo total {formatCurrency(a.costs)}. Ajuste as condições e confirme a margem efetiva antes de aprovar.</p>}</section>
  <ConfirmActionDialog open={confirm} onClose={()=>setConfirm(false)} title="Aplicar condições a todos os artigos?" description="Os acréscimos e descontos atuais de cada linha serão substituídos. A gravação seguirá o controlo de versão habitual." confirmLabel="Aplicar condições" onConfirm={()=>{if(valid){onApply(simulateQuotation(budget,markup,discount));setConfirm(false);}}}/>
 </div>;
}
