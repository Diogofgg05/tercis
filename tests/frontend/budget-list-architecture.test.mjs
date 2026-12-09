import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import ts from 'typescript';

const source=await readFile(new URL('../../src/domain/budget-list.ts',import.meta.url),'utf8');
const code=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText;
const {buildBudgetReference,canAppendBudgetPage,mergeBudgetPage}=await import('data:text/javascript;base64,'+Buffer.from(code).toString('base64'));

const now=new Date(2026,11,9,12);
const uuid='abcdef00-0000-4000-8000-000000000000';

test('local draft references preserve format and ignore other years and invalid sequences',()=>{
  assert.equal(buildBudgetReference([],now,uuid),'ORC-2026-0001-ABCDEF');
  assert.equal(buildBudgetReference([{ref:'ORC-2025-9999-XXXXXX'},{ref:'ORC-2026-0009-XXXXXX'},{ref:'ORC-2026-invalid'}],now,uuid),'ORC-2026-0010-ABCDEF');
});
test('reference generation handles a large list without argument spreading or numeric overflow',()=>{
  const budgets=Array.from({length:200000},(_,i)=>({ref:'ORC-2026-'+i+'-AAAAAA'}));
  assert.equal(buildBudgetReference(budgets,now,uuid),'ORC-2026-200000-ABCDEF');
  assert.equal(buildBudgetReference([{ref:'ORC-2026-9007199254740993-X'}],now,uuid),'ORC-2026-9007199254740994-ABCDEF');
});
test('continuation requires a confirmed cursor for the current filter and no active read',()=>{
  const valid={reading:false,appending:false,hasCursor:true,cursorFilter:'filter-a',requestedFilter:'filter-a'};
  assert.equal(canAppendBudgetPage(valid),true);
  for(const patch of [{reading:true},{appending:true},{hasCursor:false},{requestedFilter:'filter-b'},{cursorFilter:''}]){
    assert.equal(canAppendBudgetPage({...valid,...patch}),false);
  }
});
test('page merge preserves existing ordering and replaces overlapping rows without mutating input',()=>{
  const old=[{id:'a',version:1},{id:'b',version:1},{id:'c',version:1}];
  const next=[{id:'b',version:2},{id:'d',version:1}];
  assert.deepEqual(mergeBudgetPage(old,next),[old[0],old[2],next[0],next[1]]);
  assert.equal(old[1].version,1);
  assert.deepEqual(mergeBudgetPage(old,[]),old);
});
