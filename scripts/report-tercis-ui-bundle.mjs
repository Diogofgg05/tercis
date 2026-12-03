import {readFile,readdir,mkdir,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {gzipSync} from 'node:zlib';

async function measure(directory){
 const rows=[];
 for(const name of await readdir(directory))if(/\.(css|js)$/.test(name)){
  const content=await readFile(join(directory,name));
  rows.push({file:name,bytes:content.length,gzipBytes:gzipSync(content).length});
  if(name.endsWith('.js')&&['Fundamentos e componentes','/__tercis-ui','TERCIS UI · laboratório local'].some(marker=>content.includes(marker)))throw Error('Development-only UI lab found in production: '+name);
 }
 const sum=ext=>rows.filter(r=>r.file.endsWith(ext)).reduce((acc,r)=>({bytes:acc.bytes+r.bytes,gzipBytes:acc.gzipBytes+r.gzipBytes}),{bytes:0,gzipBytes:0});
 return {directory,css:sum('.css'),javascriptAllChunks:sum('.js'),largest:rows.sort((a,b)=>b.bytes-a.bytes).slice(0,5),developmentLabAbsent:true};
}
const after=await measure('dist/assets');
const before=process.argv[2]?await measure(join(process.argv[2],'dist/assets')):null;
const output={measuredAt:new Date().toISOString(),method:'Filesystem byte lengths and Node gzip; sums of all emitted chunks are not initial page transfer, browser performance or hosted Lighthouse scores.',before,after};
await mkdir('output/design-review/global-system',{recursive:true});
await writeFile('output/design-review/global-system/bundle.json',JSON.stringify(output,null,2)+'\n');
console.log(JSON.stringify({before:before?.css,after:after.css,developmentLabAbsent:after.developmentLabAbsent}));
