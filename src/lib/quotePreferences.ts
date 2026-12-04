import type {Profile} from '../types';
import {STATUS_LABELS} from '../domain/workflow';
import {DEFAULT_BUDGET_FILTERS} from './budgetFilters';
import type {BudgetFilters} from './budgetFilters';
import {readPreference,writePreference} from './browserStorage';

export const quotePreferenceKey=(profile:Profile|null|undefined,part:string)=>'tercis:quotes:'+part+':'+JSON.stringify([profile?.organization_id,profile?.id,profile?.role,profile?.collaborator_type,profile?.company_id]);
export function parseBudgetFilters(value:unknown):BudgetFilters{
 const defaults={...DEFAULT_BUDGET_FILTERS};if(!value||typeof value!=='object'||Array.isArray(value))return defaults;
 const row=value as Record<string,unknown>;
 for(const key of ['query','companyId','assigneeId'] as const)if(typeof row[key]==='string')defaults[key]=row[key].slice(0,100);
 for(const key of ['dateFrom','dateTo'] as const)if(typeof row[key]==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(row[key])&&!Number.isNaN(Date.parse(row[key])))defaults[key]=row[key];
 if(typeof row.status==='string'&&(row.status==='todos'||Object.prototype.hasOwnProperty.call(STATUS_LABELS,row.status)))defaults.status=row.status as BudgetFilters['status'];
 if(typeof row.archived==='boolean')defaults.archived=row.archived;
 if(['all','soon','expired','valid','none'].includes(String(row.validity)))defaults.validity=row.validity as BudgetFilters['validity'];
 if(['date_desc','date_asc','value_desc','value_asc','client_asc','client_desc','validity_asc','validity_desc'].includes(String(row.sort)))defaults.sort=row.sort as BudgetFilters['sort'];
 return defaults;
}
export function readQuoteFilters(profile:Profile|null|undefined){try{return parseBudgetFilters(JSON.parse(readPreference(quotePreferenceKey(profile,'filters'))||'null'));}catch{return {...DEFAULT_BUDGET_FILTERS};}}
export function saveQuoteFilters(profile:Profile|null|undefined,filters:BudgetFilters){if(profile?.id)writePreference(quotePreferenceKey(profile,'filters'),JSON.stringify(filters));}
export type SavedQuoteFilter={name:string;filters:BudgetFilters};
export function readQuotePresets(profile:Profile|null|undefined):SavedQuoteFilter[]{
 try{const data=JSON.parse(readPreference(quotePreferenceKey(profile,'presets'))||'[]');if(!Array.isArray(data))return [];return data.slice(0,20).filter(row=>row&&typeof row.name==='string'&&row.name.trim()).map(row=>({name:row.name.slice(0,60),filters:parseBudgetFilters(row.filters)}));}catch{return [];}
}
