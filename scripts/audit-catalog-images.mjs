// Read-only audit of reference/photograph associations, not an OCR certification.
import {readFile,access,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
const json=async file=>JSON.parse(await readFile('data/'+file,'utf8'));
const rows=(await Promise.all(['reference-details.json','additional-components.json','abb-expanded-components.json'].map(json))).flat();
const verified=[...await json('abb-product-photos.json'),...await json('vendor-product-photos.json')],blocked=new Set(await json('unverified-family-photos.json'));
const issues=[],paths=new Map();
const display=await json('product-photo-display.json');
const families=await json('family-product-photos.json'),familyKeys=new Set();
for(const photo of families){
 const data=await readFile('public'+photo.path);
 if(createHash('sha256').update(data).digest('hex')!==photo.sha256)issues.push({path:photo.path,issue:'Family illustration checksum changed'});
 if(!photo.family||!photo.source_url.startsWith('https://')||!photo.product_url.startsWith('https://')||!photo.width||!photo.height)issues.push({path:photo.path,issue:'Missing family illustration provenance'});
 for(const ref of photo.references){
  const key=JSON.stringify([photo.manufacturer,ref.code,ref.reference]);
  if(familyKeys.has(key)||!rows.some(row=>row.brand===photo.manufacturer&&row.code===ref.code&&row.reference===ref.reference&&!row.image_url))issues.push({code:ref.code,issue:'Invalid or duplicate family association'});
  familyKeys.add(key);
 }
}
const expectedDisplay=verified.map(({path,manufacturer,reference,model,width,height})=>({path,manufacturer,reference,model,width,height}));
if(JSON.stringify(display)!==JSON.stringify(expectedDisplay))issues.push({issue:'Compact display registry differs from verified provenance'});
for(const [filename,delimiter] of [['expanded_catalog.sql','components'],['catalog_enrichment.sql','details']]){
 const sql=await readFile('supabase/seeds/'+filename,'utf8');
 const payload=sql.split('$'+delimiter+'$')[1];
 for(const row of JSON.parse(payload)){
  const source=rows.find(r=>r.code===row.code);
  if(!source||source.image_url!==row.image_url||source.image_caption!==row.image_caption)issues.push({code:row.code,issue:'Seed photo metadata differs from audited catalog',file:filename});
 }
}
for(const row of rows){
 const model=/^ABB-S20([1-4])(M|P)?-([BCD])([0-9.]+)$/.exec(row.code);
 if(model){
  const current={'0.5':'098','1.6':'097'}[model[4]]??String(Number(model[4])).padStart(3,'0');
  const expected='2CDS'+({M:'27',P:'28'}[model[2]]??'25')+model[1]+'001R'+current+({B:'5',C:'4',D:'1'}[model[3]]);
  if(expected!==row.reference)issues.push({code:row.code,issue:'Model and ordering reference disagree',expected,actual:row.reference});
 }
 if(!row.image_url)continue;
 if(blocked.has(row.image_url)&&!verified.some(p=>p.path===row.image_url&&p.reference===row.reference))issues.push({code:row.code,issue:'Unverified family photo remains assigned'});
 const prior=paths.get(row.image_url);if(prior&&prior!==row.reference)issues.push({code:row.code,issue:'Marked photo shared between different references'});paths.set(row.image_url,row.reference);
 try{await access('public'+row.image_url);}catch{issues.push({code:row.code,issue:'Missing local photo'});}
 const photo=verified.find(p=>p.path===row.image_url);
 if(photo&&(photo.reference!==row.reference||photo.manufacturer!==row.brand||(photo.manufacturer==='ABB'&&row.code!=='ABB-'+photo.model)))issues.push({code:row.code,issue:'Exact reference or model does not match verified photo'});
}
for(const photo of verified){
 const data=await readFile('public'+photo.path);
 if(createHash('sha256').update(data).digest('hex')!==photo.sha256)issues.push({path:photo.path,issue:'Original photograph checksum changed'});
 const normalize=value=>decodeURIComponent(value).toUpperCase().replace(/[^A-Z0-9]/g,'');
 if(!normalize(photo.product_url).includes(normalize(photo.reference))||photo.verified_marking!==photo.model.split('-').at(-1))issues.push({path:photo.path,issue:'Missing exact reference or checked marking provenance'});
}
const exactRows=rows.filter(row=>verified.some(photo=>photo.path===row.image_url&&photo.reference===row.reference&&photo.manufacturer===row.brand));
const familyIllustrated=rows.filter(row=>!row.image_url&&familyKeys.has(JSON.stringify([row.brand,row.code,row.reference]))).length;
const report={records:rows.length,illustrated:rows.filter(r=>r.image_url).length+familyIllustrated,withoutPhoto:rows.filter(r=>!r.image_url).length-familyIllustrated,familyIllustrated,withoutVerifiedPhoto:rows.length-exactRows.length,legacyIllustrated:rows.filter(r=>r.image_url).length-exactRows.length,exactPhotosVerified:verified.length,blockedFamilyPaths:blocked.size,issues,limits:['Family illustrations are explicitly labelled and do not certify an exact variant.','Remaining unique legacy images are not automatically certified by this audit.','No OCR verification of all photographs or production data is performed.']};
const i=process.argv.indexOf('--report');if(i>=0)await writeFile(process.argv[i+1],JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify(report,null,2));if(issues.length)process.exitCode=1;
