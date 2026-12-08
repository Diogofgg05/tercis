import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import ts from 'typescript';
async function moduleUrl(file,imports={}){
 let output=ts.transpileModule(await readFile(new URL('../../src/'+file,import.meta.url),'utf8'),{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText;
 for(const [name,url] of Object.entries(imports))output=output.replaceAll("'"+name+"'","'"+url+"'").replaceAll('"'+name+'"','"'+url+'"');
 return 'data:text/javascript;base64,'+Buffer.from(output).toString('base64');
}
const decimal=await moduleUrl('../supabase/functions/_shared/decimal.ts'),commercial=await moduleUrl('../supabase/functions/_shared/commercial.ts',{'./decimal.ts':decimal}),calc=await moduleUrl('calc.ts',{'./domain/decimal':decimal,'../supabase/functions/_shared/commercial':commercial}),workflow=await moduleUrl('domain/workflow.ts');
const {validateReportRange,previousReportRange,presetReportRange,parseReportComparison,parseReportDocuments,summarizeLocalDocuments,reportVariation}=await import(await moduleUrl('lib/reporting.ts',{'../calc':calc,'../domain/workflow':workflow}));
const {accountState}=await import(await moduleUrl('lib/teamState.ts'));
test('inclusive comparison windows handle leap years and month boundaries without overlap',()=>{
 assert.deepEqual(previousReportRange({from:'2026-01-01',to:'2026-01-31'}),{from:'2025-12-01',to:'2025-12-31'});
 assert.deepEqual(previousReportRange({from:'2024-03-01',to:'2024-03-01'}),{from:'2024-02-29',to:'2024-02-29'});
 assert.deepEqual(presetReportRange(6,new Date('2026-11-26T12:00:00Z')),{from:'2026-06-01',to:'2026-11-30'});
 for(const [from,to] of [['2026-02-30','2026-03-01'],['2026-02-01','2026-01-01'],['','2026-01-01'],['2000-01-01','2026-01-01']])assert.throws(()=>validateReportRange(from,to));
 assert.equal(reportVariation(5,0),'Sem base de comparação');assert.equal(reportVariation(0,0),'Sem variação');
});
test('missing, partial and inconsistent server totals never become authoritative reports',()=>{
 const range={from:'2026-01-01',to:'2026-01-31'},current=summarizeLocalDocuments([],range),previous=summarizeLocalDocuments([],previousReportRange(range));
 assert.equal(parseReportComparison({current,previous},range,true).current.count,0);
 assert.throws(()=>parseReportComparison({current},range,true));
 assert.throws(()=>parseReportComparison({current:{...current,count:5},previous},range,true));
 assert.throws(()=>parseReportComparison({current:{...current,from:'2025-01-01'},previous},range,true));
 assert.throws(()=>parseReportDocuments({items:[],total:1001,value:0},range,0,true));
 assert.equal(parseReportDocuments({items:[],total:0,value:0},range,0,true).total,0);
});
test('pending, disabled and legacy inactive accounts have separate states',()=>{
 assert.equal(accountState({active:true,access_state:'pending'}),'active');
 assert.equal(accountState({active:false,access_state:'pending'}),'pending');
 assert.equal(accountState({active:false,access_state:'disabled'}),'disabled');
 assert.equal(accountState({active:false}),'inactive');
});
