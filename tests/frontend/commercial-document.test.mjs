import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import ts from 'typescript';

async function moduleUrl(file,imports={}){
  const source=await readFile(new URL('../../src/'+file,import.meta.url),'utf8');
  let output=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText;
  for(const [name,url] of Object.entries(imports))output=output.replaceAll("'"+name+"'","'"+url+"'").replaceAll('"'+name+'"','"'+url+'"');
  return 'data:text/javascript;base64,'+Buffer.from(output).toString('base64');
}
const decimal=await moduleUrl('../supabase/functions/_shared/decimal.ts');
const commercial=await moduleUrl('../supabase/functions/_shared/commercial.ts',{'./decimal.ts':decimal});
const calc=await moduleUrl('calc.ts',{'./domain/decimal':decimal,'../supabase/functions/_shared/commercial':commercial});
const dates=await moduleUrl('lib/formatDate.ts');
const {quoteDocumentHtml,companyMarkSvg}=await import(await moduleUrl('lib/quoteDocument.ts',{'../calc':calc,'./formatDate':dates,'../../supabase/functions/_shared/commercial':commercial}));
const {withIssuerDefaults,readOrganizationCommercial}=await import(await moduleUrl('lib/organizationCommercial.ts'));

test('issuer defaults fill missing fields without replacing custom values or intentional clearing',()=>{
  const defaults={issuer_name:'Own organization',issuer_tax_id:'PT500000001',issuer_email:'issuer@example.test',payment_terms:'30 days'};
  const snapshot={issuer_name:'Custom legal identity',issuer_email:''};
  const result=withIssuerDefaults(snapshot,defaults);
  assert.deepEqual(result,{issuer_name:snapshot.issuer_name,issuer_email:'',issuer_tax_id:defaults.issuer_tax_id,payment_terms:defaults.payment_terms});
  assert.deepEqual(snapshot,{issuer_name:'Custom legal identity',issuer_email:''});
  assert.deepEqual(withIssuerDefaults(result,{...defaults,issuer_tax_id:'Changed later'}),result);
});

test('organization reads are scoped and old installations fall back only to their own name',async()=>{
  const calls=[];
  const client={from:table=>{let select,id;const builder={select:value=>(select=value,builder),eq:(_key,value)=>(id=value,builder),single:async()=>{
    calls.push({table,select,id});
    return select.includes('commercial_document')?{error:{code:'42703'}}:{data:{id,name:'Verified organization'},error:null};
  }};return builder;}};
  const source=await readOrganizationCommercial(client,'org-a');
  assert.equal(source.available,false);assert.equal(source.document.issuer_name,'Verified organization');
  assert.ok(calls.every(call=>call.table==='organizations'&&call.id==='org-a'));
  const wrong={from:()=>({select(){return this;},eq(){return this;},single:async()=>({data:{id:'other-org',name:'Foreign'},error:null})})};
  await assert.rejects(()=>readOrganizationCommercial(wrong,'org-a'));
});

test('shared quote document escapes every identity and excludes private notes and supplier costs',()=>{
  const budget={id:'q',ref:'ORC-2026-1',name:'Technical <script>unsafe()</script>',date:'2026-11-23',valid_until:'2026-12-23',status:'rascunho',tax_rate:23,include_tax:true,version:2,notes:'PRIVATE_NEGOTIATION',
    commercial_document:{issuer_name:'Issuer <img src=x onerror=bad()>',issuer_tax_id:'PT500000001',issuer_email:'issuer@example.test',payment_terms:'30 days',public_notes:'Public <script>bad()</script>'},
    items:[{id:'line',code:'PART-1',reference:'TECH-1',description:'Component <svg onload=bad()>',unit:'un',quantity:2,unit_cost:37.25,margin:30,discount:0,notes:'PRIVATE_LINE'}]};
  const html=quoteDocumentHtml(budget,{name:'Client <script>bad()</script>'});
  assert.ok(html.includes('119,13'));assert.ok(html.includes('23/11/2026'));
  for(const text of ['PRIVATE_NEGOTIATION','PRIVATE_LINE','37,25','<script>','<img src=x','<svg onload'])assert.ok(!html.includes(text),text);
  assert.ok(html.includes('&lt;script&gt;'));assert.ok(html.includes('viewBox="0 0 56 56"'));
  const internal=quoteDocumentHtml(budget,undefined,{internal:true});
  for(const text of ['PRIVATE_NEGOTIATION','PRIVATE_LINE','37,25'])assert.ok(internal.includes(text),text);
  assert.ok(!companyMarkSvg('"><script>bad()</script>').includes('<script>'));
});
