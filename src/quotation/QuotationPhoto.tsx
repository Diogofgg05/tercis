import {useEffect,useState} from 'react';
import {Package} from 'lucide-react';
import type {CatalogItem} from '../types';
import {manufacturerPhoto} from '../lib/manufacturerPhotos';
type Identity=Partial<Pick<CatalogItem,'code'|'reference'|'brand'|'image_url'|'image_caption'>>;
const quotationPhoto=(item:Identity)=>manufacturerPhoto({code:item.code??'',reference:item.reference??'',brand:item.brand??'',image_url:item.image_url,image_caption:item.image_caption});
/** Use the catalog's verified/family rules for quoted references too. */
export function QuotationPhoto({item}:{item:Identity}){
 const photo=quotationPhoto(item),[failed,setFailed]=useState(false);
 useEffect(()=>setFailed(false),[photo.url]);
 return <span className="qs-quotation-photo" title={photo.caption}><span className="qs-option-image">{photo.url&&!failed?<img src={photo.url} alt={photo.caption||'Fotografia do artigo'} loading="lazy" onError={()=>setFailed(true)}/>:<Package size={18} aria-label="Sem fotografia"/>}</span>{photo.family&&photo.url&&!failed&&<small>Imagem de família</small>}</span>;
}
