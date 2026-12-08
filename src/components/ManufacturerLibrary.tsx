import {Input} from './Input';
import {PremiumSelect} from './PremiumSelect';
import {useEffect,useMemo,useState} from 'react';
import {loadManufacturerReferences} from '../lib/manufacturerReferenceData';
import type {ManufacturerReference} from '../lib/manufacturerCatalog';
import {WorkspaceDialog} from './WorkspaceDialog';
import {ProductPhoto} from './ProductDetails';
import {supabase} from '../lib/supabase';
import {useAuth} from '../auth/context';
import {prepareManufacturerBatch,registerManufacturerBatch} from '../lib/manufacturerCatalog';
import {manufacturerPhoto} from '../lib/manufacturerPhotos';

export function ManufacturerLibrary({onClose,onRegistered}:{onClose:()=>void;onRegistered:()=>Promise<void>}){
  const {profile}=useAuth();
  const [MANUFACTURER_REFERENCES,setReferences]=useState<ManufacturerReference[]>([]),[loading,setLoading]=useState(true),[attempt,setAttempt]=useState(0);
  useEffect(()=>{let active=true;setLoading(true);void loadManufacturerReferences().then(rows=>{if(active)setReferences(rows);}).catch(()=>{if(active)setError('Não foi possível carregar as referências. Tente novamente.');}).finally(()=>{if(active)setLoading(false);});return()=>{active=false;};},[attempt]);
  const [query,setQuery]=useState(''),[page,setPage]=useState(0),[brand,setBrand]=useState('');
  const [photoFilter,setPhotoFilter]=useState('all');
  const [busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState('');
  const [batch,setBatch]=useState<Awaited<ReturnType<typeof prepareManufacturerBatch>>|null>(null);
  async function prepareBatch(){
    if(busy||!profile?.active||!profile.organization_id)return;
    setBusy(true);setError('');setNotice('');
    try{const rows=await prepareManufacturerBatch(supabase,profile.organization_id,profile.id,MANUFACTURER_REFERENCES,null);if(rows.length)setBatch(rows);else setNotice('Todas as referências desta biblioteca já estão no catálogo da empresa.');}
    catch(cause){setError(cause instanceof Error?cause.message:'Não foi possível preparar os artigos.');}
    finally{setBusy(false);}
  }
  async function importBatch(){
    if(busy||!batch||!profile?.active||batch.some(row=>row.organization_id!==profile.organization_id||row.created_by!==profile.id))return;
    setBusy(true);setError('');
    try{const count=await registerManufacturerBatch(supabase,batch);setBatch(null);setNotice(`${count} novos componentes registados com custo por confirmar.`);try{await onRegistered();}catch{setError('Artigos registados. A lista será consultada novamente de forma automática.');}}
    catch(cause){setBatch(null);setError(cause instanceof Error?cause.message:'Não foi possível confirmar o lote. Atualiza antes de repetir.');}
    finally{setBusy(false);}
  }
  const matches=useMemo(()=>MANUFACTURER_REFERENCES.filter(r=>(!brand||r.brand===brand)
    &&(photoFilter==='all'||(photoFilter==='verified'?manufacturerPhoto(r).verified:photoFilter==='family'?manufacturerPhoto(r).family:!manufacturerPhoto(r).url))
    &&[r.code,r.reference,r.description,r.brand].join(' ').toLocaleLowerCase('pt-PT').includes(query.toLocaleLowerCase('pt-PT'))),[query,brand,photoFilter,MANUFACTURER_REFERENCES]);
  async function register(row:typeof MANUFACTURER_REFERENCES[number]){
    if(busy||!profile?.active||!profile.organization_id||!['admin','company_admin'].includes(profile.role))return;
    setBusy(true);setError('');setNotice('');
    try{
      const {data,error:failure}=await supabase.from('custom_catalog_items').insert({...row,unit_cost:0,price_pending:true,created_by:profile.id,organization_id:profile.organization_id}).select('id').single();
      if(failure)throw failure;
      if(!data?.id)throw new Error('O servidor não confirmou o registo.');
      setNotice(row.code+' registado. Confirma o custo de compra no catálogo antes de usar num orçamento.');
      try{await onRegistered();}catch{setError('Artigo registado. Não foi possível atualizar a lista; volta a pesquisar no catálogo.');}
    }catch(cause){setError(cause instanceof Error?cause.message:'Não foi possível registar. Verifica se o código já existe no catálogo.');}
    finally{setBusy(false);}
  }
  return <WorkspaceDialog open title="Biblioteca de fabricantes" size="xl" busy={busy} onClose={onClose} description={`${MANUFACTURER_REFERENCES.length} referências publicadas. Os artigos só entram no catálogo da tua empresa quando os registas.`} footer={<button className="tercis-button tercis-button-neutral" disabled={busy} onClick={onClose}>Fechar</button>}>
    <section className="rounded-xl border border-border bg-selected-soft p-4 mb-4"><h3 className="text-sm font-bold text-ink">Completar o catálogo da empresa</h3><p className="text-xs text-muted mt-1 mb-3">Referências de {[...new Set(MANUFACTURER_REFERENCES.map(row=>row.brand))].length} fabricantes. Adicione apenas os componentes em falta, até 500 por lote. Os artigos e custos existentes são preservados.</p>{!batch?<button disabled={busy||loading||!MANUFACTURER_REFERENCES.length} className="tercis-button tercis-button-primary" onClick={()=>void prepareBatch()}>Ver componentes em falta</button>:<><p className="text-xs mb-3">{batch.length} artigos novos · {[...new Set(batch.map(row=>row.brand))].length} fabricantes · custo por confirmar.</p><div className="max-h-40 overflow-auto text-xs mb-3" aria-label="Artigos preparados para registo">{batch.map(row=><p key={row.code}>{row.brand} · {row.code} · {row.description}</p>)}</div><div className="flex gap-2"><button disabled={busy} className="tercis-button tercis-button-primary" onClick={()=>void importBatch()}>Registar {batch.length} componentes</button><button disabled={busy} className="tercis-button tercis-button-neutral" onClick={()=>setBatch(null)}>Cancelar lote</button></div></>}</section>
    <div className="flex gap-3 flex-wrap mb-4"><Input className="tercis-input flex-1" type="search" maxLength={100} aria-label="Pesquisar biblioteca de fabricantes" placeholder="Modelo, código ou descrição…" value={query} onChange={e=>{setQuery(e.target.value);setPage(0);}}/><PremiumSelect className="tercis-input w-auto" aria-label="Fabricante da biblioteca" value={brand} onChange={e=>{setBrand(e.target.value);setPage(0);}}><option value="">Todos os fabricantes</option>{[...new Set(MANUFACTURER_REFERENCES.map(r=>r.brand))].sort().map(b=><option key={b}>{b}</option>)}</PremiumSelect></div>
    <label className="flex items-center gap-3 mb-3 text-xs text-muted">Fotografias<PremiumSelect className="tercis-input w-auto" aria-label="Filtrar fotografias da biblioteca" value={photoFilter} onChange={event=>{setPhotoFilter(event.target.value);setPage(0);}}><option value="all">Todas as referências</option><option value="verified">Com fotografia verificada</option><option value="family">Com imagem de família</option><option value="missing">Sem imagem</option></PremiumSelect></label>
    <p className="text-xs text-muted mb-3">{matches.length} resultados · sem preços de compra inventados</p>
    {error&&<p role="alert" className="text-sm text-danger-ink mb-3">{error}</p>}{notice&&<p role="status" className="text-sm text-primary mb-3">{notice}</p>}
    {loading&&<p role="status">A carregar referências verificadas…</p>}{error&&!MANUFACTURER_REFERENCES.length&&<button className="tercis-button tercis-button-neutral" onClick={()=>{setError('');setAttempt(n=>n+1);}}>Tentar carregar novamente</button>}
    <div className="manufacturer-library-grid">{matches.slice(page*20,page*20+20).map(row=><article key={row.code}><ProductPhoto item={{...row,id:row.code,unit_cost:0,price_pending:true,supplier:row.brand}}/><div><small>{row.brand} · {row.category}</small><h3>{row.description}</h3><code>{row.reference}</code><div className="flex gap-2 mt-3 flex-wrap"><a className="tercis-button tercis-button-neutral" href={row.source_url} target="_blank" rel="noreferrer">Ficha oficial</a><button disabled={busy} className="tercis-button tercis-button-primary" onClick={()=>void register(row)}>Registar componente</button></div></div></article>)}</div>
    {!matches.length&&<p className="p-6 text-center text-sm text-muted">Nenhuma referência encontrada.</p>}
    <div className="flex justify-between items-center gap-3 mt-4"><button className="tercis-button tercis-button-neutral" disabled={page===0} onClick={()=>setPage(p=>p-1)}>Referências anteriores</button><span className="text-xs">Página {page+1} de {Math.max(1,Math.ceil(matches.length/20))}</span><button className="tercis-button tercis-button-neutral" disabled={(page+1)*20>=matches.length} onClick={()=>setPage(p=>p+1)}>Referências seguintes</button></div>
  </WorkspaceDialog>;
}
