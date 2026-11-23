import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import ts from 'typescript';
const source=await readFile(new URL('../../src/lib/budgetSave.ts',import.meta.url),'utf8');
const {saveBudgetCompatible}=await import('data:text/javascript;base64,'+Buffer.from(ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText).toString('base64'));
function backend(code){const calls=[];return {calls,rpc:(name,args)=>{calls.push({name,args});return {single:async()=>name==='save_budget_commercial'?{data:null,error:{code}}:{data:{id:'quote',version:2,ref:'Q-1'},error:null}};}};}
test('old documents use the existing atomic RPC only when the commercial endpoint is absent',async()=>{
 const client=backend('PGRST202');const result=await saveBudgetCompatible(client,{id:'quote',commercial_document:{}},[],true);
 assert.equal(result.data.version,2);assert.equal(client.calls.length,2);assert.equal(client.calls[1].name,'save_budget_atomic_with_ref');assert.equal('commercial_document' in client.calls[1].args.p_budget,false);
});
test('commercial edits, explicit clearing, authorization and version failures never fall back or discard fields',async()=>{
 for(const [document,legacy,code] of [[{public_notes:'New terms'},true,'PGRST202'],[{},false,'PGRST202'],[{},true,'42501'],[{},true,'40001']]){
  const client=backend(code);const result=await saveBudgetCompatible(client,{id:'quote',commercial_document:document},[],legacy);
  assert.equal(result.error.code,code);assert.equal(client.calls.length,1);
 }
});
