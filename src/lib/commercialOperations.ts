import type {Budget} from '../types';
import {quotationAnalysis} from '../quotation/studio';
import {addCents,roundDecimal} from '../domain/decimal';
import {totalWithTax} from '../calc';

export const commercialReasonLabels={expiring:'Validade próxima',no_response:'Sem resposta há 14 dias',pending_approval:'Aprovação pendente',changes_requested:'Pedido de alterações',delivery_failed:'Falha de envio',low_margin:'Margem reduzida'};
export type CommercialReason={kind:keyof typeof commercialReasonLabels;margin?:number|null;threshold?:number};
export type CommercialAlert={id:string;ref:string;name:string;status:string;version:number;valid_until:string|null;reasons:CommercialReason[];priority:number};
export type AlertFeed={total:number;items:CommercialAlert[];has_more:boolean};
export type QuoteFinancial={net:number;cost:number;profit:number;margin:number|null};
export type CommercialOperations={schema:1;as_of:string;can_financial:boolean;metrics:{count:number;total:number;negotiation:number;approved:number;accepted:number;rejected:number;pending:number;expired:number;won_count:number;rejected_count:number;conversion:number|null};financial:(QuoteFinancial&{count:number;incomplete:number})|null;rows:Record<string,QuoteFinancial>;trend:{from:string|null;to:string|null;undated:number;limited:boolean;months:{month:string;count:number;total:number;accepted:number;rejected:number}[]};alerts:AlertFeed};
function finite(n:unknown){return typeof n==='number'&&Number.isFinite(n);}
function count(n:unknown){return Number.isSafeInteger(n)&&Number(n)>=0;}
function financial(v:unknown):v is QuoteFinancial {if(!v||typeof v!=='object')return false;const r=v as QuoteFinancial;return [r.net,r.cost,r.profit].every(finite)&&r.net>=0&&r.cost>=0&&(r.margin===null||finite(r.margin)&&r.margin<=100)&&addCents([r.net,-r.cost])===r.profit;}
export function parseCommercialAlerts(value:unknown):AlertFeed{
 if(!value||typeof value!=='object')throw Error('Avisos não confirmados pelo servidor.');const r=value as AlertFeed;
 if(!count(r.total)||!Array.isArray(r.items)||r.items.length>100||r.items.length>r.total||typeof r.has_more!=='boolean'||r.has_more!==(r.items.length<r.total))throw Error('Contagem de avisos inválida.');
 const ids=new Set<string>();for(const a of r.items){if(!a||typeof a.id!=='string'||ids.has(a.id)||typeof a.ref!=='string'||typeof a.name!=='string'||!Number.isSafeInteger(a.version)||a.version<1||!Array.isArray(a.reasons)||!a.reasons.length)throw Error('Aviso comercial inválido.');ids.add(a.id);const reasons=new Set<string>();for(const reason of a.reasons){if(!reason||!Object.prototype.hasOwnProperty.call(commercialReasonLabels,reason.kind)||reasons.has(reason.kind)||reason.kind==='low_margin'&&(!(reason.margin===null||finite(reason.margin))||!finite(reason.threshold)))throw Error('Motivo de aviso inválido.');reasons.add(reason.kind);}}
 return r;
}
export function parseCommercialOperations(value:unknown):CommercialOperations{
 if(!value||typeof value!=='object')throw Error('Centro de operações não confirmado.');const r=value as CommercialOperations,m=r.metrics;
 if(r.schema!==1||typeof r.can_financial!=='boolean'||!/^\d{4}-\d{2}-\d{2}$/.test(r.as_of)||!m)throw Error('Âmbito comercial inválido.');
 for(const key of ['count','pending','expired','won_count','rejected_count'] as const)if(!count(m[key])||m[key]>m.count)throw Error('Contagens comerciais inválidas.');
 for(const key of ['total','negotiation','approved','accepted','rejected'] as const)if(!finite(m[key])||m[key]<0)throw Error('Valores comerciais inválidos.');
 const decisions=m.won_count+m.rejected_count;if(decisions>m.count||m.conversion!==null&&(!finite(m.conversion)||m.conversion<0||m.conversion>100)||decisions===0&&m.conversion!==null||decisions>0&&m.conversion!==roundDecimal(100*m.won_count/decisions,2))throw Error('Conversão não reconciliada.');
 if(!r.rows||typeof r.rows!=='object'||Array.isArray(r.rows))throw Error('Linhas financeiras inválidas.');
 if(r.can_financial){if(!financial(r.financial)||!count(r.financial.count)||!count(r.financial.incomplete)||Object.values(r.rows).some(v=>!financial(v)))throw Error('Rentabilidade não confirmada.');}
 else if(r.financial!==null||Object.keys(r.rows).length)throw Error('O servidor devolveu valores internos sem autorização.');
 if(!r.trend||!Array.isArray(r.trend.months)||r.trend.months.length>24||!count(r.trend.undated)||typeof r.trend.limited!=='boolean')throw Error('Evolução comercial inválida.');
 let previous='';for(const month of r.trend.months){if(!/^\d{4}-\d{2}$/.test(month.month)||month.month<=previous||!count(month.count)||![month.total,month.accepted,month.rejected].every(v=>finite(v)&&v>=0))throw Error('Série comercial inválida.');previous=month.month;}
 parseCommercialAlerts(r.alerts);if(!r.can_financial&&r.alerts.items.some(a=>a.reasons.some(reason=>reason.kind==='low_margin')))throw Error('Aviso financeiro sem autorização.');return r;
}

/** Explicit offline demo only; never use loaded server pages as global totals. */
export function demoCommercialOperations(budgets:Budget[],asOf:string,canFinancial:boolean,threshold=20):CommercialOperations{
 const money=(b:Budget)=>totalWithTax(b,b.items??[]),won=(b:Budget)=>b.status==='aceite'||['em_execucao','concluido'].includes(b.status)&&Boolean(b.accepted_at),expired=(b:Budget)=>b.status==='expirado'||Boolean(b.valid_until&&b.valid_until<asOf&&['rascunho','pendente_aprovacao','em_analise_tecnica','aprovado','enviado','pedido_alteracoes'].includes(b.status));
 const sum=(predicate:(b:Budget)=>boolean)=>addCents(budgets.filter(predicate).map(money));const wonCount=budgets.filter(won).length,rejected=budgets.filter(b=>b.status==='rejeitado').length;
 const rows=Object.fromEntries(budgets.map(b=>{const a=quotationAnalysis(b);return [b.id,{net:a.net,cost:a.costs,profit:a.profit,margin:a.margin===null?null:roundDecimal(a.margin,2)}];}));
 const incomplete=budgets.filter(b=>!expired(b)&&b.status!=='rejeitado'&&(b.items??[]).some(i=>i.price_pending)).length;const cohort=budgets.filter(b=>!expired(b)&&b.status!=='rejeitado'&&!(b.items??[]).some(i=>i.price_pending)),net=addCents(cohort.map(b=>rows[b.id].net)),cost=addCents(cohort.map(b=>rows[b.id].cost));
 const alerts:CommercialAlert[]=budgets.filter(b=>!b.archived_at&&['pendente_aprovacao','em_analise_tecnica','aprovado','enviado','pedido_alteracoes'].includes(b.status)).flatMap(b=>{const reasons:CommercialReason[]=[];const days=(Date.parse(b.valid_until)-Date.parse(asOf))/86400000;if(days>=0&&days<=7)reasons.push({kind:'expiring'});if(b.status==='enviado'&&b.sent_at&&(Date.parse(asOf)-Date.parse(b.sent_at.slice(0,10)))/86400000>=14)reasons.push({kind:'no_response'});if(['pendente_aprovacao','em_analise_tecnica'].includes(b.status))reasons.push({kind:'pending_approval'});if(b.status==='pedido_alteracoes')reasons.push({kind:'changes_requested'});const f=rows[b.id];if(canFinancial&&!(b.items??[]).some(i=>i.price_pending)&&(f.profit<0||f.margin!==null&&f.margin<threshold))reasons.push({kind:'low_margin',margin:f.margin,threshold});return reasons.length?[{id:b.id,ref:b.ref,name:b.name,status:b.status,version:b.version??1,valid_until:b.valid_until,reasons,priority:f.profit<0?1:2}]:[];});
 const monthKeys=[...new Set(budgets.filter(b=>b.date).map(b=>b.date.slice(0,7)))].sort().slice(-24);const months=monthKeys.map(month=>{const selected=budgets.filter(b=>b.date.slice(0,7)===month);return {month,count:selected.length,total:addCents(selected.map(money)),accepted:addCents(selected.filter(won).map(money)),rejected:addCents(selected.filter(b=>b.status==='rejeitado').map(money))};});
 return {schema:1,as_of:asOf,can_financial:canFinancial,metrics:{count:budgets.length,total:sum(()=>true),negotiation:sum(b=>['enviado','pedido_alteracoes'].includes(b.status)&&!expired(b)),approved:sum(b=>b.status==='aprovado'||['em_execucao','concluido'].includes(b.status)&&!won(b)),accepted:sum(won),rejected:sum(b=>b.status==='rejeitado'),pending:budgets.filter(b=>['pendente_aprovacao','em_analise_tecnica'].includes(b.status)).length,expired:budgets.filter(expired).length,won_count:wonCount,rejected_count:rejected,conversion:wonCount+rejected?roundDecimal(100*wonCount/(wonCount+rejected),2):null},financial:canFinancial?{net,cost,profit:addCents([net,-cost]),margin:net?roundDecimal(100*(net-cost)/net,2):null,count:cohort.length,incomplete}:null,rows:canFinancial?Object.fromEntries(Object.entries(rows).filter(([id])=>!(budgets.find(b=>b.id===id)?.items??[]).some(i=>i.price_pending))):{},trend:{from:monthKeys[0]?monthKeys[0]+'-01':null,to:monthKeys[monthKeys.length-1]?monthKeys[monthKeys.length-1]+'-01':null,months,undated:budgets.filter(b=>!b.date).length,limited:false},alerts:{total:alerts.length,items:alerts.slice(0,20),has_more:alerts.length>20}};
}
