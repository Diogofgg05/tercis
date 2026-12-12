import {createStore} from 'zustand/vanilla';
import type {CadDocument} from './panelCadModel';
type State={document:CadDocument;past:CadDocument[];future:CadDocument[];commit:(doc:CadDocument)=>void;undo:()=>void;redo:()=>void};
export function createCadHistory(document:CadDocument){return createStore<State>((set)=>({document,past:[],future:[],commit:next=>set(s=>next===s.document?s:{document:next,past:[...s.past.slice(-49),s.document],future:[]}),undo:()=>set(s=>!s.past.length?s:{document:s.past[s.past.length-1],past:s.past.slice(0,-1),future:[s.document,...s.future]}),redo:()=>set(s=>!s.future.length?s:{document:s.future[0],past:[...s.past,s.document],future:s.future.slice(1)})}));}
