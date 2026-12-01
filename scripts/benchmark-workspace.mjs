// CPU-only benchmark with editorial catalog data; no production/API claims.
import {readFile,mkdir,writeFile} from 'node:fs/promises';
import {performance} from 'node:perf_hooks';
import assert from 'node:assert/strict';
import ts from 'typescript';
const json=async file=>JSON.parse(await readFile('data/'+file,'utf8'));
const rows=(await Promise.all(['reference-details.json','additional-components.json','abb-expanded-components.json'].map(json))).flat();
const photos=await json('product-photo-display.json'),blocked=await json('unverified-family-photos.json');
const families=await json('family-product-photos.json');
let source=await readFile('src/lib/manufacturerPhotos.ts','utf8');
source=source.replace(/import officialPhotos from [^;]+;/,'const officialPhotos='+JSON.stringify(photos)+';')
 .replace(/import familyPhotos from [^;]+;/,'const familyPhotos='+JSON.stringify(families)+';')
 .replace(/import unverifiedFamilyPhotos from [^;]+;/,'const unverifiedFamilyPhotos='+JSON.stringify(blocked)+';');
const load=async text=>import('data:text/javascript;base64,'+Buffer.from(ts.transpileModule(text,{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText).toString('base64'));
const indexed=(await load(source)).manufacturerPhoto;
const linear=(await load(source.replace('verifiedPaths.has(item.image_url)','verifiedPhotos.some(p=>p.path===item.image_url)')
 .replace('blockedPaths.has(item.image_url)','unverifiedFamilyPhotos.includes(item.image_url)')
 .replace("photosByReference.get(photoKey(item.brand??'',reference))","verifiedPhotos.find(p=>p.manufacturer.toUpperCase()===item.brand?.toUpperCase()&&p.reference===reference)"))).manufacturerPhoto;
for(const row of rows)assert.deepEqual(indexed(row),linear(row),'Photo resolution changed: '+row.code);
function measure(fn){
 const samples=[];let resolved=0;
 for(let sample=0;sample<9;sample++){
  const start=performance.now();
  for(let repeat=0;repeat<30;repeat++)for(const row of rows)if(fn(row).url)resolved++;
  samples.push(performance.now()-start);
 }
 samples.sort((a,b)=>a-b);
 return {medianMs:Number(samples[4].toFixed(3)),lookupsPerSample:rows.length*30,resolved};
}
// Warm both implementations before timing.
for(const row of rows){indexed(row);linear(row);}
const before=measure(linear),after=measure(indexed);
assert.equal(before.resolved,after.resolved);
const result={environment:'local Node.js CPU, editorial catalog; not production latency',generatedAt:new Date().toISOString(),records:rows.length,verifiedPhotos:photos.length,samples:9,before,after,speedup:Number((before.medianMs/after.medianMs).toFixed(2)),allOutputsEquivalent:true};
await mkdir('.tools.local/performance',{recursive:true});
await writeFile('.tools.local/performance/catalog-lookup.json',JSON.stringify(result,null,2)+'\n');
console.log(JSON.stringify(result,null,2));
