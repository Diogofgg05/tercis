import type {Budget} from '../types';
import {CommercialDocumentDetails} from './CommercialDocumentFields';
import {formatDatePt} from '../lib/formatDate';
import {calcItem,formatCurrency,totalWithTax,grandTotal} from '../calc';

/** Customer-facing live document: never render purchase costs or internal margins. */
export function QuotePreview({budget,customer}:{budget:Budget&{items:NonNullable<Budget['items']>};customer?:{name:string;address?:string;tax_id?:string;email?:string}}){
  return <aside className="quote-live-preview" aria-label="Pré-visualização da proposta">
    <header><span>Documento comercial</span><strong>Pré-visualização</strong><small>Atualiza enquanto editas</small></header>
    <article className="quote-paper">
      <div className="quote-paper-brand">{budget.commercial_document?.issuer_name||'Emitente por definir'} <span>PROPOSTA</span></div>
      <h2>{budget.name||'Novo orçamento'}</h2><p className="quote-paper-reference">{budget.ref||'Referência após gravação'}</p>
      <dl className="quote-paper-dates"><div><dt>Emissão</dt><dd>{formatDatePt(budget.date)}</dd></div><div><dt>Validade</dt><dd>{formatDatePt(budget.valid_until)}</dd></div></dl>
      <CommercialDocumentDetails value={budget.commercial_document}/>
      <section className="quote-paper-customer"><small>PREPARADO PARA</small><strong>{customer?.name||'Selecionar cliente'}</strong>{customer?.address&&<p>{customer.address}</p>}{customer?.tax_id&&<p>NIF / VAT {customer.tax_id}</p>}<p>{budget.client_contact}</p><p>{budget.client_email||customer?.email}</p></section>
      <table><thead><tr><th>Descrição</th><th>Qtd.</th><th>Total</th></tr></thead><tbody>{budget.items.map(item=><tr key={item.id}><td>{item.description}<small>{item.reference||item.code}</small></td><td>{item.quantity} {item.unit}</td><td>{formatCurrency(calcItem(item).totalPrice)}</td></tr>)}</tbody></table>
      {!budget.items.length&&<p className="quote-paper-empty">Adiciona componentes para compor a proposta.</p>}
      <dl className="quote-paper-totals"><div><dt>Subtotal</dt><dd>{formatCurrency(grandTotal(budget.items))}</dd></div>{budget.include_tax&&<div><dt>IVA ({budget.tax_rate}%)</dt><dd>{formatCurrency(totalWithTax(budget,budget.items)-grandTotal(budget.items))}</dd></div>}<div><dt>Total da proposta</dt><dd>{formatCurrency(totalWithTax(budget,budget.items))}</dd></div></dl>
      <footer>Pré-visualização · guardar confirma os dados no servidor.</footer>
    </article>
  </aside>;
}
