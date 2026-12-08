import {build} from 'esbuild';
import {mkdir,writeFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
await mkdir('.tools.local/pdf-qa',{recursive:true});
await build({entryPoints:['src/lib/quoteDocument.ts'],bundle:true,platform:'node',format:'esm',outfile:'.tools.local/pdf-qa/document.mjs'});
const {quoteDocumentHtml,QUOTE_DOCUMENT_STYLES}=await import(pathToFileURL(process.cwd()+'/.tools.local/pdf-qa/document.mjs'));
for(const count of [0,12,60]){
 const budget={ref:'EXEMPLO-2026-0042',name:'EXEMPLO · Quadros elétricos de distribuição e comando',date:'2026-11-26',valid_until:'2026-12-26',version:3,sector:'Eletricidade industrial',include_tax:true,tax_rate:23,notes:'PRIVATE_NOTES',
 company:{name:'Indústria Atlântico, Lda.',tax_id:'PT501234567',address:'Rua da Indústria, 42',city:'Aveiro',country:'Portugal',email:'compras@example.test',phone:'+351 234 000 000'},
 commercial_document:{issuer_name:'Tercis Engenharia, Lda.',issuer_tax_id:'PT509876543',issuer_email:'comercial@example.test',issuer_address:'Rua do Comércio, 18 · 3800-000 Aveiro',payment_terms:'30% na adjudicação; 70% na entrega.',public_notes:'Fornecimento e montagem conforme especificação. Prazo de entrega: 15 dias úteis após adjudicação. Garantia conforme condições acordadas.'},
 panels:Array.from({length:6},(_,i)=>({name:'Quadro '+(i+1),serial_number:'QBT-2026-'+String(i+1).padStart(4,'0')})),
 items:Array.from({length:count},(_,i)=>({id:'line-'+i,code:'PART-'+(i+1),reference:'REF-'+(i+1),brand:['ABB','Hager','Siemens','Schneider Electric','WAGO','Eaton'][i%6],description:count===60&&i===30?'ARTIGO_LONGO '+('Descrição técnica com configuração, acessórios e montagem. '.repeat(12)):'Componente de proteção e comando · '+(i+1)+' · 16 A',quantity:i%3+1,unit:'un',unit_cost:10+i,margin:30,discount:0,notes:'PRIVATE_COST'}))};
 await writeFile('.tools.local/pdf-qa/proposta-'+count+'.html','<!doctype html><html lang="pt"><meta charset="utf-8"><title>Proposta de teste</title><style>body{margin:0;background:#eef2f7}'+QUOTE_DOCUMENT_STYLES+'</style>'+quoteDocumentHtml(budget)+'</html>');
}
