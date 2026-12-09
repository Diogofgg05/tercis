import {useEffect,useRef} from 'react';
import * as Popover from '@radix-ui/react-popover';
import SelectOptions from './SelectOptions';
import type {SelectPopupProps} from './fieldContracts';

/** Loaded on interaction; the native form field never moves or remounts. */
export default function SelectPopup({anchor,onClose,onReady,...props}:SelectPopupProps){
 const returnFocus=useRef(true);
 useEffect(()=>{onReady(true);},[onReady]);
 return <Popover.Root open onOpenChange={value=>{if(!value)onClose();}}>
  <Popover.Anchor virtualRef={anchor}/>
  <Popover.Portal><Popover.Content role="presentation" data-tercis-select-popup="" className="tercis-select-popup" align="start" sideOffset={6} collisionPadding={12}
    onOpenAutoFocus={event=>event.preventDefault()}
    onInteractOutside={()=>{returnFocus.current=false;}}
    onKeyDown={event=>{
     if(event.key!=='Tab')return;
     event.preventDefault();returnFocus.current=false;onClose();
     const control=anchor.current;if(!control)return;
     const owner=control.closest('[role=dialog]')||document;
     const fields=Array.from(owner.querySelectorAll<HTMLElement>('button,a[href],input,select,textarea,[tabindex]')).filter(field=>field.tabIndex>=0&&!field.matches(':disabled')&&!field.closest('[inert]')&&!field.closest('[data-tercis-select-popup]')&&field.getClientRects().length>0);
     const index=fields.indexOf(control);fields[(index+(event.shiftKey?-1:1)+fields.length)%fields.length]?.focus();
    }}
    onCloseAutoFocus={event=>{event.preventDefault();if(returnFocus.current&&anchor.current?.isConnected&&!anchor.current.matches(':disabled'))anchor.current.focus();}}>
    <SelectOptions {...props}/>
  </Popover.Content></Popover.Portal>
 </Popover.Root>;
}
