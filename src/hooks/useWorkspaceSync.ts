import {useEffect,useRef,useState} from 'react';
import {supabase} from '../lib/supabase';
import {createWorkspaceSync} from '../lib/workspaceSync';
import type {SyncState} from '../lib/workspaceSync';

export function useWorkspaceSync(scope:string,organizationId:string|null|undefined,enabled:boolean,read:()=>Promise<unknown>,canRead:()=>boolean){
  const tasks=useRef({read,canRead});tasks.current={read,canRead};
  const [state,setState]=useState<SyncState>({phase:'idle',checkedAt:null});
  useEffect(()=>{
    if(!enabled)return;
    setState({phase:'idle',checkedAt:null});
    let alive=true;
    const sync=createWorkspaceSync({read:()=>tasks.current.read(),canRead:()=>tasks.current.canRead(),online:()=>navigator.onLine,visible:()=>document.visibilityState==='visible',onState:value=>{if(alive)setState(value);}});
    const wake=()=>sync.wake();
    sync.start();
    window.addEventListener('focus',wake);window.addEventListener('online',wake);window.addEventListener('offline',wake);window.addEventListener('tercis:retry-sync',wake);document.addEventListener('visibilitychange',wake);
    let channel:ReturnType<typeof supabase.channel>|undefined;
    if(organizationId){
      channel=supabase.channel('workspace-refresh:'+crypto.randomUUID());
      for(const table of ['budgets','companies','profiles','custom_catalog_items'])channel.on('postgres_changes',{event:'*',schema:'public',table,filter:'organization_id=eq.'+organizationId},wake);
      channel.subscribe(); // Polling remains available when a table has no realtime publication.
    }
    return()=>{alive=false;sync.dispose();window.removeEventListener('focus',wake);window.removeEventListener('online',wake);window.removeEventListener('offline',wake);window.removeEventListener('tercis:retry-sync',wake);document.removeEventListener('visibilitychange',wake);if(channel)void supabase.removeChannel(channel);};
  },[scope,organizationId,enabled]);
  return state;
}
/** Active read-only views request fresh server data without remounting forms. */
export function useWorkspacePulse(){
  const [revision,setRevision]=useState(0);
  useEffect(()=>{const update=()=>setRevision(value=>value+1);window.addEventListener('tercis:workspace-refresh',update);return()=>window.removeEventListener('tercis:workspace-refresh',update);},[]);
  return revision;
}

/** Read-only panels keep their own data fresh, including inside a dialog/editor.
 * Callers protect uploads, edits and pagination with canRead and request guards. */
export function useAutomaticRead(scope:string,read:()=>Promise<unknown>,enabled:boolean,canRead:()=>boolean=()=>true,interval=15000){
  const tasks=useRef({read,canRead});tasks.current={read,canRead};
  useEffect(()=>{
    if(!enabled)return;
    const reader=createWorkspaceSync({read:()=>tasks.current.read(),canRead:()=>tasks.current.canRead(),online:()=>navigator.onLine,visible:()=>document.visibilityState==='visible',onState:()=>{},interval});
    const wake=()=>reader.wake();
    reader.start();
    window.addEventListener('focus',wake);window.addEventListener('online',wake);
    window.addEventListener('tercis:workspace-refresh',wake);window.addEventListener('tercis:quotes-changed',wake);
    document.addEventListener('visibilitychange',wake);
    return()=>{reader.dispose();window.removeEventListener('focus',wake);window.removeEventListener('online',wake);window.removeEventListener('tercis:workspace-refresh',wake);window.removeEventListener('tercis:quotes-changed',wake);document.removeEventListener('visibilitychange',wake);};
  },[scope,enabled,interval]);
}
