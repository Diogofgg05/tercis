import { useEffect, useId, useRef } from 'react';
import type { ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Layers, X } from 'lucide-react';
import {AnimatePresence,motion,useReducedMotion} from 'framer-motion';
import {studioSpring} from '../design/motionTokens';
import {Button} from './Button';

const openDialogs:HTMLDivElement[]=[];
let bodyOverflow='';
function activateTopDialog(){
  openDialogs.forEach((dialog,index)=>{
    const behind=index<openDialogs.length-1;
    dialog.inert=behind;
    if(behind)dialog.setAttribute('aria-hidden','true');else dialog.removeAttribute('aria-hidden');
  });
}

interface Props {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children: ReactNode;
  footer?: ReactNode;
  size?: 'sm' | 'md' | 'lg' | 'xl' | 'wide';
  busy?: boolean;
  icon?:ReactNode;
  eyebrow?:string;
  meta?:{label:string;value:ReactNode}[];
  className?:string;
  presentation?:'dialog'|'drawer';
}
const sizes = { sm: 'max-w-sm', md: 'max-w-md', lg: 'max-w-2xl', xl: 'max-w-4xl',wide:'max-w-6xl' };

/** Consistent, accessible modal with focus containment and scroll locking. */
export function WorkspaceDialog({
  open, onClose, title, description, children, footer, size = 'md', busy = false,
  icon,eyebrow='Espaço de trabalho',meta,className='',presentation='dialog',
}: Props) {
  const headingId = useId();
  const descriptionId = useId();
  const dialogRef = useRef<HTMLDivElement>(null);
  const overlayRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef(onClose);
  const reduced=useReducedMotion();
  const busyRef=useRef(busy);busyRef.current=busy;
  useEffect(() => { closeRef.current = onClose; }, [onClose]);

  useEffect(() => {
    if (!open) return;
    const formerFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    if(openDialogs.length===0)bodyOverflow=document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const dialog = dialogRef.current;
    const overlay=overlayRef.current;
    if(overlay)overlay.style.pointerEvents='';
    if(dialog){dialog.inert=false;dialog.removeAttribute('aria-hidden');}
    if(dialog)openDialogs.push(dialog);
    activateTopDialog();
    (dialog?.querySelector<HTMLElement>('[data-autofocus]') ?? dialog)?.focus();

    function keyDown(event: KeyboardEvent) {
      if(event.defaultPrevented)return;
      if(openDialogs[openDialogs.length-1]!==dialog||document.querySelector('.call-overlay'))return;
      const fieldPopup=document.querySelector('[data-tercis-select-popup],[data-tercis-date-popup]');
      if(fieldPopup&&!dialog?.contains(fieldPopup))return;
      if (event.key === 'Escape') {
        event.preventDefault();
        if (!busyRef.current) closeRef.current();
        return;
      }
      if (event.key !== 'Tab' || !dialog) return;
      const focusables = Array.from(dialog.querySelectorAll<HTMLElement>(
        'button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])',
      )).filter(el => el.getClientRects().length > 0);
      if (!focusables.length) { event.preventDefault(); dialog.focus(); return; }
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      if (event.shiftKey && (document.activeElement === first || document.activeElement === dialog)) {
        event.preventDefault(); last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault(); first.focus();
      }
    }
    document.addEventListener('keydown', keyDown);
    return () => {
      document.removeEventListener('keydown', keyDown);
      if(dialog){const index=openDialogs.indexOf(dialog);if(index>=0)openDialogs.splice(index,1);}
      if(dialog){dialog.inert=true;dialog.setAttribute('aria-hidden','true');}
      if(overlay)overlay.style.pointerEvents='none';
      activateTopDialog();
      if(openDialogs.length===0)document.body.style.overflow = bodyOverflow;
      if(formerFocus?.isConnected&&!formerFocus.closest('[inert]'))formerFocus.focus();
    };
  }, [open]);

  return createPortal(
    <AnimatePresence initial={false}>{open&&<motion.div layoutRoot ref={overlayRef} className={'tercis-modal-overlay studio-dialog-overlay '+(presentation==='drawer'?'is-drawer':'')}
      initial={{opacity:0}} animate={{opacity:1}} exit={{opacity:0}} transition={{duration:reduced?0:.16}}
      onMouseDown={event => {
      if (!busy && event.target === event.currentTarget) closeRef.current();
    }}>
      <motion.div ref={dialogRef} role="dialog" aria-modal="true"
        aria-labelledby={headingId} aria-describedby={description ? descriptionId : undefined}
        tabIndex={-1}
        data-size={size} data-presentation={presentation}
        initial={reduced?false:presentation==='drawer'?{x:24,opacity:.6}:{y:12,scale:.985,opacity:.6}}
        animate={{x:0,y:0,scale:1,opacity:1}} exit={reduced?{opacity:0}:presentation==='drawer'?{x:18,opacity:0}:{y:8,scale:.99,opacity:0}}
        transition={reduced?{duration:0}:studioSpring}
        className={['tercis-modal-panel','studio-dialog',sizes[size],className].join(' ')}>
        <div className="tercis-modal-header">
          <span className="tercis-dialog-mark" aria-hidden="true">{icon??<Layers size={21}/>}</span>
          <div className="min-w-0 flex-1">
            <span className="tercis-dialog-eyebrow">{eyebrow}</span>
            <h2 id={headingId} className="text-[17px] font-bold tracking-tight text-slate-900">{title}</h2>
            {description && <p id={descriptionId} className="text-xs text-slate-500 mt-1 leading-5">{description}</p>}
          </div>
          <Button variant="ghost" size="icon" onClick={() => closeRef.current()} disabled={busy}
            aria-label="Fechar janela" className="tercis-modal-close"><X size={19}/></Button>
        </div>
        {meta&&meta.length>0&&<dl className="tercis-dialog-meta">{meta.map(({label,value})=><div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>}
        <motion.div layoutScroll className="tercis-modal-body" role="region" aria-labelledby={headingId} tabIndex={0}>{children}</motion.div>
        {footer && <div className="tercis-modal-footer">{footer}</div>}
      </motion.div>
    </motion.div>}</AnimatePresence>,
    document.body,
  );
}
