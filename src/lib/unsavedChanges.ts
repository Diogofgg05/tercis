import {useEffect,useRef} from 'react';

type Check=(resume?:()=>void,cancel?:()=>void)=>boolean;
type Prompt={owner:Check;accept:()=>void;cancel:()=>void};
const blockers=new Set<Check>();
const listeners=new Set<()=>void>();
let pending:Prompt|null=null;
const emit=()=>listeners.forEach(listener=>listener());
export const subscribeUnsavedPrompt=(listener:()=>void)=>{listeners.add(listener);return ()=>{listeners.delete(listener);};};
export const getUnsavedPrompt=()=>pending;
export function resolveUnsavedPrompt(accepted:boolean){const prompt=pending;pending=null;emit();if(accepted)prompt?.accept();else prompt?.cancel();}
export function confirmUnsavedChanges(resume?:()=>void,cancel?:()=>void):boolean {
  return [...blockers].every(check=>check(resume,cancel));
}
export function confirmUnsavedChangesAsync():Promise<boolean>{
 return new Promise(resolve=>{const proceed=()=>{if(confirmUnsavedChanges(proceed,()=>resolve(false)))resolve(true);};proceed();});
}
/** Guard SPA navigation as well as refresh/closing the browser. No sensitive form cache. */
export function useUnsavedChanges(dirty:boolean,prompt?:(resume:()=>void,cancel?:()=>void)=>void) {
  const promptRef=useRef(prompt);promptRef.current=prompt;
  useEffect(()=>{
    if(!dirty)return;
    const check:Check=(resume,cancel)=>{
      const accept=()=>{blockers.delete(check);resume?.();};
      if(promptRef.current){promptRef.current(accept,cancel);return false;}
      if(pending){cancel?.();return false;}
      pending={owner:check,accept,cancel:()=>cancel?.()};emit();return false;
    };
    const unload=(event:BeforeUnloadEvent)=>{event.preventDefault();event.returnValue='';};
    blockers.add(check);window.addEventListener('beforeunload',unload);
    return()=>{blockers.delete(check);if(pending?.owner===check)resolveUnsavedPrompt(false);window.removeEventListener('beforeunload',unload);};
  },[dirty]);
}
