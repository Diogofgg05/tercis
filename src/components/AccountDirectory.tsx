import {Input} from './Input';
import {PremiumSelect} from './PremiumSelect';
import {LoadingState} from './Skeleton';
import {useEffect, useState} from 'react';
import {supabase} from '../lib/supabase';
import type {Profile} from '../types';

export function AccountDirectory({organizationId,revision,onSelect,canEdit}:{organizationId:string;revision:number;onSelect:(member:Profile)=>void;canEdit:(member:Profile)=>boolean}) {
  const [query,setQuery]=useState('');
  const [state,setState]=useState('inactive');
  const [offset,setOffset]=useState(0);
  const [page,setPage]=useState<{items:Profile[];total:number}>({items:[],total:0});
  const [loading,setLoading]=useState(true);
  const [error,setError]=useState('');
  const [retry,setRetry]=useState(0);
  useEffect(()=>{
    let cancelled=false;
    setLoading(true);setError('');setPage({items:[],total:0});
    const timer=setTimeout(()=>{void (async()=>{
      try {
        const {data,error:failure}=await supabase.rpc('tercis_account_directory',{p_query:query,p_state:state,p_offset:offset});
        if(failure)throw new Error(failure.code==='PGRST202'?'A gestão de acessos ainda não está disponível nesta instalação.':'Não foi possível carregar os acessos. Tente novamente.');
        if(!data||!Array.isArray(data.items)||!Number.isSafeInteger(data.total)||data.total<0)throw new Error('Resposta inválida da consulta de contas.');
        if(data.items.some((value:unknown)=>{
          if(!value||typeof value!=='object')return true;
          const row=value as Record<string,unknown>;
          return typeof row.id!=='string'||typeof row.email!=='string'||typeof row.full_name!=='string'||typeof row.active!=='boolean'||row.organization_id!==organizationId||!['admin','company_admin','collaborator','client'].includes(String(row.role));
        }))throw new Error('A consulta devolveu contas inválidas ou de outra organização.');
        if(!cancelled)setPage(data);
      }catch(cause){if(!cancelled)setError(cause instanceof Error?cause.message:'Não foi possível consultar as contas.');}
      finally{if(!cancelled)setLoading(false);}
    })();},200);
    return()=>{cancelled=true;clearTimeout(timer);};
  },[organizationId,query,state,offset,revision,retry]);
  return <section className="tercis-card p-4 space-y-3" aria-label="Administração de contas">
    <h2 className="font-bold">Contas e acessos</h2>
    <div className="flex flex-wrap gap-2">
      <Input className="tercis-input" aria-label="Pesquisar contas" maxLength={200} value={query} onChange={e=>{setQuery(e.target.value);setOffset(0);}} placeholder="Nome ou email"/>
      <PremiumSelect className="tercis-input" aria-label="Estado das contas" value={state} onChange={e=>{setState(e.target.value);setOffset(0);}}><option value="inactive">Inativas / por aprovar</option><option value="active">Ativas</option><option value="all">Todas</option></PremiumSelect>
    </div>
    {loading?<LoadingState label="A consultar contas…"/>:error?<div role="alert"><p>{error}</p><button type="button" className="tercis-button tercis-button-neutral mt-2" onClick={()=>setRetry(v=>v+1)}>Tentar novamente</button></div>:<>
      {!page.items.length&&<p>Sem contas neste filtro.</p>}
      {page.items.map(member=><div key={member.id} className="flex justify-between items-center gap-3 border-t py-3"><div><strong>{member.full_name||member.email}</strong><p className="text-sm break-all">{member.email} · {member.role} · {member.active?'Ativa':'Inativa'}</p></div><button type="button" disabled={!canEdit(member)} title={canEdit(member)?'Gerir acesso':'Conta administrativa protegida ou conta própria'} className="tercis-button tercis-button-neutral" onClick={()=>onSelect(member)}>Gerir acesso</button></div>)}
      <div className="flex items-center gap-3"><button type="button" disabled={offset===0} onClick={()=>setOffset(v=>Math.max(0,v-25))}>Anteriores</button><span>{page.total} contas · página {offset/25+1}</span><button type="button" disabled={offset+25>=page.total} onClick={()=>setOffset(v=>v+25)}>Seguintes</button></div>
    </>}
  </section>;
}
