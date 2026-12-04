import {useEffect,useRef,useState} from 'react';
import {WorkspaceDialog} from '../components/WorkspaceDialog';
import {ConfirmActionDialog} from '../components/ConfirmActionDialog';
import {Input} from '../components/Input';
import {Button} from '../components/Button';
import {supabase} from '../lib/supabase';
import {useAuth} from '../auth/context';
import type {Budget,EditorBudget} from '../types';
import {applyDocumentTemplate} from './templateContent';
type Entry={id:string;name:string};
type Snapshot={budget:Budget;items:NonNullable<Budget['items']>;studio?:Budget['studio']};

export function DocumentTemplates({budget,canSave,onApply,onClose}:{budget:EditorBudget;canSave:boolean;onApply:(budget:EditorBudget)=>void;onClose:()=>void}){
 const {profile,demoMode}=useAuth();const [entries,setEntries]=useState<Entry[]>([]),[name,setName]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState(''),[more,setMore]=useState(false),[snapshot,setSnapshot]=useState<Snapshot|null>(null);
 const request=useRef(crypto.randomUUID());
 useEffect(()=>{let active=true;if(demoMode)return;setBusy(true);void Promise.resolve(supabase.from('quote_document_templates').select('id,name').order('created_at',{ascending:false}).order('id',{ascending:false}).limit(21)).then(({data,error})=>{if(error)throw error;if(active){setEntries((data??[]).slice(0,20));setMore((data?.length??0)>20);}}).catch(()=>{if(active)setError('Não foi possível carregar os modelos. Verifique a instalação da migração de modelos completos.');}).finally(()=>{if(active)setBusy(false);});return()=>{active=false;};},[profile?.id,profile?.organization_id,demoMode]);
 async function save(){
  if(!profile||!canSave||busy||!name.trim())return;setBusy(true);setError('');
  try{
   const payload={id:request.current,organization_id:profile.organization_id,source_budget_id:budget.id,source_version:budget.version,name:name.trim()};
   const {error}=await supabase.from('quote_document_templates').insert(payload);if(error&&error.code!=='23505')throw error;
   const {data,error:readError}=await supabase.from('quote_document_templates').select('id,name,source_budget_id,source_version').eq('id',request.current).single();
   if(readError||!data||data.source_budget_id!==budget.id||data.source_version!==budget.version||data.name!==name.trim())throw Error('Não foi possível confirmar o modelo guardado.');
   setEntries(current=>[data,...current.filter(e=>e.id!==data.id)]);setName('');request.current=crypto.randomUUID();
  }catch(cause){setError(cause instanceof Error?cause.message:'Não foi possível guardar o modelo. Recarregue o documento se a versão mudou.');}finally{setBusy(false);}
 }
 async function choose(id:string){setBusy(true);setError('');try{const {data,error}=await supabase.from('quote_document_templates').select('snapshot').eq('id',id).single();if(error)throw error;const value=data?.snapshot;if(!value?.budget||!Array.isArray(value.items)||value.items.length>5000)throw Error('Modelo inválido.');setSnapshot(value);}catch{setError('Não foi possível consultar o modelo.');}finally{setBusy(false);}}
 async function loadMore(){setBusy(true);setError('');try{const {data,error}=await supabase.from('quote_document_templates').select('id,name').order('created_at',{ascending:false}).order('id',{ascending:false}).range(entries.length,entries.length+20);if(error)throw error;setEntries(current=>[...current,...(data??[]).slice(0,20).filter(e=>!current.some(old=>old.id===e.id))]);setMore((data?.length??0)>20);}catch{setError('Não foi possível carregar mais modelos.');}finally{setBusy(false);}}
 return <><WorkspaceDialog open title="Modelos de orçamento" description="Modelos pessoais da sua organização. O servidor guarda uma cópia da versão gravada, incluindo artigos, grupos, quadros e condições." busy={busy} onClose={onClose} footer={<Button onClick={onClose}>Fechar</Button>}>
 {error&&<p role="alert" className="qs-danger">{error}</p>}
 {!canSave&&<p>Guarde as alterações antes de criar um modelo desta proposta.</p>}
 {demoMode?<p>Os modelos completos exigem uma sessão real e a migração instalada.</p>:<><label>Nome do modelo<Input value={name} maxLength={120} disabled={busy} onChange={e=>setName(e.target.value)}/></label><Button disabled={!canSave||!name.trim()||busy} onClick={()=>void save()}>Guardar como modelo</Button>
 <div className="qs-material-sets">{entries.map(entry=><article key={entry.id}><strong>{entry.name}</strong><Button disabled={busy} onClick={()=>void choose(entry.id)}>Aplicar modelo</Button></article>)}</div>{more&&<Button disabled={busy} onClick={()=>void loadMore()}>Carregar mais modelos</Button>}</>}
 </WorkspaceDialog><ConfirmActionDialog open={Boolean(snapshot)} title="Substituir o conteúdo da proposta?" description="Substitui artigos, grupos, quadros e condições. Conserva cliente, referência, datas e versão desta proposta. Os custos copiados exigem nova confirmação. A gravação é uma ação separada." confirmLabel="Aplicar conteúdo" onClose={()=>setSnapshot(null)} onConfirm={()=>{if(snapshot&&profile){try{onApply(applyDocumentTemplate(snapshot,budget,profile));onClose();}catch{setError('O modelo não pôde ser aplicado.');}setSnapshot(null);}}}/></>;
}
