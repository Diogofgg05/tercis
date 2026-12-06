import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';
import ts from 'typescript';
const transpile=source=>ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText;
const source=await readFile(new URL('../../supabase/functions/_shared/integration-config.ts',import.meta.url),'utf8');
const configuration=await import(`data:text/javascript;base64,${Buffer.from(transpile(source)).toString('base64')}`);
const bearer=await import('data:text/javascript;base64,'+Buffer.from(transpile(await readFile(new URL('../../supabase/functions/_shared/bearer-auth.ts',import.meta.url),'utf8'))).toString('base64'));
const decimal=await import('data:text/javascript;base64,'+Buffer.from(transpile(await readFile(new URL('../../supabase/functions/_shared/decimal.ts',import.meta.url),'utf8'))).toString('base64'));
const decimalURL='data:text/javascript;base64,'+Buffer.from(transpile(await readFile(new URL('../../supabase/functions/_shared/decimal.ts',import.meta.url),'utf8'))).toString('base64');
const commercial=await import('data:text/javascript;base64,'+Buffer.from(transpile(await readFile(new URL('../../supabase/functions/_shared/commercial.ts',import.meta.url),'utf8')).replaceAll("'./decimal.ts'",JSON.stringify(decimalURL))).toString('base64'));
const env={EMAIL_WORKER_SECRET:'test-worker',RESEND_API_KEY:'private-provider-key',RESEND_WEBHOOK_SECRET:'private-signature',TERCIS_EMAIL_FROM:'propostas@example.test',TERCIS_APP_URL:'https://example.test'};

test('email commercial composition matches the contracted total and labels excluded options',async()=>{
 const r=await runtime('quote-email-worker');
 const items=[{description:'Base',quantity:1,unit_cost:100,margin:20,discount:10,commercial_included:true},{description:'Optional',quantity:2,unit_cost:50,commercial_included:false},{description:'Alternative A',quantity:1,unit_cost:30,commercial_included:true},{description:'Alternative B',quantity:1,unit_cost:40,commercial_included:false}].map(i=>({...i,global_markup:10,global_discount:5,notes:'PRIVATE-COST',commercial_section:'Industrial section'}));
 const html=r.renderQuote({budget:{ref:'C-1',include_tax:true,tax_rate:23,notes:'PRIVATE-HEADER'},items}).html;
 assert.match(html,/177,38/);assert.match(html,/Não incluído no total/);assert.match(html,/Industrial section/);assert.ok(!html.includes('PRIVATE'));assert.ok(!html.includes('unit_cost'));
});
test('hourly email price uses the independent sale rate and refuses monetary precision loss',async()=>{
 const worker=await runtime('quote-email-worker');
 const html=worker.renderQuote({budget:{ref:'H-1',include_tax:true,tax_rate:23},items:[{description:'Engineering',quantity:8,unit_cost:30,unit_sale:55,margin:0,discount:0,cost_source:{snapshot:{supplier:'PRIVATE-SUPPLIER'}}}]}).html;
 assert.match(html,/541,20/);assert.ok(!html.includes('PRIVATE-SUPPLIER')&&!html.includes('cost_source'));
 assert.throws(()=>worker.renderQuote({budget:{include_tax:false,tax_rate:23},items:[{quantity:8888888.888,unit_cost:9999999999.9999,margin:30,discount:0}]}),/precision loss/);
});

async function runtime(file,values=env,{session=true,owner=true,aal2=true}={}){
  const source=(await readFile(new URL(`../../supabase/functions/${file}/index.ts`,import.meta.url),'utf8'))
    .replace(/import\s*\{\s*createClient\s*\}[^;]+;/,'const createClient=globalThis.testCreateClient;')
    .replace(/import\s*\{[^}]+\}[^;]*integration-config.ts';/,'const {emailConfiguration,integrationConfiguration}=globalThis.configuration;')
    .replace(/import[^;]+bearer-auth.ts';/,'const {bearerAuthorization,verifiedBearerUser}=globalThis.bearer;')
    .replace(/import[^;]+commercial.ts';/,'const {commercialPrice}=globalThis.commercial;')
    .replace(/import[^;]+decimal.ts';/,'const {priceLine,addCents,totalAfterTax}=globalThis.decimal;');
  let handler;const calls=[];
  const client={auth:{getUser:async()=>({data:{user:session?{id:'actor'}:null},error:null})},rpc:async name=>{calls.push(name);return {data:aal2?{platform_admin:owner}:null,error:aal2?null:{message:'MFA required'}};}};
  const context={Request,Response,URL,console,configuration,bearer,decimal,commercial,Deno:{env:{get:name=>values[name]},serve:fn=>{handler=fn;}},testCreateClient:()=>{calls.push('client');return client;}};
  vm.runInNewContext(transpile(source)+'\nif(typeof describeQuote!=="undefined")globalThis.renderQuote=describeQuote;',context);
  return {calls,renderQuote:context.renderQuote,invoke:headers=>handler(new Request('https://example.test/function',{method:'POST',headers}))};
}

test('commercial email renders published public conditions, escapes HTML and omits internal notes and costs',async()=>{
  const worker=await runtime('quote-email-worker');
  const result=worker.renderQuote({budget:{ref:'QUOTE-1',name:'Proposal',notes:'PRIVATE_NEGOTIATION',commercial_document:{issuer_name:'Issuer Ltd',issuer_tax_id:'123456789',payment_terms:'30 days',public_notes:'<script>unsafe()</script>'}},items:[{description:'Product',quantity:1,unit_cost:37.25,margin:20,discount:0,notes:'PRIVATE_LINE'}]});
  assert.match(result.html,/Issuer Ltd/);assert.match(result.html,/123456789/);assert.match(result.html,/30 days/);
  assert.match(result.html,/&lt;script&gt;unsafe\(\)&lt;\/script&gt;/);
  assert.ok(!result.html.includes('<script>')&&!result.html.includes('PRIVATE_')&&!result.html.includes('37.25'));
});

test('email totals match exact application prices at decimal midpoints and after VAT',async()=>{
  const worker=await runtime('quote-email-worker');
  for(const [cost,margin,discount,quantity] of [[10.34,74.33,40.89,649],[75.121,87.73,35.49,833],[35.5134,65.58,57.43,122],[100,12.3456,0,100]]){
    for(const includeTax of [false,true]){
      const net=decimal.priceLine(cost,margin,discount,quantity).subtotal;
      const expected=decimal.totalAfterTax(net,23,includeTax).toLocaleString('pt-PT',{style:'currency',currency:'EUR'});
      const result=worker.renderQuote({budget:{include_tax:includeTax,tax_rate:23},items:[{unit_cost:cost,margin,discount,quantity}]});
      assert.ok(result.html.includes('<strong>Total: '+expected+'</strong>'),expected);
    }
  }
});
test('reviewed email copy is escaped, header-safe and independent of private quotation fields',async()=>{
 const worker=await runtime('quote-email-worker');const result=worker.renderQuote({budget:{ref:'Q1',notes:'PRIVATE'},items:[],email_options:{subject:'Proposta aprovada Q1',message:'Olá <script>unsafe()</script>'}});
 assert.equal(result.subject,'Proposta aprovada Q1');assert.match(result.html,/Olá &lt;script&gt;/);assert.ok(!result.html.includes('<script>')&&!result.html.includes('PRIVATE'));
 assert.throws(()=>worker.renderQuote({email_options:{subject:'Subject\r\nBcc: other@example.test'}}),/Invalid reviewed email subject/);
});

test('email is opt-in; disabling it consumes no jobs and sends no provider request',async()=>{
  const r=await runtime('quote-email-worker');
  const response=await r.invoke({'x-tercis-worker-secret':'test-worker'});
  assert.equal(response.status,200);assert.equal((await response.json()).status,'disabled');assert.equal(r.calls.length,0);
  assert.equal((await r.invoke({})).status,401);
});

test('unconfigured service endpoints reject absent and guessed credentials before any work',async()=>{
  for(const name of ['quote-email-worker','quote-email-webhook','attachment-scan-worker','operations-health']){
    const r=await runtime(name,{});
    for(const headers of [{},{'x-tercis-worker-secret':'guessed-secret','svix-signature':'v1,invalid'}]){
      const response=await r.invoke(headers);
      assert.equal(response.status,401,name);
      assert.equal(r.calls.length,0,name+' must not touch the database');
      assert.ok(!(await response.text()).includes('Missing secret'),name);
    }
  }
});

test('incomplete enabled email configuration fails before claiming the queue',async()=>{
  const r=await runtime('quote-email-worker',{EMAIL_WORKER_SECRET:'test-worker',TERCIS_EMAIL_ENABLED:'true'});
  const response=await r.invoke({'x-tercis-worker-secret':'test-worker'});
  assert.equal(response.status,503);assert.equal(r.calls.length,0);
  assert.ok((await response.json()).missing.includes('RESEND_API_KEY'));
  assert.equal(configuration.emailConfiguration(n=>({...env,TERCIS_EMAIL_ENABLED:'true'})[n]).ready,true);
  assert.equal(configuration.emailConfiguration(n=>({...env,TERCIS_EMAIL_ENABLED:'true',TERCIS_APP_URL:'javascript:alert(1)'})[n]).ready,false);
});

test('readiness requires the actual platform owner, verified MFA and a valid session',async()=>{
  for(const options of [{session:false},{owner:false},{aal2:false}]){
    const r=await runtime('platform-readiness',env,options);
    assert.ok([401,403].includes((await r.invoke({Authorization:'Bearer test-session'})).status));
  }
  const owner=await runtime('platform-readiness');const response=await owner.invoke({Authorization:'Bearer test-session'});
  assert.equal(response.status,200);const body=await response.text();
  assert.ok(!body.includes('private-provider-key')&&!body.includes('private-signature'));
  assert.equal(JSON.parse(body).billing.enabled,false);
});
