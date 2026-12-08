import {forwardRef,lazy,Suspense,useCallback,useEffect,useImperativeHandle,useRef,useState} from 'react';
import type {ReactNode,RefObject,SelectHTMLAttributes} from 'react';
import {createPortal} from 'react-dom';
import {Loader2} from 'lucide-react';

export type SelectOption={index:number;value:string;label:string;group:string;disabled:boolean};
export type SelectExtras={renderOption?:(value:string)=>ReactNode;optionKeywords?:(value:string)=>string;onSearch?:(query:string)=>void;searchLoading?:boolean};
export type SelectPopupProps=SelectExtras&{anchor:RefObject<HTMLSelectElement>;options:SelectOption[];selected:string;label:string;query:string;onQuery:(query:string)=>void;onChoose:(option:SelectOption)=>void;onClose:()=>void;onListId:(id:string|undefined)=>void;onReady:(ready:boolean)=>void;onUnavailable:()=>void};
function SelectUnavailable({onUnavailable}:SelectPopupProps){useEffect(onUnavailable,[onUnavailable]);return <></>;}
const SelectPopup=lazy(()=>import('./SelectPopup').catch(error=>{console.warn('Tercis: a seleção usa temporariamente o menu do dispositivo.',error);return {default:SelectUnavailable};}));
function PendingOptions({anchor}:{anchor:RefObject<HTMLSelectElement>}){
 const rect=anchor.current?.getBoundingClientRect();if(!rect)return null;
 const width=Math.min(Math.max(240,rect.width),window.innerWidth-24);
 return createPortal(<div className="tercis-select-popup tercis-select-loading" role="status" style={{position:'fixed',left:Math.max(12,Math.min(rect.left,window.innerWidth-width-12)),top:Math.min(rect.bottom+6,window.innerHeight-56),width}}><Loader2 size={16} className="animate-spin"/> A abrir opções…</div>,document.body);
}

/** Custom picker over a real select: native values, forms and change events stay intact. */
export const PremiumSelect=forwardRef<HTMLSelectElement,SelectHTMLAttributes<HTMLSelectElement>&SelectExtras>(function PremiumSelect({children,className='',disabled,onPointerDown,onMouseDown,onClick,onKeyDown,renderOption,optionKeywords,onSearch,searchLoading,...props},forwardedRef){
 const native=useRef<HTMLSelectElement>(null);
 const [listId,setListId]=useState<string>();
 const [popupReady,setPopupReady]=useState(false),[nativeFallback,setNativeFallback]=useState(false);
 const [open,setOpen]=useState(false),[query,setQuery]=useState('');
 const [options,setOptions]=useState<SelectOption[]>([]);
 const [label,setLabel]=useState('Selecionar opção');
 useImperativeHandle(forwardedRef,()=>native.current!,[]);
 const readOptions=useCallback(()=>{
  const control=native.current;if(!control)return;
  setOptions(Array.from(control.options).map((option,index)=>({index,value:option.value,label:option.textContent?.trim()||option.value,
   group:option.parentElement instanceof HTMLOptGroupElement?option.parentElement.label:'',
   hidden:option.hidden,disabled:option.disabled||(option.parentElement instanceof HTMLOptGroupElement&&option.parentElement.disabled)})).filter(option=>!option.hidden));
  const labelledBy=control.getAttribute('aria-labelledby');
  const accessible=control.getAttribute('aria-label')||labelledBy?.split(/\s+/).map(id=>document.getElementById(id)?.textContent||'').join(' ')
    ||Array.from(control.labels||[]).map(owner=>{const copy=owner.cloneNode(true) as HTMLElement;copy.querySelectorAll('select,button,input,textarea').forEach(child=>child.remove());return copy.textContent;}).join(' ');
  setLabel(accessible?.trim()||'Selecionar opção');
 },[]);
 useEffect(()=>{
  if(!open)return;
  const control=native.current;if(!control)return;
  const observer=new MutationObserver(readOptions);observer.observe(control,{childList:true,subtree:true,characterData:true,attributes:true,attributeFilter:['disabled','label','value']});
  return()=>observer.disconnect();
 },[open,readOptions]);
 useEffect(()=>{if(disabled)setOpen(false);},[disabled]);
 const unavailable=useCallback(()=>{setNativeFallback(true);setOpen(false);native.current?.focus();},[]);
 const enhanced=!nativeFallback&&!props.multiple;
 function show(search='',append=false){
  const control=native.current;if(!control||control.matches(':disabled'))return;
  control.focus();readOptions();if(!open){setListId(undefined);setPopupReady(false);}setQuery(previous=>append?previous+search:search);setOpen(true);
 }
 function choose(option:SelectOption){
  const control=native.current;
  // Recheck the live option: authorization/loading may have changed while open.
  const current=control?.options[option.index];
  if(!control||control.matches(':disabled')||!current||current.value!==option.value||current.disabled||current.hidden||current.parentElement instanceof HTMLOptGroupElement&&current.parentElement.disabled)return;
  control.selectedIndex=option.index;
  control.dispatchEvent(new Event('change',{bubbles:true}));
  setOpen(false);
 }
 const selected=typeof props.value==='string'||typeof props.value==='number'?String(props.value):native.current?.value??'';
 return <>
  <select {...props} ref={native} disabled={disabled} className={'tercis-select '+className}
    data-select-open={open||undefined} aria-expanded={enhanced?open&&popupReady:props['aria-expanded']} aria-controls={open&&popupReady?listId:props['aria-controls']} aria-haspopup={enhanced?'listbox':props['aria-haspopup']} aria-busy={open&&!popupReady?true:props['aria-busy']}
    onPointerDown={event=>{onPointerDown?.(event);if(enhanced&&!event.defaultPrevented&&event.button===0){event.preventDefault();if(open)setOpen(false);else show();}}}
    onMouseDown={event=>{onMouseDown?.(event);if(enhanced)event.preventDefault();}}
    onClick={event=>{onClick?.(event);if(enhanced){event.preventDefault();if(event.detail===0&&!open)show();}}}
    onBlur={event=>{props.onBlur?.(event);if(open&&!popupReady&&!(event.relatedTarget instanceof Element&&event.relatedTarget.closest('[data-tercis-select-popup]')))setOpen(false);}}
    onKeyDown={event=>{
     onKeyDown?.(event);if(!enhanced||event.defaultPrevented||event.ctrlKey||event.metaKey)return;
     if(event.key==='Escape'&&open){event.preventDefault();setOpen(false);return;}
     if(['ArrowDown','ArrowUp','Home','End','Enter',' ','F4'].includes(event.key)){event.preventDefault();if(!open)show();}
     else if(event.key.length===1&&!event.altKey){event.preventDefault();show(event.key,open);}
    }}>{children}</select>
  {open&&<Suspense fallback={<PendingOptions anchor={native}/>}><SelectPopup anchor={native} options={options} selected={selected} label={label} onListId={setListId} query={query} onQuery={value=>{setQuery(value);onSearch?.(value);}} renderOption={renderOption} optionKeywords={optionKeywords} searchLoading={searchLoading} onSearch={onSearch} onChoose={choose} onClose={()=>setOpen(false)} onReady={setPopupReady} onUnavailable={unavailable}/></Suspense>}
 </>;
});
