import {csvRows} from '../lib/catalogCsv';
import type {EditorCatalogItem,EditorBudgetItem} from '../types';
export type BomMapping={reference:number;description:number;quantity:number;cost:number;unit:number};
export type BomReview={row:number;reference:string;description:string;quantity:string;cost:string;unit:string;matches:EditorCatalogItem[];selected:string;duplicate:boolean;confirmed:boolean};
export async function readBom(file:File,separator=';',decimal:','|'.'=','):Promise<string[][]>{
 if(file.size>2*1024*1024)throw Error('O ficheiro não pode exceder 2 MB.');
 let rows:string[][];
 if(/\.xlsx$/i.test(file.name)){const {readSheet}=await import('read-excel-file/browser');const data=await readSheet(file,1,{parseNumber:v=>v.replace('.',decimal)});rows=data.map(row=>row.map(cell=>cell===null?'':String(cell)));}
 else if(/\.csv$/i.test(file.name))rows=csvRows((await file.text()).replace(/^\uFEFF/,''),separator);
 else throw Error('Escolha CSV ou XLSX. Exporte a lista de materiais do seu software para um destes formatos.');
 rows=rows.filter(row=>row.some(cell=>cell.trim()));
 if(rows.length<2||rows.length>501||rows[0].length>80)throw Error('O ficheiro precisa de cabeçalhos e de 1 a 500 linhas, até 80 colunas.');
 return rows;
}
export function bomNumber(text:string,decimal:','|'.',precision:number):number{
 const clean=text.trim();
 if(!new RegExp('^\\d+(?:'+(decimal==='.'?'\\.':',')+'\\d{1,'+precision+'})?$').test(clean))return NaN;
 return Number(clean.replace(',','.'));
}
export async function matchBom(rows:string[][],mapping:BomMapping,decimal:','|'.',search:(reference:string)=>Promise<EditorCatalogItem[]>):Promise<BomReview[]>{
 if(mapping.reference<0||mapping.quantity<0||mapping.reference===mapping.quantity)throw Error('Mapeie referência e quantidade para colunas diferentes.');
 const references=rows.slice(1).map(row=>(row[mapping.reference]??'').trim());
 const unique=[...new Set(references.filter(Boolean))],results=new Map<string,EditorCatalogItem[]>();
 // Bounded remote search; exact identifiers only, never inferred equivalents.
 let cursor=0;await Promise.all(Array.from({length:Math.min(4,unique.length)},async()=>{while(cursor<unique.length){const reference=unique[cursor++];const items=await search(reference);results.set(reference,items.filter(i=>[i.code,i.reference].some(v=>v?.trim().toLocaleLowerCase('pt-PT')===reference.toLocaleLowerCase('pt-PT'))));}}));
 return rows.slice(1).map((row,index)=>{
  const reference=references[index],matches=results.get(reference)??[],match=matches.length===1?matches[0]:undefined;
  const sourceCost=mapping.cost>=0?row[mapping.cost]??'':'';
  return {row:index+2,reference,description:(mapping.description>=0?row[mapping.description]:'')||match?.description||'',quantity:row[mapping.quantity]??'',cost:sourceCost||(!match?.price_pending&&match?String(match.unit_cost).replace('.',decimal):''),unit:(mapping.unit>=0?row[mapping.unit]:'')||match?.unit||'un',matches,selected:match?.id??'',duplicate:references.filter(r=>r.toLocaleLowerCase('pt-PT')===reference.toLocaleLowerCase('pt-PT')).length>1,confirmed:false};
 });
}
export function bomToItems(rows:BomReview[],decimal:','|'.',newId:()=>string):EditorBudgetItem[]{
 if(!rows.length||rows.length>500)throw Error('Número de linhas inválido.');
 return rows.map(row=>{
  const quantity=bomNumber(row.quantity,decimal,3),cost=bomNumber(row.cost,decimal,4);
  if(!row.confirmed||!row.description.trim()||row.description.length>500||!row.reference||row.reference.length>120||!Number.isFinite(quantity)||quantity<=0||quantity>9999999.999||!Number.isFinite(cost)||cost<0||cost>999999999)throw Error('Reveja a linha '+row.row+': referência, descrição, quantidade, custo e confirmação são obrigatórios.');
  const match=row.matches.find(i=>i.id===row.selected);
  if(row.matches.length&&!match)throw Error('Escolha a correspondência exata na linha '+row.row+'.');
  return {...match,id:newId(),code:match?.code??row.reference,reference:match?.reference??row.reference,description:row.description.trim(),unit:row.unit||'un',unit_cost:cost,quantity,margin:0,discount:0,price_pending:false};
 });
}
