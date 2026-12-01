import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import ts from 'typescript';
const source=await readFile(new URL('../../src/lib/workspaceSync.ts',import.meta.url),'utf8');
const {createWorkspaceSync}=await import('data:text/javascript;base64,'+Buffer.from(ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.ESNext}}).outputText).toString('base64'));
function setup(read){
 const timers=new Map(),states=[],flags={online:true,visible:true,allowed:true};let id=0;
 const sync=createWorkspaceSync({read,canRead:()=>flags.allowed,online:()=>flags.online,visible:()=>flags.visible,onState:state=>states.push(state),now:()=>1234,later:(work,delay)=>{timers.set(++id,{work,delay});return id;},cancel:id=>timers.delete(id)});
 return {sync,timers,states,flags};
}
test('background refresh pauses offline, hidden and during protected editing',async()=>{
 let reads=0;const r=setup(async()=>{reads++;});
 for(const key of ['online','visible','allowed']){
  r.flags[key]=false;await r.sync.check();assert.equal(reads,0);r.flags[key]=true;
 }
 await r.sync.check();assert.equal(reads,1);assert.deepEqual(r.states.at(-1),{phase:'current',checkedAt:1234});r.sync.dispose();assert.equal(r.timers.size,0);
});
test('realtime bursts coalesce and never overlap an active server read',async()=>{
 let resolve,reads=0;const r=setup(()=>{reads++;return new Promise(done=>resolve=done);});
 const pending=r.sync.check();r.sync.wake();r.sync.wake();await r.sync.check();assert.equal(reads,1);
 resolve();await pending;assert.equal(r.timers.size,1);assert.equal([...r.timers.values()][0].delay,350);r.sync.dispose();
});
test('transient failures back off and disposal prevents an old scope from committing',async()=>{
 const failed=setup(async()=>{throw Error('Network failure');});
 await failed.sync.check();assert.equal(failed.states.at(-1).phase,'error');assert.equal([...failed.timers.values()][0].delay,3000);
 await failed.sync.check();assert.equal([...failed.timers.values()][0].delay,6000);failed.sync.dispose();
 let resolve;const old=setup(()=>new Promise(done=>resolve=done));const pending=old.sync.check();old.sync.dispose();const count=old.states.length;resolve();await pending;
 assert.equal(old.states.length,count);assert.equal(old.timers.size,0);
});
