import type {CommercialDocument} from '../types';
import type {supabase} from './supabase';

export const COMMERCIAL_FIELDS = ['issuer_name','issuer_tax_id','issuer_address','issuer_email','payment_terms','public_notes'] as const;
export type OrganizationCommercialProfile = {id:string;name:string;document:CommercialDocument;available:boolean};

export function commercialDocument(value:unknown):CommercialDocument {
  if(!value||typeof value!=='object'||Array.isArray(value))return {};
  const source=value as Record<string,unknown>;
  return Object.fromEntries(COMMERCIAL_FIELDS.filter(key=>typeof source[key]==='string')
    .map(key=>[key,(source[key] as string).slice(0,4000)]));
}

/** Empty strings are intentional edits; defaults only fill absent fields. */
export function withIssuerDefaults(current:CommercialDocument|undefined,defaults:CommercialDocument):CommercialDocument {
  const result={...current};
  for(const key of COMMERCIAL_FIELDS)if(result[key]===undefined&&defaults[key])result[key]=defaults[key];
  return result;
}

export async function readOrganizationCommercial(client:Pick<typeof supabase,'from'>,id:string):Promise<OrganizationCommercialProfile> {
  let response=await client.from('organizations').select('id,name,commercial_document').eq('id',id).single();
  let available=true;
  // Older installations can still supply the real organization name.
  if(response.error&&['42703','PGRST204'].includes(response.error.code)){
    available=false;
    response=await client.from('organizations').select('id,name').eq('id',id).single();
  }
  if(response.error)throw response.error;
  if(!response.data||response.data.id!==id||typeof response.data.name!=='string')throw new Error('Não foi possível confirmar a empresa emitente.');
  const document=commercialDocument(response.data.commercial_document);
  return {id,name:response.data.name,document:{...document,issuer_name:document.issuer_name||response.data.name},available};
}
