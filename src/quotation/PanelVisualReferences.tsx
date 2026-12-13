import {useEffect,useRef,useState} from 'react';
import {FileImage,Plus,X} from 'lucide-react';
import {supabase} from '../lib/supabase';
import {prepareVisualPhoto,readVisualAsset,uploadVisualAsset} from './visualRequests';
import type {VisualScope} from './visualRequests';
export function PanelVisualReferences({scope,ids,onChange,readOnly}:{scope:VisualScope;ids:string[];onChange:(ids:string[])=>void;readOnly:boolean}){
 const current=useRef({ids,onChange,readOnly}),epoch=useRef(0);current.current={ids,onChange,readOnly};useEffect(()=>{const counter=epoch;return()=>{counter.current++;};},[]);
 const [busy,setBusy]=useState(false),[error,setError]=useState('');
 async function upload(file:File){if(busy||readOnly)return;const token=++epoch.current;setBusy(true);setError('');try{const photo=await prepareVisualPhoto(file),id=await uploadVisualAsset(supabase,scope,photo,'photo');if(token===epoch.current&&!current.current.readOnly)current.current.onChange([...current.current.ids,id]);}catch(cause){if(token===epoch.current)setError(cause instanceof Error?cause.message:'A referência não foi guardada.');}finally{if(token===epoch.current)setBusy(false);}}
 return <section className="pv-references"><h4><FileImage size={14}/> Fotografias de referência</h4><div className="pv-reference-grid">{ids.map(id=><figure key={id}><PrivateVisualImage id={id}/>{!readOnly&&<button type="button" aria-label="Retirar fotografia da configuração" onClick={()=>onChange(ids.filter(value=>value!==id))}><X size={12}/></button>}</figure>)}</div>{!readOnly&&<label className="pv-reference-upload"><Plus size={14}/>{busy?'A guardar fotografia…':'Adicionar fotografia'}<input aria-label="Adicionar fotografia de referência" type="file" accept="image/png,image/jpeg,image/webp" disabled={busy||ids.length>=20} onChange={e=>{const file=e.target.files?.[0];e.target.value='';if(file)void upload(file);}}/></label>}<p className="pb-hint">Referências privadas, acessíveis apenas aos intervenientes autorizados. Utilize imagens cuja partilha autorize.</p>{error&&<p role="alert" className="pb-invalid">{error}</p>}</section>;
}
export function PrivateVisualImage({id,alt='Fotografia privada de referência'}:{id:string;alt?:string}){
 const [image,setImage]=useState(''),[error,setError]=useState(false);
 useEffect(()=>{let alive=true,url='';setImage('');setError(false);void readVisualAsset(supabase,id).then(({asset,blob})=>{if(!alive)return;if(!asset.mime.startsWith('image/'))throw Error('Imagem inválida');url=URL.createObjectURL(blob);setImage(url);}).catch(()=>{if(alive)setError(true);});return()=>{alive=false;if(url)URL.revokeObjectURL(url);};},[id]);
 return image?<a href={image} target="_blank" rel="noreferrer"><img src={image} alt={alt}/></a>:<span className="pv-reference-placeholder">{error?'Imagem indisponível':'A carregar…'}</span>;
}
