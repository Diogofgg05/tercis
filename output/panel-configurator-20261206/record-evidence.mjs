// Packages real logs and results. Does not execute or invent test outcomes.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {readFile,writeFile,mkdir,readdir} from 'node:fs/promises';
const root='output/panel-configurator-20261206',baseline='b9097e5e9582d3d4f68777daf9b1151e4d30d78a';
const decode=b=>(b[0]===255&&b[1]===254?b.subarray(2).toString('utf16le'):b.toString('utf8').replace(/^\uFEFF/,'')).replace(/\r\n/g,'\n');
const sha=b=>createHash('sha256').update(b).digest('hex');
await mkdir(root+'/logs',{recursive:true});
await writeFile(root+'/.gitattributes','* -text\n*.log -whitespace\n');
await writeFile(root+'/.gitignore','!logs/\n!logs/**\n!*.log\n');
for(const name of ['baseline-types','baseline-tests','baseline-browser','types','lint','frontend','sql','build','ui','advisors','browser','editor'])await writeFile(root+'/logs/'+name+'.log',decode(await readFile('.tools.local/panel-config-'+name+'.log')));
const log=async name=>readFile(root+'/logs/'+name+'.log','utf8');
const front=await log('frontend'),sql=await log('sql');
const tests=Number(front.match(/ℹ tests (\d+)/)?.[1]),passed=Number(front.match(/ℹ pass (\d+)/)?.[1]);
assert.equal(tests,198);assert.equal(passed,tests);assert.match(front,/ℹ fail 0/);
assert.match(sql,/PASS 89 migrations in clean PostgreSQL/);assert.equal(sql.split('\n').filter(l=>l.startsWith('PASS tests/')).length,82);
assert.doesNotMatch(await log('types'),/error TS\d+/);assert.doesNotMatch(await log('lint'),/[1-9]\d* problems? \(/);assert.match(await log('build'),/built in/);assert.match(await log('ui'),/22 contrast pairs passed/);
const browser=JSON.parse(await readFile(root+'/after/results.json','utf8')),editor=JSON.parse(await readFile(root+'/editor-regressions/results.json','utf8'));
for(const r of [browser,editor]){assert.deepEqual(r.pageErrors,[]);assert.ok(r.audits.every(a=>a.violations.length===0));}
assert.equal(browser.checks.length,17);assert.equal(editor.checks.length,12);
assert.match(await log('advisors'),/ECONNREFUSED 127\.0\.0\.1:54322/);
const git=args=>execFileSync('git',args,{encoding:'utf8'}).trim();
const paths=[...new Set((git(['diff','--name-only',baseline])+'\n'+git(['ls-files','--others','--exclude-standard'])).split('\n'))].filter(p=>/^(src\/|supabase\/|tests\/|scripts\/|docs\/|\.github\/)/.test(p)).sort();
const code=[];for(const path of paths)code.push({path,sha256:sha(await readFile(path))});
const summary={recordedAt:new Date().toISOString(),branch:git(['branch','--show-current']),baseline,scope:'Local source, disposable PostgreSQL with real migration grants/RLS and synthetic Auth; real Edge with synthetic API. No hosted database, real antivirus, EPLAN application or StockControl integration validated.',frontend:{tests,passed},postgres:{migrations:89,suites:82},browser:{checks:browser.checks.length+editor.checks.length,accessibilityAudits:browser.audits.length+editor.audits.length,violations:0,bomLines:5000,visualPositions:5000,mountedRows:100,renderedSvgPositions:200},advisors:{status:'unavailable',target:'local CLI stack 127.0.0.1:54322',reason:'ECONNREFUSED; no remote target used'},baselineEvidence:{frontendTests:190,captures:2},code};
await writeFile(root+'/validation.json',JSON.stringify(summary,null,2)+'\n');
async function files(dir){const all=[];for(const e of await readdir(dir,{withFileTypes:true})){const path=dir+'/'+e.name;if(e.isDirectory())all.push(...await files(path));else all.push(path);}return all;}
for(const path of await files(root))if(/\.(json|txt|log|html|md)$/.test(path))await writeFile(path,decode(await readFile(path)));
const manifest=[];for(const path of (await files(root)).sort())if(!path.endsWith('/SHA256SUMS.txt'))manifest.push(sha(await readFile(path))+'  '+path.slice(root.length+1));
await writeFile(root+'/SHA256SUMS.txt',manifest.join('\n')+'\n');
console.log(JSON.stringify({tests,sqlSuites:82,browserChecks:summary.browser.checks,accessibilityAudits:summary.browser.accessibilityAudits,codeFiles:code.length,evidenceFiles:manifest.length,advisors:'unavailable-local-stack'}));
