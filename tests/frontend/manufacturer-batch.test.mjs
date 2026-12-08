import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import ts from 'typescript';
import {createClient} from '@supabase/supabase-js';
const source=await readFile(new URL('../../src/lib/manufacturerCatalog.ts',import.meta.url),'utf8');
const code=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText;
const {prepareManufacturerBatch,registerManufacturerBatch}=await import('data:text/javascript;base64,'+Buffer.from(code).toString('base64'));
const load=async name=>JSON.parse(await readFile(new URL('../../data/'+name,import.meta.url),'utf8'));
const original=[...await load('reference-details.json'),...await load('additional-components.json')];
const references=[...original,...await load('abb-expanded-components.json')];
function backend({conflict=false,malformed=false}={}){
 const rows=original.map((r,i)=>({...r,id:'existing-'+String(i).padStart(5,'0'),organization_id:'tenant',created_by:'actor',active:true,unit_cost:99}));
 rows.push({...references[64],id:'other-company',organization_id:'other',active:true,unit_cost:550});
 const requests=[];
 const client=createClient('https://fixture.example.test','public-fixture',{auth:{persistSession:false,autoRefreshToken:false},global:{fetch:async(input,options={})=>{
  const url=new URL(input);requests.push({url,options});
  if(options.method==='POST'){
   if(conflict)return new Response(JSON.stringify({message:'Concurrent duplicate',code:'23505'}),{status:409,headers:{'content-type':'application/json'}});
   const additions=JSON.parse(options.body).map((r,i)=>({...r,id:'new-'+i}));rows.push(...additions);
   return new Response(JSON.stringify(malformed?[]:additions.map(r=>({id:r.id,code:r.code}))),{status:201,headers:{'content-type':'application/json'}});
  }
  const p=url.searchParams;
  const result=rows.filter(r=>r.organization_id===p.get('organization_id')?.slice(3)&&r.active&&(!p.get('id')||r.id>p.get('id').slice(3))).sort((a,b)=>a.id.localeCompare(b.id)).slice(0,37);
  return new Response(JSON.stringify(result.map(r=>({id:r.id,code:r.code}))),{headers:{'content-type':'application/json'}});
 }}});
 return {client,rows,requests};
}
test('500 new manufacturer components persist in one request without replacing existing costs or crossing tenants',async()=>{
 const b=backend();const prepared=await prepareManufacturerBatch(b.client,'tenant','actor',references);
 assert.equal(prepared.length,500);assert.ok(b.requests.length>=3,'must read past API cap');
 assert.equal(prepared[0].code,references[64].code,'another tenant does not hide our reference');
 assert.ok(prepared.every(r=>r.price_pending&&r.unit_cost===0&&r.organization_id==='tenant'&&r.created_by==='actor'));
 assert.equal(await registerManufacturerBatch(b.client,prepared),500);
 assert.equal(b.requests.filter(r=>r.options.method==='POST').length,1);
 assert.ok(b.rows.slice(0,64).every(r=>r.unit_cost===99));assert.equal(b.rows.find(r=>r.id==='other-company').unit_cost,550);
 assert.equal(b.rows.length,565);
});
test('concurrent duplicates reject the whole batch and incomplete receipts never become confirmed success',async()=>{
 const b=backend({conflict:true});const rows=await prepareManufacturerBatch(b.client,'tenant','actor',references);
 await assert.rejects(registerManufacturerBatch(b.client,rows));assert.equal(b.rows.length,65);
 const malformed=backend({malformed:true});await assert.rejects(registerManufacturerBatch(malformed.client,rows),/confirmou/);
 await assert.rejects(registerManufacturerBatch(b.client,[...rows.slice(0,1),{...rows[1],organization_id:'other'}]),/mistura/);
 await assert.rejects(prepareManufacturerBatch(b.client,'tenant','actor',original),/Só existem 0/);
});
test('catalog completion accepts fewer than 500 missing references and an already complete library',async()=>{
 const b=backend();
 const missing=await prepareManufacturerBatch(b.client,'tenant','actor',references.slice(0,70),null);
 assert.equal(missing.length,6);
 assert.deepEqual(await prepareManufacturerBatch(b.client,'tenant','actor',original,null),[]);
});
