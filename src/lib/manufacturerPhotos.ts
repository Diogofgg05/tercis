import type {CatalogItem} from '../types';
import officialPhotos from '../../data/product-photo-display.json';
import unverifiedFamilyPhotos from '../../data/unverified-family-photos.json';

const verifiedPhotos=officialPhotos;
const photoKey=(manufacturer:string,reference:string)=>JSON.stringify([manufacturer.toUpperCase(),reference]);
const photosByReference=new Map(verifiedPhotos.map(photo=>[photoKey(photo.manufacturer,photo.reference),photo]));
const verifiedPaths=new Set(verifiedPhotos.map(photo=>photo.path));
const blockedPaths=new Set(unverifiedFamilyPhotos);
type Photo={url?:string;caption?:string;width?:number;height?:number;verified?:boolean};
export function manufacturerPhoto(item:Pick<CatalogItem,'brand'|'code'|'reference'|'image_url'|'image_caption'>):Photo{
  const reference=(item.reference??'').trim().toUpperCase();
  const editorial=!item.image_url||item.image_url.startsWith('/catalog/verified/')||verifiedPaths.has(item.image_url)||blockedPaths.has(item.image_url)||/^\/catalog\/abb-(?:s20[1-4]-(?:family\.jpg|official\.png|540\.(?:png|jpg))|2cds\w+\.jpg)$/.test(item.image_url);
  if(editorial){
    const photo=photosByReference.get(photoKey(item.brand??'',reference));
    if(photo){
      if(item.code.toUpperCase().startsWith('ABB-')&&item.code.toUpperCase()!=='ABB-'+photo.model)return {caption:'Código e referência divergentes. Fotografia não apresentada.'};
      return {url:photo.path,width:photo.width,height:photo.height,verified:true,caption:`Fotografia verificada: ${photo.manufacturer} ${photo.model} · ${photo.reference}.`};
    }
    return {caption:'Sem fotografia verificada para esta referência.'};
  }
  return {url:item.image_url,caption:item.image_caption};
}
