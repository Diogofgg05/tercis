import {Input} from './Input';
import {Plus,X} from 'lucide-react';
export function CatalogSpecificationsEditor({rows,onChange}:{rows:{key:string;value:string}[];onChange:(rows:{key:string;value:string}[])=>void}){
 return <section className="catalog-spec-editor"><header><div><h3>Variante e características técnicas</h3><p>Indique a configuração exata: tensão da bobina, corrente, polos ou outra característica aplicável. Confirme os valores na ficha oficial.</p></div></header>
 {rows.map((row,index)=><div className="catalog-spec-editor-row" key={index}><Input className="tercis-input" aria-label={'Característica '+(index+1)} placeholder="Ex.: Tensão da bobina" maxLength={80} value={row.key} onChange={e=>onChange(rows.map((r,i)=>i===index?{...r,key:e.target.value}:r))}/><Input className="tercis-input" aria-label={'Valor da característica '+(index+1)} placeholder="Ex.: 24 V DC" maxLength={300} value={row.value} onChange={e=>onChange(rows.map((r,i)=>i===index?{...r,value:e.target.value}:r))}/><button type="button" aria-label={'Remover característica '+(index+1)} onClick={()=>onChange(rows.filter((_,i)=>i!==index))}><X size={15}/></button></div>)}
 <button type="button" className="tercis-button tercis-button-neutral" disabled={rows.length>=30} onClick={()=>onChange([...rows,{key:'',value:''}])}><Plus size={14}/> Adicionar característica</button>
 </section>;
}
