import {useEffect,useRef,useState} from 'react';
import type {PanelLayout,PanelSpecification,BudgetItem} from '../types';
import {validatePanelLayout} from './panelLayout';
import {pruneVisualSettings,replayPanelCommand} from './panelCommands';
import type {PanelCommand} from './panelCommands';
export function usePanelCommands(layout:PanelLayout,spec:PanelSpecification,lines:BudgetItem[],revision:number|undefined,readOnly:boolean,onChange:(spec:Partial<PanelSpecification>)=>void,onError:(message:string)=>void){
 const history=useRef<{past:PanelCommand[];future:PanelCommand[];expected:string;revision:number|undefined}>({past:[],future:[],expected:JSON.stringify(layout),revision});
 const [,render]=useState(0);
 const encoded=JSON.stringify(layout);
 useEffect(()=>{const h=history.current;if(h.revision!==revision||h.expected!==encoded){h.past=[];h.future=[];h.expected=encoded;h.revision=revision;render(n=>n+1);}},[revision,encoded]);
 function commit(value:PanelLayout,label='Editar configuração visual'){
  if(readOnly)return;
  try{
   const next=pruneVisualSettings(value);validatePanelLayout({...spec,layout:next},new Set(lines.flatMap(i=>i.id?[i.id]:[])));
   const h=history.current;if(h.revision!==revision||h.expected!==encoded){h.past=[];h.future=[];h.revision=revision;}
   if(JSON.stringify(next)===encoded)return;
   h.past.push({label,before:structuredClone(layout),after:structuredClone(next)});h.future=[];
   // Bound full command snapshots by both count and serialized memory.
   while(h.past.length>30||h.past.length>1&&JSON.stringify(h.past).length>8*1024*1024)h.past.shift();
   h.expected=JSON.stringify(next);onChange({layout:next});onError('');render(n=>n+1);
  }catch(e){onError((e as Error).message);}
 }
 function replay(direction:'undo'|'redo'){
  if(readOnly)return;const h=history.current,from=direction==='undo'?h.past:h.future,to=direction==='undo'?h.future:h.past,command=from[from.length-1];if(!command)return;
  try{if(h.revision!==revision)throw Error('A versão guardada mudou. O histórico visual foi limpo.');const next=replayPanelCommand(command,layout,direction);from.pop();to.push(command);h.expected=JSON.stringify(next);onChange({layout:next});onError('');}
  catch(e){h.past=[];h.future=[];onError((e as Error).message);}render(n=>n+1);
 }
 return {commit,undo:()=>replay('undo'),redo:()=>replay('redo'),canUndo:!readOnly&&history.current.past.length>0,canRedo:!readOnly&&history.current.future.length>0};
}
