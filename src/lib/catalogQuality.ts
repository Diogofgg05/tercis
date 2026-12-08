import type {CatalogItem} from '../types';
export const PRICE_REVIEW_DAYS=180;
export function priceReviewState(item:Pick<CatalogItem,'price_pending'|'price_updated_at'>,today=new Date()):'pending'|'missing_date'|'stale'|'current'{
 if(item.price_pending)return 'pending';
 const time=Date.parse(item.price_updated_at||'');if(!Number.isFinite(time))return 'missing_date';
 const date=today.toLocaleDateString('sv-SE',{timeZone:'Europe/Lisbon'}),priceDate=new Date(time).toLocaleDateString('sv-SE',{timeZone:'Europe/Lisbon'});
 return (Date.parse(date)-Date.parse(priceDate))/86400000>PRICE_REVIEW_DAYS?'stale':'current';
}
export function needsVariantReview(item:Pick<CatalogItem,'description'|'reference'>){return !item.reference?.trim()||/a configurar|família|a definir|a confirmar/i.test(item.description||'');}
export function technicalHighlights(item:Pick<CatalogItem,'specifications'>){return Object.entries(item.specifications||{}).filter(([key,value])=>key.trim()&&String(value).trim()).slice(0,4);}
