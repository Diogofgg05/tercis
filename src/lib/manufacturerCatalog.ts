import type {SupabaseClient} from '@supabase/supabase-js';

export type ManufacturerReference={code:string;description:string;reference:string;brand:string;category:string;sector:string;unit:string;source_url:string;specifications:Record<string,string>;image_url:string;image_caption:string};
const normalizedCode=(code:string)=>code.trim().toLocaleLowerCase('pt-PT');
/** Read every active code in the authorized tenant, respecting lower API row caps. */
export async function prepareManufacturerBatch(client:SupabaseClient,organizationId:string,userId:string,references:ManufacturerReference[],count:number|null=500){
  if(!organizationId||!userId||count!==null&&(!Number.isSafeInteger(count)||count<1||count>500))throw new Error('Contexto ou tamanho de importação inválido.');
  const codes=new Set<string>();let cursor:string|null=null;
  for(;;){
    let query=client.from('custom_catalog_items').select('id,code').eq('organization_id',organizationId).eq('active',true).order('id').limit(100);
    if(cursor)query=query.gt('id',cursor);
    const {data,error}=await query;if(error)throw error;
    if(!Array.isArray(data))throw new Error('Resposta inválida ao verificar artigos existentes.');
    if(!data.length)break;
    for(const item of data){if(typeof item.code!=='string')throw new Error('Código existente inválido.');codes.add(normalizedCode(item.code));}
    const next=data[data.length-1]?.id;if(typeof next!=='string'||next===cursor)throw new Error('A leitura do catálogo não avançou.');cursor=next;
  }
  const rows=[];
  for(const reference of references){
    const key=normalizedCode(reference.code);if(codes.has(key))continue;
    codes.add(key);rows.push({...reference,unit_cost:0,price_pending:true,organization_id:organizationId,created_by:userId,supplier:reference.brand});
    if(rows.length===(count??500))break;
  }
  if(count!==null&&rows.length<count)throw new Error(`Só existem ${rows.length} referências novas disponíveis; o lote de ${count} não foi preparado.`);
  return rows;
}
export async function registerManufacturerBatch(client:SupabaseClient,rows:Awaited<ReturnType<typeof prepareManufacturerBatch>>){
  if(!rows.length||rows.length>500)throw new Error('Lote inválido.');
  const owner=rows[0];
  if(!owner.organization_id||!owner.created_by||rows.some(row=>row.organization_id!==owner.organization_id||row.created_by!==owner.created_by||row.price_pending!==true||row.unit_cost!==0))throw new Error('O lote mistura contextos ou custos não confirmados.');
  // One PostgreSQL INSERT is atomic. A concurrent duplicate rejects the entire batch.
  // Existing costs, images and user data are never upserted or overwritten.
  const {data,error}=await client.from('custom_catalog_items').insert(rows).select('id,code');
  if(error)throw error;
  const savedCodes=new Set(Array.isArray(data)?data.map(row=>row.code):[]);
  if(!Array.isArray(data)||data.length!==rows.length||data.some(row=>typeof row.id!=='string'||!row.id)||new Set(data.map(row=>row.id)).size!==rows.length||rows.some(row=>!savedCodes.has(row.code)))
    throw new Error('O servidor não confirmou todos os artigos. Atualiza o catálogo antes de repetir.');
  return data.length;
}
