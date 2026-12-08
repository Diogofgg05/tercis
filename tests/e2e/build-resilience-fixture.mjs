import {build} from 'esbuild';
import {mkdir,writeFile} from 'node:fs/promises';
const out='.tools.local/resilience';await mkdir(out,{recursive:true});
await build({stdin:{contents:`
import React,{useState} from 'react';import {createRoot} from 'react-dom/client';
import {MFAGate} from './src/auth/MFAGate';import {MFASettings} from './src/components/MFASettings';import {AppErrorBoundary} from './src/components/AppErrorBoundary';
function Probe(){const [crash,setCrash]=useState(false);if(crash)throw Error('Controlled render failure');return <MFAGate><MFASettings demoMode={false}/><button onClick={()=>setCrash(true)}>Testar recuperação</button></MFAGate>;}
createRoot(document.getElementById('root')).render(<AppErrorBoundary><Probe/></AppErrorBoundary>);
`,resolveDir:process.cwd(),loader:'tsx'},bundle:true,platform:'browser',format:'iife',outfile:out+'/app.js',jsx:'automatic',logLevel:'silent',plugins:[{name:'mfa-transport',setup(b){
 b.onLoad({filter:/[\\/]auth[\\/]context\.ts$/},()=>({loader:'js',contents:`
 import {useEffect,useState} from 'react';
 const subscribers=new Set();
 export function useAuth(){const [token,setToken]=useState('initial');useEffect(()=>{subscribers.add(setToken);return()=>subscribers.delete(setToken);},[]);
 window.__qa.rotateToken=()=>{window.__qa.level='aal1';subscribers.forEach(set=>set(value=>value+'-rotated'));};
 return {profile:{id:'actor',role:'company_admin',active:true},session:{user:{id:'actor'},access_token:token},signOut:async()=>{window.__qa.signedOut=true;}};}`}));
 b.onLoad({filter:/[\\/]lib[\\/]supabase\.ts$/},()=>({loader:'js',contents:`
 const qa=window.__qa={level:'aal1',signedOut:false,factors:[{id:'primary',status:'verified',friendly_name:'Principal'},{id:'backup',status:'verified',friendly_name:'Reserva'}],verified:[]};
 const ok=data=>({data,error:null});export const supabase={auth:{mfa:{
 getAuthenticatorAssuranceLevel:async()=>ok({currentLevel:qa.level,nextLevel:'aal2'}),listFactors:async()=>ok({totp:qa.factors.map(row=>({...row}))}),
 challengeAndVerify:async({factorId})=>{qa.verified.push(factorId);qa.factors.find(row=>row.id===factorId).status='verified';qa.level='aal2';return ok({});},
 enroll:async()=>{const id='factor-'+qa.factors.length;qa.factors.push({id,status:'unverified',friendly_name:'Novo fator'});return ok({id,totp:{qr_code:'data:image/svg+xml,<svg xmlns="http://www.w3.org/2000/svg"/>',secret:'TEST_ONLY'}});},
 unenroll:async({factorId})=>{qa.factors=qa.factors.filter(row=>row.id!==factorId);return ok({});}
 }}};` }));
}}]});
await writeFile(out+'/index.html','<!doctype html><html lang="pt"><meta charset="utf-8"><div id="root"></div><script src="app.js"></script></html>');
