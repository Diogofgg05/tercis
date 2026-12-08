// Read-only inventory. Accepts a schema snapshot from a read-only database query.
// Does not load credentials, contact a server or modify a database.
import {readFile,readdir,writeFile} from 'node:fs/promises';
import path from 'node:path';
import ts from 'typescript';
async function walk(dir){
  const entries=await readdir(dir,{withFileTypes:true});
  return (await Promise.all(entries.filter(e=>e.name!=='.temp').map(e=>e.isDirectory()
    ?walk(dir+'/'+e.name):[dir+'/'+e.name]))).flat();
}
const schemaArg=process.argv.indexOf('--schema');
if(schemaArg<0)throw new Error('Usage: node scripts/audit-contracts.mjs --schema schema.json [--report report.json]');
const schema=JSON.parse(await readFile(process.argv[schemaArg+1],'utf8'));
const files=(await Promise.all([walk('src'),walk('supabase/functions')])).flat().filter(f=>/\.tsx?$/.test(f));
const graph=new Map(),calls=[],issues=[];
for(const file of files){
  const source=await readFile(file,'utf8');
  const ast=ts.createSourceFile(file,source,ts.ScriptTarget.Latest,true);
  const imports=ts.preProcessFile(source).importedFiles.map(i=>i.fileName).filter(i=>i.startsWith('.'));
  graph.set(file,imports.map(i=>{
    const stem=path.posix.normalize(path.posix.join(path.posix.dirname(file),i));
    return [stem,stem+'.ts',stem+'.tsx',stem+'/index.ts',stem+'/index.tsx'].find(candidate=>files.includes(candidate));
  }).filter(Boolean));
  const visit=node=>{
    if(ts.isCallExpression(node)&&ts.isPropertyAccessExpression(node.expression)){
      const method=node.expression.name.text,arg=node.arguments[0];
      if(['rpc','from'].includes(method)&&arg&&ts.isStringLiteral(arg)){
        const storage=/\.storage$/.test(node.expression.expression.getText(ast));
        const call={file,line:ast.getLineAndCharacterOfPosition(node.getStart()).line+1,kind:storage?'storage':method,name:arg.text};
        if(method==='rpc'){
          const variants=schema.functions.filter(f=>f.name===arg.text);
          if(!variants.length)issues.push({...call,problem:'Function missing from supplied public schema snapshot'});
          const args=node.arguments[1];
          if(variants.length&&args&&ts.isObjectLiteralExpression(args)){
            for(const prop of args.properties){
              if(!prop.name)continue;
              const name=prop.name.getText(ast).replace(/^['"]|['"]$/g,'');
              if(!variants.some(f=>f.arg_names?.includes(name)))issues.push({...call,problem:'Unknown RPC argument: '+name});
            }
          }
        }else if(!storage&&!schema.columns.some(c=>c.table_name===arg.text))issues.push({...call,problem:'Table missing from supplied public schema snapshot'});
        calls.push(call);
      }
    }
    ts.forEachChild(node,visit);
  };
  visit(ast);
}
const reachable=new Set();
function trace(file){if(reachable.has(file))return;reachable.add(file);for(const dependency of graph.get(file)??[])trace(dependency);}
trace('src/main.tsx');
const report={files:files.length,frontendFiles:files.filter(f=>f.startsWith('src/')).length,
  reachableFrontendFiles:[...reachable].sort(),
  unreachableFromEntry:files.filter(f=>f.startsWith('src/')&&!reachable.has(f)),
  edgeFunctions:(await readdir('supabase/functions',{withFileTypes:true})).filter(e=>e.isDirectory()&&!e.name.startsWith('_')).map(e=>e.name).sort(),
  rpcCount:new Set(calls.filter(c=>c.kind==='rpc').map(c=>c.name)).size,
  calls,issues,limits:['Checks literal table and RPC names and literal argument objects only. Does not certify columns, dynamic calls, privileges or RLS.','Unreachable from src/main.tsx can still be used by tests, scripts or external consumers.']};
const outputArg=process.argv.indexOf('--report');
if(outputArg>=0)await writeFile(process.argv[outputArg+1],JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify({...report,reachableFrontendFiles:report.reachableFrontendFiles.length,calls:report.calls.length},null,2));
if(issues.length)process.exitCode=1;
