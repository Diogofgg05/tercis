import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import ts from 'typescript';
async function moduleURL(url){
  let source=await readFile(url,'utf8');
  const {outputText}=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}});
  source=outputText;
  for(const match of [...source.matchAll(/from ['"]([^'"]+)['"]/g)]){
    if(match[1].startsWith('.'))source=source.replace(match[0],`from '${await moduleURL(new URL(match[1]+(match[1].endsWith('.ts')?'':'.ts'),url))}'`);
  }
  return 'data:text/javascript;base64,'+Buffer.from(source).toString('base64');
}
const {canAccessView}=await import(await moduleURL(new URL('../../src/domain/access.ts',import.meta.url)));
const {downloadCompleteCsv,parseWorkspaceExport}=await import(await moduleURL(new URL('../../src/lib/budgetCsv.ts',import.meta.url)));
const {createOperationScope}=await import(await moduleURL(new URL('../../src/lib/operationScope.ts',import.meta.url)));

test('financial export refuses missing, coerced, negative and non-finite amounts',()=>{
 const row={ref:'A',name:'Quote',company:null,status:'rascunho',date:'2026-12-01',valid_until:null,amount:0};
 assert.deepEqual(parseWorkspaceExport([row]),[{...row,company:'',valid_until:''}]);
 for(const amount of [null,undefined,'', '12.30',NaN,Infinity,-1])assert.throws(()=>parseWorkspaceExport([{...row,amount}]),/inválido/);
 for(const patch of [{date:'2026-02-30'},{date:undefined},{company:42},{status:'invalid'},{ref:null}])assert.throws(()=>parseWorkspaceExport([{...row,...patch}]),/inválido/);
});

test('operation scopes invalidate all pending deliveries without cancelling parallel legitimate reads',()=>{
 const scope=createOperationScope(),a=scope.capture(),b=scope.capture();
 assert.equal(a(),true);assert.equal(b(),true);
 scope.invalidate();assert.equal(a(),false);assert.equal(b(),false);
 const c=scope.capture();assert.equal(c(),true);assert.equal(a(),false);
});
const views=['dashboard','budgets','editor','viewer','catalog','companies','team','reports','settings','chat','access','platform'];

test('navigation rejects every page without an active profile and gates all main modules by role',()=>{
  for(const view of views){assert.equal(canAccessView(null,view),false);assert.equal(canAccessView({role:'company_admin',active:false},view),false);}
  const client={active:true,role:'client'};
  for(const view of ['editor','catalog','companies','team','reports','platform'])assert.equal(canAccessView(client,view),false,view);
  const collaborator={active:true,role:'collaborator',collaborator_type:'internal'};
  for(const view of ['catalog','editor','team','chat'])assert.equal(canAccessView(collaborator,view),true,view);
  for(const view of ['companies','reports','platform'])assert.equal(canAccessView(collaborator,view),false,view);
  const manager={active:true,role:'company_admin'};
  for(const view of views.filter(v=>v!=='platform'))assert.equal(canAccessView(manager,view),true,view);
  assert.equal(canAccessView({...manager,platform_admin:true},'platform'),true);
  assert.equal(canAccessView({...manager,role:'app_admin'},'platform'),false);
});

test('client collaborators never inherit internal navigation even when permission claims include management',()=>{
  const profile={active:true,role:'collaborator',collaborator_type:'client',permissions:['manage_clients','manage_catalog','view_reports']};
  for(const view of ['companies','catalog','reports','team','editor'])assert.equal(canAccessView(profile,view),false,view);
});

test('shared CSV exporter escapes commercial data, blocks spreadsheet formula prefixes and preserves filenames',async()=>{
  const originals={document:globalThis.document,window:globalThis.window,create:URL.createObjectURL,revoke:URL.revokeObjectURL};
  let captured,clicked,revoked;
  URL.createObjectURL=blob=>{captured=blob;return 'blob:test';};URL.revokeObjectURL=url=>{revoked=url;};
  globalThis.document={createElement:()=>{const link={click:()=>{clicked={download:link.download,href:link.href};}};return link;}};
  globalThis.window={setTimeout:fn=>fn()};
  try{
    downloadCompleteCsv([{ref:' =SUM(A1)',name:'Cliente "A"; B\nLinha 2',company:'@external',status:'rascunho',date:'',valid_until:'',amount:12.5}]);
    const csv=await captured.text();
    assert.match(csv,/"' =SUM\(A1\)"/);assert.match(csv,/Cliente ""A""; B\nLinha 2/);
    assert.match(csv,/"'@external"/);assert.match(csv,/"12.50"/);assert.match(csv,/Rascunho/);
    assert.equal(clicked.download,'tercis-orcamentos-completos.csv');assert.equal(revoked,'blob:test');
    downloadCompleteCsv([],'tercis-orcamentos.csv');assert.equal(clicked.download,'tercis-orcamentos.csv');
  }finally{globalThis.document=originals.document;globalThis.window=originals.window;URL.createObjectURL=originals.create;URL.revokeObjectURL=originals.revoke;}
});
