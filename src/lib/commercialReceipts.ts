import type {BudgetStatus} from '../types';

function record(value:unknown):Record<string,unknown>{
  if(!value||typeof value!=='object'||Array.isArray(value))throw new Error('Resposta inválida do servidor. A operação não foi confirmada; consulte a versão atual antes de repetir.');
  return value as Record<string,unknown>;
}
function identity(value:unknown,id:string,version:number){
  const row=record(value);
  if(row.id!==id||!Number.isSafeInteger(row.version)||row.version!==version)
    throw new Error('ID ou versão não confirmados pelo servidor. Reabra o orçamento antes de repetir a operação.');
  return row;
}
export function confirmBudgetSave(value:unknown,id:string,previous:number,persisted:boolean){
  const row=identity(value,id,persisted?previous+1:1);
  if(typeof row.ref!=='string'||!row.ref.trim())throw new Error('Referência gravada não confirmada pelo servidor.');
  return {id,version:row.version as number,ref:row.ref};
}
export function confirmBudgetTransition(value:unknown,id:string,previous:number,target:BudgetStatus){
  const row=identity(value,id,previous+1);
  if(row.status!==target)throw new Error('O estado devolvido não confirma a transição solicitada.');
  return {id,version:row.version as number,status:target};
}
export function confirmBudgetArchive(value:unknown,id:string,previous:number,archive:boolean){
  const row=identity(value,id,previous+1);
  if(archive?(typeof row.archived_at!=='string'||!/^\d{4}-\d{2}-\d{2}T/.test(row.archived_at)||!Number.isFinite(Date.parse(row.archived_at))):row.archived_at!==null)
    throw new Error('O servidor não confirmou o estado de arquivo solicitado.');
  return {id,version:row.version as number,archived_at:row.archived_at as string|null};
}

export type ServiceReadiness={email:{state:string;ready:boolean;missing:string[]};billing:{enabled:boolean};antivirus:{configured:boolean}};
export function parseServiceReadiness(value:unknown):ServiceReadiness{
  const row=record(value),email=record(row.email),billing=record(row.billing),antivirus=record(row.antivirus);
  if(typeof email.state!=='string'||typeof email.ready!=='boolean'||!Array.isArray(email.missing)
    ||!email.missing.every(item=>typeof item==='string')||typeof billing.enabled!=='boolean'||typeof antivirus.configured!=='boolean')
    throw new Error('Resposta inválida ao consultar a configuração dos serviços.');
  return {email:{state:email.state,ready:email.ready,missing:email.missing},billing:{enabled:billing.enabled},antivirus:{configured:antivirus.configured}};
}
