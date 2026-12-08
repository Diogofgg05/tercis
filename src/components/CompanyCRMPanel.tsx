import {Checkbox,Input,Textarea} from './Input';
import {PremiumSelect} from './PremiumSelect';
import {useEffect,useState} from 'react';
import {Plus,Mail,Phone,CalendarDays,Check,Archive,RotateCcw,UserRound} from 'lucide-react';
import {supabase} from '../lib/supabase';
import {useAuth} from '../auth/context';
import {useUnsavedChanges} from '../lib/unsavedChanges';
import {WorkspaceDialog} from './WorkspaceDialog';
import {ConfirmActionDialog} from './ConfirmActionDialog';
import {FormField,FormGrid} from './FormLayout';
import {localDate} from '../lib/budgetFilters';
import {formatDatePt} from '../lib/formatDate';
import type {Company,Profile} from '../types';
type Contact={id:string;full_name:string;job_title:string;email:string;phone:string;is_primary:boolean;active:boolean;updated_at:string};
type Task={id:string;title:string;notes:string;due_date:string;priority:'normal'|'high';status:'open'|'done'|'cancelled';assigned_to:string|null;updated_at:string;completed_at:string|null};
type Editor={kind:'contact';row:Partial<Contact>}|{kind:'task';row:Partial<Task>};
const errorText=(reason:unknown)=>reason instanceof Error?reason.message:(reason as {message?:string})?.message||'Não foi possível concluir a operação.';
export function CompanyCRMPanel({company,canManage,onRefresh}:{company:Company;canManage:boolean;onRefresh:()=>void|Promise<void>}){
 const {profile,demoMode}=useAuth();
 const [contacts,setContacts]=useState<Contact[]>([]),[tasks,setTasks]=useState<Task[]>([]),[team,setTeam]=useState<Profile[]>([]);
 const [version,setVersion]=useState(0),[loading,setLoading]=useState(true),[error,setError]=useState('');
 const [editor,setEditor]=useState<Editor|null>(null),[baseline,setBaseline]=useState(''),[busy,setBusy]=useState(false),[formError,setFormError]=useState('');
 const [confirm,setConfirm]=useState<{title:string;action:()=>Promise<void>}|null>(null),[discard,setDiscard]=useState(false),[showArchived,setShowArchived]=useState(false);
 const [taskFilter,setTaskFilter]=useState<'open'|'done'|'all'>('open');
 const dirty=editor!==null&&JSON.stringify(editor)!==baseline;useUnsavedChanges(dirty);
 useEffect(()=>{
  if(demoMode){setLoading(false);return;}
  let alive=true;setLoading(true);setError('');
  async function readAll(table:string){const rows:unknown[]=[];let cursor:string|null=null;for(;;){let q=supabase.from(table).select('*').eq('company_id',company.id).order('id').limit(100);if(cursor)q=q.gt('id',cursor);const {data,error}=await q;if(error)throw error;if(!Array.isArray(data))throw new Error('Diretório incompleto.');if(!data.length)return rows;const next=data[data.length-1]?.id;if(typeof next!=='string'||cursor===next)throw new Error('A consulta não avançou.');rows.push(...data);cursor=next;}}
  void Promise.all([readAll('company_contacts'),readAll('company_followups'),canManage?supabase.rpc('tercis_company_team'):Promise.resolve({data:[],error:null})]).then(([people,followups,members])=>{if(!alive)return;if(members.error)throw members.error;setContacts(people as Contact[]);setTasks(followups as Task[]);setTeam((members.data||[]) as Profile[]);}).catch(reason=>{if(alive)setError(errorText(reason));}).finally(()=>{if(alive)setLoading(false);});
  return()=>{alive=false;};
 },[company.id,version,demoMode,canManage]);
 function open(next:Editor){setEditor(next);setBaseline(JSON.stringify(next));setFormError('');}
 function close(){if(busy)return;if(dirty)setDiscard(true);else setEditor(null);}
 const patch=(fields:Record<string,unknown>)=>setEditor(previous=>previous?{...previous,row:{...previous.row,...fields}} as Editor:null);
 async function refreshed(){setVersion(v=>v+1);try{await onRefresh();}catch{setError('Dados guardados. Não foi possível atualizar a ficha principal; volte a abrir o cliente.');}}
 async function save(){
  if(!editor||busy)return;setFormError('');
  const row=editor.row;
  if(editor.kind==='contact'&&(!editor.row.full_name?.trim()||editor.row.email&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(editor.row.email.trim()))){setFormError('Preencha o nome e um email válido, quando indicado.');return;}
  if(editor.kind==='task'&&(!editor.row.title?.trim()||!editor.row.due_date||!/^\d{4}-\d{2}-\d{2}$/.test(editor.row.due_date))){setFormError('Indique o título e a data da tarefa.');return;}
  setBusy(true);
  try{
   if(editor.kind==='contact'){
    const fields={full_name:editor.row.full_name?.trim(),job_title:editor.row.job_title||'',email:editor.row.email?.trim()||'',phone:editor.row.phone?.trim()||'',is_primary:Boolean(editor.row.is_primary)};
    const {data,error}=await supabase.rpc('tercis_save_company_contact',{p_company:company.id,p_id:row.id||null,p_fields:fields,p_expected:row.updated_at||null});if(error)throw error;if(typeof data!=='string'||!data)throw new Error('O contacto não foi confirmado.');
   }else{
    const fields={title:editor.row.title?.trim(),notes:editor.row.notes||'',due_date:editor.row.due_date,priority:editor.row.priority||'normal',assigned_to:editor.row.assigned_to||null};
    const response=row.id?await supabase.from('company_followups').update(fields).eq('id',row.id).eq('updated_at',row.updated_at).select('id').single():await supabase.from('company_followups').insert({...fields,company_id:company.id,organization_id:profile?.organization_id,created_by:profile?.id}).select('id').single();
    if(response.error)throw response.error;if(!response.data?.id)throw new Error('A tarefa não foi confirmada.');
   }
   setEditor(null);await refreshed();
  }catch(reason){setFormError(errorText(reason));}finally{setBusy(false);}
 }
 async function updateRow(table:string,row:{id:string;updated_at:string},fields:Record<string,unknown>){if(busy)return;setBusy(true);setError('');try{const {data,error}=await supabase.from(table).update(fields).eq('id',row.id).eq('updated_at',row.updated_at).select('id').single();if(error)throw error;if(!data?.id)throw new Error('O registo mudou. Atualize e repita.');setConfirm(null);await refreshed();}catch(reason){setError(errorText(reason));}finally{setBusy(false);}}
 const overdue=tasks.filter(task=>task.status==='open'&&task.due_date<localDate());
 const visibleTasks=tasks.filter(task=>taskFilter==='all'||task.status===taskFilter).sort((a,b)=>a.due_date.localeCompare(b.due_date)||a.id.localeCompare(b.id));
 return <div className="company-crm-panel">
  {error&&<div role="alert" className="crm-inline-error">{error}<button className="tercis-button tercis-button-neutral" onClick={()=>setVersion(v=>v+1)}>Tentar novamente</button></div>}
  {loading&&<p role="status">A consultar contactos e acompanhamento…</p>}
  {demoMode&&<p className="tercis-note">Contactos e tarefas comerciais requerem uma conta real.</p>}
  <section><header className="crm-section-heading"><div><h3>Contactos da empresa</h3><p>Várias pessoas, com um contacto principal para os documentos.</p></div>{canManage&&<button className="tercis-button tercis-button-neutral" onClick={()=>open({kind:'contact',row:{full_name:'',job_title:'',email:'',phone:'',is_primary:!contacts.some(row=>row.active&&row.is_primary)}})}><Plus size={14}/> Adicionar contacto</button>}</header>
   <div className="crm-contact-grid">{contacts.filter(row=>showArchived||row.active).sort((a,b)=>Number(b.is_primary)-Number(a.is_primary)||a.full_name.localeCompare(b.full_name)).map(row=><article key={row.id} className={!row.active?'is-archived':''}><header><UserRound size={17}/><strong>{row.full_name}</strong>{row.is_primary&&row.active&&<small>Principal</small>}{!row.active&&<small>Arquivado</small>}</header>{row.job_title&&<p>{row.job_title}</p>}{row.email&&<a href={'mailto:'+row.email}><Mail size={13}/>{row.email}</a>}{row.phone&&<a href={'tel:'+row.phone.replace(/[^0-9+]/g,'')}><Phone size={13}/>{row.phone}</a>}{canManage&&<footer>{row.active&&<button onClick={()=>open({kind:'contact',row})}>Editar</button>}<button disabled={busy||row.is_primary&&row.active} title={row.is_primary?'Escolha outro contacto principal antes de arquivar.':undefined} onClick={()=>row.active?setConfirm({title:'Arquivar este contacto?',action:()=>updateRow('company_contacts',row,{active:false})}):void updateRow('company_contacts',row,{active:true})}>{row.active?<Archive size={12}/>:<RotateCcw size={12}/>} {row.active?'Arquivar':'Reativar'}</button></footer>}</article>)}</div>
   {!loading&&!contacts.some(row=>row.active)&&<p className="crm-empty">Adicione o primeiro contacto desta empresa.</p>}<label className="crm-archive-toggle"><Checkbox type="checkbox" checked={showArchived} onChange={event=>setShowArchived(event.target.checked)}/> Mostrar contactos arquivados</label>
  </section>
  <section><header className="crm-section-heading"><div><h3>Acompanhamento comercial</h3><p>{tasks.filter(task=>task.status==='open').length} por fazer · <span className={overdue.length?'crm-overdue':''}>{overdue.length} em atraso</span></p></div>{canManage&&<button className="tercis-button tercis-button-primary" onClick={()=>open({kind:'task',row:{title:'',notes:'',due_date:localDate(),priority:'normal',assigned_to:profile?.id||null}})}><Plus size={14}/> Criar tarefa</button>}</header>
   <div className="crm-task-filters" role="group" aria-label="Filtrar tarefas comerciais">{([['open','Por fazer'],['done','Concluídas'],['all','Todas']] as const).map(([value,label])=><button key={value} aria-pressed={taskFilter===value} onClick={()=>setTaskFilter(value)}>{label}</button>)}</div>
   <div className="crm-task-list">{visibleTasks.map(task=><article key={task.id} className={task.status==='open'&&task.due_date<localDate()?'is-overdue':''}><div><strong>{task.title}</strong><p><CalendarDays size={13}/>{formatDatePt(task.due_date)} · {task.status==='done'?'Concluída':task.status==='cancelled'?'Cancelada':task.due_date<localDate()?'Em atraso':'Por fazer'}{task.priority==='high'?' · Prioridade alta':''}</p><small>Responsável: {team.find(person=>person.id===task.assigned_to)?.full_name||(task.assigned_to===profile?.id?'Eu':task.assigned_to?'Utilizador indisponível':'Por atribuir')}</small>{task.notes&&<p className="crm-task-notes">{task.notes}</p>}</div>{canManage&&<div className="crm-task-actions"><button disabled={busy} onClick={()=>void updateRow('company_followups',task,{status:task.status==='open'?'done':'open'})}>{task.status==='open'?<Check size={14}/>:<RotateCcw size={14}/>} {task.status==='open'?'Concluir':'Reabrir'}</button><button disabled={busy} onClick={()=>open({kind:'task',row:task})}>Editar</button>{task.status==='open'&&<button disabled={busy} onClick={()=>setConfirm({title:'Cancelar esta tarefa?',action:()=>updateRow('company_followups',task,{status:'cancelled'})})}>Cancelar</button>}</div>}</article>)}</div>
   {!loading&&!visibleTasks.length&&<p className="crm-empty">Sem tarefas nesta seleção.</p>}
  </section>
  <WorkspaceDialog open={editor!==null} busy={busy} title={editor?.kind==='contact'?'Contacto comercial':'Tarefa de acompanhamento'} size="md" onClose={close} footer={<><button disabled={busy} className="tercis-button tercis-button-neutral" onClick={close}>Cancelar</button><button disabled={busy} className="tercis-button tercis-button-primary" onClick={()=>void save()}>{busy?'A guardar…':'Guardar'}</button></>}>
   {editor?.kind==='contact'?<FormGrid><FormField label="Nome do contacto" required wide><Input autoFocus className="tercis-input" maxLength={160} value={editor.row.full_name||''} onChange={e=>patch({full_name:e.target.value})}/></FormField><FormField label="Função" wide><Input className="tercis-input" maxLength={120} value={editor.row.job_title||''} onChange={e=>patch({job_title:e.target.value})}/></FormField><FormField label="Email"><Input type="email" className="tercis-input" maxLength={254} value={editor.row.email||''} onChange={e=>patch({email:e.target.value})}/></FormField><FormField label="Telefone"><Input className="tercis-input" maxLength={60} value={editor.row.phone||''} onChange={e=>patch({phone:e.target.value})}/></FormField><label className="crm-primary-checkbox"><Checkbox type="checkbox" checked={Boolean(editor.row.is_primary)} onChange={e=>patch({is_primary:e.target.checked})}/> Usar como contacto principal da empresa</label></FormGrid>:editor?.kind==='task'?<FormGrid><FormField label="Título da tarefa" required wide><Input autoFocus className="tercis-input" maxLength={180} value={editor.row.title||''} onChange={e=>patch({title:e.target.value})}/></FormField><FormField label="Data limite" required><Input type="date" className="tercis-input" value={editor.row.due_date||''} onChange={e=>patch({due_date:e.target.value})}/></FormField><FormField label="Prioridade"><PremiumSelect className="tercis-input" value={editor.row.priority||'normal'} onChange={e=>patch({priority:e.target.value})}><option value="normal">Normal</option><option value="high">Alta</option></PremiumSelect></FormField><FormField label="Responsável" wide><PremiumSelect className="tercis-input" value={editor.row.assigned_to||''} onChange={e=>patch({assigned_to:e.target.value||null})}><option value="">Por atribuir</option>{!team.some(member=>member.id===profile?.id)&&<option value={profile?.id}>Eu</option>}{team.filter(member=>member.active).map(member=><option key={member.id} value={member.id}>{member.full_name}</option>)}</PremiumSelect></FormField><FormField label="Detalhes da tarefa" wide><Textarea className="tercis-input" maxLength={2000} rows={3} value={editor.row.notes||''} onChange={e=>patch({notes:e.target.value})}/></FormField></FormGrid>:null}
   {formError&&<p role="alert" className="crm-inline-error">{formError}</p>}
  </WorkspaceDialog>
  <ConfirmActionDialog open={discard} title="Descartar alterações?" description="As alterações deste contacto ou tarefa ainda não foram guardadas." confirmLabel="Descartar alterações" danger onClose={()=>setDiscard(false)} onConfirm={()=>{setDiscard(false);setEditor(null);}}/>
  <ConfirmActionDialog open={confirm!==null} title={confirm?.title||'Confirmar'} description="O histórico é preservado. Pode voltar a ativar este registo mais tarde." busy={busy} confirmLabel="Confirmar" onClose={()=>setConfirm(null)} onConfirm={()=>{void confirm?.action();}}>{error&&<p role="alert">{error}</p>}</ConfirmActionDialog>
 </div>;
}
