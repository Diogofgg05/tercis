import type {ReactNode,RefObject} from 'react';

export type CalendarProps={anchor:RefObject<HTMLInputElement>;label:string;value:string;min?:string;max?:string;step?:string;onChoose:(date:string)=>void;onClose:()=>void;onReady:()=>void;onUnavailable:()=>void};

export type SelectOption={index:number;value:string;label:string;group:string;disabled:boolean};
export type SelectExtras={renderOption?:(value:string)=>ReactNode;optionKeywords?:(value:string)=>string;onSearch?:(query:string)=>void;searchLoading?:boolean};
export type SelectPopupProps=SelectExtras&{anchor:RefObject<HTMLSelectElement>;options:SelectOption[];selected:string;label:string;query:string;onQuery:(query:string)=>void;onChoose:(option:SelectOption)=>void;onClose:()=>void;onListId:(id:string|undefined)=>void;onReady:(ready:boolean)=>void;onUnavailable:()=>void};
