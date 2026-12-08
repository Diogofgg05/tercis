import type {SupabaseClient} from '@supabase/supabase-js';
import type {Company} from '../types';
export type CompanyDuplicate=Company&{matched_tax:boolean;matched_email:boolean};
export const normalizeTax=(value:string)=>value.toUpperCase().replace(/[^A-Z0-9]/g,'').replace(/^PT(?=\d{9}$)/,'');
export const normalizeEmail=(value:string)=>value.trim().toLocaleLowerCase('pt-PT');
export async function findCompanyDuplicates(client:Pick<SupabaseClient,'rpc'>,taxId:string,email:string,excludeId?:string):Promise<CompanyDuplicate[]>{
 if(!normalizeTax(taxId)&&!normalizeEmail(email))return [];
 const {data,error}=await client.rpc('tercis_company_duplicate_matches',{p_tax_id:taxId,p_email:email,p_exclude_id:excludeId??null});
 if(error)throw new Error('Não foi possível verificar clientes repetidos. Tente novamente antes de guardar.');
 if(!Array.isArray(data)||data.some(row=>!row||typeof row.id!=='string'||typeof row.name!=='string'||typeof row.matched_tax!=='boolean'||typeof row.matched_email!=='boolean'||!(row.matched_tax||row.matched_email)))throw new Error('O servidor não confirmou a verificação de clientes repetidos.');
 return data;
}
