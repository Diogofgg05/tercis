import {build} from 'esbuild';
import {mkdir,readFile,writeFile,readdir} from 'node:fs/promises';
import {fixtureStyles} from './fixtures/fixture-styles.mjs';
const output='.tools.local/phase30';
await mkdir(output,{recursive:true});
const mock=await readFile('tests/e2e/fixtures/notification-backend.mjs','utf8');
await build({stdin:{contents:"import {EngineStore} from '@babylonjs/core/Engines/engineStore';import {Vector3,Matrix} from '@babylonjs/core/Maths/math.vector';window.__cadProbe={scene:()=>EngineStore.Instances.flatMap(e=>e.scenes).find(s=>s.getCameraByName('Câmara CAD')),project:(v)=>{const s=EngineStore.Instances.flatMap(e=>e.scenes).find(s=>s.getCameraByName('Câmara CAD')),c=s.activeCamera,e=s.getEngine(),r=e.getRenderingCanvas().getBoundingClientRect(),p=Vector3.Project(new Vector3(...v),Matrix.Identity(),s.getTransformMatrix(),c.viewport.toGlobal(e.getRenderWidth(),e.getRenderHeight()));return {x:r.x+p.x*r.width/e.getRenderWidth(),y:r.y+p.y*r.height/e.getRenderHeight()};}};import React from 'react';import {createRoot} from 'react-dom/client';import App from './src/App';import {applyDensity,readDensity} from './src/design/density';applyDensity(readDensity());createRoot(document.getElementById('root')).render(<App/>);",resolveDir:process.cwd(),loader:'tsx'},
  bundle:true,platform:'browser',format:'iife',outfile:output+'/app.js',jsx:'automatic',logLevel:'silent',
  define:{'import.meta.env.BASE_URL':'"/"','import.meta.env.VITE_RTC_ICE_SERVERS_JSON':'""','import.meta.env.VITE_QUOTE_EMAIL_ENABLED':'"false"'},
  plugins:[{name:'isolated-transport',setup(b){
    // esbuild does not implement Vite's asset glob. The GLB parser is real;
    // STEP/WASM asset delivery is verified by the production build separately.
    b.onLoad({filter:/[\\/]panelCadImport\.ts$/},async args=>({contents:(await readFile(args.path,'utf8')).replace(/import\.meta\.glob\([^;]+?\)/g,'{}'),loader:'ts'}));
    b.onLoad({filter:/[\\/]auth[\\/]context\.ts$/},()=>({contents:"export {useAuth} from './src/auth/AuthContext';",resolveDir:process.cwd(),loader:'js'}));
    b.onLoad({filter:/[\\/]auth[\\/]AuthContext\.tsx$/},()=>({contents:`
      import {useState,useContext,createContext} from 'react';
      import {profile as initial} from './tests/e2e/fixtures/notification-backend.mjs';
      const Context=createContext(null);
      export function AuthProvider({children}){
        const [profile,setProfile]=useState(initial);
        window.__qa.changeProfile=patch=>setProfile(p=>{const next={...p,...patch};window.__qa.operationsProfile=next;return next;});
        return <Context.Provider value={{profile,session:{user:{id:profile.id}},loading:false,demoMode:false,refreshProfile:async()=>{},signOut:async()=>{}}}>{children}</Context.Provider>;
      }
      export const useAuth=()=>useContext(Context);`,resolveDir:process.cwd(),loader:'tsx'}));
    b.onLoad({filter:/[\\/]lib[\\/]supabase\.ts$/},()=>({contents:"export {supabase,isSupabaseConfigured,isDemoAllowed,supabaseUrl,supabaseKey} from './tests/e2e/fixtures/notification-backend.mjs';",resolveDir:process.cwd(),loader:'js'}));
    b.onLoad({filter:/[\\/](?:auth[\\/]MFAGate|components[\\/]CallProvider)\.tsx$/},args=>({contents:args.path.includes('MFAGate')?'export const MFAGate=({children})=>children;':'export const CallProvider=({children})=>children;',loader:'js'}));
    // The mock is loaded as a normal module exactly once for shared state.
    b.onLoad({filter:/notification-backend\.mjs$/},()=>({contents:mock,loader:'js'}));
  }}],
});
// esbuild extracts styles imported by lazy production modules into app.css.
// Include them too: the real Vite app loads the matching route CSS chunk.
const moduleCss=await readFile(output+'/app.css','utf8').catch(error=>{if(error.code==='ENOENT')return '';throw error;});
const css=await fixtureStyles()+moduleCss;
await writeFile(output+'/index.html','<!doctype html><html lang="pt"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Tercis — isolated QA</title><style>'+css+'</style><div id="root"></div><script src="app.js"></script></html>');
console.log('Isolated notification fixture: '+output+'/index.html');
