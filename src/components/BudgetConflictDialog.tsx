import {Checkbox} from './Input';
import {useState} from 'react';
import type {Budget} from '../types';
import {conflictFields,mergeBudgetConflict} from '../lib/budgetConflict';
import type {ConflictField} from '../lib/budgetConflict';
import {WorkspaceDialog} from './WorkspaceDialog';
function display(value:unknown){return typeof value==='object'?JSON.stringify(value,null,2):value===true?'Sim':value===false?'Não':String(value??'Não preenchido');}
export function BudgetConflictDialog({local,remote,onClose,onResolve,onRecoverLocal}:{local:Budget;remote:Budget;onClose:()=>void;onResolve:(budget:Budget)=>void;onRecoverLocal?:()=>void}){
 const [selected,setSelected]=useState<ConflictField[]>([]);
 const differences=conflictFields.filter(([key])=>JSON.stringify(local[key])!==JSON.stringify(remote[key]));
 return <WorkspaceDialog open onClose={onClose} title="Comparar alterações" size="wide" description={`A versão ${remote.version} está no servidor. As suas alterações continuam no editor.`}
  footer={<><button type="button" className="tercis-button tercis-button-neutral" onClick={onClose}>Continuar a rever</button>{onRecoverLocal&&<button type="button" className="tercis-button tercis-button-neutral" onClick={onRecoverLocal}>Recuperar como novo rascunho</button>}<button type="button" className="tercis-button tercis-button-primary" onClick={()=>onResolve(mergeBudgetConflict(local,remote,selected))}>Preparar versão revista</button></>}>
  <p className="tercis-note mb-4">Escolha os campos que pretende recuperar da sua cópia. Os restantes mantêm a versão do servidor. A versão revista só será gravada quando carregar em Guardar.</p>
  {!differences.length&&<p>O conteúdo é igual; apenas a versão no servidor mudou.</p>}
  <div className="space-y-4">{differences.map(([key,label])=><section key={key} className="tercis-card p-4"><label className="flex gap-2 items-center font-semibold text-sm"><Checkbox type="checkbox" checked={selected.includes(key)} onChange={e=>setSelected(old=>e.target.checked?[...old,key]:old.filter(f=>f!==key))}/> Recuperar da minha cópia: {label}</label><div className="grid md:grid-cols-2 gap-3 mt-3"><div><h3 className="text-xs font-bold mb-2">As minhas alterações</h3><pre className="text-xs whitespace-pre-wrap break-words max-h-64 overflow-auto bg-selected-soft p-3 rounded-lg">{display(local[key])}</pre></div><div><h3 className="text-xs font-bold mb-2">Versão do servidor</h3><pre className="text-xs whitespace-pre-wrap break-words max-h-64 overflow-auto bg-surface p-3 rounded-lg">{display(remote[key])}</pre></div></div></section>)}</div>
 </WorkspaceDialog>;
}
