import {useEffect,useState} from 'react';
import {Building2,Save,CheckCircle2} from 'lucide-react';
import {useAuth} from '../auth/context';
import {supabase} from '../lib/supabase';
import {useOrganizationCommercial} from '../hooks/useOrganizationCommercial';
import {commercialDocument} from '../lib/organizationCommercial';
import {CommercialDocumentInputs} from './CommercialDocumentFields';
import {useUnsavedChanges} from '../lib/unsavedChanges';
import type {CommercialDocument} from '../types';

export function OrganizationCommercialSettings(){
  const {profile,demoMode}=useAuth();
  const {source,loading,error:loadError}=useOrganizationCommercial();
  const [value,setValue]=useState<CommercialDocument>({});
  const [saved,setSaved]=useState<CommercialDocument>({});
  const [saving,setSaving]=useState(false);
  const [error,setError]=useState('');
  const [success,setSuccess]=useState('');
  useEffect(()=>{setValue(source?.document??{});setSaved(source?.document??{});setSuccess('');setError('');},[source]);
  const dirty=JSON.stringify(value)!==JSON.stringify(saved);
  useUnsavedChanges(dirty);
  const editable=!demoMode&&Boolean(profile?.active&&['admin','company_admin'].includes(profile.role)&&source?.available);
  async function save(){
    if(!editable||!source||saving)return;
    if(!value.issuer_name?.trim()){setError('Indica o nome legal da empresa.');return;}
    setSaving(true);setError('');setSuccess('');
    try{
      const document=commercialDocument(value);
      const {data,error:failure}=await supabase.from('organizations').update({commercial_document:document})
        .eq('id',source.id).select('id,commercial_document').single();
      if(failure)throw failure;
      if(data?.id!==source.id)throw new Error('O servidor não confirmou os dados da empresa.');
      const confirmed=commercialDocument(data.commercial_document);
      setValue(confirmed);setSaved(confirmed);setSuccess('Dados da empresa guardados. Os novos orçamentos são preenchidos automaticamente.');
    }catch(cause){setError(cause instanceof Error?cause.message:'Não foi possível guardar os dados da empresa.');}
    finally{setSaving(false);}
  }
  return <div className="organization-commercial-settings">
    <header><span className="organization-commercial-icon"><Building2 size={24}/></span><div><h2>Identidade comercial da empresa</h2><p>Uma única origem para os dados do emitente e as condições dos novos orçamentos.</p></div></header>
    {loading&&<p role="status" className="tercis-note">A carregar os dados da empresa…</p>}
    {(error||loadError)&&<p role="alert" className="quote-editor-alert">{error||loadError}</p>}
    {success&&<p role="status" className="organization-commercial-success"><CheckCircle2 size={16}/>{success}</p>}
    {source&&!source.available&&!demoMode&&<p className="tercis-note">A configuração comercial ainda não está disponível nesta empresa. O nome do emitente continua a ser preenchido automaticamente.</p>}
    {!loading&&<CommercialDocumentInputs value={value} onChange={next=>{setValue(next);setSuccess('');}} disabled={!editable||saving}/>}
    <footer><span>Os documentos já guardados mantêm a sua identificação e condições.</span><button type="button" className="tercis-button tercis-button-primary" disabled={!editable||!dirty||saving} onClick={()=>{void save();}}><Save size={16}/>{saving?'A guardar…':'Guardar dados da empresa'}</button></footer>
  </div>;
}
