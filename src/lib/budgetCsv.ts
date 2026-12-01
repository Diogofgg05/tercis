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
