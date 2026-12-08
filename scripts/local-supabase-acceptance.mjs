// Real local Supabase services only. Refuses hosted URLs and never prints credentials.
import {readFile,writeFile} from 'node:fs/promises';
import {randomUUID,randomBytes,createHmac,createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {createClient} from '@supabase/supabase-js';

const directory=process.argv.includes('--workdir')?process.argv[process.argv.indexOf('--workdir')+1]:'.tools.local/local-integration';
// Prefer piping `supabase status --output json`: credentials never touch disk.
let configText='';
if(process.argv.includes('--stdin')){for await(const chunk of process.stdin)configText+=chunk;}
else configText=await readFile(directory+'/status.json','utf8');
let config;
try{config=JSON.parse(configText.replace(/^\uFEFF/,'').replace(/^[^{]*/,''));}
catch{throw Error('Local Supabase configuration unavailable; credentials omitted');}
configText='';
const url=config.API_URL??config.api_url;
const publicKey=config.ANON_KEY??config.anon_key,serviceKey=config.SERVICE_ROLE_KEY??config.service_role_key;
if(!url||new URL(url).hostname!=='127.0.0.1'||new URL(url).port!=='54321'||!publicKey||!serviceKey)throw Error('Only isolated localhost:54321 credentials are accepted');
const client=key=>createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}});
const service=client(serviceKey),a=client(publicKey),b=client(publicKey),member=client(publicKey);
const run=randomUUID(),password='Local-Test-'+randomBytes(24).toString('hex');
const accounts={a:'qa-a-'+run+'@example.test',b:'qa-b-'+run+'@example.test',member:'qa-member-'+run+'@example.test'};
const checks=[];
function success(result,label){if(result.error)throw Error(label+': '+result.error.message);return result.data;}
function pass(label){checks.push(label);console.log('PASS '+label);}
function totp(secret){
 const alphabet='ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';let bits=0,value=0;const bytes=[];
 for(const ch of secret.replace(/=+$/,'').toUpperCase()){const index=alphabet.indexOf(ch);if(index<0)throw Error('Invalid TOTP secret');value=(value<<5)|index;bits+=5;if(bits>=8){bytes.push((value>>>(bits-8))&255);bits-=8;}}
 const counter=Buffer.alloc(8);counter.writeBigUInt64BE(BigInt(Math.floor(Date.now()/30000)));
 const hash=createHmac('sha1',Buffer.from(bytes)).update(counter).digest(),offset=hash.at(-1)&15;
 return String((hash.readUInt32BE(offset)&0x7fffffff)%1000000).padStart(6,'0');
}
async function mfa(auth){
 const factor=success(await auth.mfa.enroll({factorType:'totp',friendlyName:'Local acceptance '+run}),'Enroll MFA');
 success(await auth.mfa.challengeAndVerify({factorId:factor.id,code:totp(factor.totp.secret)}),'Verify MFA');
 assert.equal(success(await auth.mfa.getAuthenticatorAssuranceLevel(),'Read assurance').currentLevel,'aal2');
}
const organizations=success(await service.from('organizations').insert([{slug:'qa-a-'+run,name:'Local QA A'},{slug:'qa-b-'+run,name:'Local QA B'}]).select('id,slug'),'Create local organizations');
const orgA=organizations.find(row=>row.slug==='qa-a-'+run).id,orgB=organizations.find(row=>row.slug==='qa-b-'+run).id;
const users={};
for(const name of ['a','b','member'])users[name]=success(await service.auth.admin.createUser({email:accounts[name],password,email_confirm:true,user_metadata:{full_name:'Local QA '+name}}),'Create disposable Auth user').user;
for(const [name,org] of [['a',orgA],['b',orgB]])success(await service.from('profiles').update({organization_id:org,role:'company_admin',active:true,collaborator_type:'internal'}).eq('id',users[name].id).select('id').single(),'Bootstrap local administrator');
success(await a.auth.signInWithPassword({email:accounts.a,password}),'Sign in A');
success(await b.auth.signInWithPassword({email:accounts.b,password}),'Sign in B');
success(await member.auth.signInWithPassword({email:accounts.member,password}),'Sign in pending member');
assert.ok((await a.rpc('tercis_account_directory')).error,'AAL1 admin must be refused');
await mfa(a.auth);await mfa(b.auth);pass('Real password login, AAL1 refusal and TOTP MFA producing AAL2 sessions');
const token=success(await a.rpc('tercis_create_named_team_invite',{p_email:accounts.member,p_name:'Invited QA member'}),'Create local invite');
assert.equal(success(await member.rpc('tercis_accept_organization_invite',{p_token:token}),'Accept invitation'),orgA);
let page=success(await a.rpc('tercis_account_directory',{p_state:'inactive'}),'Read pending accounts');
assert.ok(page.items.some(row=>row.id===users.member.id));
success(await a.rpc('tercis_admin_update_user',{p_user_id:users.member.id,p_role:'collaborator',p_active:true,p_company_id:null}),'Approve member');
page=success(await b.rpc('tercis_account_directory'),'Read organization B');
assert.ok(page.items.every(row=>row.organization_id===orgB));assert.ok(!page.items.some(row=>row.id===users.member.id));
assert.ok((await b.rpc('tercis_admin_update_user',{p_user_id:users.member.id,p_role:'collaborator',p_active:false,p_company_id:null})).error);
pass('Real invitation acceptance, pending directory, approval and cross-organization administration refusal');
const company=success(await service.from('companies').insert({name:'Local QA customer',organization_id:orgA,created_by:users.a.id,active:true}).select('id').single(),'Create local customer');
const budgetId=randomUUID(),date=new Date().toISOString().slice(0,10),validUntil=new Date(Date.now()+30*86400000).toISOString().slice(0,10);
const receipt=success(await a.rpc('save_budget_commercial',{p_budget:{id:budgetId,name:'Local acceptance quote',ref:'QA',company_id:company.id,assigned_to:users.member.id,status:'rascunho',date,valid_until:validUntil,version:1,notes:'INTERNAL QA NOTE',commercial_document:{issuer_name:'Local QA issuer',payment_terms:'30 days',public_notes:'Public QA condition'}},p_items:[{id:randomUUID(),description:'Local test line',quantity:2,unit_cost:10,margin:20,discount:0}]}).single(),'Save commercial document');
assert.equal(receipt.id,budgetId);
assert.equal(success(await a.from('budgets').select('commercial_document').eq('id',budgetId).single(),'Read committed document').commercial_document.public_notes,'Public QA condition');
assert.equal(success(await b.from('budgets').select('id').eq('id',budgetId),'Read foreign quote').length,0);
assert.equal(success(await member.from('budgets').select('id').eq('id',budgetId),'Read assigned quote').length,1);
success(await a.rpc('tercis_admin_update_user',{p_user_id:users.member.id,p_role:'collaborator',p_active:false,p_company_id:null}),'Suspend local member');
assert.equal(success(await member.from('budgets').select('id').eq('id',budgetId),'Read after suspension').length,0);
assert.ok((await member.rpc('tercis_company_team')).error);
pass('Actual PostgREST RLS: commercial save, cross-tenant read denial and immediate suspension with an existing JWT');
const bytes=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jBz0AAAAASUVORK5CYII=','base64');
const path=users.a.id+'/'+randomUUID()+'.png';
success(await a.storage.from('tercis-profile-media').upload(path,bytes,{contentType:'image/png'}),'Upload private photo');
success(await a.from('profiles').update({avatar_url:path}).eq('id',users.a.id).select('id').single(),'Associate private photo');
let blob=success(await a.storage.from('tercis-profile-media').download(path),'Download own private photo');
const photoHash=createHash('sha256').update(Buffer.from(await blob.arrayBuffer())).digest('hex');assert.equal(photoHash,createHash('sha256').update(bytes).digest('hex'));
assert.ok((await b.storage.from('tercis-profile-media').download(path)).error);
// Exercise byte-level restoration on disposable local Storage, not a production object.
success(await a.storage.from('tercis-profile-media').remove([path]),'Remove local recovery fixture');
assert.ok((await a.storage.from('tercis-profile-media').download(path)).error);
success(await a.storage.from('tercis-profile-media').upload(path,bytes,{contentType:'image/png'}),'Restore private photo');
blob=success(await a.storage.from('tercis-profile-media').download(path),'Read restored photo');
assert.equal(createHash('sha256').update(Buffer.from(await blob.arrayBuffer())).digest('hex'),photoHash);
pass('Real private Storage upload/read, foreign-tenant denial, deletion and SHA-256 verified restoration');
// The local mail sink receives this message; no external mailbox is contacted.
success(await member.auth.resetPasswordForEmail(accounts.member,{redirectTo:'http://127.0.0.1:3000'}),'Request local recovery email');
let recovery;
for(let i=0;i<20&&!recovery;i++){
 const inbox=await fetch('http://127.0.0.1:54324/api/v1/messages').then(r=>r.json());
 const message=(inbox.messages??[]).find(row=>(row.To??[]).some(to=>to.Address===accounts.member));
 if(message){const detail=await fetch('http://127.0.0.1:54324/api/v1/message/'+message.ID).then(r=>r.json());const text=(detail.Text??'')+' '+(detail.HTML??'');const link=text.match(/https?:[^\s"<>]+\/auth\/v1\/verify\?[^\s"<>]+/);if(link)recovery=new URL(link[0].replaceAll('&amp;','&'));}
 if(!recovery)await new Promise(resolve=>setTimeout(resolve,250));
}
if(!recovery)throw Error('Local recovery mail did not contain a verification link');
assert.equal(recovery.hostname,'127.0.0.1');
const recovering=client(publicKey);
success(await recovering.auth.verifyOtp({token_hash:recovery.searchParams.get('token'),type:'recovery'}),'Verify real recovery token');
const changedPassword='Recovered-'+randomBytes(24).toString('hex');
success(await recovering.auth.updateUser({password:changedPassword}),'Update password of suspended local account');
assert.ok((await client(publicKey).auth.signInWithPassword({email:accounts.member,password})).error);
success(await client(publicKey).auth.signInWithPassword({email:accounts.member,password:changedPassword}),'Sign in with recovered password');
assert.ok((await recovering.rpc('tercis_company_team')).error,'Password recovery must not activate the suspended account');
pass('Real recovery email captured locally, token verification and password change without reactivating a suspended account');
const report={scope:'isolated-real-local-supabase',project:'localhost:54321',workspace:directory,createdAt:new Date().toISOString(),checks,organizations:[orgA,orgB],users:Object.values(users).map(user=>user.id),budgetId,photoPath:path,photoSha256:photoHash,productionValidated:false};
await writeFile(directory+'/acceptance.json',JSON.stringify(report,null,2)+'\n');
for(const c of [a,b,member,recovering])c.auth.stopAutoRefresh();
console.log(JSON.stringify({checks:checks.length,report:directory+'/acceptance.json',productionValidated:false}));
