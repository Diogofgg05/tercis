import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile,stat} from 'node:fs/promises';
import ts from 'typescript';
const json=async name=>JSON.parse(await readFile(new URL('../../data/'+name,import.meta.url),'utf8'));
test('manufacturer expansion exceeds tenfold with unique published references and no invented purchase costs',async()=>{
  const initial=await json('reference-details.json'),additional=await json('additional-components.json'),expanded=await json('abb-expanded-components.json');
  const all=[...initial,...additional,...expanded];
  assert.ok(all.length>=10*(initial.length+additional.length));
  assert.equal(new Set(all.map(r=>r.code)).size,all.length);
  assert.equal(new Set(all.map(r=>r.reference)).size,all.length);
  for(const row of expanded){assert.match(row.code,/^ABB-S20/);assert.match(row.reference,/^2CDS\d{6}R\d{4}$/);assert.equal(new URL(row.source_url).hostname,'library.e.abb.com');assert.match(row.source_url,/#page=\d+$/);assert.ok(row.specifications['Página do catálogo']);assert.equal('unit_cost' in row,false);}
  const provenance=await json('abb-expansion-provenance.json');assert.equal(provenance.total,all.length);assert.ok(provenance.rejected_inconsistent_pairs.length>0);
});
test('ABB photos match the exact reference and markings, never just the pole family',async()=>{
  const source=await readFile(new URL('../../src/lib/manufacturerPhotos.ts',import.meta.url),'utf8');
  const manifest=await json('abb-product-photos.json');
  const shared=await json('unverified-family-photos.json');
  const vendors=await json('vendor-product-photos.json');
  const families=await json('family-product-photos.json');
  const js=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.ESNext}}).outputText.replace(/import officialPhotos from [^;]+;/,'const officialPhotos='+JSON.stringify([...manifest,...vendors])+';').replace(/import vendorPhotos from [^;]+;/,'const vendorPhotos='+JSON.stringify(vendors)+';').replace(/import unverifiedFamilyPhotos from [^;]+;/,'const unverifiedFamilyPhotos='+JSON.stringify(shared)+';').replace(/import familyPhotos from [^;]+;/,'const familyPhotos='+JSON.stringify(families)+';');
  const {manufacturerPhoto}=await import('data:text/javascript;base64,'+Buffer.from(js).toString('base64'));
  for(const entry of manifest){
    const photo=manufacturerPhoto({brand:'ABB',code:'ABB-'+entry.model,reference:entry.reference,image_url:'/catalog/abb-s201-family.jpg'});
    assert.equal(photo.url,entry.path);
    assert.equal(photo.width,entry.width);assert.equal(photo.height,entry.height);
    assert.ok(Math.min(photo.width,photo.height)>=300);
    assert.equal((await stat(new URL('../../public'+photo.url,import.meta.url))).size,entry.bytes);
    assert.ok(photo.caption.includes(entry.model)&&photo.caption.includes(entry.reference));
  }
  const b25=manufacturerPhoto({brand:'ABB',code:'ABB-S201-B25',reference:'2CDS251001R0255',image_url:'/catalog/abb-s201-540.png'});
  assert.equal(b25.url,'/catalog/abb-2cds251001r0255.jpg');assert.ok(!b25.caption.includes('C16'));
  assert.equal(manufacturerPhoto({brand:'ABB',code:'ABB-S201-C16',reference:'2CDS251001R0255',image_url:'/catalog/abb-s201-540.png'}).url,undefined);
  assert.ok(manufacturerPhoto({brand:'ABB',code:'ABB-S201-B32',reference:'2CDS251001R0325',image_url:'/catalog/abb-s201-540.png'}).url?.includes('2cds251001r0325'));
  const illustrated=manufacturerPhoto({brand:'ABB',code:'ABB-S201-D13',reference:'2CDS251001R0131',image_url:'/catalog/abb-s201-540.png'});
  assert.equal(illustrated.family,true);assert.equal(illustrated.verified,false);assert.match(illustrated.caption,/Imagem de família/);
  assert.equal(manufacturerPhoto({brand:'ABB',code:'ABB-S201-C16',reference:'2CDS251001R0325',image_url:'/catalog/verified/2cds251001r0325.png'}).url,undefined);
  assert.equal(manufacturerPhoto({brand:'Hager',code:'HAGER-MBN106',reference:'MBN106',image_url:'/catalog/hager-mbn-family.jpg'}).url,'/catalog/verified/mbn106.webp');
  assert.equal(manufacturerPhoto({brand:'Hager',code:'HAGER-UNKNOWN',reference:'UNKNOWN',image_url:'/catalog/hager-mbn-family.jpg'}).url,undefined);
  assert.equal(manufacturerPhoto({brand:'ABB',code:'ABB-S201-C16',image_url:'https://own.example/photo.jpg'}).url,'https://own.example/photo.jpg');
  assert.equal(manufacturerPhoto({brand:'ABB',code:'ABB-S201-C16',image_url:'/catalog/abb-s201-my-photo.png'}).url,'/catalog/abb-s201-my-photo.png');
  assert.equal(manufacturerPhoto({brand:'ABB',code:'ABB-S201M-C16',image_url:''}).url,undefined);
  for(const entry of vendors){
    const photo=manufacturerPhoto({brand:entry.manufacturer,code:'SCH-'+entry.model,reference:entry.reference,image_url:entry.path});
    assert.equal(photo.url,entry.path);assert.ok(photo.caption.includes(entry.manufacturer));
  }
  const rows=(await Promise.all(['reference-details.json','additional-components.json','abb-expanded-components.json'].map(json))).flat();
  const missing=rows.filter(row=>!row.image_url);assert.equal(missing.length,494);
  for(const row of missing){const photo=manufacturerPhoto(row);assert.ok(photo.url,row.code);assert.equal(photo.family,true);assert.equal(photo.verified,false);assert.match(photo.caption,/Imagem de família/);}
  assert.equal(manufacturerPhoto({...missing[0],reference:'unknown'}).url,undefined);
  assert.equal(manufacturerPhoto({...missing[0],image_url:'https://own.example/family.jpg'}).url,'https://own.example/family.jpg');
});
