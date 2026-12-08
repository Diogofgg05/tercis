import {useEffect,useRef,useState} from 'react';
import {WorkspaceDialog} from '../components/WorkspaceDialog';
import {ConfirmActionDialog} from '../components/ConfirmActionDialog';
import {Input} from '../components/Input';
import {Button} from '../components/Button';
import {supabase} from '../lib/supabase';
import {useAuth} from '../auth/context';
import type {EditorBudget} from '../types';
import {applyPanelTemplate} from './panelWorkspace';
import type {PanelTemplateSnapshot} from './panelWorkspace';

type Entry={id:string;name:string};
export function PanelTemplates({budget,panelId,canSave,onApply,onClose}:{budget:EditorBudget;panelId:string;canSave:boolean;onApply:(budget:EditorBudget)=>void;onClose:()=>void}){
  const {profile,demoMode}=useAuth();
  const [entries,setEntries]=useState<Entry[]>([]),[name,setName]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState(''),[more,setMore]=useState(false),[snapshot,setSnapshot]=useState<PanelTemplateSnapshot|null>(null);
  const request=useRef(crypto.randomUUID());
  useEffect(()=>{let active=true;if(demoMode)return;setBusy(true);void Promise.resolve(supabase.from('quote_panel_templates').select('id,name').order('created_at',{ascending:false}).order('id',{ascending:false}).limit(21)).then(({data,error})=>{if(error)throw error;if(active){setEntries((data??[]).slice(0,20));setMore((data?.length??0)>20);}}).catch(()=>{if(active)setError('Não foi possível carregar os modelos de quadro. Confirme a migração instalada.');}).finally(()=>{if(active)setBusy(false);});return()=>{active=false;};},[profile?.id,profile?.organization_id,demoMode]);
  async function save(){
    if(!profile||!canSave||busy||!name.trim())return;setBusy(true);setError('');
    try{
      const {error}=await supabase.from('quote_panel_templates').insert({id:request.current,organization_id:profile.organization_id,source_budget_id:budget.id,source_panel_id:panelId,source_version:budget.version,name:name.trim()});if(error&&error.code!=='23505')throw error;
      const {data,error:readError}=await supabase.from('quote_panel_templates').select('id,name,source_budget_id,source_panel_id,source_version').eq('id',request.current).single();
      if(readError||!data||data.source_budget_id!==budget.id||data.source_panel_id!==panelId||data.source_version!==budget.version||data.name!==name.trim())throw Error('Não foi possível confirmar o modelo guardado.');
      setEntries(current=>[data,...current.filter(e=>e.id!==data.id)]);setName('');request.current=crypto.randomUUID();
    }catch(cause){setError(cause instanceof Error?cause.message:'Não foi possível guardar o modelo.');}finally{setBusy(false);}
  }
  async function choose(id:string){setBusy(true);setError('');try{const {data,error}=await supabase.from('quote_panel_templates').select('snapshot').eq('id',id).single();if(error)throw error;if(!data?.snapshot?.panel||!Array.isArray(data.snapshot.items))throw Error('Modelo inválido.');setSnapshot(data.snapshot);}catch{setError('Não foi possível consultar o modelo.');}finally{setBusy(false);}}
  async function loadMore(){if(busy)return;setBusy(true);try{const {data,error}=await supabase.from('quote_panel_templates').select('id,name').order('created_at',{ascending:false}).order('id',{ascending:false}).range(entries.length,entries.length+20);if(error)throw error;setEntries(current=>[...current,...(data??[]).slice(0,20).filter(e=>!current.some(old=>old.id===e.id))]);setMore((data?.length??0)>20);}catch{setError('Não foi possível carregar mais modelos.');}finally{setBusy(false);}}
  async function remove(id:string){setBusy(true);try{const {error}=await supabase.from('quote_panel_templates').delete().eq('id',id);if(error)throw error;setEntries(current=>current.filter(e=>e.id!==id));}catch{setError('Não foi possível eliminar o modelo.');}finally{setBusy(false);}}
  return <><WorkspaceDialog open title="Modelos de quadro" description="Modelos pessoais da sua organização. O servidor copia a configuração e a BOM da versão gravada, sem anexos ou números de série." busy={busy} onClose={onClose} footer={<Button onClick={onClose}>Fechar</Button>}>
    {error&&<p role="alert" className="qs-danger">{error}</p>}{busy&&<p role="status">A consultar modelos…</p>}
    {demoMode?<p>Os modelos persistentes exigem uma sessão real e a migração instalada.</p>:<>
      {!canSave&&<p>Guarde as alterações antes de criar um modelo.</p>}
      <label>Nome do modelo de quadro<Input value={name} maxLength={120} disabled={busy} onChange={e=>setName(e.target.value)}/></label>
      <Button disabled={!canSave||!name.trim()||busy} onClick={()=>void save()}>Guardar modelo de quadro</Button>
      <div className="qs-material-sets">{entries.map(entry=><article key={entry.id}><strong>{entry.name}</strong><Button disabled={busy} onClick={()=>void choose(entry.id)}>Adicionar modelo</Button><Button disabled={busy} aria-label={'Eliminar modelo '+entry.name} onClick={()=>void remove(entry.id)}>Eliminar</Button></article>)}</div>{more&&<Button disabled={busy} onClick={()=>void loadMore()}>Carregar mais modelos</Button>}
    </>}
  </WorkspaceDialog><ConfirmActionDialog open={Boolean(snapshot)} title="Adicionar quadro do modelo?" description="Acrescenta um quadro e a sua BOM. Os custos e referências exigem reconfirmação; os ajustes globais da proposta atual aplicam-se aos artigos. Todos os artigos são inseridos como incluídos; reveja os opcionais antes de guardar. Não copia anexos nem número de série. A gravação é uma ação separada." confirmLabel="Adicionar quadro" onClose={()=>setSnapshot(null)} onConfirm={()=>{if(snapshot){try{onApply(applyPanelTemplate(budget,snapshot));onClose();}catch(cause){setError((cause as Error).message);}setSnapshot(null);}}}/></>;
}
