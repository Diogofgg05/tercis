import {useEffect,useState} from 'react';
import type {Budget,Profile} from '../types';
import {canCreateBudget,canEditBudget,canDuplicateBudget} from '../domain/budget-actions';
import {listDrafts,removeDraft} from '../lib/draftRecovery';
import type {DraftScope,RecoveredDraft} from '../lib/draftRecovery';
import {readBudgetForOpen} from '../lib/budgetRead';
import {supabase} from '../lib/supabase';
import {WorkspaceDialog} from './WorkspaceDialog';
import {ConfirmActionDialog} from './ConfirmActionDialog';

export function DraftRecovery({scope,writer,profile,demoBudgets,onRestore,onOpenServer}:{
  scope:DraftScope;writer:string;profile:Profile;demoBudgets:Budget[];
  onRestore:(budget:Budget,baseVersion:number|null,clone:boolean)=>boolean;
  onOpenServer:(id:string)=>void;
}){
  const [rows,setRows]=useState<RecoveredDraft[]>([]),[open,setOpen]=useState(false),[error,setError]=useState('');
  const [busy,setBusy]=useState(false);
  const [discarding,setDiscarding]=useState<RecoveredDraft|null>(null);
  const [checked,setChecked]=useState<{entry:RecoveredDraft;server:Budget|null;conflict:boolean}|null>(null);
  useEffect(()=>{
    const refresh=()=>{try{setRows(listDrafts(localStorage,scope).filter(row=>row.writer!==writer));}catch{setError('Não foi possível consultar as cópias locais deste dispositivo.');}};
    refresh();window.addEventListener('storage',refresh);window.addEventListener('tercis:drafts-changed',refresh);
    return()=>{window.removeEventListener('storage',refresh);window.removeEventListener('tercis:drafts-changed',refresh);};
  },[scope,writer]);
  async function verify(entry:RecoveredDraft){
    setBusy(true);setError('');setChecked(null);
    try{
      let server:Budget|null=null;
      if(scope.demo)server=demoBudgets.find(b=>b.id===entry.budget.id)??null;
      else try{server=await readBudgetForOpen(supabase,entry.budget.id,false);}catch(cause){
        if(entry.baseVersion!==null||(cause as {code?:string})?.code!=='PGRST116')throw cause;
      }
      if(server?!canDuplicateBudget(profile,server):entry.baseVersion!==null||!canCreateBudget(profile))
        throw new Error('As permissões atuais não permitem recuperar este documento. A cópia local foi preservada.');
      setChecked({entry,server,conflict:Boolean(server&&(server.version!==entry.baseVersion||!canEditBudget(profile,server)))});
    }catch(cause){setError(cause instanceof Error?cause.message:'Não foi possível verificar o orçamento no servidor. A cópia local foi preservada.');}
    finally{setBusy(false);}
  }
  function discard(entry:RecoveredDraft){
    try{
      if(!removeDraft(localStorage,entry))throw new Error('A cópia foi alterada noutra janela. Consulte novamente antes de eliminar.');
      setRows(previous=>previous.filter(row=>row.key!==entry.key));setChecked(null);
    }catch(cause){setError(cause instanceof Error?cause.message:'Não foi possível eliminar a cópia local.');}
  }
  function recover(clone:boolean){
    if(!checked)return;
    const {entry,server}=checked;
    const budget=server?{...server,...entry.budget,version:server.version,ref:server.ref,created_at:server.created_at}:{...entry.budget};
    if(!['admin','company_admin'].includes(profile.role)){
      budget.company_id=server?.company_id??null;
      budget.assigned_to=server?.assigned_to??profile.id;
    }
    if(!onRestore(budget,server?.version??null,clone))return;
    discard(entry);setOpen(false);
  }
  if(!rows.length&&!error)return null;
  return <section className="tercis-note m-3" aria-label="Recuperação de rascunhos">
    <button type="button" className="tercis-button tercis-button-neutral" onClick={()=>setOpen(true)}>Recuperar rascunhos ({rows.length})</button>
    <span className="text-xs ml-2">Cópias locais deste utilizador e empresa, neste dispositivo.</span>
    {error&&!open&&<p role="alert">{error}</p>}
    <WorkspaceDialog open={open} onClose={()=>{if(!busy)setOpen(false);}} busy={busy} title="Recuperar trabalho não guardado" size="lg">
      <p className="text-xs text-slate-600 mb-3">A recuperação não grava automaticamente no servidor. Primeiro verificamos o documento e as permissões atuais.</p>
      {error&&<p role="alert" className="chat-error">{error}</p>}
      {rows.map((row,index)=><div key={row.key} className="py-3 border-b flex items-center gap-2 flex-wrap">
        <span className="flex-1 text-sm">Cópia local {index+1} · {new Date(row.updatedAt).toLocaleString('pt-PT')}</span>
        <button disabled={busy} className="tercis-button tercis-button-primary" onClick={()=>{void verify(row);}}>Verificar e recuperar</button>
        <button disabled={busy} className="tercis-button tercis-button-neutral" onClick={()=>setDiscarding(row)}>Eliminar cópia local</button>
      </div>)}
      {busy&&<p role="status">A verificar a versão atual…</p>}
      {checked&&<div className="mt-4 space-y-3">
        <p><strong>{checked.entry.budget.name||'Sem designação'}</strong> · {checked.entry.budget.items?.length??0} itens na cópia local.</p>
        {checked.conflict?<>
          <p role="alert">A versão do servidor mudou ou já não permite edição. A cópia local não pode sobrescrever a proposta atual.</p>
          <p className="text-xs">Servidor: {checked.server?.name} · versão {checked.server?.version}. Cópia baseada na versão {checked.entry.baseVersion??'ainda não confirmada'}.</p>
          <button className="tercis-button tercis-button-primary" onClick={()=>recover(true)}>Criar novo rascunho a partir da cópia</button>
          <button className="tercis-button tercis-button-neutral ml-2" onClick={()=>{setOpen(false);onOpenServer(checked.entry.budget.id);}}>Abrir versão do servidor</button>
        </>:<button className="tercis-button tercis-button-primary" onClick={()=>recover(false)}>Recuperar no editor</button>}
      </div>}
    </WorkspaceDialog>
    <ConfirmActionDialog open={discarding!==null} title="Eliminar cópia de recuperação?" description="Esta ação elimina apenas a cópia local selecionada. O trabalho que não foi gravado no servidor será perdido." danger confirmLabel="Eliminar cópia" onClose={()=>setDiscarding(null)} onConfirm={()=>{if(discarding)discard(discarding);setDiscarding(null);}}/>
  </section>;
}
