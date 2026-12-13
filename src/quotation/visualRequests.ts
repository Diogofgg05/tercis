import type {SupabaseClient} from '@supabase/supabase-js';
import type {CadDocument} from './panelCadModel';
import {validateCad} from './panelCadModel';
import {uuidPattern} from './panelVisualExperience';
export const visualStates={draft:'Rascunho',demo:'Demonstração conceptual',submitted:'Pedido de orçamento enviado',review:'Em análise pela empresa',proposal:'Proposta apresentada',visual_approved:'Configuração visual aprovada',technical_validated:'Validação técnica registada pela empresa'} as const;
export type VisualState=keyof typeof visualStates;
export type VisualAction='save'|'demo'|'submit'|'review'|'publish'|'visual_approve'|'technical_validate';
export type VisualScope={requestId?:string;budgetId?:string;panelId?:string};
export type VisualRequestSummary={id:string;company_id:string;owner_id:string;name:string;state:VisualState;version:number;created_at:string;updated_at:string;budget_id:string|null;has_proposal?:boolean};
export type VisualRequest=VisualRequestSummary&{organization_id:string;document:CadDocument;original:CadDocument|null;published:CadDocument|null;panel_id:string|null;owner_name:string;technical_note:string|null;validated_by:string|null;validated_at:string|null};
export type VisualRevision={id:string;revision:number;kind:'request'|'proposal'|'visual_approval'|'technical_record';document:CadDocument;actor_name:string;note:string;created_at:string};
export type VisualComment={id:string;parent_id:string|null;entity_id:string|null;surface:'plate'|'door';x:number;y:number;body:string;author_id:string;author_name:string;visibility:'internal'|'shared';resolved:boolean;resolved_by:string|null;created_at:string};
export type VisualAsset={id:string;name:string;kind:'photo'|'logo'|'cad'|'capture';mime:string;size:number;path:string;source:string;license:string;license_confirmed:boolean};
export type VisualNotice={id:string;request_id:string;title:string;created_at:string};
type Row=Record<string,unknown>;
const object=(value:unknown):value is Row=>Boolean(value&&typeof value==='object'&&!Array.isArray(value));
const id=(value:unknown)=>typeof value==='string'&&uuidPattern.test(value);
const integer=(value:unknown)=>Number.isSafeInteger(value)&&(value as number)>0;
const date=(value:unknown)=>typeof value==='string'&&Number.isFinite(Date.parse(value));
export function parseVisualSummary(value:unknown):VisualRequestSummary{
 if(!object(value)||!id(value.id)||!id(value.company_id)||!id(value.owner_id)||typeof value.name!=='string'||!value.name.trim()||value.name.length>120||!Object.prototype.hasOwnProperty.call(visualStates,String(value.state))||!integer(value.version)||!date(value.created_at)||!date(value.updated_at)||value.budget_id!==null&&!id(value.budget_id))throw Error('O servidor não confirmou o pedido visual.');
 return value as unknown as VisualRequestSummary;
}
export function parseVisualRequest(value:unknown):VisualRequest{
 const row=parseVisualSummary(value);const v=value as Row;if(!id(v.organization_id)||typeof v.owner_name!=='string'||v.panel_id!==null&&!id(v.panel_id)||v.technical_note!==null&&typeof v.technical_note!=='string')throw Error('O servidor devolveu uma configuração incompleta.');
 for(const field of ['document','original','published'])if(v[field]!==null)validateCad(v[field],new Set());else if(field==='document')throw Error('A configuração visual não foi confirmada.');return {...row,...v} as VisualRequest;
}
export function parseVisualList(value:unknown){if(!object(value)||!Array.isArray(value.items)||typeof value.has_more!=='boolean')throw Error('O servidor não confirmou a lista completa de pedidos.');const items=value.items.map(parseVisualSummary);if(new Set(items.map(r=>r.id)).size!==items.length)throw Error('Lista de pedidos visual duplicada.');return {items,hasMore:value.has_more};}
export function parseVisualRevisions(value:unknown):VisualRevision[]{
 if(!Array.isArray(value))throw Error('O histórico visual não foi confirmado.');return value.map(v=>{if(!object(v)||!id(v.id)||!integer(v.revision)||!['request','proposal','visual_approval','technical_record'].includes(String(v.kind))||typeof v.actor_name!=='string'||typeof v.note!=='string'||!date(v.created_at))throw Error('Revisão visual inválida.');validateCad(v.document,new Set());return v as unknown as VisualRevision;});
}
export function parseVisualComments(value:unknown):VisualComment[]{
 if(!Array.isArray(value))throw Error('As anotações visuais não foram confirmadas.');return value.map(v=>{if(!object(v)||!id(v.id)||!id(v.author_id)||v.parent_id!==null&&!id(v.parent_id)||v.entity_id!==null&&!id(v.entity_id)||!['plate','door'].includes(String(v.surface))||typeof v.x!=='number'||typeof v.y!=='number'||![v.x,v.y].every(n=>Number.isFinite(n)&&n>=0)||typeof v.body!=='string'||typeof v.author_name!=='string'||typeof v.resolved!=='boolean'||!['shared','internal'].includes(String(v.visibility))||!date(v.created_at))throw Error('Anotação visual inválida.');return v as unknown as VisualComment;});
}
function args(scope:VisualScope){return {p_request:scope.requestId??null,p_budget:scope.budgetId??null,p_panel:scope.panelId??null};}
export async function listVisualRequests(client:SupabaseClient,before?:VisualRequestSummary){const {data,error}=await client.rpc('tercis_visual_requests',{p_before:before?.created_at??null,p_before_id:before?.id??null,p_limit:40});if(error)throw error;return parseVisualList(data);}
export async function readVisualRequest(client:SupabaseClient,requestId:string){const {data,error}=await client.rpc('tercis_visual_request',{p_id:requestId});if(error)throw error;const result=parseVisualRequest(data);if(result.id!==requestId)throw Error('O servidor confirmou outro pedido visual.');return result;}
export async function saveVisualRequest(client:SupabaseClient,request:{id:string;version:number;name:string;document:CadDocument;companyId?:string},action:VisualAction='save',reason=''){
 validateCad(request.document,new Set());const {data,error}=await client.rpc('tercis_save_visual_request',{p_id:request.id,p_version:request.version,p_name:request.name,p_document:request.document,p_action:action,p_company_id:request.companyId??null,p_reason:reason});if(error)throw error;const receipt=parseVisualRequest(data);if(receipt.id!==request.id||receipt.version!==(request.version===0?1:request.version+1))throw Error('O servidor não confirmou a gravação desta versão.');return receipt;
}
export async function readVisualRevisions(client:SupabaseClient,requestId:string){const {data,error}=await client.rpc('tercis_visual_revisions',{p_id:requestId});if(error)throw error;return parseVisualRevisions(data);}
export async function readVisualComments(client:SupabaseClient,scope:VisualScope){const {data,error}=await client.rpc('tercis_visual_comments',args(scope));if(error)throw error;return parseVisualComments(data);}
export async function addVisualComment(client:SupabaseClient,scope:VisualScope,comment:{entityId?:string;surface:'plate'|'door';x:number;y:number;body:string;parentId?:string;internal?:boolean}){const {data,error}=await client.rpc('tercis_add_visual_comment',{...args(scope),p_entity:comment.entityId??null,p_surface:comment.surface,p_x:comment.x,p_y:comment.y,p_body:comment.body,p_parent:comment.parentId??null,p_internal:comment.internal??false});if(error)throw error;if(!object(data)||!id(data.id)||data.confirmed!==true)throw Error('A anotação não foi confirmada.');return data.id as string;}
export async function resolveVisualComment(client:SupabaseClient,commentId:string,resolved:boolean){const {data,error}=await client.rpc('tercis_resolve_visual_comment',{p_id:commentId,p_resolved:resolved});if(error)throw error;if(!object(data)||data.id!==commentId||data.resolved!==resolved||data.confirmed!==true)throw Error('A resolução da anotação não foi confirmada.');}
export async function visualNotifications(client:SupabaseClient){const {data,error}=await client.rpc('tercis_visual_notification_feed');if(error)throw error;if(!object(data)||!Array.isArray(data.items)||!Number.isSafeInteger(data.total)||(data.total as number)<0)throw Error('As notificações visuais não foram confirmadas.');const items=data.items.map(v=>{if(!object(v)||!id(v.id)||!id(v.request_id)||typeof v.title!=='string'||!date(v.created_at))throw Error('Notificação visual inválida.');return v as unknown as VisualNotice;});return {items,total:data.total as number};}
const bucket='tercis-visual-private';
export async function readVisualAsset(client:SupabaseClient,assetId:string):Promise<{asset:VisualAsset;blob:Blob}>{
 const {data,error}=await client.rpc('tercis_visual_asset',{p_id:assetId});if(error)throw error;
 if(!object(data)||data.id!==assetId||typeof data.name!=='string'||typeof data.path!=='string'||!new RegExp('^[0-9a-f-]{36}/'+assetId+'$','i').test(data.path)||!['photo','logo','cad','capture'].includes(String(data.kind))||typeof data.mime!=='string'||!integer(data.size)||typeof data.source!=='string'||typeof data.license!=='string'||typeof data.license_confirmed!=='boolean')throw Error('O ficheiro privado não foi confirmado.');
 const download=await client.storage.from(bucket).download(data.path);if(download.error)throw download.error;if(!download.data||download.data.size!==data.size)throw Error('O ficheiro privado recebido está incompleto.');return {asset:data as unknown as VisualAsset,blob:download.data};
}
export async function uploadVisualAsset(client:SupabaseClient,scope:VisualScope,file:File,kind:VisualAsset['kind'],evidence?:{source:string;license:string;confirmed:boolean}){
 const assetId=crypto.randomUUID(),mime=kind==='cad'?'application/octet-stream':file.type;
 const {data,error}=await client.rpc('tercis_prepare_visual_asset',{...args(scope),p_id:assetId,p_kind:kind,p_name:file.name.slice(0,180),p_mime:mime,p_size:file.size,p_source:evidence?.source??'',p_license:evidence?.license??'',p_confirmed:evidence?.confirmed??false});if(error)throw error;
 if(!object(data)||data.id!==assetId||data.confirmed!==true||typeof data.path!=='string'||!new RegExp('^[0-9a-f-]{36}/'+assetId+'$','i').test(data.path))throw Error('O servidor não autorizou o destino do ficheiro.');
 const upload=await client.storage.from(bucket).upload(data.path,file,{contentType:mime,upsert:false});if(upload.error)throw upload.error;
 const confirmation=await client.rpc('tercis_finish_visual_asset',{p_id:assetId});if(confirmation.error)throw confirmation.error;if(!object(confirmation.data)||confirmation.data.id!==assetId||confirmation.data.ready!==true||confirmation.data.confirmed!==true)throw Error('O servidor não confirmou o ficheiro enviado.');return assetId;
}
export async function prepareVisualPhoto(file:File){
 if(!['image/png','image/jpeg','image/webp'].includes(file.type)||file.size>10485760)throw Error('Utilize PNG, JPEG ou WebP até 10 MB.');const bitmap=await createImageBitmap(file);try{if(bitmap.width*bitmap.height>40000000)throw Error('Imagem demasiado grande.');const scale=Math.min(1,1600/Math.max(bitmap.width,bitmap.height)),canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.round(bitmap.width*scale));canvas.height=Math.max(1,Math.round(bitmap.height*scale));const context=canvas.getContext('2d');if(!context)throw Error('Pré-visualização indisponível.');context.drawImage(bitmap,0,0,canvas.width,canvas.height);const blob=await new Promise<Blob>((resolve,reject)=>canvas.toBlob(value=>value?resolve(value):reject(Error('Não foi possível preparar a imagem.')),'image/png'));return new File([blob],file.name.replace(/\.[^.]*$/,'')+'.png',{type:'image/png'});}finally{bitmap.close();}
}
