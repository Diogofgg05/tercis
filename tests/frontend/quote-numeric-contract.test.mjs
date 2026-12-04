import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import ts from 'typescript';
async function moduleURL(url){
 let code=ts.transpileModule(await readFile(url,'utf8'),{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText;
 for(const match of [...code.matchAll(/from ['"]([^'"]+)['"]/g)])if(match[1].startsWith('.'))code=code.replace(match[0],`from '${await moduleURL(new URL(match[1]+(match[1].endsWith('.ts')?'':'.ts'),url))}'`);
 return 'data:text/javascript;base64,'+Buffer.from(code).toString('base64');
}
const load=file=>moduleURL(new URL('../../'+file,import.meta.url)).then(url=>import(url));
const {validateBudget}=await load('src/lib/budgetValidation.ts');
const {prepareBudgetItem}=await load('src/lib/budgetItems.ts');
const {commitBudgetQuantity,validBudgetNumber}=await load('src/lib/budgetNumbers.ts');
const {formatCurrency,formatUnitPrice,calcItem}=await load('src/calc.ts');
const {quoteDocumentHtml}=await load('src/lib/quoteDocument.ts');
const line={id:'line',description:'Industrial equipment',quantity:1,unit_cost:1.2344,margin:20,discount:0};
const quote={id:'q',name:'Precision',date:'2026-12-03',valid_until:'2026-12-31',include_tax:true,tax_rate:23,items:[line]};

test('rejects raw input that PostgreSQL would round to a different quotation',()=>{
 for(const [field,value] of [['unit_cost',1.23445],['quantity',.5015],['margin',12.34567],['discount',1.23456]]){
  const issues=validateBudget({...quote,items:[{...line,[field]:value}]});
  assert.ok(issues.some(issue=>issue.field===field),field);
 }
 assert.ok(validateBudget({...quote,tax_rate:23.005}).some(issue=>issue.field==='tax_rate'));
 assert.deepEqual(validateBudget({...quote,tax_rate:23.01,items:[{...line,quantity:.502,margin:12.3456,discount:1.2345}]}),[]);
});

test('decimal quantity commit agrees with PostgreSQL at binary midpoints',()=>{
 assert.equal(commitBudgetQuantity('0,5015',1),.502);
 assert.equal(commitBudgetQuantity('1.2345',1),1.235);
 assert.equal(commitBudgetQuantity('0.0004',1),.001);
 assert.equal(commitBudgetQuantity('10000000',1),9999999.999);
 for(const text of ['','bad','-1','Infinity'])assert.equal(commitBudgetQuantity(text,2),2);
});

test('catalog insertion and recovery validation respect the same numeric bounds',()=>{
 const form={quantity:1,margin:20,discount:0,notes:''};
 assert.throws(()=>prepareBudgetItem({...line,unit_cost:1.23445},form,'','new'),/quatro casas/);
 assert.throws(()=>prepareBudgetItem(line,{...form,quantity:.5015},'','new'),/três casas/);
 for(const [field,value] of [['unit_cost',10000000000],['quantity',10000000],['margin',1000000],['discount',101],['tax_rate',100.01]])assert.equal(validBudgetNumber(field,value),false);
 for(const value of [NaN,Infinity,-Infinity])for(const field of ['quantity','unit_cost','margin','discount','tax_rate'])assert.equal(validBudgetNumber(field,value),false);
});

test('public unit prices retain four decimals while line and document totals retain cents',()=>{
 const priced=calcItem({...line,unit_cost:.1234,margin:0,quantity:1000});
 assert.match(formatUnitPrice(priced.finalPrice),/0,1234/);
 assert.match(formatCurrency(priced.subtotal),/123,40/);
 const html=quoteDocumentHtml({...quote,include_tax:false,items:[priced]});
 assert.match(html,/0,1234/);assert.match(html,/123,40/);
 assert.doesNotMatch(html,/Custo interno|Acréscimo|unit_cost/);
});
