// Local CPU measurements only. No API, browser or production latency claim.
import assert from 'node:assert/strict';
import {readFile,mkdir,writeFile} from 'node:fs/promises';
import {performance} from 'node:perf_hooks';
import ts from 'typescript';
const cache=new Map();
async function url(file){if(cache.has(String(file)))return cache.get(String(file));let code=ts.transpileModule(await readFile(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText;for(const m of [...code.matchAll(/from ['"]([^'"]+)['"]/g)])if(m[1].startsWith('.'))code=code.replace(m[0],`from '${await url(new URL(m[1]+(m[1].endsWith('.ts')?'':'.ts'),file))}'`);const result='data:text/javascript;base64,'+Buffer.from(code).toString('base64');cache.set(String(file),result);return result;}
const {quotationAnalysis}=await import(await url(new URL('../src/quotation/studio.ts',import.meta.url)));
const id=n=>'10000000-0000-4000-8000-'+String(n).padStart(12,'0');
const results=[];
for(const size of [100,1000,5000]){
 const items=Array.from({length:size},(_,i)=>({id:id(i+1),description:'Engineering '+i,reference:'REAL-H',unit:'h',quantity:1.25,unit_cost:20,unit_sale:35,margin:0,discount:0,cost_source:{id:id(9000),kind:'service',snapshot:{unit_cost:20,sale_rate:35,revision:1}}}));
 const budget={items,include_tax:true,tax_rate:23,studio:{schema:1,groups:[{id:id(8000),name:'Engineering',kind:'engineering'}],assignments:Object.fromEntries(items.map(i=>[i.id,id(8000)])),panel_specs:{}}};
 const expected=quotationAnalysis(budget);assert.equal(expected.net,size*43.75);assert.equal(expected.costs,size*25);assert.equal(expected.gross,size*53.8125);
 const samples=[];for(let i=0;i<5;i++){const start=performance.now();assert.deepEqual(quotationAnalysis(budget),expected);samples.push(performance.now()-start);}samples.sort((a,b)=>a-b);
 results.push({lines:size,medianAnalysisMs:Number(samples[2].toFixed(3)),maxAnalysisMs:Number(samples[4].toFixed(3)),jsonBytes:Buffer.byteLength(JSON.stringify(budget)),net:expected.net,costs:expected.costs,gross:expected.gross});
}
const output=process.env.TERCIS_INDUSTRIAL_OUTPUT||'output/industrial-engine-20261205';await mkdir(output,{recursive:true});
await writeFile(output+'/performance.json',JSON.stringify({scope:'Local Node CPU, synthetic source-aware hourly quotations; five samples after warmup; no production or network claim',node:process.version,measuredAt:new Date().toISOString(),results},null,2)+'\n');
console.log(JSON.stringify(results));
