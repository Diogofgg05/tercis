// Packages actual successful checks; does not execute or invent test results.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {readFile,writeFile,mkdir,readdir} from 'node:fs/promises';
const root='output/commercial-operations-20261206',baseline='20942b38883e039127eabfef9e94ac528eb0eb06';
const decode=b=>(b[0]===255&&b[1]===254?b.subarray(2).toString('utf16le'):b.toString('utf8').replace(/^\uFEFF/,'')).replace(/\r\n/g,'\n');
const sha=b=>createHash('sha256').update(b).digest('hex');
await mkdir(root+'/logs',{recursive:true});
await writeFile(root+'/.gitattributes','* -text\n*.log -whitespace\n');
await writeFile(root+'/.gitignore','!logs/\n!logs/**\n!*.log\n');
for(const name of ['baseline-types','baseline-tests','baseline-browser','types','lint','frontend','sql','build','ui','concurrency','browser','editor'])await writeFile(root+'/logs/'+name+'.log',decode(await readFile('.tools.local/operations-'+name+'.log')));
const log=async name=>readFile(root+'/logs/'+name+'.log','utf8');
const front=await log('frontend'),sql=await log('sql');
const tests=Number(front.match(/ℹ tests (\d+)/)?.[1]),passed=Number(front.match(/ℹ pass (\d+)/)?.[1]);
assert.equal(tests,190);assert.equal(passed,tests);assert.match(front,/ℹ fail 0/);
assert.match(sql,/PASS 88 migrations in clean PostgreSQL/);assert.equal(sql.split('\n').filter(l=>l.startsWith('PASS tests/')).length,81);
assert.doesNotMatch(await log('types'),/error TS\d+/);assert.doesNotMatch(await log('lint'),/[1-9]\d* problems? \(/);assert.match(await log('build'),/built in/);assert.match(await log('ui'),/22 contrast pairs passed/);
const browser=JSON.parse(await readFile(root+'/after/results.json','utf8')),editor=JSON.parse(await readFile(root+'/editor-regressions/results.json','utf8'));
for(const r of [browser,editor]){assert.deepEqual(r.pageErrors,[]);assert.ok(r.audits.every(a=>a.violations.length===0));}
const race=JSON.parse(await readFile(root+'/concurrent-save.json','utf8'));assert.equal(race.status,'pass');assert.equal(race.secondWriterRejectedWith,'40001');assert.equal(race.customerRace.secondRejectedWith,'40001');
const git=args=>execFileSync('git',args,{encoding:'utf8'}).trim();
const paths=[...new Set((git(['diff','--name-only',baseline])+'\n'+git(['ls-files','--others','--exclude-standard'])).split('\n'))].filter(p=>/^(src\/|supabase\/|tests\/|scripts\/|docs\/|\.github\/)/.test(p)).sort();
const code=[];for(const path of paths)code.push({path,sha256:sha(await readFile(path))});
const summary={recordedAt:new Date().toISOString(),branch:git(['branch','--show-current']),baseline,scope:'Local source, disposable PostgreSQL with real migration grants/RLS and synthetic Auth, real Edge with synthetic API. No hosted database or real email delivery validated.',frontend:{tests,passed},postgres:{migrations:88,suites:81},browser:{checks:browser.checks.length+editor.checks.length,accessibilityAudits:browser.audits.length+editor.audits.length,violations:0},concurrency:{save:'first commit retained; stale 40001',customerAcceptance:'first commit retained; stale 40001'},baselineEvidence:{frontendTests:184,captures:4},code};
await writeFile(root+'/validation.json',JSON.stringify(summary,null,2)+'\n');
async function files(dir){const all=[];for(const e of await readdir(dir,{withFileTypes:true})){const path=dir+'/'+e.name;if(e.isDirectory())all.push(...await files(path));else all.push(path);}return all;}
for(const path of await files(root))if(/\.(json|txt|log|html|md)$/.test(path))await writeFile(path,decode(await readFile(path)));
const manifest=[];for(const path of (await files(root)).sort())if(!path.endsWith('/SHA256SUMS.txt'))manifest.push(sha(await readFile(path))+'  '+path.slice(root.length+1));
await writeFile(root+'/SHA256SUMS.txt',manifest.join('\n')+'\n');
console.log(JSON.stringify({tests,sqlSuites:81,browserChecks:summary.browser.checks,accessibilityAudits:summary.browser.accessibilityAudits,codeFiles:code.length,evidenceFiles:manifest.length}));
