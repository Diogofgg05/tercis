import type {SupabaseClient} from '@supabase/supabase-js';

function canonical(value:unknown):string {
 if(Array.isArray(value))return '['+value.map(canonical).join(',')+']';
 if(value&&typeof value==='object')return '{'+Object.entries(value).sort(([a],[b])=>a.localeCompare(b)).map(([k,v])=>JSON.stringify(k)+':'+canonical(v)).join(',')+'}';
 return JSON.stringify(value);
}
/** A stable request ID survives an uncertain response. A PK conflict counts
 * as success only after reading back the exact immutable payload. */
export async function confirmIndustrialWrite(client:Pick<SupabaseClient,'from'>,table:'industrial_cost_records'|'industrial_commercial_rules',payload:Record<string,unknown>){
 const {error}=await client.from(table).insert(payload);
 if(error&&error.code!=='23505')throw error;
 const receipt=await client.from(table).select('*').eq('id',payload.id).single();
 if(receipt.error)throw receipt.error;
 if(!receipt.data||Object.entries(payload).some(([key,value])=>canonical(receipt.data[key])!==canonical(value)))
  throw Error('O servidor não confirmou o conteúdo deste registo. Consulte o histórico antes de repetir.');
 return receipt.data;
}
