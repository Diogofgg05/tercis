import {CheckCircle2,Clock3} from 'lucide-react';
import {formatCurrency} from '../calc';
import type {CatalogItem} from '../types';
import {priceReviewState} from '../lib/catalogQuality';
export function CatalogCost({item,demo=false}:{item:CatalogItem;demo?:boolean}){
 const review=priceReviewState(item);const stale=!demo&&(review==='stale'||review==='missing_date');
 return <div className={'catalog-cost-state '+(item.price_pending?'is-pending':stale?'is-stale':'is-confirmed')}>
  <strong>{item.price_pending?'Por confirmar':formatCurrency(item.unit_cost)}</strong>
  <span>{item.price_pending||stale?<Clock3 size={12}/>:<CheckCircle2 size={12}/>} {item.price_pending?'Custo de compra pendente':demo?'Valor ilustrativo':review==='missing_date'?'Data do custo por confirmar':stale?'Custo a rever · mais de 180 dias':'Custo confirmado'}</span>
  {!item.price_pending&&item.price_updated_at&&<time dateTime={item.price_updated_at}>Registado / atualizado a {new Date(item.price_updated_at).toLocaleDateString('pt-PT',{timeZone:'Europe/Lisbon'})}</time>}
 </div>;
}
