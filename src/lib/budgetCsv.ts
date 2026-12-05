import type {BudgetStatus} from '../types';
import {STATUS_LABELS as labels} from '../domain/workflow';
export function csvCell(value: string | number) {
  const valueText = String(value);
  // Excel/LibreOffice can interpret formula prefixes even after leading spaces.
  const safe = /^[\s\uFEFF]*[=+@-]/u.test(valueText) ? "'" + valueText : valueText;
  return '"' + safe.replace(/"/g, '""') + '"';
}
export type CsvBudgetRow={
  ref:string;name:string;company:string;status:BudgetStatus;
  date:string;valid_until:string;amount:number;
};
export function parseWorkspaceExport(data:unknown):CsvBudgetRow[]{
  if(!Array.isArray(data))throw Error('Resposta inválida na exportação dos orçamentos.');
  const validDate=(value:unknown)=>value===null||typeof value==='string'&&(value===''||/^\d{4}-\d{2}-\d{2}$/.test(value)&&Number.isFinite(Date.parse(value+'T00:00:00Z'))&&new Date(value+'T00:00:00Z').toISOString().slice(0,10)===value);
  return data.map(row=>{
    if(!row||typeof row!=='object'||['ref','name'].some(key=>typeof row[key]!=='string')||row.company!==null&&typeof row.company!=='string'||!Object.prototype.hasOwnProperty.call(labels,row.status)||!validDate(row.date)||!validDate(row.valid_until)||typeof row.amount!=='number'||!Number.isFinite(row.amount)||row.amount<0)
      throw Error('O servidor devolveu um documento ou valor financeiro inválido.');
    return {ref:row.ref,name:row.name,company:row.company??'',status:row.status,date:row.date??'',valid_until:row.valid_until??'',amount:row.amount};
  });
}
export function downloadCompleteCsv(rows:CsvBudgetRow[], filename='tercis-orcamentos-completos.csv') {
  const contents: (string|number)[][]=[
    ['Referência','Nome','Cliente','Estado','Data','Válido até','Total (EUR)'],
    ...rows.map(row=>[
      row.ref,row.name,row.company||'',labels[row.status]||row.status,
      row.date||'',row.valid_until||'',Number(row.amount).toFixed(2),
    ]),
  ];
  downloadCsv(contents,filename);
}
export function downloadCsv(contents:(string|number)[][],filename:string){
  const csv='\uFEFF'+contents.map(r=>r.map(csvCell).join(';')).join('\r\n');
  const url=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}));
  const link=document.createElement('a');
  link.href=url;link.download=filename;link.click();
  window.setTimeout(()=>URL.revokeObjectURL(url),2000);
}
