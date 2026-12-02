import {build} from 'esbuild';
import {mkdir,writeFile} from 'node:fs/promises';
import {fixtureStyles} from './fixtures/fixture-styles.mjs';
const out='.tools.local/design-states';await mkdir(out,{recursive:true});
// Only the transport is synthetic. Render the production authentication components.
await build({stdin:{contents:`
import React from 'react';import {createRoot} from 'react-dom/client';
import {LoginView} from './src/auth/LoginView';import {PasswordRecoveryView} from './src/auth/PasswordRecoveryView';
import {PendingApprovalView} from './src/auth/PendingApprovalView';import {MFAGate} from './src/auth/MFAGate';
import {AppErrorBoundary} from './src/components/AppErrorBoundary';import {StudioMotion} from './src/design/motion';
import {PublicView} from './src/views/PublicView';
import {ControlStates} from './tests/e2e/fixtures/control-states';
import {WorkspaceStates} from './tests/e2e/fixtures/workspace-states';
const state=new URLSearchParams(location.search).get('state');
function Crash(){throw Error('Controlled visual QA failure');}
const view=state==='workspace'?<WorkspaceStates/>:state==='controls'?<ControlStates/>:state==='landing'?<PublicView/>:state==='recovery'?<PasswordRecoveryView onComplete={()=>{}}/>:state==='pending'?<PendingApprovalView/>:state==='mfa'?<MFAGate><p>Verificado</p></MFAGate>:state==='error'?<AppErrorBoundary><Crash/></AppErrorBoundary>:<LoginView/>;
createRoot(document.getElementById('root')).render(<StudioMotion>{view}</StudioMotion>);
`,resolveDir:process.cwd(),loader:'tsx'},bundle:true,platform:'browser',format:'iife',outfile:out+'/app.js',jsx:'automatic',logLevel:'silent',plugins:[{name:'isolated-design-auth',setup(b){
 b.onLoad({filter:/[\\/]auth[\\/]context\.ts$/},()=>({loader:'js',contents:`
 const pending=new URLSearchParams(location.search).get('state')==='pending';
 const profile={id:'design-actor',full_name:'Diogo Ferreira',email:'diogo@example.test',role:'company_admin',active:!pending,organization_id:pending?null:'org-a'};
 export const useAuth=()=>({profile,session:{user:{id:profile.id}},demoMode:false,refreshProfile:async()=>{},signOut:async()=>{},signIn:async()=>({error:Error('Verifique o email e a palavra-passe.')}),signUp:async()=>({error:null})});
 `}));
 b.onLoad({filter:/[\\/]lib[\\/]supabase\.ts$/},()=>({loader:'js',contents:`
 const ok=data=>({data,error:null});export const supabase={auth:{resetPasswordForEmail:async()=>ok({}),updateUser:async()=>ok({}),mfa:{getAuthenticatorAssuranceLevel:async()=>ok({currentLevel:'aal1',nextLevel:'aal2'}),listFactors:async()=>ok({totp:[{id:'factor',status:'verified',friendly_name:'Aplicação autenticadora'}]}),challengeAndVerify:async()=>({error:Error('O código expirou. Introduza o código atual.')})}}};
 `}));
}}]});
await writeFile(out+'/index.html','<!doctype html><html lang="pt"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Tercis — isolated design review</title><style>'+await fixtureStyles()+'</style><div id="root"></div><script src="app.js"></script></html>');
console.log('Isolated design states: '+out+'/index.html');
