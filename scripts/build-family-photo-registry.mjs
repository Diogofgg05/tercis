// Family illustrations are deliberately separate from exact-reference evidence.
// Run after copying the reviewed original assets; never infers unknown variants.
import {readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
const json=async name=>JSON.parse(await readFile('data/'+name+'.json','utf8'));
const rows=(await Promise.all(['reference-details','additional-components','abb-expanded-components'].map(json))).flat();
const exact=[...await json('abb-product-photos'),...await json('vendor-product-photos')];
const legacy=await json('catalog-images');
const newAssets=await json('family-photo-assets');
const dimensions=await json('family-legacy-dimensions');
const groups=new Map();
for(const row of rows.filter(row=>!row.image_url)){
 let asset,family;
 if(row.brand==='ABB'){
  family=/^ABB-(S20[1-4][MP]?)-/.exec(row.code)?.[1];
  asset=exact.find(photo=>photo.manufacturer==='ABB'&&photo.model.startsWith(family+'-'));
 }else{
  asset=legacy.find(photo=>photo.codes.includes(row.code));
  family=row.description.split(' · ')[0];
  if(row.code==='SCH-LC1D09BD'){asset=exact.find(photo=>photo.reference==='LC1D12BD');family='TeSys D';}
  if(row.brand==='Eaton'&&!asset){asset=legacy.find(photo=>photo.path==='/catalog/eaton-276690.jpg');family='DILM';}
  const extra=newAssets.find(photo=>photo.codes.includes(row.code));
  if(extra){asset=extra;family=extra.family;}
 }
 if(!asset)throw Error('Missing reviewed family illustration: '+row.code);
 const key=JSON.stringify([row.brand,family,asset.path]);
 if(!groups.has(key)){
  const bytes=await readFile('public'+asset.path);
  if(!asset.width&&dimensions[asset.path]){[asset.width,asset.height]=dimensions[asset.path];}
  if(!asset.width||!asset.height)throw Error('Missing original dimensions: '+asset.path);
  groups.set(key,{manufacturer:row.brand,family,path:asset.path,source_url:asset.source_url,
   product_url:asset.product_url||row.source_url,source_model:asset.model||asset.source_model||null,
   width:asset.width,height:asset.height,sha256:createHash('sha256').update(bytes).digest('hex'),references:[]});
 }
 groups.get(key).references.push({code:row.code,reference:row.reference});
}
await writeFile('data/family-product-photos.json',JSON.stringify([...groups.values()],null,2)+'\n');
console.log(`${rows.filter(row=>!row.image_url).length} missing photographs covered by ${groups.size} labelled family illustrations`);
