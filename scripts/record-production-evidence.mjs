import {readFile,readdir,writeFile,mkdir,copyFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import path from 'node:path';
const root='output/production-readiness-20261206',hash=b=>createHash('sha256').update(b).digest('hex');
async function walk(dir){return (await Promise.all((await readdir(dir,{withFileTypes:true})).map(e=>e.isDirectory()?walk(path.join(dir,e.name)):path.join(dir,e.name)))).flat();}
for(const file of await walk(root))if(file.endsWith('.log')){const b=await readFile(file),text=(b[0]===255&&b[1]===254?b.toString('utf16le'):b.toString('utf8')).replace(/^\uFEFF/,'').replace(/\r\n/g,'\n');await writeFile(file,text);}
await writeFile(root+'/.gitattributes','* -text\n');await writeFile(root+'/.gitignore','!logs/\n!logs/**\n!*.log\n');
await mkdir(root+'/comparison',{recursive:true});
await copyFile('output/panel-configurator-20261206/after/visual-1440.png',root+'/comparison/baseline-fca6ea1.png');
await copyFile(root+'/browser/panels/canvas-1440.png',root+'/comparison/candidate-canvas.png');
const frontend=await readFile(root+'/logs/frontend.log','utf8'),postgres=await readFile(root+'/logs/postgres-restore.log','utf8');
const frontendTests=Number(/(?:ℹ|#) tests (\d+)/.exec(frontend)?.[1]),frontendPass=Number(/(?:ℹ|#) pass (\d+)/.exec(frontend)?.[1]);
if(!frontendTests||frontendTests!==frontendPass||!postgres.includes('PASS restored ownership, ACLs, RLS, functions and Auth/Storage fixture counts'))throw Error('Required test evidence incomplete');
const panels=JSON.parse(await readFile(root+'/browser/panels/results.json','utf8')),studio=JSON.parse(await readFile(root+'/browser/studio/results.json','utf8')),global=JSON.parse(await readFile(root+'/browser/global/after/supplemental-results.json','utf8'));
const tests={frontend:{tests:frontendTests,pass:frontendPass},postgres:{migrations:Number(/PASS (\d+) migrations/.exec(postgres)?.[1]),regressions:[...postgres.matchAll(/^PASS tests\/sql\//gm)].length,restoreSecurityMetadata:true},panels:{checks:panels.checks.length,audits:panels.audits.length},studio:{checks:(studio.results??studio.checks??[]).length,audits:studio.audits.length},global:{screens:global.screens.length,checks:global.checks.length}};
await writeFile(root+'/test-summary.json',JSON.stringify({scope:'Local source/runtime evidence. Hosted provider validation has separate scope. No production authorization.',tests},null,2)+'\n');
await writeFile(root+'/comparison/index.html','<!doctype html><html lang="pt"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>TERCIS — comparação real</title><style>body{font:16px system-ui;margin:24px;background:#f3f5f0;color:#203d31}img{max-width:100%;height:auto;border:1px solid #dce4da}section{max-width:1200px;margin:auto}figure{margin:24px 0}figcaption{margin-bottom:12px}</style><section><h1>Configuração de quadros: baseline e candidato</h1><p>Capturas de componentes reais; contas/API e dados sintéticos. Não são capturas de contas Supabase reais.</p><figure><figcaption>Baseline fca6ea1: captura preservada da entrega anterior, documento completo.</figcaption><img src="baseline-fca6ea1.png" alt="Editor visual anterior"></figure><figure><figcaption>Candidato: captura focada da biblioteca, desenho e propriedades; seleção e comandos reais.</figcaption><img src="candidate-canvas.png" alt="Configurador com três painéis"></figure></section></html>');
const files=(await walk(root)).filter(f=>!f.endsWith('evidence-sha256.json')).sort(),entries=[];
for(const file of files){const b=await readFile(file);entries.push({file:file.replaceAll('\\','/'),bytes:b.length,sha256:hash(b)});}
await writeFile(root+'/evidence-sha256.json',JSON.stringify({baseline:'fca6ea155fa311d3f8667656a20d12f6aac44eae',branch:'release/production-readiness-20261206',method:'Raw evidence bytes after UTF-8/LF log normalization; source and scope are documented in docs/PRODUCTION_READINESS.md.',files:entries},null,2)+'\n');
console.log(JSON.stringify({tests,artifacts:entries.length}));
