import {useEffect} from 'react';

const blockers=new Set<()=>boolean>();
export function confirmUnsavedChanges():boolean {
  return [...blockers].every(check=>check());
}
/** Guard SPA navigation as well as refresh/closing the browser. No sensitive form cache. */
export function useUnsavedChanges(dirty:boolean) {
  useEffect(()=>{
    if(!dirty)return;
    const check=()=>window.confirm('Existem alterações por guardar. Sair e perder estas alterações?');
    const unload=(event:BeforeUnloadEvent)=>{event.preventDefault();event.returnValue='';};
    blockers.add(check);window.addEventListener('beforeunload',unload);
    return()=>{blockers.delete(check);window.removeEventListener('beforeunload',unload);};
  },[dirty]);
}
