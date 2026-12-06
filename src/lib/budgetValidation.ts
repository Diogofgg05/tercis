import {commercialPrice} from '../../supabase/functions/_shared/commercial';
import {grandTotal,totalWithTax} from '../calc';
import {projectCommercial,validateCommercial} from '../../supabase/functions/_shared/commercial';
import type {Budget,EditorBudget} from '../types';
import {panelIssues} from './budgetPanels';
import {roundDecimal} from '../domain/decimal';
import {validateStudio} from '../quotation/studio';
import {validBudgetNumber} from './budgetNumbers';
export type BudgetIssue={field:string;message:string;section:'info'|'items';itemId?:string};
export const commercialRequirements=[
  {key:'issuer_name',label:'Nome legal do emitente'},
  {key:'issuer_tax_id',label:'NIF / VAT do emitente'},
  {key:'issuer_address',label:'Morada do emitente'},
  {key:'payment_terms',label:'Condições de pagamento'},
] as const;
export function validateBudget(b:Budget,submission=false):BudgetIssue[]{
 const issues:BudgetIssue[]=[];
 const add=(field:string,message:string,section:'info'|'items'='info',itemId?:string)=>issues.push({field,message,section,itemId});
 if((b.items?.length??0)>5000)add('items','A proposta admite no máximo 5000 linhas.','items');
 if(!b.name.trim())add('name','Indique a referência / assunto da proposta.');
 if(!b.date)add('date','Indique a data de emissão.');
 if(!b.valid_until||Boolean(b.date&&b.valid_until<b.date))add('valid_until','A validade deve ser igual ou posterior à emissão.');
 if(b.tax_rate!=null&&(!Number.isFinite(b.tax_rate)||b.tax_rate<0||b.tax_rate>100))add('tax_rate','A taxa de IVA deve estar entre 0 e 100%.');
 else if(b.tax_rate!=null&&!validBudgetNumber('tax_rate',b.tax_rate))add('tax_rate','Use até duas casas decimais na taxa de IVA.');
 if(b.commercial_config){try{validateCommercial(b.commercial_config,new Set((b.items??[]).flatMap(i=>i.id?[i.id]:[])));}catch(cause){add('commercial_config',cause instanceof Error?cause.message:'Composição inválida.','items');}}
 if(b.studio){try{validateStudio(b.studio,b.items??[],b.panels);}catch(cause){add('studio',cause instanceof Error?cause.message:'Verifique os grupos e configurações.','items');}}
 for(const issue of panelIssues(b.panels,submission))add('panel-'+issue.id,issue.message);
 if(submission){
  if(!b.company_id)add('company_id','Associe um cliente antes de submeter a proposta.');
  if(!b.items?.length)add('items','Adicione pelo menos um artigo ou serviço.','items');
  for(const {key,label} of commercialRequirements)if(!b.commercial_document?.[key]?.trim())add('commercial_document.'+key,`Preencha: ${label}.`);
 }
 const email=b.commercial_document?.issuer_email?.trim();
 if(email&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))add('commercial_document.issuer_email','Indique um email válido para o emitente.');
 (b.items||[]).forEach((item,index)=>{
  const title=`Artigo ${index+1}`;
  const priced=commercialPrice({...item,global_markup:b.commercial_config?.markup??item.global_markup,global_discount:b.commercial_config?.discount??item.global_discount});
  if(![priced.pvp,priced.finalPrice,priced.subtotal].every(Number.isFinite))add('unit_cost',`${title}: valor calculado não representável sem perda de precisão.`,'items',item.id);
  if(!item.description?.trim())add('description',`${title}: indique a descrição.`,'items',item.id);
  if(!Number.isFinite(item.quantity)||item.quantity<=0)add('quantity',`${title}: a quantidade deve ser maior que zero.`,'items',item.id);
  else if(!validBudgetNumber('quantity',item.quantity))add('quantity',`${title}: use até três casas decimais e uma quantidade até 9 999 999,999.`,'items',item.id);
  if(item.price_pending||!Number.isFinite(item.unit_cost??item.unit_price)||Number(item.unit_cost??item.unit_price)<0)add('unit_cost',`${title}: confirme um custo de compra válido.`,'items',item.id);
  else if(!validBudgetNumber('unit_cost',Number(item.unit_cost??item.unit_price)))add('unit_cost',`${title}: use até quatro casas decimais e um custo até 9 999 999 999,9999 €.`,'items',item.id);
  if(item.unit_sale!=null&&!validBudgetNumber('unit_cost',item.unit_sale))add('unit_sale',`${title}: preço de venda base inválido.`,'items',item.id);
  if(!Number.isFinite(item.margin??0)||Number(item.margin??0)<0)add('margin',`${title}: o acréscimo não pode ser negativo.`,'items',item.id);
  else if(Number(item.margin??0)>999999.9999)add('margin',`${title}: o acréscimo excede o limite permitido.`,'items',item.id);
  if(!Number.isFinite(item.discount??0)||Number(item.discount??0)<0||Number(item.discount??0)>100)add('discount',`${title}: o desconto deve estar entre 0 e 100%.`,'items',item.id);
  for(const field of ['margin','discount'] as const){
   const value=item[field]??0;
   if(Number.isFinite(value)&&roundDecimal(value,4)!==value)add(field,`${title}: use até quatro casas decimais na percentagem.`,'items',item.id);
  }
 });
 try{if(!Number.isFinite(grandTotal(projectCommercial(b.items??[],b.commercial_config)))||!Number.isFinite(totalWithTax({...b,include_tax:!!b.include_tax,tax_rate:b.tax_rate??23},projectCommercial(b.items??[],b.commercial_config))))add('total','O total excede a precisão monetária suportada.','items');}catch{/* Composition errors are already reported above. */}
 return issues;
}
export function normaliseEditorBudget(source:Budget):EditorBudget{
 const normalized={...source,date:typeof source.date==='string'?source.date.slice(0,10):'',valid_until:typeof source.valid_until==='string'?source.valid_until.slice(0,10):'',items:(source.items||[]).map(item=>({...item,price_pending:item.price_pending??(item.unit_cost==null&&item.unit_price==null),id:item.id||crypto.randomUUID(),code:item.code||'',description:item.description||'',unit:item.unit||'un',unit_cost:item.unit_cost??item.unit_price??0,quantity:item.quantity??1,margin:item.margin??0,discount:item.discount??0,notes:item.notes||''}))};
 return {...normalized,items:projectCommercial(normalized.items,source.commercial_config)};
}
