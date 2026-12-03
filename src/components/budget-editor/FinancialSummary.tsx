import {Input} from '../Input';
import {Switch} from '../Switch';
import type {ReactNode} from 'react';
import {formatCurrency} from '../../calc';
import type {EditorBudget as Budget} from '../../types';
import {FormField} from '../FormLayout';
import type {quotationAnalysis} from '../../quotation/studio';
import {roundDecimal} from '../../domain/decimal';

interface Props {
  budget:Budget;
  analysis:ReturnType<typeof quotationAnalysis>;
  showInternal:boolean;
  taxError?:string;
  onTaxRate:(rate:number)=>void;
  onIncludeTax:(include:boolean)=>void;
  children?:ReactNode;
}

/** The same totals as the editor/PDF; discounts stay on their own line items. */
export function FinancialSummary({budget,analysis:a,showInternal,taxError,onTaxRate,onIncludeTax,children}:Props){
  const amount=formatCurrency(a.gross);
  return <section className="quote-editor-card quote-financial-summary qs-finance" aria-labelledby="quote-financial-heading">
    <header className="quote-card-heading"><div><span className="qs-eyebrow">Proposta comercial</span><h2 id="quote-financial-heading">Resumo financeiro</h2></div><span className="qs-live-dot" title="Cálculo atualizado com os artigos"/></header>
    <dl className="quote-financial-lines">
      <div><dt>Subtotal antes de desconto</dt><dd>{formatCurrency(a.beforeDiscount)}</dd></div>
      <div><dt>Descontos nos artigos</dt><dd>− {formatCurrency(a.discount)}</dd></div>
      <div><dt>Base tributável</dt><dd>{formatCurrency(a.net)}</dd></div>
      <div><dt>IVA{budget.include_tax?` · ${budget.tax_rate}%`:''}</dt><dd>{formatCurrency(a.vat)}</dd></div>
    </dl>
    <div className="quote-financial-total"><span>Total da proposta</span><strong style={{fontSize:`clamp(16px, calc(100cqi / ${Math.max(1,amount.length*.58)}), 30px)`}}>{amount}</strong><small>{budget.include_tax?budget.tax_rate===0?'IVA à taxa de 0%':'IVA incluído':'IVA não incluído'} · EUR</small></div>
    <div className="qs-vat"><label><span><strong>Incluir IVA</strong><small>Taxa global do documento</small></span><Switch aria-label="Incluir IVA na proposta" checked={budget.include_tax} onChange={e=>onIncludeTax(e.target.checked)}/></label>
      {(budget.include_tax||taxError)&&<FormField size="xs" label="Taxa de IVA (%)" field="tax_rate" error={taxError}><Input type="number" min="0" max="100" step="0.01" value={budget.tax_rate} onChange={e=>onTaxRate(roundDecimal(Math.max(0,Math.min(100,Number(e.target.value)||0)),2))}/></FormField>}
      <p>{budget.include_tax?'A taxa é aplicada ao subtotal do documento. Taxa zero não representa automaticamente uma isenção.':'Ative o IVA para aplicar a taxa definida para esta proposta.'}</p>
    </div>
    {showInternal&&<details className="qs-private-finance" open><summary>Rentabilidade interna <small>Só equipa</small></summary><dl className="quote-financial-lines"><div><dt>Custo dos artigos</dt><dd>{formatCurrency(a.costs)}</dd></div><div data-loss={a.profit<0||undefined}><dt>Lucro bruto estimado</dt><dd>{formatCurrency(a.profit)}</dd></div><div><dt>Margem sobre venda</dt><dd>{a.margin===null?'—':a.margin.toLocaleString('pt-PT',{maximumFractionDigits:2})+'%'}</dd></div></dl>{a.pending>0&&<p role="status" className="qs-warning">{a.pending} custos por confirmar.</p>}</details>}
    {children&&<div className="quote-financial-notes">{children}</div>}
  </section>;
}
