import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import ts from 'typescript';
const source=await readFile(new URL('../../src/lib/budgetItems.ts',import.meta.url),'utf8');
const decimalSource=await readFile(new URL('../../supabase/functions/_shared/decimal.ts',import.meta.url),'utf8');
const decimalURL='data:text/javascript;base64,'+Buffer.from(ts.transpileModule(decimalSource,{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText).toString('base64');
const js=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText.replace('../domain/decimal',decimalURL);
const numberSource=await readFile(new URL('../../src/lib/budgetNumbers.ts',import.meta.url),'utf8');
const numberURL='data:text/javascript;base64,'+Buffer.from(ts.transpileModule(numberSource,{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText.replace('../domain/decimal',decimalURL)).toString('base64');
const {prepareBudgetItem}=await import('data:text/javascript;base64,'+Buffer.from(js.replace('./budgetNumbers',numberURL)).toString('base64'));
const product={id:'catalog-1',code:'ABB-1',description:'Pending product',unit:'un',unit_cost:0,price_pending:true};
const form={quantity:2,margin:30,discount:5,notes:'Mount inside the panel'};

test('four decimal percentages are preserved and finer inputs are rejected before quoting',()=>{
 const item=prepareBudgetItem({...product,price_pending:false,unit_cost:100},{...form,margin:12.3456,discount:1.2345},'','precise');
 assert.equal(item.margin,12.3456);assert.equal(item.discount,1.2345);
 for(const patch of [{margin:12.34567},{discount:1.23456}])assert.throws(()=>prepareBudgetItem({...product,price_pending:false}, {...form,...patch},'','invalid'),/quatro casas/);
});
test('pending products require an explicit cost and never silently use the zero placeholder',()=>{
 for(const cost of ['', ' ', '-1','abc','12,34567'])assert.throws(()=>prepareBudgetItem(product,form,cost,'line-1'));
 const item=prepareBudgetItem(product,form,'24,50','line-1');
 assert.equal(item.id,'line-1');assert.equal(item.unit_cost,24.5);assert.equal(item.price_pending,false);
 assert.equal(item.notes,form.notes);assert.equal(product.unit_cost,0);assert.equal(product.price_pending,true);
 assert.equal(prepareBudgetItem(product,form,'0','free-line').unit_cost,0);
});
test('confirmed catalog costs and notes survive insertion; invalid commercial values fail',()=>{
 assert.equal(prepareBudgetItem({...product,price_pending:false,unit_cost:12.3456},form,'','line-2').unit_cost,12.3456);
 for(const invalid of [{quantity:0},{quantity:NaN},{margin:-1},{discount:101}])
  assert.throws(()=>prepareBudgetItem(product,{...form,...invalid},'24.50','line-2'));
});
