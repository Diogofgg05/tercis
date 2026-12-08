import type {PanelRequirement} from './panelExchange';
const uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
export type StockScope={organizationId:string;budgetId:string;version:number};
/** Future server adapter input: derive scope from an authorized DB operation. */
export function reservationContract(scope:StockScope,requirements:PanelRequirement[],idempotencyKey:string){
 if(!uuid.test(scope.organizationId)||!uuid.test(scope.budgetId)||!Number.isSafeInteger(scope.version)||scope.version<1||!uuid.test(idempotencyKey))throw Error('Invalid stock reservation identity');
 const ids=new Set<string>();
 const items=requirements.filter(r=>r.included&&r.stockCandidate).map(r=>{
  if(!uuid.test(r.lineId)||ids.has(r.lineId)||!r.reference.trim()||r.reference.length>120||r.manufacturer.length>120||!r.unit.trim()||r.unit.length>20||!Number.isFinite(r.quantity)||r.quantity<=0||r.quantity>9999999.999)throw Error('Invalid stock requirement');ids.add(r.lineId);
  return {lineId:r.lineId,reference:r.reference.trim(),manufacturer:r.manufacturer.trim(),unit:r.unit,quantity:r.quantity};
 });
 if(!items.length||items.length>5000)throw Error('Stock reservation needs 1–5000 material lines');
 return {contractVersion:1 as const,organizationId:scope.organizationId,budgetId:scope.budgetId,budgetVersion:scope.version,idempotencyKey,items};
}
export function stockAvailability(request:ReturnType<typeof reservationContract>,response:unknown){
 if(!response||typeof response!=='object')throw Error('Invalid stock response');
 const data=response as Record<string,unknown>;
 if(data.contractVersion!==1||data.organizationId!==request.organizationId||!Array.isArray(data.items)||data.items.length!==request.items.length)throw Error('Stock response scope or cardinality mismatch');
 const expected=new Map(request.items.map(r=>[r.lineId,r])),seen=new Set<string>();
 return data.items.map((row:Record<string,unknown>)=>{
  if(!row||typeof row.lineId!=='string')throw Error('Invalid stock response line');const r=expected.get(row.lineId);
  if(!r||seen.has(row.lineId)||row.reference!==r.reference||row.manufacturer!==r.manufacturer||row.unit!==r.unit||!(row.available===null||typeof row.available==='number'&&Number.isFinite(row.available)&&row.available>=0)||typeof row.observedAt!=='string'||!Number.isFinite(Date.parse(row.observedAt)))throw Error('Stock identity, unit, quantity or observation mismatch');
  seen.add(row.lineId);return {lineId:row.lineId,reference:r.reference,manufacturer:r.manufacturer,unit:r.unit,available:row.available as number|null,observedAt:row.observedAt};
 });
}
/** Pure retry policy; no provider endpoint, bearer secret or real reservations. */
export function stockRetryDelay(attempt:number,status:number){
 if(!Number.isSafeInteger(attempt)||attempt<0||attempt>=3||![429,502,503,504].includes(status))return null;
 return Math.min(8000,1000*2**attempt);
}
