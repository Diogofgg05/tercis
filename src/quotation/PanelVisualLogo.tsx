import {useEffect,useRef,useState} from 'react';
import {supabase} from '../lib/supabase';
import {prepareVisualPhoto,uploadVisualAsset} from './visualRequests';
import type {VisualScope} from './visualRequests';
import {Button} from '../components/Button';
export function PanelVisualLogo({scope,id,readOnly,onChange}:{scope:VisualScope;id?:string;readOnly:boolean;onChange:(id?:string)=>void}){
 const [busy,setBusy]=useState(false),[error,setError]=useState(''),epoch=useRef(0);useEffect(()=>{const token=epoch;return()=>{token.current++;};},[]);
 async function upload(file:File){if(readOnly||busy)return;const token=++epoch.current;setBusy(true);try{const photo=await prepareVisualPhoto(file),asset=await uploadVisualAsset(supabase,scope,photo,'logo');if(token===epoch.current)onChange(asset);}catch(cause){if(token===epoch.current)setError((cause as Error).message);}finally{if(token===epoch.current)setBusy(false);}}
 return <section><h4>Identidade na porta</h4><label>Logótipo PNG / JPEG / WebP<input aria-label="Adicionar logótipo à porta" type="file" accept="image/png,image/jpeg,image/webp" disabled={readOnly||busy} onChange={e=>{const file=e.target.files?.[0];e.target.value='';if(file)void upload(file);}}/></label>{id&&<Button size="sm" disabled={readOnly||busy} onClick={()=>onChange(undefined)}>Retirar logótipo</Button>}{busy&&<p role="status">A guardar logótipo privado…</p>}{error&&<p role="alert" className="pb-invalid">{error}</p>}</section>;
}
