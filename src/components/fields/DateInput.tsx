import {forwardRef,lazy,Suspense,useCallback,useEffect,useImperativeHandle,useRef,useState} from 'react';
import type {InputHTMLAttributes,RefObject} from 'react';
import {createPortal} from 'react-dom';
import {CalendarDays} from 'lucide-react';

export type CalendarProps={anchor:RefObject<HTMLInputElement>;label:string;value:string;min?:string;max?:string;step?:string;onChoose:(date:string)=>void;onClose:()=>void;onReady:()=>void;onUnavailable:()=>void};
function Unavailable({onUnavailable}:CalendarProps){useEffect(onUnavailable,[onUnavailable]);return <></>;}
const Calendar=lazy(()=>import('./DateCalendar').catch(()=>({default:Unavailable})));

function PendingCalendar({anchor}:{anchor:RefObject<HTMLInputElement>}){
 const rect=anchor.current?.getBoundingClientRect();if(!rect)return null;
 const width=Math.min(304,innerWidth-24);
 return createPortal(<div role="status" className="tercis-date-pending" style={{left:Math.max(12,Math.min(rect.left,innerWidth-width-12)),top:Math.max(12,Math.min(rect.bottom+6,innerHeight-60)),width}}><CalendarDays size={17}/> A abrir calendário…</div>,document.body);
}

/** The actual date input stays in the form, including its ISO value and validity. */
export const DateInput=forwardRef<HTMLInputElement,InputHTMLAttributes<HTMLInputElement>>(function DateInput({onClick,onKeyDown,disabled,readOnly,...props},ref){
 const anchor=useRef<HTMLInputElement>(null);
 const [open,setOpen]=useState(false),[ready,setReady]=useState(false),[fallback,setFallback]=useState(false);
 const [label,setLabel]=useState('Data'),[value,setValue]=useState('');
 useImperativeHandle(ref,()=>anchor.current!,[]);
 const available=useCallback(()=>setReady(true),[]);
 const unavailable=useCallback(()=>{setFallback(true);setOpen(false);anchor.current?.focus();},[]);
 useEffect(()=>{if(disabled||readOnly)setOpen(false);},[disabled,readOnly]);
 const enhanced=!disabled&&!readOnly&&!fallback;
 function show(){
  const field=anchor.current;if(!field||field.matches(':disabled')||field.readOnly)return;
  const ids=field.getAttribute('aria-labelledby');
  const name=field.getAttribute('aria-label')||ids?.split(/\s+/).map(id=>document.getElementById(id)?.textContent||'').join(' ')||Array.from(field.labels||[]).map(owner=>{const copy=owner.cloneNode(true) as HTMLElement;copy.querySelectorAll('input,button,select,textarea,.tercis-form-hint,[role=alert]').forEach(node=>node.remove());return copy.textContent;}).join(' ');
  field.focus();setLabel(name?.replace(/\s*\*\s*$/,'').trim()||'Data');setValue(field.value);setReady(false);setOpen(true);
 }
 function choose(date:string){
  const field=anchor.current;if(!field||field.matches(':disabled')||field.readOnly)return;
  if(date&&(!/^\d{4}-\d{2}-\d{2}$/.test(date)||field.min&&date<field.min||field.max&&date>field.max))return;
  const setter=Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value')?.set;
  const previous=field.value;setter?.call(field,date);
  if(date&&(field.validity.rangeOverflow||field.validity.rangeUnderflow||field.validity.stepMismatch)){setter?.call(field,previous);return;}
  field.dispatchEvent(new Event('input',{bubbles:true}));setOpen(false);
 }
 return <><input {...props} ref={anchor} type="date" disabled={disabled} readOnly={readOnly} data-control-kind="date" data-date-enhanced={enhanced||undefined}
  aria-haspopup={enhanced?'dialog':undefined} data-date-open={open&&ready||undefined} aria-busy={open&&!ready?true:props['aria-busy']}
  onBlur={event=>{props.onBlur?.(event);if(open&&!ready&&!document.querySelector('[data-tercis-date-popup]'))setOpen(false);}}
  onClick={event=>{onClick?.(event);if(enhanced&&!event.defaultPrevented){event.preventDefault();if(!open)show();}}}
  onKeyDown={event=>{onKeyDown?.(event);if(!enhanced||event.defaultPrevented)return;if(event.key==='Escape'&&open){event.preventDefault();setOpen(false);}else if(event.key==='F4'||event.key===' '||event.altKey&&event.key==='ArrowDown'){event.preventDefault();if(!open)show();}}}/>
  {open&&<Suspense fallback={<PendingCalendar anchor={anchor}/>}><Calendar anchor={anchor} label={label} value={value} min={typeof props.min==='string'?props.min:undefined} max={typeof props.max==='string'?props.max:undefined} step={typeof props.step==='string'?props.step:undefined} onChoose={choose} onClose={()=>setOpen(false)} onReady={available} onUnavailable={unavailable}/></Suspense>}
 </>;
});
