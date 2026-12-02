import type {ReactNode} from 'react';
import {SegmentedControl} from './WorkspaceUI';

/** The same compact view selector for documents, products and public previews. */
export function ViewSwitcher<T extends string>({value,onChange,label,options}:{value:T;onChange:(value:T)=>void;label:string;options:{value:T;label:string;icon:ReactNode}[]}){
  return <SegmentedControl className="tercis-view-switcher" label={label} value={value} onChange={onChange} options={options}/>;
}
