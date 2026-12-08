// Run with TERCIS_PGLITE_MODULE pointing to an installed PGlite module.
import {readFile,readdir} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
if(!process.env.TERCIS_PGLITE_MODULE)throw new Error('Set TERCIS_PGLITE_MODULE to the local PGlite module path');
const {PGlite}=await import(pathToFileURL(process.env.TERCIS_PGLITE_MODULE).href);
const db=new PGlite();
try{
 await db.exec(await readFile('tests/sql/bootstrap.sql','utf8'));
 for(const file of (await readdir('supabase/migrations')).filter(f=>f.endsWith('.sql')).sort())await db.exec(await readFile('supabase/migrations/'+file,'utf8'));
 const manifest=JSON.parse(await readFile('data/abb-product-photos.json','utf8'));
 await db.exec("INSERT INTO auth.users(id,email,raw_user_meta_data) VALUES('62000000-0000-4000-8000-000000000001','photo-test@example.test','{}'); UPDATE public.profiles SET active=true,role='company_admin',organization_id='00000000-0000-4000-8000-000000000900' WHERE id='62000000-0000-4000-8000-000000000001';");
 for(const [code,reference,url] of [['ABB-S201-B32','2CDS251001R0325',''],['ABB-S204-C16','2CDS254001R0164',''],['ABB-S201-C16','2CDS251001R0164','https://own.example/photo.jpg'],['ABB-S201-D13','2CDS251001R0131','']]){
  await db.query("INSERT INTO public.custom_catalog_items(code,description,reference,brand,image_url,unit_cost,price_pending,organization_id,created_by) VALUES($1,$1,$2,'ABB',$3,77.12,false,'00000000-0000-4000-8000-000000000900','62000000-0000-4000-8000-000000000001')",[code,reference,url]);
 }
 const sql=await readFile('.tools.local/sync-reviewed-catalog-photos.sql','utf8');
 await db.exec(sql);await db.exec(sql);
 const rows=(await db.query('SELECT code,reference,image_url,unit_cost,price_pending FROM public.custom_catalog_items')).rows;
 for(const code of ['ABB-S201-B32','ABB-S204-C16'])assert.equal(rows.find(r=>r.code===code).image_url,manifest.find(p=>'ABB-'+p.model===code).path);
 assert.equal(rows.find(r=>r.code==='ABB-S201-C16').image_url,'https://own.example/photo.jpg');
 assert.equal(rows.find(r=>r.code==='ABB-S201-D13').image_url,'');
 assert.equal(rows.length,4);assert.ok(rows.every(r=>Number(r.unit_cost)===77.12&&!r.price_pending));
 console.log('PASS: reviewed photo sync twice; exact references, custom photo, unverified placeholder, costs and row count preserved');
}finally{await db.close();}
