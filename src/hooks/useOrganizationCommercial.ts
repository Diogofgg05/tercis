import {useEffect,useState} from 'react';
import {useAuth} from '../auth/context';
import {supabase} from '../lib/supabase';
import {readOrganizationCommercial,type OrganizationCommercialProfile} from '../lib/organizationCommercial';

export function useOrganizationCommercial(){
  const {profile,demoMode}=useAuth();
  const [state,setState]=useState<{source:OrganizationCommercialProfile|null;loading:boolean;error:string}>({source:null,loading:false,error:''});
  useEffect(()=>{
    let active=true;
    const id=profile?.organization_id;
    if(demoMode){setState({source:{id:'demo',name:'Empresa de demonstração',document:{issuer_name:'Empresa de demonstração'},available:false},loading:false,error:''});return;}
    if(!id){setState({source:null,loading:false,error:''});return;}
    setState({source:null,loading:true,error:''});
    void readOrganizationCommercial(supabase,id).then(source=>{
      if(active)setState({source,loading:false,error:''});
    }).catch(cause=>{
      if(active)setState({source:null,loading:false,error:cause instanceof Error?cause.message:'Não foi possível carregar os dados da empresa.'});
    });
    return()=>{active=false;};
  },[profile?.id,profile?.organization_id,demoMode]);
  return state;
}
