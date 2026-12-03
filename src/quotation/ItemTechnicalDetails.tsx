import {useEffect,useRef,useState} from 'react';
import {BookOpen} from 'lucide-react';
import type {EditorBudgetItem,EditorCatalogItem,CatalogItem} from '../types';
import {WorkspaceDialog} from '../components/WorkspaceDialog';
import {ProductDetails} from '../components/ProductDetails';
import {exactTechnicalMatches} from './catalogLookup';
export function ItemTechnicalDetails({item,search,onClose}:{item:EditorBudgetItem;search:(query:string)=>Promise<EditorCatalogItem[]>;onClose:()=>void}){
 const [found,setFound]=useState<CatalogItem|null>(null),[busy,setBusy]=useState(true),[error,setError]=useState(''),[retry,setRetry]=useState(0);
 const searchRef=useRef(search);searchRef.current=search;
 const {code,reference,brand}=item;
 useEffect(()=>{let active=true;setBusy(true);setFound(null);setError('');
 void searchRef.current(reference||code).then(rows=>{if(!active)return;const exact=exactTechnicalMatches({reference,code,brand},rows);
  if(exact.length!==1){setError(exact.length?'Existem várias fichas com esta identificação. Confirme a referência e a marca no catálogo.':'Não foi identificada uma ficha técnica exata para esta referência.');return;}
  const row=exact[0] as Partial<CatalogItem>&EditorCatalogItem;
  setFound({...row,id:row.id??code,reference:row.reference??'',brand:row.brand??'',category:row.category??'',sector:row.sector??'',supplier:row.supplier??''});
 }).catch(()=>{if(active)setError('Não foi possível consultar a ficha no catálogo.');}).finally(()=>{if(active)setBusy(false);});return()=>{active=false;};
 },[code,reference,brand,retry]);
 if(found)return <ProductDetails item={found} onClose={onClose}/>;
 return <WorkspaceDialog open title="Ficha técnica do artigo" description={reference||code} icon={<BookOpen size={22}/>} size="md" onClose={onClose} footer={<button type="button" className="tercis-button tercis-button-neutral" onClick={onClose}>Fechar</button>}>
  {busy?<p role="status">A procurar a referência exata no catálogo…</p>:<><p role="status" className="qs-notice">{error}</p><p className="qs-technical-note">A consulta utiliza a identificação do fabricante. Não são propostas equivalências técnicas automáticas.</p><button type="button" className="tercis-button tercis-button-neutral" onClick={()=>setRetry(n=>n+1)}>Repetir consulta</button></>}
 </WorkspaceDialog>;
}
