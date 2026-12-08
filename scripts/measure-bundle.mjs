import {readFile,readdir,writeFile,mkdir} from 'node:fs/promises';
import {gzipSync} from 'node:zlib';
import path from 'node:path';
const directory=process.argv[2]??'dist',output=process.argv[3]??'output/production-readiness-20261206/bundle.json';
const html=await readFile(path.join(directory,'index.html'),'utf8'),assets=[];
for(const name of await readdir(path.join(directory,'assets'))){if(!/\.(js|css)$/.test(name))continue;const content=await readFile(path.join(directory,'assets',name));assets.push({name,bytes:content.length,gzip:gzipSync(content).length});}
const initial=new Set(),pending=[...html.matchAll(/(?:src|href)="\/assets\/([^"?]+\.js)"/g)].map(m=>m[1]);
while(pending.length){const file=pending.pop();if(initial.has(file))continue;initial.add(file);const code=await readFile(path.join(directory,'assets',file),'utf8');for(const m of code.matchAll(/(?:\bfrom\s*|\bimport\s*)["']\.\/([^"']+\.js)["']/g))pending.push(m[1]);}
const report={method:'Static production assets; gzip at default Node compression; static initial import graph, excludes dynamic imports. Not a network, LCP, INP or real-user measurement.',assets,initial:[...initial],initialJs:assets.filter(a=>initial.has(a.name)).reduce((r,a)=>({bytes:r.bytes+a.bytes,gzip:r.gzip+a.gzip}),{bytes:0,gzip:0})};
await mkdir(path.dirname(output),{recursive:true});await writeFile(output,JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify({initialJs:report.initialJs,largest:assets.sort((a,b)=>b.bytes-a.bytes).slice(0,4)}));
