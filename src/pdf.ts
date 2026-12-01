import type {Budget} from './types';
import {quoteDocumentHtml,QUOTE_DOCUMENT_STYLES,escapeDocument} from './lib/quoteDocument';

/** Print/PDF and the editor use one customer-safe, escaped A4 document. */
export function exportToPDF(budget:Budget,options:{internal?:boolean}={}):void{
  if(!budget)throw new Error('O orçamento não está disponível.');
  const document=quoteDocumentHtml(budget,budget.company,options);
  const win=window.open('','_blank');
  if(!win)throw new Error('Permite a abertura da janela para exportar o orçamento.');
  win.opener=null;
  win.document.write('<!doctype html><html lang="pt"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>'+escapeDocument(budget.ref||'Orçamento')+'</title><style>body{margin:0;background:#eef2f7}'+QUOTE_DOCUMENT_STYLES+'</style></head><body>'+document+'</body></html>');
  win.document.close();
  win.focus();
  // Wait for the document and fonts instead of racing a fixed timeout.
  void win.document.fonts.ready.then(()=>{
    win.requestAnimationFrame(()=>win.requestAnimationFrame(()=>{if(!win.closed)win.print();}));
  });
}
