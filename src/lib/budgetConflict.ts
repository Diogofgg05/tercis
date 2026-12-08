import {pruneCommercial} from '../../supabase/functions/_shared/commercial';
import type {Budget} from '../types';
import {pruneStudio} from '../quotation/studio';
export const conflictFields=[
 ['commercial_config','Composição comercial'],['name','Referência / assunto'],['company_id','Cliente'],['assigned_to','Responsável'],['sector','Setor'],
 ['date','Data de emissão'],['valid_until','Validade'],['client_contact','Contacto'],['client_email','Email do cliente'],
 ['include_tax','Incluir IVA'],['tax_rate','Taxa de IVA'],['notes','Notas internas'],['commercial_document','Documento comercial'],['panels','Quadros e números de série'],['items','Artigos e serviços'],['studio','Grupos e configurações'],
] as const;
export type ConflictField=typeof conflictFields[number][0];
export function mergeBudgetConflict(local:Budget,remote:Budget,keepLocal:ConflictField[]):Budget{
 if(local.id!==remote.id||local.organization_id!==remote.organization_id)throw new Error('Os documentos não pertencem à mesma proposta.');
 const allowed=new Set<string>(conflictFields.map(([key])=>key));
 const merged={...remote};
 for(const field of keepLocal){if(!allowed.has(field))throw new Error('Campo de comparação inválido.');Object.assign(merged,{[field]:local[field]});}
 // Items, panels and metadata can be selected independently. Retain all valid
 // choices, but never persist dangling links to a discarded revision's lines.
 if(merged.studio)merged.studio=pruneStudio(merged.studio,merged.items??[],merged.panels);
 merged.commercial_config=pruneCommercial(merged.commercial_config,merged.items??[]);
 return merged;
}
