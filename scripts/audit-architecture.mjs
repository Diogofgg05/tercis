// Read-only architectural inventory. Findings are candidates, never deletion instructions.
import {readFile,readdir,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import path from 'node:path';
import ts from 'typescript';

async function walk(dir){
  const entries=await readdir(dir,{withFileTypes:true});
  const found=await Promise.all(entries.map(e=>e.isDirectory()?walk(path.join(dir,e.name)):[path.join(dir,e.name)]));
  return found.flat();
}
const files=(await walk('src')).filter(f=>/\.[cm]?tsx?$/.test(f)).map(f=>f.split(path.sep).join('/')).sort();
const shared=(await walk('supabase/functions/_shared')).filter(f=>/\.[cm]?tsx?$/.test(f)).map(f=>f.split(path.sep).join('/')).sort();
const known=new Set([...files,...shared]),graph=new Map(),runtime=new Map(),unresolved=[],sizes=[],hashes=new Map(),packages=new Set();
function resolve(file,specifier){
  const stem=path.posix.normalize(path.posix.join(path.posix.dirname(file),specifier));
  return [stem,stem.replace(/\.js$/,'.ts'),stem.replace(/\.jsx$/,'.tsx'),stem+'.ts',stem+'.tsx',stem+'/index.ts',stem+'/index.tsx'].find(f=>known.has(f));
}
for(const file of [...files,...shared]){
  const source=await readFile(file,'utf8');
  sizes.push({file,lines:source.split(/\r?\n/).length});
  const digest=createHash('sha256').update(source).digest('hex');
  hashes.set(digest,[...(hashes.get(digest)??[]),file]);
  const ast=ts.createSourceFile(file,source,ts.ScriptTarget.Latest,true);
  const all=new Set(),live=new Set();
  function add(specifier,typeOnly){
    if(!specifier.startsWith('.')){
      packages.add(specifier.startsWith('@')?specifier.split('/').slice(0,2).join('/'):specifier.split('/')[0]);
      return;
    }
    const target=resolve(file,specifier);
    if(target){all.add(target);if(!typeOnly)live.add(target);}
    else if(!/\.(css|scss|json|svg|png|jpg|webp|woff2?|ttf)(\?|$)/i.test(specifier))unresolved.push({file,specifier});
  }
  function visit(node){
    if(ts.isImportDeclaration(node)&&ts.isStringLiteral(node.moduleSpecifier)){
      const clause=node.importClause;
      const named=clause?.namedBindings;
      const onlyTypes=!!clause?.isTypeOnly||(!clause?.name&&named&&ts.isNamedImports(named)&&named.elements.length>0&&named.elements.every(e=>e.isTypeOnly));
      add(node.moduleSpecifier.text,!!onlyTypes);
    }else if(ts.isExportDeclaration(node)&&node.moduleSpecifier&&ts.isStringLiteral(node.moduleSpecifier)){
      add(node.moduleSpecifier.text,node.isTypeOnly);
    }else if(ts.isCallExpression(node)&&node.expression.kind===ts.SyntaxKind.ImportKeyword&&node.arguments.length===1&&ts.isStringLiteral(node.arguments[0])){
      add(node.arguments[0].text,false);
    }
    ts.forEachChild(node,visit);
  }
  visit(ast);graph.set(file,[...all].sort());runtime.set(file,[...live].sort());
}
// Tarjan strongly connected components, including self-imports.
function cycles(edges){
  let index=0;const indices=new Map(),low=new Map(),stack=[],active=new Set(),groups=[];
  function visit(node){
    indices.set(node,index);low.set(node,index++);stack.push(node);active.add(node);
    for(const next of edges.get(node)??[]){
      if(!indices.has(next)){visit(next);low.set(node,Math.min(low.get(node),low.get(next)));}
      else if(active.has(next))low.set(node,Math.min(low.get(node),indices.get(next)));
    }
    if(low.get(node)===indices.get(node)){
      const group=[];let next;
      do{next=stack.pop();active.delete(next);group.push(next);}while(next!==node);
      if(group.length>1||edges.get(node)?.includes(node))groups.push(group.sort());
    }
  }
  for(const node of edges.keys())if(!indices.has(node))visit(node);
  return groups.sort((a,b)=>a[0].localeCompare(b[0]));
}
const reachable=new Set();
function trace(file){if(reachable.has(file))return;reachable.add(file);for(const next of graph.get(file)??[])trace(next);}
if(known.has('src/main.tsx'))trace('src/main.tsx');
const manifest=JSON.parse(await readFile('package.json','utf8'));
const report={
  sourceFiles:files.length,
  sharedSourceFiles:shared.length,
  largestFiles:sizes.sort((a,b)=>b.lines-a.lines||a.file.localeCompare(b.file)).slice(0,25),
  runtimeCycleGroups:cycles(runtime),
  allImportCycleGroups:cycles(graph),
  exactDuplicateFiles:[...hashes.values()].filter(group=>group.length>1),
  notReachableFromMain:files.filter(file=>!reachable.has(file)),
  dependenciesNotImportedInScannedSource:Object.keys(manifest.dependencies??{}).filter(name=>!packages.has(name)),
  unresolvedRelativeImports:unresolved,
  limits:['Static literal imports only, no alias/plugin resolution or dynamic expressions.','Exact duplicate hashes do not identify semantic duplication.','Unreachable files and unreferenced packages may be used by tooling, CSS, tests or external consumers; do not remove automatically.','Cycle groups are candidates for review, not proof of runtime failure.']
};
const arg=process.argv.indexOf('--report');
if(arg>=0){if(!process.argv[arg+1])throw Error('Missing report path');await writeFile(process.argv[arg+1],JSON.stringify(report,null,2)+'\n');}
console.log(JSON.stringify(report,null,2));
if(process.argv.includes('--strict')&&(report.runtimeCycleGroups.length||report.allImportCycleGroups.length||report.unresolvedRelativeImports.length))process.exitCode=1;
