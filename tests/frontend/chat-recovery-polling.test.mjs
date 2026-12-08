import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import ts from 'typescript';
async function load(name){const source=await readFile(new URL('../../src/lib/'+name+'.ts',import.meta.url),'utf8');return import('data:text/javascript;base64,'+Buffer.from(ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText).toString('base64'));}
const {readChatDraft,writeChatDraft,clearSentChatDraft}=await load('chatDrafts');
const {callRecoveryDelay}=await load('recoveryPolling');
const scope={userId:'actor',organizationId:'org-a'};
function storage(){const map=new Map();return {getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v),removeItem:k=>map.delete(k)};}
test('chat drafts survive navigation, isolate user/organization/recipient and expire after seven days',()=>{
 const db=storage();writeChatDraft(db,scope,'peer','Unsent commercial text');
 assert.equal(readChatDraft(db,{...scope},'peer'),'Unsent commercial text');
 for(const [changed,peer] of [[{...scope,userId:'other'},'peer'],[{...scope,organizationId:'other'},'peer'],[scope,'other-peer']])assert.equal(readChatDraft(db,changed,peer),'');
 assert.equal(readChatDraft(db,scope,'peer',Date.now()+8*86400000),'');assert.equal(readChatDraft(db,scope,'peer'),'');
});
test('successful sending never removes a newer draft from another tab and storage failure is explicit',()=>{
 const db=storage();writeChatDraft(db,scope,'peer','Sent text');writeChatDraft(db,scope,'peer','Newer text');
 assert.equal(clearSentChatDraft(db,scope,'peer','Sent text'),false);assert.equal(readChatDraft(db,scope,'peer'),'Newer text');
 assert.equal(clearSentChatDraft(db,scope,'peer','Newer text'),true);assert.equal(readChatDraft(db,scope,'peer'),'');
 assert.throws(()=>writeChatDraft({...db,setItem(){throw Error('Quota exceeded');}},scope,'peer','Text'),/Quota/);
});
test('idle call recovery reduces polling while active calls keep two-second recovery',()=>{
 assert.equal(callRecoveryDelay(false,true,true),15000);assert.equal(callRecoveryDelay(false,true,false),30000);
 assert.equal(callRecoveryDelay(false,false,true),5000);assert.equal(callRecoveryDelay(false,false,true,9),30000);
 for(const connected of [true,false])for(const visible of [true,false])assert.equal(callRecoveryDelay(true,connected,visible,9),2000);
});
