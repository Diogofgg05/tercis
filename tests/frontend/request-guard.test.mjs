import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import ts from 'typescript';

const source=await readFile(new URL('../../src/lib/requestGuard.ts',import.meta.url),'utf8');
const output=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}});
const {createRequestGuard}=await import(`data:text/javascript;base64,${Buffer.from(output.outputText).toString('base64')}`);

test('only the newest notification refresh can commit results or errors',()=>{
 const requests=createRequestGuard();
 const older=requests.begin();
 const newer=requests.begin();
 assert.equal(requests.isCurrent(older),false);
 assert.equal(requests.isCurrent(newer),true);
});

test('unmounting invalidates an in-flight notification refresh',()=>{
 const requests=createRequestGuard();
 const pending=requests.begin();
 requests.invalidate();
 assert.equal(requests.isCurrent(pending),false);
});
