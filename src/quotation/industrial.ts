import type {EditorBudget,EditorBudgetItem,QuoteGroupKind} from '../types';
import {validBudgetNumber} from '../lib/budgetNumbers';
import {priceLine} from '../../supabase/functions/_shared/decimal';
import {emptyStudio,MAX_QUOTE_ITEMS,validateStudio,groupKinds} from './studio';
import {normaliseEditorBudget} from '../lib/budgetValidation';

export type IndustrialCost={id:string;brand?:string;catalog_item_id?:string|null;supersedes?:string|null;revision:number;kind:'supplier'|'service';reference:string;description:string;supplier:string;category:Exclude<QuoteGroupKind,'unclassified'>;specialty:string;responsible:string;unit:string;unit_cost:number;sale_rate:number|null;discount:number;minimum_quantity:number;tiers:{quantity:number;unit_cost:number}[];lead_days:number|null;valid_from:string;valid_until:string;freight:number|null};

export function supplierUnitCost(record:IndustrialCost,quantity:number):number {
 if(!validBudgetNumber('quantity',quantity)||quantity<record.minimum_quantity)throw Error('Quantidade inferior ao mínimo da oferta.');
 const tier=[...record.tiers].reverse().find(t=>quantity>=t.quantity);
 return priceLine(tier?.unit_cost??record.unit_cost,0,record.discount,1).finalPrice;
}
export function costRecordCurrent(record:IndustrialCost,today:string):boolean{return today>=record.valid_from&&today<=record.valid_until;}

/** A service has one hours line. Supplier freight is explicit and unique; no
 * implicit freight allocation or separate addition of panel hours. */
export function insertIndustrialCost(budget:EditorBudget,record:IndustrialCost,quantity:number,withFreight:boolean,today:string,newId=()=>crypto.randomUUID()):EditorBudget {
 if(!costRecordCurrent(record,today))throw Error('Preço fora da validade. Obtenha uma nova oferta/taxa.');
 const unit_cost=supplierUnitCost(record,quantity);
 const freight=withFreight&&record.kind==='supplier'&&record.freight!==null&&record.freight>0&&!budget.items.some(i=>i.cost_source?.id===record.id&&i.cost_source.kind==='freight');
 if(budget.items.length+1+Number(freight)>MAX_QUOTE_ITEMS)throw Error('Limite de 5000 artigos atingido.');
 const s=budget.studio??emptyStudio();const groups=[...s.groups],assignments={...s.assignments};
 function group(kind:QuoteGroupKind){let found=groups.find(g=>g.kind===kind);if(!found){if(groups.length>=100)throw Error('Limite de 100 grupos atingido.');found={id:newId(),name:groupKinds[kind],kind};groups.push(found);}return found.id;}
 const lines:EditorBudgetItem[]=[{id:newId(),code:record.reference,reference:record.reference,brand:record.brand??'',description:record.description,category:record.category,unit:record.unit,quantity,unit_cost,unit_sale:record.kind==='service'?record.sale_rate:null,margin:0,discount:0,price_pending:false,cost_source:{id:record.id,kind:record.kind,snapshot:{...record}},notes:[record.specialty,record.responsible].filter(Boolean).join(' · ')}];
 assignments[lines[0].id]=group(record.category);
 if(freight){const id=newId();lines.push({id,code:record.reference+'-F',description:'Transporte de materiais',unit:'un',quantity:1,unit_cost:record.freight!,margin:0,discount:0,price_pending:false,cost_source:{id:record.id,kind:'freight'}});assignments[id]=group('transport');}
 const result=normaliseEditorBudget({...budget,items:[...budget.items,...lines],studio:{...s,groups,assignments}});
 validateStudio(result.studio!,result.items,result.panels);return result;
}

export function updateIndustrialQuantity(item:EditorBudgetItem,quantity:number):EditorBudgetItem {
 if(!item.cost_source)return {...item,quantity};
 if(item.cost_source.kind==='freight'){if(quantity!==1)throw Error('O transporte de uma oferta é uma única linha de quantidade 1.');return {...item,quantity};}
 const record=item.cost_source.snapshot as IndustrialCost|undefined;
 if(!record||!Array.isArray(record.tiers))return {...item,quantity,price_pending:true};
 return {...item,quantity,unit_cost:supplierUnitCost(record,quantity),price_pending:false};
}
