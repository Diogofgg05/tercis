import type {Budget} from '../types';
import {STATUS_LABELS} from '../domain/workflow';
export type DashboardSummary={quote_count:number;pending_count:number;approved_count:number;quote_volume:number;companies_count:number;client_count:number;approval_count:number;expiring_count:number;by_status:Record<string,number>;recent:(Budget&{amount:number})[]};
export function parseDashboardSummary(value:unknown):DashboardSummary{
  if(!value||typeof value!=='object')throw new Error('Resposta inválida do painel.');
  const d=value as DashboardSummary;
  const count=(n:unknown)=>typeof n==='number'&&Number.isSafeInteger(n)&&n>=0;
  if(!['quote_count','pending_count','approved_count','companies_count','client_count','approval_count','expiring_count'].every(k=>count(d[k as keyof DashboardSummary]))||
    typeof d.quote_volume!=='number'||!Number.isFinite(d.quote_volume)||d.quote_volume<0||!d.by_status||typeof d.by_status!=='object'||Array.isArray(d.by_status)||
    Object.entries(d.by_status).some(([k,n])=>!(k in STATUS_LABELS)||!count(n))||Object.values(d.by_status).reduce((a,b)=>a+b,0)!==d.quote_count||
    ['pending_count','approved_count','client_count','approval_count','expiring_count'].some(k=>Number(d[k as keyof DashboardSummary])>d.quote_count)||
    !Array.isArray(d.recent)||d.recent.length!==Math.min(7,d.quote_count)||d.recent.some(b=>!b||typeof b.id!=='string'||!(b.status in STATUS_LABELS)||typeof b.amount!=='number'||!Number.isFinite(b.amount)||b.amount<0)||new Set(d.recent.map(b=>b.id)).size!==d.recent.length)
    throw new Error('O servidor não confirmou os indicadores completos do painel.');
  return d;
}
