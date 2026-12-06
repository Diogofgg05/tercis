import {useDeferredValue,useEffect,useRef,useState} from 'react';
import {WorkspaceDialog} from '../components/WorkspaceDialog';
import {Checkbox} from '../components/Input';
import {PremiumSelect} from '../components/PremiumSelect';
import {safeTemplateReuse} from './templateContent';
import type {TemplateReuse} from './templateContent';
import {Input} from '../components/Input';
import {Button} from '../components/Button';
import {supabase} from '../lib/supabase';
import {useAuth} from '../auth/context';
import type {Budget,EditorBudget} from '../types';
import {applyDocumentTemplate} from './templateContent';
type Entry={id:string;name:string;scope?:string;project_type?:string};
type Snapshot={budget:Budget;items:NonNullable<Budget['items']>;studio?:Budget['studio']};

function templateQuery(search:string){let query=supabase.from('quote_document_templates').select('id,name,scope,project_type').order('created_at',{ascending:false}).order('id',{ascending:false});if(search)query=query.ilike('project_type','%'+search.replace(/[\\%_]/g,'\\$&')+'%');return query;}

export function DocumentTemplates({budget,canSave,onApply,onClose}:{budget:EditorBudget;canSave:boolean;onApply:(budget:EditorBudget)=>void;onClose:()=>void}){
 const {profile,demoMode}=useAuth();const [entries,setEntries]=useState<Entry[]>([]),[name,setName]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState(''),[more,setMore]=useState(false),[snapshot,setSnapshot]=useState<Snapshot|null>(null);
 const [scope,setScope]=useState('personal'),[projectType,setProjectType]=useState(''),[filter,setFilter]=useState(''),[reuse,setReuse]=useState<TemplateReuse>(safeTemplateReuse);
 const search=useDeferredValue(filter.trim().slice(0,120));
 const request=useRef(crypto.randomUUID());
 useEffect(()=>{let active=true;if(demoMode)return;setEntries([]);setMore(false);setBusy(true);void Promise.resolve(templateQuery(search).limit(21)).then(({data,error})=>{if(error)throw error;if(active){setEntries((data??[]).slice(0,20));setMore((data?.length??0)>20);}}).catch(()=>{if(active)setError('Não foi possível carregar os modelos. Verifique a instalação da migração de modelos completos.');}).finally(()=>{if(active)setBusy(false);});return()=>{active=false;};},[profile?.id,profile?.organization_id,demoMode,search]);
 async function save(){
  if(!profile||!canSave||busy||!name.trim())return;setBusy(true);setError('');
  try{
   const payload={id:request.current,organization_id:profile.organization_id,source_budget_id:budget.id,source_version:budget.version,name:name.trim(),scope,project_type:projectType.trim()};
   const {error}=await supabase.from('quote_document_templates').insert(payload);if(error&&error.code!=='23505')throw error;
   const {data,error:readError}=await supabase.from('quote_document_templates').select('id,name,scope,project_type,source_budget_id,source_version').eq('id',request.current).single();
   if(readError||!data||data.source_budget_id!==budget.id||data.source_version!==budget.version||data.name!==name.trim()||data.scope!==scope||data.project_type!==projectType.trim())throw Error('Não foi possível confirmar o modelo guardado.');
   setEntries(current=>[data,...current.filter(e=>e.id!==data.id)]);setName('');request.current=crypto.randomUUID();
  }catch(cause){setError(cause instanceof Error?cause.message:'Não foi possível guardar o modelo. Recarregue o documento se a versão mudou.');}finally{setBusy(false);}
 }
 async function choose(id:string){setBusy(true);setError('');try{const {data,error}=await supabase.from('quote_document_templates').select('snapshot').eq('id',id).single();if(error)throw error;const value=data?.snapshot;if(!value?.budget||!Array.isArray(value.items)||value.items.length>5000)throw Error('Modelo inválido.');setReuse(safeTemplateReuse);setSnapshot(value);}catch{setError('Não foi possível consultar o modelo.');}finally{setBusy(false);}}
 async function loadMore(){setBusy(true);setError('');try{const {data,error}=await templateQuery(search).range(entries.length,entries.length+20);if(error)throw error;setEntries(current=>[...current,...(data??[]).slice(0,20).filter(e=>!current.some(old=>old.id===e.id))]);setMore((data?.length??0)>20);}catch{setError('Não foi possível carregar mais modelos.');}finally{setBusy(false);}}
 return <><WorkspaceDialog open title="Modelos de orçamento" description="Modelos pessoais e da empresa, organizados por tipo de projeto. O servidor captura a versão gravada." busy={busy} onClose={onClose} footer={<Button onClick={onClose}>Fechar</Button>}>
 {error&&<p role="alert" className="qs-danger">{error}</p>}
 {!canSave&&<p>Guarde as alterações antes de criar um modelo desta proposta.</p>}
 {demoMode?<p>Os modelos completos exigem uma sessão real e a migração instalada.</p>:<><label>Nome do modelo<Input value={name} maxLength={120} disabled={busy} onChange={e=>setName(e.target.value)}/></label><label>Tipo de projeto<Input disabled={busy} value={projectType} maxLength={120} onChange={e=>setProjectType(e.target.value)}/></label><label>Partilha<PremiumSelect disabled={busy} value={scope} onChange={e=>setScope(e.target.value)}><option value="personal">Pessoal</option>{['admin','company_admin'].includes(profile?.role??'')&&<option value="company">Empresa</option>}</PremiumSelect></label><Button disabled={!canSave||!name.trim()||busy} onClick={()=>void save()}>Guardar como modelo</Button>
 <div className="qs-material-sets"><label>Filtrar por tipo de projeto<Input value={filter} onChange={e=>setFilter(e.target.value)}/></label>{entries.map(entry=><article key={entry.id}><strong>{entry.name}<small>{entry.scope==='company'?'Empresa':'Pessoal'}{entry.project_type?' · '+entry.project_type:''}</small></strong><Button disabled={busy} onClick={()=>void choose(entry.id)}>Aplicar modelo</Button></article>)}</div>{more&&<Button disabled={busy} onClick={()=>void loadMore()}>Carregar mais modelos</Button>}</>}
 {snapshot&&<fieldset><legend>Dados a reutilizar</legend>{([['items','Artigos, grupos e secções'],['panels','Configurações de quadros'],['conditions','Condições comerciais e fiscais (rever validade)'],['notes','Notas internas']] as const).map(([key,label])=><label key={key}><Checkbox checked={reuse[key]} disabled={key==='panels'&&!reuse.items} onChange={e=>setReuse(current=>({...current,[key]:e.target.checked}))}/>{label}</label>)}<Button onClick={()=>setSnapshot(null)}>Cancelar seleção</Button><Button disabled={!Object.values(reuse).some(Boolean)} onClick={()=>{if(profile){try{onApply(applyDocumentTemplate(snapshot,budget,profile,()=>crypto.randomUUID(),reuse));onClose();}catch{setError('Não foi possível aplicar o modelo.');}}}}>Reutilizar seleção</Button></fieldset>}</WorkspaceDialog></>;
}
