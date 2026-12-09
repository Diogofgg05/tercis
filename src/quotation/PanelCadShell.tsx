import {useEffect,useRef} from 'react';
import {createPortal} from 'react-dom';
import {ArrowLeft,Box} from 'lucide-react';
import type {ReactNode} from 'react';
import {Button} from '../components/Button';

/** Dedicated full-window workspace, not a scrollable modal. Preserve the
 * underlying quotation draft and restore focus when returning to it. */
export function PanelCadShell({name,onClose,children}:{name:string;onClose:()=>void;children:ReactNode}){
 const entry=useRef<HTMLButtonElement>(null);
 useEffect(()=>{const root=document.getElementById('root'),focus=document.activeElement instanceof HTMLElement?document.activeElement:null,overflow=document.body.style.overflow,wasInert=root?.inert??false;
 if(root)root.inert=true;document.body.style.overflow='hidden';entry.current?.focus();
 return()=>{if(root)root.inert=wasInert;document.body.style.overflow=overflow;if(focus?.isConnected)focus.focus();};
 },[]);
 return createPortal(<section className="pc-shell" aria-label="Configurador de quadros elétricos">
 <header className="pc-appbar"><div className="pc-brand"><Box size={21}/><strong>TERCIS</strong><span>Configurador de quadros elétricos</span></div><div className="pc-appbar-end"><span>{name}</span><Button ref={entry} onClick={onClose}><ArrowLeft size={16}/> Voltar ao orçamento</Button></div></header>
 {children}
 </section>,document.body);
}
