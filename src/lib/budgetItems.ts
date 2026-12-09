import type {EditorBudgetItem as BudgetItem,EditorCatalogItem as CatalogItem} from '../types';
import {roundDecimal} from '../domain/decimal';
import {validBudgetNumber} from './budgetNumbers';

export function prepareBudgetItem(component:CatalogItem,form:{quantity:number;margin:number;discount:number;notes:string},pendingCost:string,id:string):BudgetItem{
  let cost=component.unit_cost;
  if(component.price_pending){
    const text=pendingCost.trim().replace(',','.');
    if(!/^\d+(?:\.\d{1,4})?$/.test(text))throw new Error('Indica o custo de compra do produto para o adicionar.');
    cost=Number(text);
  }
  if(!Number.isFinite(cost)||cost<0||cost>999999999)throw new Error('Indica um custo de compra válido.');
  if(!validBudgetNumber('unit_cost',cost))throw new Error('Usa até quatro casas decimais no custo de compra.');
  if(!Number.isFinite(form.quantity)||form.quantity<=0)throw new Error('Indica uma quantidade superior a zero.');
  if(!validBudgetNumber('quantity',form.quantity))throw new Error('Usa até três casas decimais e uma quantidade até 9 999 999,999.');
  if(!Number.isFinite(form.margin)||form.margin<0||!Number.isFinite(form.discount)||form.discount<0||form.discount>100)
    throw new Error('Verifica o acréscimo e o desconto do produto.');
  if(roundDecimal(form.margin,4)!==form.margin||roundDecimal(form.discount,4)!==form.discount)
    throw new Error('Usa até quatro casas decimais no acréscimo e no desconto.');
  if(!validBudgetNumber('margin',form.margin))throw new Error('O acréscimo excede o limite permitido.');
  // A confirmed cost belongs to this quote line. No implicit catalog update.
  return {...component,...form,id,unit_cost:cost,price_pending:false};
}
