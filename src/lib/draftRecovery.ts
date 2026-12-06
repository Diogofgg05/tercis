import type {Budget} from '../types';
import {validateStudio} from '../quotation/studio';

export type DraftScope={userId:string;organizationId:string;demo:boolean};
export type RecoveredDraft={format:1;scope:DraftScope;writer:string;updatedAt:string;baseVersion:number|null;budget:Budget;key:string};
type DraftStorage=Pick<Storage,'getItem'|'setItem'|'removeItem'|'key'|'length'>;
const prefix='tercis:recovery:v1:';
const scopeKey=(scope:DraftScope)=>prefix+encodeURIComponent(JSON.stringify([scope.userId,scope.organizationId,scope.demo]))+':';

/** Persist only editable fields, never joined customer/profile records or tokens. */
export function draftFields(budget:Budget):Budget{
  const {id,ref,name,organization_id,company_id,assigned_to,status,sector,date,valid_until,notes,
    commercial_document,commercial_config,panels,studio,client_contact,client_email,include_tax,tax_rate,created_by,version,items,is_example}=budget;
  return {id,ref,name,organization_id,company_id,assigned_to,status,sector,date,valid_until,notes,
    commercial_document,commercial_config,panels,studio,client_contact,client_email,include_tax,tax_rate,created_by,version,is_example,
    items:(items??[]).map(({id,code,description,reference,brand,category,sector,unit,unit_cost,unit_price,unit_sale,cost_source,price_pending,quantity,margin,discount,notes,sort_order})=>
      ({id,code,description,reference,brand,category,sector,unit,unit_cost,unit_price,unit_sale,cost_source,price_pending,quantity,margin,discount,notes,sort_order}))};
}
function sameScope(a:DraftScope,b:DraftScope){return a.userId===b.userId&&a.organizationId===b.organizationId&&a.demo===b.demo;}
function parse(raw:string,key:string,scope:DraftScope):RecoveredDraft|null{
  try{
    const row=JSON.parse(raw) as RecoveredDraft;
    if(row.format!==1||!row.scope||!sameScope(row.scope,scope)||typeof row.writer!=='string'
      ||!Number.isFinite(Date.parse(row.updatedAt))||!(row.baseVersion===null||(Number.isSafeInteger(row.baseVersion)&&row.baseVersion>0)))return null;
    const b=row.budget;
    if(!b||typeof b.id!=='string'||typeof b.ref!=='string'||typeof b.name!=='string'||!Array.isArray(b.items)
      ||(b.organization_id??'')!==scope.organizationId||b.created_by!==scope.userId&&row.baseVersion===null
      ||typeof b.notes!=='string'||typeof b.date!=='string'||typeof b.valid_until!=='string'||b.status!=='rascunho')return null;
    if(b.items.some(i=>!i||typeof i.quantity!=='number'||!Number.isFinite(i.quantity)))return null;
    if(b.studio)validateStudio(b.studio,b.items,b.panels);
    return {...row,budget:draftFields(b),key};
  }catch{return null;}
}
export function writeDraft(storage:DraftStorage,scope:DraftScope,writer:string,budget:Budget,baseVersion:number|null):RecoveredDraft{
  if((budget.organization_id??'')!==scope.organizationId||budget.status!=='rascunho')throw new Error('O contexto não permite guardar este rascunho local.');
  const key=scopeKey(scope)+encodeURIComponent(budget.id)+':'+writer;
  const row:RecoveredDraft={format:1,scope,writer,updatedAt:new Date().toISOString(),baseVersion,budget:draftFields(budget),key};
  storage.setItem(key,JSON.stringify(row));
  return row;
}
export function listDrafts(storage:DraftStorage,scope:DraftScope):RecoveredDraft[]{
  const rows:RecoveredDraft[]=[];
  for(let i=0;i<storage.length;i++){
    const key=storage.key(i);if(!key?.startsWith(scopeKey(scope)))continue;
    const row=parse(storage.getItem(key)??'',key,scope);if(row)rows.push(row);
  }
  return rows.sort((a,b)=>b.updatedAt.localeCompare(a.updatedAt));
}
/** Compare before delete so an acknowledgement cannot erase another write. */
export function removeDraft(storage:DraftStorage,row:RecoveredDraft):boolean{
  const current=storage.getItem(row.key);
  if(!current)return true;
  const parsed=parse(current,row.key,row.scope);
  if(!parsed||JSON.stringify(parsed)!==JSON.stringify(row))return false;
  storage.removeItem(row.key);return true;
}
