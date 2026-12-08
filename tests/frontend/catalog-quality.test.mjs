import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import ts from 'typescript';
const source=await readFile(new URL('../../src/lib/catalogQuality.ts',import.meta.url),'utf8');
const compiled=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.ESNext}}).outputText;
const {priceReviewState,needsVariantReview,technicalHighlights}=await import('data:text/javascript;base64,'+Buffer.from(compiled).toString('base64'));
test('cost review distinguishes pending, absent dates, and the exact Lisbon 180 day boundary',()=>{
 const today=new Date('2026-11-26T12:00:00Z');
 assert.equal(priceReviewState({price_pending:true,price_updated_at:null},today),'pending');
 assert.equal(priceReviewState({price_pending:false,price_updated_at:null},today),'missing_date');
 assert.equal(priceReviewState({price_pending:false,price_updated_at:'2026-05-30T12:00:00Z'},today),'current');
 assert.equal(priceReviewState({price_pending:false,price_updated_at:'2026-05-29T12:00:00Z'},today),'stale');
});
test('incomplete variants stay explicit and technical highlights exclude empty fields',()=>{
 assert.equal(needsVariantReview({reference:'',description:'Disjuntor'}),true);
 assert.equal(needsVariantReview({reference:'S201',description:'Família a configurar'}),true);
 assert.equal(needsVariantReview({reference:'221-412',description:'Conector de 2 condutores'}),false);
 assert.deepEqual(technicalHighlights({specifications:{A:'',B:'2',C:'3',D:'4',E:'5',F:'6'}}),[['B','2'],['C','3'],['D','4'],['E','5']]);
});
