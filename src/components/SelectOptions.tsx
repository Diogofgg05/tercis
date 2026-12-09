import {useEffect,useRef,useState} from 'react';
import {Command} from 'cmdk';
import {Check,Search} from 'lucide-react';
import type {SelectOption,SelectExtras} from './fieldContracts';

const fold=(value:string)=>value.normalize('NFD').replace(/\p{Diacritic}/gu,'').toLocaleLowerCase('pt-PT');

export default function SelectOptions({options,selected,label,onListId,query,onQuery,onChoose,renderOption,optionKeywords,onSearch,searchLoading}:SelectExtras&{options:SelectOption[];selected:string;label:string;onListId:(id:string|undefined)=>void;query:string;onQuery:(query:string)=>void;onChoose:(option:SelectOption)=>void}){
 const input=useRef<HTMLInputElement>(null);
 const list=useRef<HTMLDivElement>(null);
 const [active,setActive]=useState(String(options.find(option=>option.value===selected)?.index??''));
 useEffect(()=>{input.current?.focus();onListId(list.current?.id);},[onListId]);
 const groups=Array.from(new Set(options.map(option=>option.group)));
 return <Command label={'Opções de '+label} className="tercis-select-command" value={active} onValueChange={setActive} shouldFilter={!onSearch}
  filter={(_value,search,keywords)=>fold(search).split(/\s+/).every(word=>fold((keywords??[]).join(' ')).includes(word))?1:0} loop>
  <div className="tercis-select-search"><Search size={16} aria-hidden="true"/><Command.Input ref={input} value={query} onValueChange={onQuery} placeholder="Pesquisar opções…" autoComplete="off"/></div>
  <Command.List ref={list} className="tercis-select-options">
   {searchLoading&&<div role="status" className="qs-picker-loading">A pesquisar no catálogo…</div>}
   <Command.Empty>{searchLoading?'A pesquisar…':'Nenhuma opção encontrada.'}</Command.Empty>
   {groups.map(group=><Command.Group key={group} heading={group||undefined}>{options.filter(option=>option.group===group).map(option=><Command.Item key={option.value} value={String(option.index)} keywords={[option.label,option.value,option.group,optionKeywords?.(option.value)??'']} disabled={option.disabled} onSelect={()=>onChoose(option)} data-value={option.value} data-chosen={option.value===selected||undefined}>
     <span className="tercis-select-check" aria-hidden="true">{option.value===selected&&<Check size={15}/>}</span><span>{renderOption?.(option.value)??option.label}</span>
    </Command.Item>)}</Command.Group>)}
  </Command.List>
  <div className="tercis-select-hint">↑ ↓ Navegar <span>Enter · Selecionar</span></div>
 </Command>;
}
