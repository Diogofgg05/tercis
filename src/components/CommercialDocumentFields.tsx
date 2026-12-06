import {Input,Textarea} from './Input';
import type {CommercialDocument} from '../types';
import {FormField,FormGrid,FormSection} from './FormLayout';
import {Building2,FileText,RotateCcw} from 'lucide-react';

const fields:{key:keyof CommercialDocument;label:string;placeholder:string;type?:'email';size?:'xs'|'sm'|'md'|'lg'|'full'}[]=[
  {key:'issuer_name',label:'Nome legal do emitente',placeholder:'Nome da empresa'},
  {key:'issuer_tax_id',label:'NIF / VAT do emitente',placeholder:'NIF / VAT',size:'sm'},
  {key:'issuer_address',label:'Morada do emitente',placeholder:'Rua, código postal e localidade'},
  {key:'issuer_email',label:'Email do emitente',placeholder:'geral@empresa.pt',type:'email'},
  {key:'payment_terms',label:'Condições de pagamento',placeholder:'Ex.: 30 dias após emissão'},
  {key:'title',label:'Título do documento',placeholder:'Orçamento'},
  {key:'scope',label:'Âmbito dos trabalhos',placeholder:'Trabalhos incluídos'},
  {key:'exclusions',label:'Exclusões',placeholder:'Trabalhos não incluídos'},
  {key:'delivery_terms',label:'Condições de entrega',placeholder:'Prazo e local a acordar'},
  {key:'warranty',label:'Garantia comercial',placeholder:'Condições de garantia aplicáveis'},
  {key:'public_notes',label:'Notas públicas da proposta',placeholder:'Ex.: Prazo de entrega a acordar'},
];

export function CommercialDocumentInputs({value,onChange,disabled=false,errors={}}:{value:CommercialDocument;onChange:(value:CommercialDocument)=>void;disabled?:boolean;errors?:Record<string,string>}){
  return <FormGrid>
      {fields.map(({key,label,placeholder,type,size})=><FormField key={key} size={size??(['issuer_address','public_notes','scope','exclusions','delivery_terms','warranty'].includes(key)?'full':'lg')} label={label} field={'commercial_document.'+key} error={errors['commercial_document.'+key]}>
        {['public_notes','scope','exclusions','delivery_terms','warranty'].includes(key)?<Textarea rows={3} disabled={disabled} maxLength={4000} placeholder={placeholder} value={value[key]??''} onChange={event=>onChange({...value,[key]:event.target.value})}/>:<Input type={type??'text'} className="tercis-input" disabled={disabled} maxLength={key==='title'?120:4000} placeholder={placeholder}
          value={value[key]??''} onChange={event=>onChange({...value,[key]:event.target.value})}/>}
      </FormField>)}
    </FormGrid>;
}
export function CommercialDocumentFields({value,onChange,sourceName,onUseDefaults,errors}:{value:CommercialDocument;onChange:(value:CommercialDocument)=>void;sourceName?:string;onUseDefaults?:()=>void;errors?:Record<string,string>}) {
  return <FormSection className="quote-editor-card quote-commercial-fields" title="Documento comercial público"
    description="Identificação e condições que aparecem na proposta enviada ao cliente.">
    <span className="quote-card-icon" aria-hidden="true"><FileText size={17}/></span>
    <CommercialDocumentInputs value={value} onChange={onChange} errors={errors}/>
    {sourceName&&<div className="quote-issuer-source"><span><Building2 size={14}/> Dados da empresa · {sourceName}</span>{onUseDefaults&&<button type="button" onClick={onUseDefaults}><RotateCcw size={13}/> Usar dados da empresa</button>}</div>}
  </FormSection>;
}
export function CommercialDocumentDetails({value}:{value?:CommercialDocument}) {
  if(!value||!Object.values(value).some(text=>text?.trim()))return null;
  return <section className="space-y-2 text-sm whitespace-pre-wrap" aria-label="Dados comerciais"><strong>{value.issuer_name}</strong><p>{value.issuer_tax_id&&'NIF / VAT '+value.issuer_tax_id}</p><p>{value.issuer_address}</p><p>{value.issuer_email}</p>{value.payment_terms&&<div><strong>Condições de pagamento</strong><p>{value.payment_terms}</p></div>}{([['scope','Âmbito dos trabalhos'],['exclusions','Exclusões'],['delivery_terms','Condições de entrega'],['warranty','Garantia comercial']] as const).map(([key,title])=>value[key]?<div key={key}><strong>{title}</strong><p>{value[key]}</p></div>:null)}{value.public_notes&&<div><strong>Notas públicas</strong><p>{value.public_notes}</p></div>}</section>;
}
