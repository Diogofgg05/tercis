import {useEffect,useState} from 'react';
import type {ReactNode} from 'react';
import type {Budget,Profile} from '../types';
import {canCreateBudget,canEditBudget,canDuplicateBudget} from '../domain/budget-actions';
import {listDrafts,removeDraft} from '../lib/draftRecovery';
import type {DraftScope,RecoveredDraft} from '../lib/draftRecovery';
import {readBudgetForOpen} from '../lib/budgetRead';
import {supabase} from '../lib/supabase';
import {WorkspaceDialog} from './WorkspaceDialog';
import {ConfirmActionDialog} from './ConfirmActionDialog';
import {DraftRecoveryContext} from './draftRecoveryContext';

export function DraftRecovery({scope,writer,profile,demoBudgets,onRestore,onOpenServer,enabled,children,backupError='',current}:{
  scope:DraftScope;writer:string;profile:Profile|null;demoBudgets:Budget[];enabled:boolean;children:ReactNode;
  backupError?:string;current?:{name:string;detail?:string;onOpen:()=>void};
  onRestore:(budget:Budget,baseVersion:number|null,clone:boolean)=>boolean|Promise<boolean>;
  onOpenServer:(id:string)=>void;
}){
  const [rows,setRows]=useState<RecoveredDraft[]>([]),[open,setOpen]=useState(false),[error,setError]=useState('');
  const [readError,setReadError]=useState('');
  const [busy,setBusy]=useState(false);
  const [discarding,setDiscarding]=useState<RecoveredDraft|null>(null);
  const [checked,setChecked]=useState<{entry:RecoveredDraft;server:Budget|null;conflict:boolean}|null>(null);
  useEffect(()=>{
    if(!enabled){setRows([]);setReadError('');setOpen(false);return;}
    const refresh=()=>{try{setRows(listDrafts(localStorage,scope).filter(row=>row.writer!==writer));setReadError('');}catch{setRows([]);setReadError('Não foi possível consultar as cópias locais deste dispositivo.');}};
    refresh();window.addEventListener('storage',refresh);window.addEventListener('tercis:drafts-changed',refresh);
    return()=>{window.removeEventListener('storage',refresh);window.removeEventListener('tercis:drafts-changed',refresh);};
  },[scope,writer,enabled]);
  async function verify(entry:RecoveredDraft){
    if(!enabled||!profile)return;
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
  async function recover(clone:boolean){
    if(!checked||!enabled||!profile)return;
    const {entry,server}=checked;
    const budget=server?{...server,...entry.budget,version:server.version,ref:server.ref,created_at:server.created_at}:{...entry.budget};
    if(!['admin','company_admin'].includes(profile.role)){
      budget.company_id=server?.company_id??null;
      budget.assigned_to=server?.assigned_to??profile.id;
    }
    if(!await onRestore(budget,server?.version??null,clone))return;
    discard(entry);setOpen(false);
  }
  return <DraftRecoveryContext.Provider value={enabled?{count:rows.length,error:backupError||readError,onOpen:()=>{setError('');setChecked(null);setOpen(true);},current}:null}>
    {children}
    <WorkspaceDialog open={enabled&&open} onClose={()=>{if(!busy)setOpen(false);}} busy={busy} title="Recuperar trabalho não guardado" size="lg">
      <p className="text-xs text-slate-600 mb-3">A recuperação não grava automaticamente no servidor. Primeiro verificamos o documento e as permissões atuais.</p>
      {error&&<p role="alert" className="chat-error">{error}</p>}
      {readError&&<p role="alert" className="chat-error">{readError}</p>}
      {!rows.length&&!readError&&<p className="text-sm text-slate-500">Não existem outras cópias locais para recuperar.</p>}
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
  </DraftRecoveryContext.Provider>;
}
