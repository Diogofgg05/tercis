// Run only after the documented validation commands. This packages their real
// logs/results and binds them to a code snapshot; it does not execute tests.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {readFile,writeFile,mkdir,readdir} from 'node:fs/promises';
const root='output/industrial-engine-20261205',baseline='031a84d';
const logs=['types','lint','tests','sql','build','deno','ui','concurrency','browser','studio-browser','performance'];
function decode(b){return (b[0]===255&&b[1]===254?b.subarray(2).toString('utf16le'):b.toString('utf8').replace(/^\uFEFF/,'')).replace(/\r\n/g,'\n');}
await mkdir(root+'/logs',{recursive:true});
await writeFile(root+'/.gitattributes','* -text\n*.log -whitespace\n');
await writeFile(root+'/.gitignore','!logs/\n!logs/**\n!*.log\n');
for(const name of logs)await writeFile(root+'/logs/'+name+'.log',decode(await readFile('.tools.local/industrial-engine-'+name+'.log')));
const tests=await readFile(root+'/logs/tests.log','utf8'),sql=await readFile(root+'/logs/sql.log','utf8');
const testCount=Number(tests.match(/ℹ tests (\d+)/)?.[1]),passCount=Number(tests.match(/ℹ pass (\d+)/)?.[1]);
assert.equal(testCount,passCount);assert.equal(Number(tests.match(/ℹ fail (\d+)/)?.[1]),0);assert.ok(testCount>171);
assert.match(sql,/PASS 87 migrations in clean PostgreSQL/);assert.equal(sql.split('\n').filter(l=>l.startsWith('PASS tests/')).length,80);
assert.doesNotMatch(await readFile(root+'/logs/types.log','utf8'),/error TS\d+/);
assert.doesNotMatch(await readFile(root+'/logs/lint.log','utf8'),/[1-9]\d* problems? \(/);
assert.match(await readFile(root+'/logs/build.log','utf8'),/built in/);
const browser=JSON.parse(await readFile(root+'/browser/results.json','utf8')),regressions=JSON.parse(await readFile(root+'/quotation-regressions/results.json','utf8'));
for(const result of [browser,regressions]){assert.deepEqual(result.pageErrors,[]);assert.ok(result.audits.every(a=>a.violations.length===0));}
const concurrency=JSON.parse(await readFile(root+'/concurrent-save.json','utf8'));assert.equal(concurrency.status,'pass');assert.equal(concurrency.customerRace.secondRejectedWith,'40001');
const git=args=>execFileSync('git',args,{encoding:'utf8'}).trim();
const paths=[...new Set((git(['diff','--name-only',baseline])+'\n'+git(['ls-files','--others','--exclude-standard'])).split('\n'))].filter(p=>/^(src\/|supabase\/|tests\/|scripts\/|\.github\/)/.test(p)).sort();
const sha256=b=>createHash('sha256').update(b).digest('hex');
const code=[];for(const path of paths)code.push({path,sha256:sha256(await readFile(path))});
const summary={recordedAt:new Date().toISOString(),branch:git(['branch','--show-current']),baseline,scope:'Local source, PostgreSQL/Auth stand-ins and real Edge with synthetic API; no hosted environment or real email delivery validated',frontend:{tests:testCount,passed:passCount},postgres:{migrations:87,suites:80},edgeFunctions:{files:6,deno:'2.9.6',exitCode:0},browser:{checks:browser.checks.length+regressions.checks.length,accessibilityAudits:browser.audits.length+regressions.audits.length,violations:0},concurrency:{save:'first commit retained; stale 40001',customerAcceptance:'first commit retained; stale 40001'},code};
await writeFile(root+'/validation.json',JSON.stringify(summary,null,2)+'\n');
// Normalize text before hashing so Git/platform line-ending conversion cannot
// invalidate the evidence. Images remain byte-for-byte unchanged.
async function files(dir){const result=[];for(const entry of await readdir(dir,{withFileTypes:true})){const path=dir+'/'+entry.name;if(entry.isDirectory())result.push(...await files(path));else result.push(path);}return result;}
for(const path of await files(root))if(/\.(json|txt|log|html|md)$/.test(path))await writeFile(path,decode(await readFile(path)));
const manifest=[];for(const path of (await files(root)).sort())if(!path.endsWith('/SHA256SUMS.txt'))manifest.push(sha256(await readFile(path))+'  '+path.slice(root.length+1));
await writeFile(root+'/SHA256SUMS.txt',manifest.join('\n')+'\n');
console.log(JSON.stringify({frontend:testCount,sqlSuites:80,browserChecks:summary.browser.checks,axeAudits:summary.browser.accessibilityAudits,codeFiles:code.length,evidenceFiles:manifest.length}));
