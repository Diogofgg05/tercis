import {useEffect,useRef,useState} from 'react';
import {supabase} from '../lib/supabase';
import type {Budget} from '../types';
import {validateBudgetRecord} from '../lib/budgetRead';
import {PremiumSelect} from '../components/PremiumSelect';
import {createRequestGuard} from '../lib/requestGuard';
import {Button} from '../components/Button';

type Option={id:string;name:string;selected:string;choices:{id:string;name:string}[]};
export function CustomerConfiguration({budget,onPreview}:{budget:Budget;onPreview:(preview:Budget|null,selections:Record<string,string>|undefined,pending?:boolean)=>void}){
 const [options,setOptions]=useState<Option[]>([]),[choices,setChoices]=useState<Record<string,string>>({}),[error,setError]=useState(''),[busy,setBusy]=useState(false);
 const generation=useRef(createRequestGuard());const previewCallback=useRef(onPreview);previewCallback.current=onPreview;
 useEffect(()=>{const guard=generation.current,token=guard.begin();setOptions([]);setError('');previewCallback.current(null,undefined);
  void Promise.resolve(supabase.rpc('tercis_client_configuration_options',{p_budget_id:budget.id,p_expected_version:budget.version})).then(({data,error})=>{if(!guard.isCurrent(token))return;if(error){if(error.code!=='PGRST202')setError('Não foi possível consultar as alternativas autorizadas.');return;}if(data?.version!==budget.version||!Array.isArray(data.options))throw Error('Opções não confirmadas.');setOptions(data.options);setChoices(Object.fromEntries(data.options.map((o:Option)=>[o.id,o.selected])));}).catch(()=>{if(guard.isCurrent(token))setError('As alternativas não foram confirmadas pelo servidor.');});return()=>guard.invalidate();
 },[budget.id,budget.version]);
 async function preview(){const guard=generation.current,token=guard.begin();setBusy(true);setError('');previewCallback.current(null,undefined,true);try{const {data,error}=await supabase.rpc('tercis_client_configuration_preview',{p_budget_id:budget.id,p_expected_version:budget.version,p_selections:choices});if(error)throw error;const quote=validateBudgetRecord(data,budget.id);if(guard.isCurrent(token))previewCallback.current(quote,{...choices});}catch{if(guard.isCurrent(token)){previewCallback.current(null,undefined,true);setError('A configuração não foi confirmada. Consulte novamente a proposta antes de aceitar.');}}finally{if(guard.isCurrent(token))setBusy(false);}}
 if(!options.length)return error?<p role="status">{error}</p>:null;
 return <section className="tercis-card p-4 space-y-3" aria-label="Alternativas autorizadas"><h2 className="tercis-card-title">Configuração da proposta</h2><p>A empresa autorizou a escolha destas alternativas. Pré-visualize os artigos e o total antes de aceitar. A configuração aceite fica registada.</p>{options.map(option=><label key={option.id}>{option.name}<PremiumSelect disabled={busy} value={choices[option.id]??option.selected} onChange={e=>{generation.current.invalidate();setChoices(current=>({...current,[option.id]:e.target.value}));previewCallback.current(null,undefined,true);}}>{option.choices.map(choice=><option key={choice.id} value={choice.id}>{choice.name}</option>)}</PremiumSelect></label>)}<Button disabled={busy} onClick={()=>void preview()}>{busy?'A confirmar…':'Pré-visualizar configuração'}</Button>{error&&<p role="alert" className="qs-danger">{error}</p>}</section>;
}
