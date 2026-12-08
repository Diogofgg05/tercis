import {Checkbox,Input,Radio} from './Input';
import {useEffect,useState} from 'react';
import {Merge,Search,ShieldCheck} from 'lucide-react';
import {supabase} from '../lib/supabase';
import {searchCompanies} from '../lib/directorySearch';
import {WorkspaceDialog} from './WorkspaceDialog';
import type {Company} from '../types';
const FIELDS=[['name','Nome'],['tax_id','NIF / VAT'],['email','Email principal'],['phone','Telefone principal'],['address','Morada'],['city','Localidade'],['country','País'],['sector','Setor'],['website','Website'],['notes','Notas comerciais']] as const;
type Review={source:Company;target:Company;impact:{budgets:number;contacts:number;tasks:number};blocked_reasons:string[];fingerprint:string};
export function CompanyMergeDialog({target,onClose,onMerged}:{target:Company;onClose:()=>void;onMerged:()=>void|Promise<void>}){
 const [query,setQuery]=useState(''),[candidates,setCandidates]=useState<Company[]>([]),[review,setReview]=useState<Review|null>(null),[sourceId,setSourceId]=useState('');
 const [choices,setChoices]=useState<Record<string,'source'|'target'>>({}),[accepted,setAccepted]=useState(false),[busy,setBusy]=useState(false),[loading,setLoading]=useState(true),[error,setError]=useState('');
 useEffect(()=>{
  let alive=true;setLoading(true);
  const timer=window.setTimeout(()=>{void searchCompanies(supabase,{query,sector:'all',sort:'name',status:'all',page:0}).then(result=>{if(alive)setCandidates(result.items.filter(row=>row.id!==target.id&&!row.merged_into_id));}).catch(()=>{if(alive)setError('Não foi possível pesquisar fichas para juntar.');}).finally(()=>{if(alive)setLoading(false);});},250);
  return()=>{alive=false;window.clearTimeout(timer);};
 },[query,target.id]);
 async function preview(source:string){
  if(busy)return;setSourceId(source);setBusy(true);setReview(null);setAccepted(false);setError('');
  try{const {data,error}=await supabase.rpc('tercis_company_merge_preview',{p_source:source,p_target:target.id});if(error)throw error;
   if(!data?.source||data.source.id!==source||data.target?.id!==target.id||!Array.isArray(data.blocked_reasons)||typeof data.fingerprint!=='string'||!data.impact)throw new Error('A revisão não foi confirmada.');
   setReview(data);setChoices(Object.fromEntries(FIELDS.map(([key])=>[key,!data.target[key]&&data.source[key]?'source':'target'])));
  }catch(reason){setError((reason as {message?:string})?.message||'Não foi possível preparar a revisão.');}finally{setBusy(false);}
 }
 async function merge(){
  if(!review||!accepted||busy||review.blocked_reasons.length)return;setBusy(true);setError('');
  try{const {data,error}=await supabase.rpc('tercis_merge_companies',{p_source:review.source.id,p_target:target.id,p_fingerprint:review.fingerprint,p_choices:choices});if(error)throw error;if(data?.id!==target.id||data.merged_source_id!==review.source.id)throw new Error('O servidor não confirmou a junção. Atualize a lista antes de repetir.');
   try{await onMerged();}catch{/* The merge has committed; the next directory refresh can retry. */}onClose();
  }catch(reason){setError((reason as {message?:string})?.message||'Não foi possível juntar as fichas.');setAccepted(false);}finally{setBusy(false);}
 }
 return <WorkspaceDialog open title="Juntar clientes com revisão" description={'Ficha principal: '+target.name} size="xl" busy={busy} onClose={onClose} footer={<><button disabled={busy} className="tercis-button tercis-button-neutral" onClick={onClose}>Cancelar</button>{review&&<button disabled={busy} className="tercis-button tercis-button-neutral" onClick={()=>void preview(sourceId)}>Rever novamente</button>}<button disabled={busy||!review||!accepted||review.blocked_reasons.length>0} className="tercis-button tercis-button-primary" onClick={()=>void merge()}><Merge size={15}/>{busy?'A processar…':'Juntar fichas'}</button></>}>
  <div className="crm-merge-explanation"><ShieldCheck size={21}/><p>A ficha de origem sai do diretório. Contactos e tarefas passam para a ficha principal. As propostas, anexos e versões publicadas mantêm os dados e acessos originais e ficam disponíveis no histórico conjunto.</p></div>
  <label className="crm-merge-search"><Search size={16}/><Input aria-label="Pesquisar cliente a juntar" type="search" className="tercis-input" maxLength={100} value={query} onChange={e=>setQuery(e.target.value)} placeholder="Nome, NIF ou email da ficha duplicada…"/></label>
  {loading&&<p role="status">A pesquisar clientes…</p>}
  {!review&&<div className="crm-merge-candidates">{candidates.map(company=><button key={company.id} disabled={busy} onClick={()=>void preview(company.id)}><span><strong>{company.name}</strong><small>{company.tax_id||'NIF por preencher'} · {company.email||'Email por preencher'}</small></span><Merge size={15}/></button>)}{!loading&&!candidates.length&&<p>Nenhuma outra ficha encontrada.</p>}</div>}
  {review&&<><div className="crm-merge-impact"><span><strong>{review.impact.budgets}</strong> propostas no histórico de origem</span><span><strong>{review.impact.contacts}</strong> contactos a transferir</span><span><strong>{review.impact.tasks}</strong> tarefas a transferir</span></div>
   {review.blocked_reasons.length>0&&<div role="alert" className="crm-merge-blocked"><strong>É necessária uma revisão prévia</strong>{review.blocked_reasons.map(reason=><p key={reason}>{reason}</p>)}</div>}
   <p className="crm-review-hint">Escolha o valor a conservar em cada campo. Os restantes contactos continuam guardados separadamente.</p>
   <div className="crm-merge-fields">{FIELDS.map(([key,label])=><fieldset key={key}><legend>{label}</legend>{(['target','source'] as const).map(side=><label key={side} className={choices[key]===side?'is-selected':''}><Radio type="radio" name={'merge-'+key} checked={choices[key]===side} onChange={()=>{setChoices(previous=>({...previous,[key]:side}));setAccepted(false);}}/><span><small>{side==='target'?'Ficha principal':'Ficha de origem'}</small>{String(review[side][key]||'Sem valor')}</span></label>)}</fieldset>)}</div>
   <label className="crm-merge-accept"><Checkbox type="checkbox" checked={accepted} disabled={review.blocked_reasons.length>0} onChange={e=>setAccepted(e.target.checked)}/> Revi os campos e confirmo que as duas fichas representam o mesmo cliente.</label>
  </>}
  {error&&<p role="alert" className="crm-inline-error">{error}</p>}
 </WorkspaceDialog>;
}
