import {useEffect,useState} from 'react';
import {useAuth} from '../auth/context';
import {supabase} from '../lib/supabase';
export function useStudio(){
 const {demoMode,profile}=useAuth();const [state,setState]=useState({available:false,panels:false,loading:true,error:''});
 useEffect(()=>{let active=true;setState({available:false,panels:false,loading:true,error:''});if(demoMode){setState({available:true,panels:true,loading:false,error:''});return;}
 void Promise.resolve(supabase.rpc('tercis_studio_capabilities')).then(({data,error})=>{if(active)setState({available:!error&&data?.available===true,panels:!error&&data?.panel_workspace===true,loading:false,error:error?.code==='PGRST202'?'Os grupos, conjuntos e versões exigem a migração Quotation Studio 3.0. Pode continuar a editar os campos existentes.':error?'Não foi possível confirmar os recursos do workspace.':''});}).catch(()=>{if(active)setState({available:false,panels:false,loading:false,error:'Sem ligação para confirmar os recursos do workspace.'});});return()=>{active=false;};
 },[demoMode,profile?.id,profile?.organization_id]);return state;
}
