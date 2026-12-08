import type {HTMLAttributes,ReactNode,KeyboardEvent} from 'react';

export type Tone='neutral'|'primary'|'success'|'warning'|'danger'|'info';
export function Badge({tone='neutral',dot=false,size='md',className='',children,...props}:HTMLAttributes<HTMLSpanElement>&{tone?:Tone;dot?:boolean;size?:'sm'|'md'}){
 return <span {...props} className={`tc-badge is-${tone} size-${size} ${className}`}>{dot&&<span className="tc-badge-dot" aria-hidden="true"/>}{children}</span>;
}

/** Values are supplied by the existing readers; interactive cards keep their action. */
export function MetricCard({label,value,hint,icon,tone='neutral',onClick,className='',compact=false}:{label:string;value:ReactNode;hint?:ReactNode;icon?:ReactNode;tone?:Tone;onClick?:()=>void;className?:string;compact?:boolean}){
 const Tag=onClick?'button':'div';
 const font=typeof value==='string'?`clamp(${value.length>18?12:18}px,calc(100cqi / ${Math.max(9,value.length*.6)}),28px)`:undefined;
 return <Tag type={onClick?'button':undefined} onClick={onClick} className={`tc-card tc-metric ${onClick?'is-interactive':''} ${compact?'is-compact':''} ${className}`} data-size={compact?'compact':'medium'} data-category="metric" data-tone={tone}>
  <span className="tc-metric-heading"><span>{label}</span>{icon&&<span className="tc-metric-icon" aria-hidden="true">{icon}</span>}</span>
  <strong className="tc-metric-value" style={{fontSize:font}}>{value??'—'}</strong>{hint&&<span className="tc-metric-hint">{hint}</span>}
 </Tag>;
}

type Choice<T>={value:T;label:string;icon?:ReactNode;count?:number;disabled?:boolean};
/** Shared view/filter choices; native button semantics and manual activation. */
export function SegmentedControl<T extends string>({value,onChange,label,options,className='',variant='pill'}:{value:T;onChange:(value:T)=>void;label:string;options:Choice<T>[];className?:string;variant?:'pill'|'underline'}){
 function keyDown(event:KeyboardEvent<HTMLDivElement>){
  if(!['ArrowLeft','ArrowRight','Home','End'].includes(event.key))return;
  const buttons=Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>('button:not(:disabled)'));
  const index=buttons.indexOf(document.activeElement as HTMLButtonElement);if(index<0)return;
  event.preventDefault();const next=event.key==='Home'?0:event.key==='End'?buttons.length-1:(index+(event.key==='ArrowRight'?1:-1)+buttons.length)%buttons.length;buttons[next]?.focus();
 }
 return <div role="group" aria-label={label} onKeyDown={keyDown} className={`tc-segmented is-${variant} ${className}`}>{options.map(option=><button type="button" key={option.value} disabled={option.disabled} aria-pressed={option.value===value} aria-label={option.label} onClick={()=>onChange(option.value)}>{option.icon&&<span className="tc-segment-icon" aria-hidden="true">{option.icon}</span>}<span>{option.label}</span>{option.count!==undefined&&<span className="tc-segment-count">{option.count}</span>}</button>)}</div>;
}

export function NotificationItem({icon,title,detail,meta,onClick,tone='info'}:{icon:ReactNode;title:string;detail?:string;meta?:ReactNode;onClick:()=>void;tone?:Tone}){
 return <button type="button" onClick={onClick} className="tc-notification-item" data-tone={tone}><span className="tc-notification-icon" aria-hidden="true">{icon}</span><span className="tc-notification-copy"><strong>{title}</strong>{detail&&<small>{detail}</small>}</span>{meta&&<span className="tc-notification-meta">{meta}</span>}</button>;
}
