import {execFileSync} from 'node:child_process';
import {mkdir,cp,readFile,writeFile,rm,lstat} from 'node:fs/promises';
import path from 'node:path';
const target=process.argv[2];if(!target)throw Error('Provide the dedicated staging Site checkout');
console.log('Ready for public staging configuration JSON on stdin');
let raw=await new Promise(resolve=>{let text='';process.stdin.setEncoding('utf8');process.stdin.on('data',chunk=>{text+=chunk;if(text.includes('\n')){process.stdin.pause();resolve(text.slice(0,text.indexOf('\n')));}});});
const input=JSON.parse(raw);raw='';
if(input.API_URL!=='https://bhmbiyshdhkzqhgbtqkd.supabase.co'||typeof input.PUBLIC_KEY!=='string')throw Error('Only the independent TERCIS staging project is allowed');
if(!input.PUBLIC_KEY.startsWith('sb_publishable_')){
 let payload;try{payload=JSON.parse(Buffer.from(input.PUBLIC_KEY.split('.')[1],'base64url').toString('utf8'));}catch{throw Error('A publishable key is required');}
 if(payload.role!=='anon'||payload.ref!=='bhmbiyshdhkzqhgbtqkd')throw Error('Service-role and foreign keys are refused');
}
const env={...process.env,VITE_SUPABASE_URL:input.API_URL,VITE_SUPABASE_ANON_KEY:input.PUBLIC_KEY,VITE_ENABLE_DEMO:'false',VITE_QUOTE_EMAIL_ENABLED:'false'};
for(const file of ['scripts/build-tercis-ui-tokens.mjs','scripts/release-manifest.mjs','node_modules/vite/bin/vite.js'])execFileSync(process.execPath,[file,...(file.includes('vite.js')?['build']:[])],{env,stdio:'inherit'});
const manifest=JSON.parse((await readFile(path.join(target,'.openai/hosting.json'),'utf8')).replace(/^\uFEFF/,''));
if(manifest.project_id!=='appgprj_6b17fa1ab02881918e8f1c0b1db8141a')throw Error('Refusing to overwrite another Site');
const absolute=path.resolve(target),expected=path.resolve('C:/Users/Diogo/Downloads/tercis-fix-tercis-published-client-feed/tercis-fix-tercis-published-client-feed/.tools.local/staging-site'),output=path.resolve(absolute,'dist');
if(absolute!==expected||path.dirname(output)!==expected||path.basename(output)!=='dist')throw Error('Unsafe staging build destination');
const existing=await lstat(output).catch(()=>null);if(existing?.isSymbolicLink())throw Error('Refusing to replace linked staging output');
console.log('Replacing verified staging build output: '+output);await rm(output,{recursive:true,force:true});await mkdir(output,{recursive:true});await cp('dist',output,{recursive:true});
const policy="default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https:; font-src 'self' data:; connect-src 'self' https://bhmbiyshdhkzqhgbtqkd.supabase.co wss://bhmbiyshdhkzqhgbtqkd.supabase.co; worker-src 'self' blob:; frame-src 'self' blob:; object-src 'none'; base-uri 'self'; form-action 'self'";
const html=path.join(output,'index.html');await writeFile(html,(await readFile(html,'utf8')).replace('<head>','<head>\n<meta http-equiv="Content-Security-Policy" content="'+policy+'">'));
await writeFile(path.join(target,'.openai/hosting.json'),JSON.stringify(manifest,null,2)+'\n');
await writeFile(path.join(target,'package.json'),JSON.stringify({name:'tercis-staging-static',version:'0.30.0-rc.4',private:true},null,2)+'\n');
await writeFile(path.join(target,'.gitattributes'),'* -text\n');
await writeFile(path.join(target,'README.md'),'TERCIS private staging. Independent Supabase project bhmbiyshdhkzqhgbtqkd. Built from the release candidate; public browser key only. No server secrets, production data or enabled email service.\n');
console.log('Staging static build prepared; not yet published.');
