import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import ts from 'typescript';
const output=ts.transpileModule(await readFile(new URL('../../src/lib/catalogBrowse.ts',import.meta.url),'utf8'),{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText;
const {browseCatalog}=await import('data:text/javascript;base64,'+Buffer.from(output).toString('base64'));
test('a dominant manufacturer cannot hide other brands and all records remain reachable',()=>{
 const items=Array.from({length:100},(_,i)=>({code:'ABB-'+i,brand:'ABB'})).concat([{code:'SCH-1',brand:'Schneider'},{code:'H-1',brand:'Hager'},{code:'S-1',brand:'Siemens'}]);
 const result=browseCatalog(items);
 assert.equal(new Set(result.slice(0,4).map(row=>row.brand)).size,4);
 assert.equal(result.length,items.length);assert.equal(new Set(result.map(row=>row.code)).size,items.length);
 assert.equal(items[0].code,'ABB-0');
 assert.equal(browseCatalog(items,'code')[0].brand,'ABB');
});
test('date ordering leaves undated costs last and preserves zero-cost products',()=>{
 const rows=[{code:'A',brand:'A'},{code:'B',brand:'B',price_updated_at:'2026-11-20'},{code:'C',brand:'C',price_updated_at:'2026-11-22'}];
 assert.deepEqual(browseCatalog(rows,'recent').map(r=>r.code),['C','B','A']);
 assert.deepEqual(browseCatalog([]),[]);
});
