import type {Budget,Company} from '../types';
import {quoteDocumentHtml,QUOTE_DOCUMENT_STYLES} from '../lib/quoteDocument';

/** The same escaped document as the PDF, without internal commercial data. */
export function QuotePreview({budget,customer}:{budget:Budget;customer?:Partial<Company>&{name:string}}){
  return <aside className="quote-live-preview" aria-label="Pré-visualização da proposta">
    <style>{QUOTE_DOCUMENT_STYLES}</style>
    <div className="quote-document-frame" dangerouslySetInnerHTML={{__html:quoteDocumentHtml(budget,customer)}}/>
  </aside>;
}
