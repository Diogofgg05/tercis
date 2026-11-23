import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import ts from 'typescript';
const source=await readFile(new URL('../../src/lib/browserStorage.ts',import.meta.url),'utf8');
const {outputText}=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}});
const {readPreference,writePreference}=await import('data:text/javascript;base64,'+Buffer.from(outputText).toString('base64'));
test('blocked browser storage has safe defaults and never reports a successful write',()=>{
  globalThis.window=Object.defineProperties({}, {localStorage:{get(){throw new Error('SecurityError');}},sessionStorage:{get(){throw new Error('SecurityError');}}});
  try{assert.equal(readPreference('density'),null);assert.equal(readPreference('workspace',true),null);assert.equal(writePreference('density','true'),false);assert.equal(writePreference('workspace',null,true),false);}finally{delete globalThis.window;}
});
test('preferences read, write and remove from the correct storage',()=>{
  const create=()=>{const values=new Map();return {getItem:key=>values.get(key)??null,setItem:(k,v)=>values.set(k,v),removeItem:k=>values.delete(k)};};
  globalThis.window={localStorage:create(),sessionStorage:create()};
  try{assert.equal(writePreference('key','local'),true);assert.equal(writePreference('key','session',true),true);assert.equal(readPreference('key'),'local');assert.equal(readPreference('key',true),'session');assert.equal(writePreference('key',null),true);assert.equal(readPreference('key'),null);}finally{delete globalThis.window;}
});
