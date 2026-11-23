import type {CommercialDocument} from '../types';
export function CommercialDocumentFields({value,onChange}:{value:CommercialDocument;onChange:(value:CommercialDocument)=>void}) {
  const fields:[keyof CommercialDocument,string][]=[['issuer_name','Nome legal do emitente'],['issuer_tax_id','NIF / VAT do emitente'],['issuer_address','Morada do emitente'],['issuer_email','Email do emitente'],['payment_terms','Condições de pagamento'],['public_notes','Notas públicas da proposta']];
  return <section className="space-y-3"><h3 className="font-semibold">Documento comercial público</h3><p className="text-xs text-slate-500">Estes dados ficam registados na versão enviada e aparecem no documento do cliente. Confirma a identidade legal do emitente.</p><div className="grid sm:grid-cols-2 gap-3">{fields.map(([key,label])=><label key={key} className="text-xs font-semibold">{label}<textarea className="tercis-input mt-1" maxLength={4000} rows={key==='public_notes'?3:2} value={value[key]??''} onChange={e=>onChange({...value,[key]:e.target.value})}/></label>)}</div></section>;
}
export function CommercialDocumentDetails({value}:{value?:CommercialDocument}) {
  if(!value)return null;
  return <section className="space-y-2 text-sm whitespace-pre-wrap" aria-label="Dados comerciais"><strong>{value.issuer_name}</strong><p>{value.issuer_tax_id&&'NIF / VAT '+value.issuer_tax_id}</p><p>{value.issuer_address}</p><p>{value.issuer_email}</p>{value.payment_terms&&<div><strong>Condições de pagamento</strong><p>{value.payment_terms}</p></div>}{value.public_notes&&<div><strong>Notas públicas</strong><p>{value.public_notes}</p></div>}</section>;
}
