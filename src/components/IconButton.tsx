import {forwardRef,useEffect,useId,useImperativeHandle,useLayoutEffect,useRef,useState} from 'react';
import type {ComponentProps} from 'react';
import {createPortal} from 'react-dom';
import {Button} from './Button';

type Props=Omit<ComponentProps<typeof Button>,'aria-label'|'size'>&{label:string;tooltip?:string};
/** One icon-button/tooltip pair, with no focusable or clickable tooltip layer. */
export const IconButton=forwardRef<HTMLButtonElement,Props>(function IconButton({label,tooltip,title,onFocus,onBlur,onPointerEnter,onPointerLeave,onPointerDown,variant='ghost',...props},ref){
 const button=useRef<HTMLButtonElement>(null),tip=useRef<HTMLSpanElement>(null),timer=useRef<ReturnType<typeof setTimeout>>();
 const id=useId();const [open,setOpen]=useState(false),[position,setPosition]=useState<{left:number;top:number}>();
 useImperativeHandle(ref,()=>button.current!,[]);
 function close(){clearTimeout(timer.current);setOpen(false);setPosition(undefined);}
 function show(){clearTimeout(timer.current);timer.current=setTimeout(()=>{document.dispatchEvent(new CustomEvent('tercis:tooltip-open',{detail:id}));setOpen(true);},250);}
 useEffect(()=>()=>clearTimeout(timer.current),[]);
 useEffect(()=>{
  if(!open)return;
  const hide=()=>{setOpen(false);setPosition(undefined);};const escape=(event:globalThis.KeyboardEvent)=>{if(event.key==='Escape')hide();};
  const another=(event:Event)=>{if((event as CustomEvent<string>).detail!==id)hide();};
  document.addEventListener('tercis:tooltip-open',another);
  window.addEventListener('scroll',hide,true);window.addEventListener('resize',hide);document.addEventListener('keydown',escape,true);
  return()=>{window.removeEventListener('scroll',hide,true);window.removeEventListener('resize',hide);document.removeEventListener('keydown',escape,true);document.removeEventListener('tercis:tooltip-open',another);};
 },[open,id]);
 useLayoutEffect(()=>{
  if(!open||!button.current||!tip.current)return;
  const anchor=button.current.getBoundingClientRect(),box=tip.current.getBoundingClientRect();
  const left=Math.max(12,Math.min(anchor.left+(anchor.width-box.width)/2,innerWidth-box.width-12));
  const top=Math.max(12,Math.min(anchor.top-box.height-8>=12?anchor.top-box.height-8:anchor.bottom+8,innerHeight-box.height-12));
  setPosition({left,top});
 },[open]);
 return <><Button {...props} ref={button} variant={variant} size="icon" aria-label={label} aria-describedby={open?id:props['aria-describedby']}
  onFocus={event=>{onFocus?.(event);show();}} onBlur={event=>{onBlur?.(event);close();}}
  onPointerEnter={event=>{onPointerEnter?.(event);if(event.pointerType!=='touch')show();}} onPointerLeave={event=>{onPointerLeave?.(event);close();}}
  onPointerDown={event=>{onPointerDown?.(event);close();}}/>
  {open&&createPortal(<span ref={tip} id={id} role="tooltip" className="tc-tooltip" style={{left:position?.left??0,top:position?.top??0,visibility:position?'visible':'hidden'}}>{tooltip||title||label}</span>,document.body)}
 </>;
});
