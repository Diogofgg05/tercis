import type {Budget,BudgetStatus} from '../types';
import {STATUS_LABELS} from '../domain/workflow';
import {totalWithTax} from '../calc';
export type ReportRange={from:string;to:string};
export type ReportDocument={id:string;ref:string;name:string;date:string;valid_until:string;status:BudgetStatus;company_id:string|null;company_name:string|null;amount:number};
export type ReportSummary=ReportRange&{count:number;value:number;client_count:number;months:{key:string;count:number;value:number}[];by_status:{status:BudgetStatus;count:number;value:number}[];by_company:{company_id:string|null;company_name:string|null;count:number;value:number}[]};
export type ReportComparison={current:ReportSummary;previous:ReportSummary|null};
const day=86400000;
const iso=(date:Date)=>date.toISOString().slice(0,10);
export function validReportDate(value:string){const time=Date.parse(value+'T00:00:00Z');return /^\d{4}-\d{2}-\d{2}$/.test(value)&&Number.isFinite(time)&&iso(new Date(time))===value;}
export function validateReportRange(from:string,to:string):ReportRange{
 if(!validReportDate(from)||!validReportDate(to)||from>to)throw new Error('Indique uma data inicial e final válidas, por esta ordem.');
 if((Date.parse(to)-Date.parse(from))/day>3660)throw new Error('Escolha um intervalo até dez anos.');
 return {from,to};
}
export function presetReportRange(months:6|12,now=new Date()):ReportRange{
 const today=new Date(now.toLocaleDateString('sv-SE',{timeZone:'Europe/Lisbon'})+'T12:00:00Z');
 return {from:iso(new Date(Date.UTC(today.getUTCFullYear(),today.getUTCMonth()-months+1,1))),to:iso(new Date(Date.UTC(today.getUTCFullYear(),today.getUTCMonth()+1,0)))};
}
export function previousReportRange(range:ReportRange):ReportRange{
 validateReportRange(range.from,range.to);
 const start=Date.parse(range.from),days=(Date.parse(range.to)-start)/day+1;
 return {from:iso(new Date(start-days*day)),to:iso(new Date(start-day))};
}
const metric=(value:unknown):value is number=>typeof value==='number'&&Number.isFinite(value)&&value>=0;
const count=(value:unknown):value is number=>metric(value)&&Number.isSafeInteger(value);
const moneyEqual=(a:number,b:number)=>Math.abs(Math.round(a*100)-Math.round(b*100))<=1;
export function parseReportSummary(value:unknown,range:ReportRange):ReportSummary{
 const fail=()=>{throw new Error('O servidor não confirmou todos os valores do relatório.');};
 if(!value||typeof value!=='object')return fail();
 const data=value as ReportSummary;
 if(data.from!==range.from||data.to!==range.to||!count(data.count)||!count(data.client_count)||!metric(data.value)||!Array.isArray(data.months)||!Array.isArray(data.by_status)||!Array.isArray(data.by_company))return fail();
 if(data.months.some(row=>!row||!/^\d{4}-(0[1-9]|1[0-2])$/.test(row.key)||!count(row.count)||!metric(row.value))||data.by_status.some(row=>!row||!Object.prototype.hasOwnProperty.call(STATUS_LABELS,row.status)||!count(row.count)||!metric(row.value))||data.by_company.some(row=>!row||row.company_id!==null&&typeof row.company_id!=='string'||!count(row.count)||!metric(row.value)))return fail();
 for(const rows of [data.months,data.by_status,data.by_company])if(rows.reduce((n,row)=>n+row.count,0)!==data.count||!moneyEqual(rows.reduce((n,row)=>n+row.value,0),data.value))return fail();
 if(new Set(data.months.map(row=>row.key)).size!==data.months.length||new Set(data.by_status.map(row=>row.status)).size!==data.by_status.length||new Set(data.by_company.map(row=>row.company_id)).size!==data.by_company.length)return fail();
 if(data.months.map(row=>row.key).join(',')!==summarizeLocalDocuments([],range).months.map(row=>row.key).join(','))return fail();
 if(data.client_count!==data.by_company.filter(row=>row.company_id!==null).length)return fail();
 return data;
}
export function parseReportComparison(value:unknown,range:ReportRange,compare:boolean):ReportComparison{
 const data=value as {current?:unknown;previous?:unknown}|null;
 return {current:parseReportSummary(data?.current,range),previous:compare?parseReportSummary(data?.previous,previousReportRange(range)):null};
}
export function parseReportDocuments(value:unknown,range:ReportRange,page=0,all=false){
 const data=value as {items:ReportDocument[];total:number;value:number}|null;
 if(!data||!count(data.total)||!metric(data.value)||!Array.isArray(data.items)||data.items.length!==(all?data.total:Math.min(25,Math.max(0,data.total-page*25))))throw new Error('A consulta de documentos está incompleta. Repita a operação.');
 if(data.items.some(row=>!row||typeof row.id!=='string'||typeof row.ref!=='string'||typeof row.name!=='string'||!validReportDate(row.date)||row.date<range.from||row.date>range.to||!Object.prototype.hasOwnProperty.call(STATUS_LABELS,row.status)||!metric(row.amount))||new Set(data.items.map(row=>row.id)).size!==data.items.length)throw new Error('O servidor devolveu documentos inválidos.');
 if(all&&!moneyEqual(data.items.reduce((n,row)=>n+row.amount,0),data.value))throw new Error('O total exportado não corresponde aos documentos.');
 return data;
}
export function localReportDocuments(budgets:Budget[],range:ReportRange,status:string,companyId:string|null,withoutCompany=false):ReportDocument[]{
 return budgets.filter(b=>!b.archived_at&&!b.is_example&&b.date>=range.from&&b.date<=range.to&&(!status||b.status===status)&&(!companyId||b.company_id===companyId)&&(!withoutCompany||!b.company_id)).map(b=>({id:b.id,ref:b.ref||'',name:b.name||'',date:b.date,valid_until:b.valid_until||'',status:b.status,company_id:b.company_id||null,company_name:b.company?.name||null,amount:totalWithTax(b,b.items||[])})).sort((a,b)=>b.date.localeCompare(a.date)||a.id.localeCompare(b.id));
}
export function summarizeLocalDocuments(items:ReportDocument[],range:ReportRange):ReportSummary{
 const months:ReportSummary['months']=[];
 const cursor=new Date(range.from.slice(0,7)+'-01T00:00:00Z');
 while(iso(cursor).slice(0,7)<=range.to.slice(0,7)){months.push({key:iso(cursor).slice(0,7),count:0,value:0});cursor.setUTCMonth(cursor.getUTCMonth()+1);}
 const states=new Map<BudgetStatus,{status:BudgetStatus;count:number;value:number}>(),clients=new Map<string|null,ReportSummary['by_company'][number]>();
 for(const row of items){const month=months.find(m=>m.key===row.date.slice(0,7));if(month){month.count++;month.value+=row.amount;}const state=states.get(row.status)||{status:row.status,count:0,value:0};state.count++;state.value+=row.amount;states.set(row.status,state);const client=clients.get(row.company_id)||{company_id:row.company_id,company_name:row.company_name,count:0,value:0};client.count++;client.value+=row.amount;clients.set(row.company_id,client);}
 return {...range,count:items.length,value:items.reduce((n,row)=>n+row.amount,0),client_count:[...clients.keys()].filter(id=>id!==null).length,months,by_status:[...states.values()],by_company:[...clients.values()]};
}
export function reportVariation(current:number,previous:number){return previous===0?current===0?'Sem variação':'Sem base de comparação':((current-previous)/previous*100).toLocaleString('pt-PT',{maximumFractionDigits:1,signDisplay:'always'})+'%';}
