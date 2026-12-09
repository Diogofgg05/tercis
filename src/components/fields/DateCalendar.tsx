import {useEffect,useId,useRef,useState} from 'react';
import type {KeyboardEvent} from 'react';
import * as Popover from '@radix-ui/react-popover';
import {CalendarDays,ChevronLeft,ChevronRight,X} from 'lucide-react';
import type {CalendarProps} from '../fieldContracts';
import {WorkspaceDialog} from '../WorkspaceDialog';

const iso=(date:Date)=>[date.getFullYear().toString().padStart(4,'0'),String(date.getMonth()+1).padStart(2,'0'),String(date.getDate()).padStart(2,'0')].join('-');
function calendarDate(year:number,month:number,day=1){const date=new Date(0);date.setFullYear(year,month,day);date.setHours(12,0,0,0);return date;}
const parse=(value:string)=>/^\d{4}-\d{2}-\d{2}$/.test(value)?calendarDate(Number(value.slice(0,4)),Number(value.slice(5,7))-1,Number(value.slice(8,10))):null;
const monthKey=(date:Date)=>iso(date).slice(0,7);
const monthDate=(key:string,day=1)=>calendarDate(Number(key.slice(0,4)),Number(key.slice(5,7))-1,day);
function shiftMonth(date:Date,offset:number){const target=calendarDate(date.getFullYear(),date.getMonth()+offset);target.setDate(Math.min(date.getDate(),calendarDate(target.getFullYear(),target.getMonth()+1,0).getDate()));return target;}
const months=Array.from({length:12},(_,index)=>new Date(2026,index,1).toLocaleDateString('pt-PT',{month:'long'}));
const weekdays=['segunda-feira','terça-feira','quarta-feira','quinta-feira','sexta-feira','sábado','domingo'];

/** Calendar grid follows the APG keyboard pattern; dates remain local calendar dates. */
export default function DateCalendar({anchor,label,value,min,max,step,onChoose,onClose,onReady}:CalendarProps){
 const today=iso(new Date());const initial=(parse(value)?value:'')||min&&today<min&&min||max&&today>max&&max||today;
 const [cursor,setCursor]=useState(initial),[month,setMonth]=useState(initial.slice(0,7)),[mode,setMode]=useState<'days'|'months'|'years'>('days');
 const panel=useRef<HTMLDivElement>(null),focusNext=useRef(true);const title=useId(),help=useId();
 const date=monthDate(month),year=date.getFullYear(),monthIndex=date.getMonth();
 const decade=Math.floor(year/12)*12;const selected=parse(value);
 const first=calendarDate(year,monthIndex);const offset=(first.getDay()+6)%7;
 const days=Array.from({length:Math.ceil((offset+calendarDate(year,monthIndex+1,0).getDate())/7)*7},(_,index)=>calendarDate(year,monthIndex,1-offset+index));
 const heading=mode==='days'?`${months[monthIndex]} ${year}`:mode==='months'?String(year):`${decade} — ${decade+11}`;
 const allowed=(day:string)=>{
  if(!/^\d{4}-\d{2}-\d{2}$/.test(day))return false;
  if(min&&day<min||max&&day>max||day<'0001-01-01'||day>'9999-12-31')return false;
  const period=step&&step!=='any'?Number(step):1;
  if(!Number.isFinite(period)||period<=0)return true;
  const asUtc=(s:string)=>Date.parse(s+'T00:00:00Z');
  return Math.abs(((asUtc(day)-asUtc(min||'1970-01-01'))/86400000)%period)<.00001;
 };
 function move(target:Date,focus=true){if(target.getFullYear()<1||target.getFullYear()>9999)return;const key=iso(target);focusNext.current=focus;setCursor(key);setMonth(monthKey(target));}
 function changeMode(next:typeof mode){focusNext.current=true;setMode(next);}
 useEffect(()=>{onReady();},[onReady]);
 useEffect(()=>{if(focusNext.current){panel.current?.querySelector<HTMLElement>('[data-calendar-focus]')?.focus();focusNext.current=false;}},[cursor,month,mode]);
 function gridKey(event:KeyboardEvent<HTMLButtonElement>,day:string){
  const target=parse(day)!;let handled=true;
  if(event.key==='ArrowLeft')target.setDate(target.getDate()-1);
  else if(event.key==='ArrowRight')target.setDate(target.getDate()+1);
  else if(event.key==='ArrowUp')target.setDate(target.getDate()-7);
  else if(event.key==='ArrowDown')target.setDate(target.getDate()+7);
  else if(event.key==='Home')target.setDate(target.getDate()-(target.getDay()+6)%7);
  else if(event.key==='End')target.setDate(target.getDate()+6-(target.getDay()+6)%7);
  else if(event.key==='PageUp'||event.key==='PageDown'){event.preventDefault();move(shiftMonth(target,(event.key==='PageUp'?-1:1)*(event.shiftKey?12:1)));return;}
  else handled=false;
  if(handled){event.preventDefault();move(target);}
 }
 function navigate(direction:number){move(shiftMonth(monthDate(month,Math.min(Number(cursor.slice(-2)),28)),direction*(mode==='years'?144:mode==='months'?12:1)),false);}
 const compact=matchMedia('(max-width:767px)').matches;
 const content=<>
   <div className="tercis-calendar-caption"><CalendarDays size={16}/><span>{label}</span><button type="button" aria-label="Fechar calendário" onClick={onClose}><X size={15}/></button></div>
   <header className="tercis-calendar-navigation"><button type="button" aria-label={mode==='days'?'Mês anterior':mode==='months'?'Ano anterior':'Anos anteriores'} onClick={()=>navigate(-1)}><ChevronLeft size={17}/></button><button type="button" aria-label={mode==='days'?'Escolher mês e ano':mode==='months'?'Escolher ano':'Escolher mês'} onClick={()=>changeMode(mode==='days'?'months':mode==='months'?'years':'months')}><span id={title} aria-live="polite">{heading}</span></button><button type="button" aria-label={mode==='days'?'Mês seguinte':mode==='months'?'Ano seguinte':'Anos seguintes'} onClick={()=>navigate(1)}><ChevronRight size={17}/></button></header>
   {mode==='days'?<table className="tercis-calendar-grid" role="grid" aria-labelledby={title}><thead><tr>{weekdays.map(name=><th key={name} scope="col" abbr={name}>{name.slice(0,3)}</th>)}</tr></thead><tbody>{Array.from({length:days.length/7},(_,row)=><tr key={row}>{days.slice(row*7,row*7+7).map(day=>{const key=iso(day),chosen=key===value;return <td key={key} aria-selected={chosen||undefined}><button type="button" tabIndex={key===cursor?0:-1} data-calendar-focus={key===cursor||undefined} aria-label={day.toLocaleDateString('pt-PT',{day:'numeric',month:'long',year:'numeric'})} aria-current={key===today?'date':undefined} aria-disabled={!allowed(key)||undefined} data-outside={day.getMonth()!==monthIndex||undefined} data-chosen={chosen||undefined} onKeyDown={event=>gridKey(event,key)} onFocus={()=>setCursor(key)} onClick={()=>{if(allowed(key))onChoose(key);}}>{day.getDate()}</button></td>;})}</tr>)}</tbody></table>
    :<div className="tercis-calendar-choices" role="group" aria-labelledby={title}>{(mode==='months'?months:Array.from({length:12},(_,index)=>String(decade+index))).map((name,index)=>{const active=mode==='months'?index===monthIndex:Number(name)===year;return <button type="button" key={name} data-calendar-focus={active||undefined} aria-pressed={active} disabled={mode==='years'&&(Number(name)<1||Number(name)>9999)} onClick={()=>{focusNext.current=true;const next=mode==='months'?calendarDate(year,index):calendarDate(Number(name),monthIndex);setMonth(monthKey(next));setCursor(iso(next));setMode(mode==='months'?'days':'months');}}>{mode==='months'?name.slice(0,3):name}</button>;})}</div>}
   <p id={help} className="tercis-calendar-help">Setas para navegar · PgUp/PgDn para mudar mês</p>
   <footer className="tercis-calendar-footer"><button type="button" disabled={!allowed(today)} onClick={()=>onChoose(today)}>Hoje</button><span>{selected?selected.toLocaleDateString('pt-PT'):'Seleciona uma data'}</span><button type="button" disabled={!value} onClick={()=>onChoose('')}><X size={13}/> Limpar</button></footer>
  </>;
 if(compact)return <WorkspaceDialog open onClose={onClose} title={'Calendário · '+label} size="sm" className="tercis-calendar-dialog" icon={<CalendarDays size={19}/>}><div ref={panel} data-tercis-date-popup="" className="tercis-calendar-mobile">{content}</div></WorkspaceDialog>;
 return <Popover.Root open modal onOpenChange={open=>{if(!open)onClose();}}><Popover.Anchor virtualRef={anchor}/><Popover.Portal>
  <Popover.Content ref={panel} data-tercis-date-popup="" className="tercis-date-popup" aria-modal="true" aria-label={'Calendário · '+label} aria-describedby={help} sideOffset={7} collisionPadding={12} align="start"
   onOpenAutoFocus={event=>{event.preventDefault();panel.current?.querySelector<HTMLElement>('[data-calendar-focus]')?.focus();}}
   onCloseAutoFocus={event=>{event.preventDefault();if(anchor.current?.isConnected&&!anchor.current.matches(':disabled'))anchor.current.focus();}}>{content}</Popover.Content></Popover.Portal></Popover.Root>;
}
