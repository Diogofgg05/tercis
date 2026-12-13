import {useCallback,useEffect,useRef,useState} from 'react';
import {supabase} from '../lib/supabase';
import {readVisualComments} from './visualRequests';
import type {VisualComment,VisualScope} from './visualRequests';
export function useVisualComments(scope:VisualScope|undefined){
 const key=JSON.stringify(scope??null),[rows,setRows]=useState<VisualComment[]>([]),[loading,setLoading]=useState(false),[error,setError]=useState(''),epoch=useRef(0);
 const reload=useCallback(async()=>{const scope=JSON.parse(key) as VisualScope|null;if(!scope)return;const token=++epoch.current;setLoading(true);try{const next=await readVisualComments(supabase,scope);if(token===epoch.current){setRows(next);setError('');}}catch(cause){if(token===epoch.current)setError(cause instanceof Error?cause.message:'Não foi possível consultar as anotações.');}finally{if(token===epoch.current)setLoading(false);}},[key]); // Scope key deliberately excludes object identity.
 useEffect(()=>{const counter=epoch;setRows([]);setError('');void reload();return()=>{counter.current++;};},[reload]);
 return {rows,loading,error,reload};
}
