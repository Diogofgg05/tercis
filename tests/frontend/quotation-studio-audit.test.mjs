import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import ts from 'typescript';
async function url(file){let code=ts.transpileModule(await readFile(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText;for(const m of [...code.matchAll(/from ['"]([^'"]+)['"]/g)])if(m[1].startsWith('.'))code=code.replace(m[0],`from '${await url(new URL(m[1]+(m[1].endsWith('.ts')?'':'.ts'),file))}'`);return 'data:text/javascript;base64,'+Buffer.from(code).toString('base64');}
const load=async file=>import(await url(new URL('../../'+file,import.meta.url)));
const {completeCatalogCandidates,exactTechnicalMatches}=await load('src/quotation/catalogLookup.ts');
const {mergeBudgetConflict}=await load('src/lib/budgetConflict.ts');
const {validateStudio}=await load('src/quotation/studio.ts');

test('a truncated catalog page never establishes a unique BOM/technical match',()=>{
 const row={id:'one',code:'C1',reference:'R1',brand:'ABB'};
 assert.throws(()=>completeCatalogCandidates({items:[row],total:51}),/todos os resultados/);
 assert.deepEqual(completeCatalogCandidates({items:[row],total:1}),[row]);
});
test('manufacturer reference takes precedence over a reused internal code',()=>{
 const wrong={id:'wrong',code:'C1',reference:'OLD',brand:'ABB'};
 const right={id:'right',code:'NEW',reference:'R1',brand:'ABB'};
 assert.deepEqual(exactTechnicalMatches({code:'C1',reference:'R1',brand:'ABB'},[wrong,right]),[right]);
 assert.deepEqual(exactTechnicalMatches({code:'C1',reference:'R1',brand:'ABB'},[wrong]),[]);
 assert.deepEqual(exactTechnicalMatches({code:'C1',brand:'ABB'},[wrong,right]),[wrong]);
});
test('mixed conflict choices retain valid groups but remove stale item/panel links',()=>{
 const group='00000000-0000-4000-8000-000000000101',panel='00000000-0000-4000-8000-000000000102';
 const local={id:'q',organization_id:'org',version:1,items:[{id:'local'}],panels:[{id:panel}],studio:{schema:1,groups:[{id:group,name:'Materials',kind:'materials'}],assignments:{local:group},panel_specs:{[panel]:{width:600,group_id:group}}}};
 const remote={...local,version:2,items:[{id:'remote'}],panels:[],studio:undefined};
 const merged=mergeBudgetConflict(local,remote,['studio']);
 assert.deepEqual(merged.studio.groups,local.studio.groups);assert.deepEqual(merged.studio.assignments,{});assert.deepEqual(merged.studio.panel_specs,{});
 assert.equal(merged.version,2);assert.deepEqual(local.studio.assignments,{local:group});
 assert.doesNotThrow(()=>validateStudio(merged.studio,merged.items,merged.panels));
});
