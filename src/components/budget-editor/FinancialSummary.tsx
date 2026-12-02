import {Checkbox,Input} from '../Input';
import {Eye} from 'lucide-react';
import type {ReactNode} from 'react';
import {formatCurrency} from '../../calc';
import type {EditorBudget as Budget} from '../../types';
import {FormField} from '../FormLayout';

interface Props {
  budget:Budget;
  total:number;
  totalTax:number;
  discountTotal:number;
  costTotal:number;
  marginAvg:number;
  showInternal:boolean;
  onTaxRate:(rate:number)=>void;
  onIncludeTax:(include:boolean)=>void;
  onPreview:()=>void;
  children?:ReactNode;
}

/** The same totals as the editor/PDF; discounts stay on their own line items. */
export function FinancialSummary({budget,total,totalTax,discountTotal,costTotal,marginAvg,showInternal,onTaxRate,onIncludeTax,onPreview,children}:Props){
  const amount=formatCurrency(totalTax);
  return <section className="quote-editor-card quote-financial-summary" aria-labelledby="quote-financial-heading">
    <header className="quote-card-heading"><div><h2 id="quote-financial-heading">Resumo financeiro</h2><p>Valores atualizados com os itens do orçamento.</p></div></header>
    <dl className="quote-financial-lines">
      <div><dt>Subtotal</dt><dd>{formatCurrency(total+discountTotal)}</dd></div>
      <div><dt>{showInternal?'Desconto':'Desconto nos itens'}</dt><dd>{discountTotal>0?'− ':''}{formatCurrency(discountTotal)}</dd></div>
      <div><dt>IVA{budget.include_tax?` (${budget.tax_rate}%)`:''}</dt><dd>{formatCurrency(totalTax-total)}</dd></div>
      {showInternal&&<><div className="quote-financial-internal-metric"><dt>Custo interno</dt><dd>{formatCurrency(costTotal)}</dd></div><div className="quote-financial-internal-metric"><dt>Acréscimo médio</dt><dd>{marginAvg.toLocaleString('pt-PT',{minimumFractionDigits:1,maximumFractionDigits:1})}%</dd></div></>}
    </dl>
    <div className="quote-financial-total"><span>Total do orçamento</span><strong style={{fontSize:`clamp(16px, calc(100cqi / ${Math.max(1,amount.length*.58)}), 32px)`}}>{amount}</strong><small>{budget.include_tax?'IVA incluído':'Sem IVA'} · EUR</small></div>
    <div className="quote-financial-options">
      <FormField size="xs" label="Taxa de IVA (%)" className="quote-tax-field"><Input type="number" className="tercis-input" value={budget.tax_rate} min="0" max="100" step="0.5"
        onChange={event=>onTaxRate(Math.max(0,Math.min(100,Number(event.target.value)||0)))}/></FormField>
      <label className="quote-checkbox"><Checkbox type="checkbox" checked={budget.include_tax} onChange={event=>onIncludeTax(event.target.checked)}/> Incluir IVA na proposta</label>
      <button type="button" className="tercis-button tercis-button-primary quote-preview-action" onClick={onPreview}><Eye size={16}/> Pré-visualizar orçamento</button>
    </div>
    {children&&<div className="quote-financial-notes">{children}</div>}
  </section>;
}
