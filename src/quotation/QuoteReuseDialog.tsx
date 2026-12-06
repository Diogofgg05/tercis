import {useState} from 'react';
import {WorkspaceDialog} from '../components/WorkspaceDialog';
import {Checkbox} from '../components/Input';
import {Button} from '../components/Button';
import {safeTemplateReuse} from './templateContent';
import type {TemplateReuse} from './templateContent';
export function QuoteReuseDialog({name,onClose,onConfirm}:{name:string;onClose:()=>void;onConfirm:(reuse:TemplateReuse)=>void}){
 const [reuse,setReuse]=useState<TemplateReuse>(safeTemplateReuse);
 return <WorkspaceDialog open title="Duplicar proposta" description={name} onClose={onClose} footer={<><Button onClick={onClose}>Cancelar</Button><Button onClick={()=>onConfirm(reuse)}>Criar rascunho</Button></>}><p>Escolha o conteúdo a reutilizar. Cliente, identificadores, números de série, anexos privados, datas e estado são limpos. Os custos exigem nova confirmação.</p>{([['items','Artigos, grupos, suborçamentos e alternativas'],['panels','Configurações de quadros'],['conditions','Condições comerciais e fiscais (rever validade)'],['notes','Notas internas']] as const).map(([key,label])=><label key={key}><Checkbox checked={reuse[key]} disabled={key==='panels'&&!reuse.items} onChange={e=>setReuse(value=>({...value,[key]:e.target.checked}))}/>{label}</label>)}</WorkspaceDialog>;
}
