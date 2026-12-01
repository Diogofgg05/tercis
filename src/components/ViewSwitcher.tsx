import type {ReactNode} from 'react';

/** The same compact view selector for documents, products and public previews. */
export function ViewSwitcher<T extends string>({value,onChange,label,options}:{value:T;onChange:(value:T)=>void;label:string;options:{value:T;label:string;icon:ReactNode}[]}){
  return <div className="tercis-view-switcher" role="group" aria-label={label}>{options.map(option=><button type="button" key={option.value} aria-pressed={value===option.value} aria-label={option.label} title={option.label} onClick={()=>onChange(option.value)}>{option.icon}<span>{option.label}</span></button>)}</div>;
}
