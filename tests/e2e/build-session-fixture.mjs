import {build} from 'esbuild';
import {mkdir,writeFile} from 'node:fs/promises';
const output='.tools.local/phase30-session';await mkdir(output,{recursive:true});
await build({stdin:{contents:`
import React from 'react';import {createRoot} from 'react-dom/client';
import {AuthProvider} from './src/auth/AuthContext';import {useAuth} from './src/auth/context';
import {PasswordRecoveryView} from './src/auth/PasswordRecoveryView';
function Probe(){const {profile,session,loading,signOut,passwordRecovery,finishPasswordRecovery}=useAuth();if(passwordRecovery&&session)return <PasswordRecoveryView onComplete={finishPasswordRecovery}/>;return <><p data-testid="loading">{loading?'loading':'ready'}</p><p data-testid="identity">{profile?.id||'none'}</p><p data-testid="session">{session?.user.id||'none'}</p><button onClick={()=>void signOut()}>Sair</button></>;}
createRoot(document.getElementById('root')).render(<AuthProvider><Probe/></AuthProvider>);
`,resolveDir:process.cwd(),loader:'tsx'},bundle:true,platform:'browser',format:'iife',outfile:output+'/app.js',jsx:'automatic',logLevel:'silent',
plugins:[{name:'session-transport',setup(b){b.onLoad({filter:/[\\/]lib[\\/]supabase\.ts$/},()=>({contents:"export * from './tests/e2e/fixtures/auth-session-backend.mjs';",resolveDir:process.cwd(),loader:'js'}));}}]});
await writeFile(output+'/index.html','<!doctype html><html><meta charset="utf-8"><div id="root"></div><script src="app.js"></script></html>');
console.log('Real AuthProvider session fixture built');
