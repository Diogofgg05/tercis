import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import ts from 'typescript';

async function load(path){
  const source=await readFile(new URL('../../'+path,import.meta.url),'utf8');
  const code=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText;
  return import('data:text/javascript;base64,'+Buffer.from(code).toString('base64'));
}
const {settleWorkspaceReads,createWorkspaceSync}=await load('src/lib/workspaceSync.ts');
const {dataErrorMessage}=await load('src/lib/dataError.ts');
test('a refresh failure waits for its sibling before reporting failure',async()=>{
  let finish,done=false;
  const slow=new Promise(resolve=>{finish=resolve;});
  const failure=new Error('read failed');
  const result=settleWorkspaceReads([Promise.reject(failure),slow]).catch(error=>{done=true;assert.equal(error,failure);});
  await Promise.resolve();await Promise.resolve();
  assert.equal(done,false);
  finish();
  await result;
  assert.equal(done,true);
});
test('successful refresh batches complete including an empty batch',async()=>{
  await settleWorkspaceReads([Promise.resolve(1),Promise.resolve(2)]);
  await settleWorkspaceReads([]);
});
test('disposing a sync prevents obsolete status writes after a pending read completes',async()=>{
  const states=[];let finish;
  const sync=createWorkspaceSync({read:()=>new Promise(resolve=>{finish=resolve;}),canRead:()=>true,online:()=>true,visible:()=>true,onState:s=>states.push(s.phase),later:()=>1,cancel:()=>{}});
  const read=sync.check();
  sync.dispose();finish();await read;
  assert.deepEqual(states,['syncing']);
});
test('structured Supabase errors retain the shared authorization and migration messages',()=>{
  assert.match(dataErrorMessage({code:'42501',message:'permission denied'},'fallback'),/não tem acesso/);
  assert.match(dataErrorMessage({code:'PGRST202',message:'missing RPC'},'fallback'),/atualização da base de dados/);
  assert.equal(dataErrorMessage(new Error('local validation'),'fallback'),'local validation');
});
