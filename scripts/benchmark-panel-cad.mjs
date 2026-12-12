import {build} from 'esbuild';
import {mkdir,writeFile} from 'node:fs/promises';
const bundle=await build({stdin:{contents:"export * from './src/quotation/panelCadModel';export * from './src/quotation/panelCadConstraints';",resolveDir:process.cwd()},bundle:true,write:false,platform:'node',format:'esm',logLevel:'silent'});
const {initialCad,instantiate,cadTemplates,CadSpatialIndex,constrain}=await import('data:text/javascript;base64,'+Buffer.from(bundle.outputFiles[0].text).toString('base64'));
const results=[];
for(const count of [100,250,500,1000]){
 const doc=initialCad({width:6000,height:8000,depth:300});doc.entities=Array.from({length:count},(_,i)=>instantiate(cadTemplates.find(t=>t.key==='device0'),'90000000-0000-4000-8000-'+String(i).padStart(12,'0'),40+(i%40)*140,40+Math.floor(i/40)*220));
 const start=performance.now(),index=new CadSpatialIndex(doc),buildMs=performance.now()-start,times=[];
 for(let i=0;i<500;i++){const e=doc.entities[i%count],t=performance.now();constrain(doc,e,e.x+5,e.y+5,5,10,index);times.push(performance.now()-t);}times.sort((a,b)=>a-b);results.push({components:count,indexBuildMs:buildMs,queryP50Ms:times[250],queryP95Ms:times[475],queryMaxMs:times[499]});
}
await mkdir('output/panel-babylon-20261210',{recursive:true});await writeFile('output/panel-babylon-20261210/cpu-benchmarks.json',JSON.stringify({scope:'Measured CPU spatial-index build and 500 placement queries per size. Does not measure rendering or electrical engineering.',node:process.version,results},null,2));console.log(JSON.stringify(results,null,2));
