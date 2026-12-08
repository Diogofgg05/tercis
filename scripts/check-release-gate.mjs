import {readFile} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
const file=process.argv[2]??'docs/release-evidence.json',evidence=JSON.parse(await readFile(file,'utf8'));
const candidate=process.env.GITHUB_SHA??execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();
const required=['ci','hostedAuthRoles','hostedMfa','hostedSecurityHeaders','threeTenantIsolation','hostedStorageAndRealtime','hostedConcurrency','hostedRecovery','hostedMonitoring','emailAndPublishedPdf','hostedAntivirus','independentSecurityReview','manualAccessibility','hostedPerformance'];
const issues=[];
if(evidence.schema!==1)issues.push('Invalid evidence schema');
if(evidence.candidateSha!==candidate)issues.push('Evidence does not match the candidate commit');
if(evidence.stagingProject!=='bhmbiyshdhkzqhgbtqkd')issues.push('Wrong staging project');
for(const name of required){const check=evidence.checks?.[name];if(check?.status!=='validated'||typeof check.evidence!=='string'||!check.evidence.trim())issues.push(name+': evidence pending');}
if(issues.length){console.error('PRODUCTION GATE BLOCKED\n'+issues.map(s=>'- '+s).join('\n'));process.exitCode=1;}
else console.log('Evidence checklist passed for '+candidate+'. Separate environment approval, backup and explicit production authorization remain required. No deployment performed.');
