import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import ts from 'typescript';
async function moduleURL(url){
 let source=ts.transpileModule(await readFile(url,'utf8'),{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText;
 for(const match of [...source.matchAll(/from ['"]([^'"]+)['"]/g)])if(match[1].startsWith('.'))source=source.replace(match[0],`from '${await moduleURL(new URL(match[1]+(match[1].endsWith('.ts')?'':'.ts'),url))}'`);
 return 'data:text/javascript;base64,'+Buffer.from(source).toString('base64');
}
const {panelIssues}=await import(await moduleURL(new URL('../../src/lib/budgetPanels.ts',import.meta.url)));
const {quoteDocumentHtml}=await import(await moduleURL(new URL('../../src/lib/quoteDocument.ts',import.meta.url)));
const {draftFields}=await import(await moduleURL(new URL('../../src/lib/draftRecovery.ts',import.meta.url)));
const {saveBudgetCompatible}=await import(await moduleURL(new URL('../../src/lib/budgetSave.ts',import.meta.url)));
const panels=Array.from({length:4},(_,i)=>({id:'panel-'+i,name:'Quadro '+(i+1),serial_number:'QD-'+(i+1)}));
test('four panels have separate series; incomplete drafts remain editable and duplicate series cannot submit',()=>{
 assert.deepEqual(panelIssues(panels,true),[]);
 const partial=panels.map((p,i)=>i===3?{...p,serial_number:''}:p);
 assert.deepEqual(panelIssues(partial),[]);
 assert.equal(panelIssues(partial,true)[0].id,'panel-3');
 const duplicate=panels.map((p,i)=>i===3?{...p,serial_number:' qd-1 '}:p);
 assert.equal(panelIssues(duplicate)[0].id,'panel-3');
 assert.ok(panelIssues([{...panels[0],name:' ',serial_number:'X'.repeat(121)}]).length===2);
 assert.ok(panelIssues(Array.from({length:101},(_,i)=>({...panels[0],id:''+i,serial_number:''}))).some(i=>!i.id));
});
test('recovery and public document retain all panel identifiers and escape user content',()=>{
 const budget={id:'q',name:'Proposal',date:'2026-11-24',valid_until:'2026-12-24',items:[],panels};
 assert.deepEqual(draftFields(budget).panels,panels);
 const html=quoteDocumentHtml({...budget,panels:[...panels,{id:'last',name:'<script>x</script>',serial_number:'<img src=x onerror=alert(1)>'}]});
 for(const panel of panels)assert.ok(html.includes(panel.name)&&html.includes(panel.serial_number));
 assert.ok(html.includes('&lt;script&gt;'));assert.ok(!html.includes('<img src=x'));
});
test('save uses the panel-aware transaction and never retries with a transaction that would lose panels',async()=>{
 const calls=[];
 const client={rpc:(name,args)=>{calls.push({name,args});return {single:async()=>({data:null,error:{code:'PGRST202'}})};}};
 const result=await saveBudgetCompatible(client,{id:'q',panels},[]);
 assert.equal(result.error.code,'PGRST202');assert.equal(calls.length,1);
 assert.equal(calls[0].name,'save_budget_with_panels');assert.deepEqual(calls[0].args.p_budget.panels,panels);
});
