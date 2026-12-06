import {useOperationScope} from '../hooks/useOperationScope';
import {FileInput,Input} from './Input';
import { useCallback, useEffect, useRef, useState } from 'react';
import { CheckCircle2, Eye, FileText, FileUp, Image, UploadCloud, X,Search,FolderOpen,Download } from 'lucide-react';
import { useAuth } from '../auth/context';
import { supabase } from '../lib/supabase';
import { WorkspaceDialog } from './WorkspaceDialog';
import { BudgetPhotoGallery } from './BudgetPhotoGallery';
import {uploadPrivateFile} from '../lib/uploadProgress';
import type { Budget } from '../types';
import type {PanelSpecification} from '../types';
import {documentKinds} from '../quotation/panelLayout';
import {PremiumSelect} from './PremiumSelect';
import {readAttachmentPage} from '../lib/attachmentPages';
import {useAutomaticRead} from '../hooks/useWorkspaceSync';

import type {PrivateAttachment} from '../lib/attachmentPages';

type Preview = { url:string; name:string; budgetId:string;item:PrivateAttachment };
const fileSize=(size:number)=>size>=1024*1024?(size/1024/1024).toLocaleString('pt-PT',{maximumFractionDigits:2})+' MB':Math.ceil(size/1024)+' KB';
const BUCKET = 'tercis-private-attachments';
const ACCEPTED = ['application/pdf','image/png','image/jpeg','image/webp','text/plain'];
const MAX_BYTES = 10 * 1024 * 1024;
const LABELS: Record<PrivateAttachment['scan_status'],string> = {
  pending:'Em quarentena',
  scanning:'A analisar',
  clean:'Validado',
  infected:'Bloqueado',
  error:'Erro na análise',
};

/** Images can be previewed locally before upload and after a CLEAN antivirus
 * verdict. Files remain private; no signed public URL is generated. */
export function BudgetAttachments({ budget,readOnly=false,panelLink }: { budget: Budget;readOnly?:boolean;panelLink?:{ids:string[];onChange:(ids:string[])=>void;readOnly?:boolean;kinds?:PanelSpecification['document_kinds'];onKindChange?:(id:string,kind:NonNullable<PanelSpecification['document_kinds']>[string])=>void} }) {
  const { profile, demoMode } = useAuth();
  const [rows,setRows] = useState<{budgetId:string;items:PrivateAttachment[]}>({
    budgetId:budget.id,items:[],
  });
  const items=rows.budgetId===budget.id?rows.items:[];
  const requestRef=useRef(0);
  const downloadScope=useOperationScope();
  const currentBudgetRef=useRef(budget.id);
  currentBudgetRef.current=budget.id;
  const [loading,setLoading] = useState(false);
  const [loadingMore,setLoadingMore]=useState(false);
  const [more,setMore]=useState(false);
  const moreRequest=useRef(0);
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState('');
  const [notice,setNotice] = useState('');
  const [pendingSelection,setPendingSelection] =
    useState<{budgetId:string;files:File[]}|null>(null);
  const pendingFiles=pendingSelection?.budgetId===budget.id?pendingSelection.files:[];
  const pending=pendingFiles[0]||null;
  const setPending=(file:File|null)=>
    setPendingSelection(file?{budgetId:budget.id,files:[file]}:null);
  const [localPreview,setLocalPreview] = useState('');
  const [viewing,setViewing] = useState<Preview|null>(null);
  const activeViewing=viewing?.budgetId===budget.id?viewing:null;
  const [dragging,setDragging] = useState(false);
  const [filter,setFilter]=useState<'all'|'documents'|'photos'|'review'>('all');
  const [query,setQuery]=useState('');
  const photoCount=items.filter(item=>item.mime_type.startsWith('image/')).length;
  const readyCount=items.filter(item=>item.scan_status==='clean').length;
  const filteredItems=items.filter(item=>(filter==='all'||filter==='photos'&&item.mime_type.startsWith('image/')||filter==='documents'&&!item.mime_type.startsWith('image/')||filter==='review'&&item.scan_status!=='clean')&&item.file_name.toLocaleLowerCase('pt-PT').includes(query.toLocaleLowerCase('pt-PT')));
  const uploadController=useRef<AbortController|null>(null);
  const [progress,setProgress]=useState<{budgetId:string;entries:{name:string;percent:number;state:'waiting'|'uploading'|'complete'|'error'}[]}>({budgetId:budget.id,entries:[]});
  useEffect(()=>()=>{uploadController.current?.abort();},[budget.id]);
  const staff = Boolean(profile?.active && (
    profile.role === 'admin' || profile.role === 'company_admin'
    || (profile.role === 'collaborator' && profile.collaborator_type === 'internal')
  ));
  const canUpload = Boolean(!readOnly && staff && !demoMode && budget.organization_id && budget.company_id);

  const windowSize=useRef(items.length);windowSize.current=items.length;
  const refresh = useCallback(async (silent=false) => {
    if (!staff || demoMode || !budget.organization_id) return;
    const requestId=++requestRef.current;
    moreRequest.current++;setLoadingMore(false);if(!silent)setLoading(true);setError('');
    try {
      const target=silent?windowSize.current:0;
      let page=await readAttachmentPage(supabase,budget.id);
      const collected=[...page.items];
      const seen=new Set(collected.map(row=>row.id));
      while(page.more&&collected.length<target){
        if(requestId!==requestRef.current)return;
        page=await readAttachmentPage(supabase,budget.id,collected[collected.length-1]);
        if(page.items.some(row=>seen.has(row.id)))throw new Error('A lista de anexos mudou durante a consulta. Tente novamente.');
        page.items.forEach(row=>seen.add(row.id));collected.push(...page.items);
      }
      if(requestId===requestRef.current){setRows({budgetId:budget.id,items:collected});setMore(page.more);}
    } catch (cause) {
      if(requestId===requestRef.current)
        setError(cause instanceof Error ? cause.message : 'Erro ao consultar anexos.');
    } finally {
      if(requestId===requestRef.current)setLoading(false);
    }
  }, [budget.id, budget.organization_id, demoMode, staff]);
  async function loadMore(){
    if(loading||loadingMore||!more||!items.length)return;
    const request=++moreRequest.current,context=requestRef.current;
    setLoadingMore(true);setError('');
    try {
      const page=await readAttachmentPage(supabase,budget.id,items[items.length-1]);
      if(request!==moreRequest.current||context!==requestRef.current)return;
      setRows(previous=>({budgetId:budget.id,items:[...previous.items,...page.items.filter(item=>!previous.items.some(old=>old.id===item.id))]}));setMore(page.more);
    }catch(cause){if(request===moreRequest.current&&context===requestRef.current)setError(cause instanceof Error?cause.message:'Não foi possível consultar mais anexos.');}
    finally{if(request===moreRequest.current&&context===requestRef.current)setLoadingMore(false);}
  }

  // Cancel the UI impact of responses started under an earlier budget,
  // even when the old database request itself cannot be aborted.
  useEffect(()=>{
    void refresh();
    return ()=>{requestRef.current+=1;moreRequest.current+=1;};
  },[refresh]);
  useAutomaticRead(JSON.stringify([budget.id,profile?.id,profile?.organization_id]),()=>refresh(true),Boolean(staff&&!demoMode&&budget.organization_id),()=>!busy&&!loading&&!loadingMore&&!pendingSelection&&!viewing);

  useEffect(()=>{
    setPendingSelection(null);
    setViewing(null);
    setNotice('');
    setError('');
    setDragging(false);
    setQuery('');setFilter('all');
  },[budget.id]);

  useEffect(() => {
    setLocalPreview('');
    if (!pending || !pending.type.startsWith('image/')) return;
    const url = URL.createObjectURL(pending);
    setLocalPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [pending]);

  useEffect(() => {
    if (!viewing) return;
    const url = viewing.url;
    return () => URL.revokeObjectURL(url);
  }, [viewing]);

  function selectFiles(candidates:File[]) {
    if(!candidates.length||busy||!canUpload)return;
    setError('');setNotice('');
    const invalid=candidates.find(file=>
      !ACCEPTED.includes(file.type)||file.size<1||file.size>MAX_BYTES);
    if(invalid){
      setError('Escolha PDF, PNG, JPEG, WebP ou TXT, com tamanho até 10 MB por ficheiro.');
      return;
    }
    const existing=pendingSelection?.budgetId===budget.id?pendingSelection.files:[];
    const combined=[...existing];
    for(const file of candidates){
      if(!combined.some(current=>current.name===file.name&&
        current.size===file.size&&current.lastModified===file.lastModified)){
        combined.push(file);
      }
    }
    if(combined.length>5){
      setError('Pode enviar até 5 ficheiros de cada vez.');
      return;
    }
    setPendingSelection({budgetId:budget.id,files:combined});
  }

  async function upload() {
    const files=[...pendingFiles];
    if(!files.length||!profile||!canUpload||!budget.organization_id||!budget.company_id||busy)return;
    const originatingBudgetId=budget.id;
    const originatingOrgId=budget.organization_id;
    const companyId=budget.company_id;
    const controller=new AbortController();uploadController.current=controller;
    setProgress({budgetId:originatingBudgetId,entries:files.map(file=>({name:file.name,percent:0,state:'waiting'}))});
    const updateProgress=(index:number,percent:number,state:'uploading'|'complete'|'error')=>{
      if(currentBudgetRef.current===originatingBudgetId)setProgress(current=>({...current,entries:current.entries.map((entry,i)=>i===index?{...entry,percent,state}:entry)}));
    };
    setBusy(true);setError('');setNotice('');
    const failed:File[]=[];
    let uploaded=0;
    const uploadedIds:string[]=[];
    let lastError='';
    for(const [index,file] of files.entries()){
      if(!ACCEPTED.includes(file.type)||file.size<1||file.size>MAX_BYTES){
        failed.push(file);lastError='Formato ou tamanho de ficheiro inválido.';
        continue;
      }
      // Avoid starting new uploads after navigating away from this budget.
      if(currentBudgetRef.current!==originatingBudgetId)break;
      const safeName=file.name.normalize('NFKC')
        .replace(/[^a-zA-Z0-9._-]+/g,'_').slice(-90)||'anexo';
      const path=`${originatingOrgId}/${originatingBudgetId}/${crypto.randomUUID()}-${safeName}`;
      try{
        updateProgress(index,0,'uploading');
        await uploadPrivateFile(BUCKET,path,file,percent=>updateProgress(index,percent,'uploading'),controller.signal);
        const attachmentId=crypto.randomUUID();
        const {error:metadataError}=await supabase.from('budget_attachments').insert({
          id:attachmentId,
          budget_id:originatingBudgetId,company_id:companyId,
          uploaded_by:profile.id,file_name:file.name,file_path:path,
          mime_type:file.type,size_bytes:file.size,visibility:'internal',
        });
        if(metadataError){
          // Objects remain immutable and inaccessible until metadata and
          // virus analysis complete. The operational orphan job reconciles
          // partial uploads; never delete and reuse this path from the client.
          throw new Error('Ficheiro recebido sem registo final. Será necessária reconciliação do anexo em quarentena.');
        }
        uploaded+=1;
        uploadedIds.push(attachmentId);
        updateProgress(index,100,'complete');
      }catch(reason){
        failed.push(file);
        updateProgress(index,0,'error');
        lastError=reason instanceof Error?reason.message:'Falha ao enviar um dos ficheiros.';
      }
    }
    if(currentBudgetRef.current===originatingBudgetId){
      if(uploadedIds.length&&panelLink&&!panelLink.readOnly)panelLink.onChange([...new Set([...panelLink.ids,...uploadedIds])]);
      setPendingSelection(failed.length?{budgetId:originatingBudgetId,files:failed}:null);
      if(uploaded>0)
        setNotice(`${uploaded} ${uploaded===1?'ficheiro enviado':'ficheiros enviados'} para quarentena e análise antivírus.`);
      if(lastError)setError(lastError+(failed.length>1?` (${failed.length} ficheiros por enviar)`:''));
      await refresh();
    }
    setBusy(false);
  }

  async function downloadBlob(item:PrivateAttachment): Promise<Blob> {
    if (item.scan_status !== 'clean') throw new Error('Este anexo ainda não foi validado.');
    const {data,error:failure} = await supabase.storage.from(BUCKET).download(item.file_path);
    if (failure || !data) throw failure || new Error('Ficheiro indisponível.');
    return data;
  }

  async function downloadPrivate(item:PrivateAttachment) {
    const isCurrent=downloadScope.capture();
    const originatingBudgetId=budget.id;
    setError('');
    try {
      const blob=await downloadBlob(item);
      if(!isCurrent()||currentBudgetRef.current!==originatingBudgetId)return;
      const objectUrl=URL.createObjectURL(blob);
      const link=document.createElement('a');
      link.href=objectUrl;
      link.download=item.file_name.replace(/[\\/]/g,'_').slice(0,120)||'anexo';
      document.body.append(link);
      link.click();
      link.remove();
      window.setTimeout(()=>URL.revokeObjectURL(objectUrl),30000);
    } catch(cause) {
      if(isCurrent()&&currentBudgetRef.current===originatingBudgetId)
        setError(cause instanceof Error?cause.message:'Não foi possível descarregar.');
    }
  }

  async function showImage(item:PrivateAttachment) {
    const isCurrent=downloadScope.capture();
    const originatingBudgetId=budget.id;
    if (item.scan_status!=='clean' || !item.mime_type.startsWith('image/'))return;
    setError('');
    try {
      const blob=await downloadBlob(item);
      if(!isCurrent()||currentBudgetRef.current!==originatingBudgetId)return;
      if (!['image/png','image/jpeg','image/webp'].includes(blob.type) && !['image/png','image/jpeg','image/webp'].includes(item.mime_type)) {
        throw new Error('Pré-visualização não suportada para este formato.');
      }
      const url=URL.createObjectURL(blob);
      if(currentBudgetRef.current===budget.id)
        setViewing({url,name:item.file_name,budgetId:budget.id,item});
      else URL.revokeObjectURL(url);
    } catch(cause) {
      if(currentBudgetRef.current===budget.id)
        setError(cause instanceof Error?cause.message:'Não foi possível pré-visualizar.');
    }
  }

  if (!staff || demoMode || !budget.organization_id) return null;
  return <section className="tercis-card attachment-library p-4 sm:p-5 space-y-4">
    <header className="attachment-library-header">
      <span className="file-library-mark"><FolderOpen size={23}/></span>
      <div>
        <h2 className="tercis-card-title">Ficheiros e fotografias</h2>
        <p className="text-xs text-muted mt-1">{budget.ref} · Documentação técnica da proposta</p>
      </div>
    </header>
    <dl className="attachment-library-summary" aria-label="Resumo dos anexos">
      <div><dt>Ficheiros{more?' carregados':''}</dt><dd>{items.length}</dd></div>
      <div><dt>Fotografias</dt><dd>{photoCount}</dd></div>
      <div><dt>Validados</dt><dd>{readyCount}</dd></div>
      <div><dt>Por validar</dt><dd>{items.length-readyCount}</dd></div>
    </dl>

    {!readOnly&&!budget.company_id && <p role="status" className="tercis-note">
      Associe primeiro um cliente ao orçamento e guarde-o para poder enviar fotografias ou documentos.
    </p>}

    {canUpload && <>
      <label className="tercis-upload-zone attachment-upload-zone" data-dragging={dragging}
        onDragOver={event => {event.preventDefault();setDragging(true);}}
        onDragLeave={event => {event.preventDefault();setDragging(false);}}
        onDrop={event => {event.preventDefault();setDragging(false);selectFiles(Array.from(event.dataTransfer.files||[]));}}>
        <span className="w-11 h-11 bg-surface border border-border rounded-xl grid place-items-center text-primary mb-3">
          <UploadCloud size={21}/>
        </span>
        <strong className="text-[13px] text-ink">Adicionar fotografias e ficheiros</strong>
        <span className="text-[11px] text-muted mt-1">Clique para escolher ou arraste para esta área</span>
        <span className="text-[10px] text-subtle mt-2">PNG, JPEG, WebP, PDF, TXT · até 10 MB por ficheiro · máximo 5 de cada vez</span>
        <FileInput type="file" multiple className="sr-only" disabled={busy}
          accept=".pdf,.png,.jpg,.jpeg,.webp,.txt"
          onChange={event => {
            const files=Array.from(event.target.files||[]);
            event.target.value='';selectFiles(files);
          }}/>
      </label>

      {pending && <div className="rounded-xl border border-border p-3 flex gap-3 items-center">
        {localPreview
          ? <img src={localPreview} alt="Pré-visualização local da fotografia selecionada"
              className="h-16 w-16 rounded-lg object-cover border border-border"/>
          : <div className="tercis-attachment-icon shrink-0"><FileText size={20}/></div>}
        <div className="min-w-0 flex-1">
          <p className="font-semibold text-[12px] truncate" title={pending.name}>{pending.name}</p>
          <p className="text-[11px] text-muted mt-1">{(pending.size/1024/1024).toFixed(2)} MB · ainda não enviado</p>
          {pendingFiles.length>1&&<ul className="mt-2 space-y-1">
            {pendingFiles.slice(1).map(file=><li
              key={file.name+'-'+file.lastModified+'-'+file.size}
              className="text-[11px] text-muted truncate">
              + {file.name} · {(file.size/1024/1024).toFixed(2)} MB
            </li>)}
          </ul>}
          <div className="flex flex-wrap gap-2 mt-3">
            <button type="button" disabled={busy} onClick={() => {void upload();}}
              className="tercis-button tercis-button-primary">
              <FileUp size={14}/>{busy?'A enviar…':`Enviar ${pendingFiles.length} ${pendingFiles.length===1?'ficheiro':'ficheiros'}`}
            </button>
            <button type="button" disabled={busy} onClick={() => setPending(null)}
              className="tercis-button tercis-button-neutral"><X size={14}/>Remover</button>
          </div>
        </div>
      </div>}
    </>}

    {error && <p role="alert" className="rounded-lg border border-danger-border bg-danger-soft px-3 py-2 text-xs text-danger-ink">{error}<button type="button" disabled={busy||loading} className="tercis-button tercis-button-neutral ml-2" onClick={()=>{void refresh();}}>Tentar novamente</button></p>}
    {progress.budgetId===budget.id&&progress.entries.length>0&&<ul className="upload-progress-list" aria-label="Progresso dos ficheiros">{progress.entries.map((entry,index)=><li key={index}><span>{entry.name}</span><progress max={100} value={entry.percent} aria-label={'Progresso de '+entry.name}/><small>{entry.state==='error'?'Falhou — tenta novamente':entry.state==='complete'?'Em quarentena':entry.state==='waiting'?'A aguardar':entry.percent+'%'}</small></li>)}</ul>}
    {notice && <p role="status" className="rounded-lg border border-border bg-selected-soft px-3 py-2 text-xs text-primary">{notice}</p>}

    <div className="attachment-inventory">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
        <h3 className="text-[12px] font-bold text-ink">Anexos do orçamento</h3>
        <span className="text-[11px] text-muted">{fileSize(items.reduce((sum,item)=>sum+item.size_bytes,0))}{more?' carregados':''}</span>
      </div>
      {items.length>0&&<div className="attachment-library-tools">
        <div className="attachment-filters" role="group" aria-label="Tipos de anexos">{([['all','Todos',items.length],['documents','Documentos',items.length-photoCount],['photos','Fotografias',photoCount],['review','Por validar',items.length-readyCount]] as const).map(([key,label,count])=><button type="button" key={key} aria-pressed={filter===key} onClick={()=>setFilter(key)}>{label}<span>{count}</span></button>)}</div>
        <label className="attachment-search"><Search size={15}/><Input bare type="search" aria-label="Pesquisar anexos carregados" placeholder="Pesquisar ficheiros…" value={query} onChange={event=>setQuery(event.target.value)}/></label>
      </div>}
      {loading ? <p className="text-xs text-muted p-3">A atualizar anexos…</p> :
        filteredItems.length === 0 ? <div className="attachment-empty"><FolderOpen size={25}/><strong>{items.length?'Nenhum ficheiro encontrado':'Ainda não existem anexos neste orçamento.'}</strong><p>{items.length?'Experimenta outro nome ou tipo de ficheiro.':'Adiciona esquemas, fichas técnicas ou fotografias para reunir a documentação desta proposta.'}</p>{items.length>0&&<button type="button" onClick={()=>{setQuery('');setFilter('all');}} className="tercis-button tercis-button-neutral">Limpar pesquisa</button>}</div> :
        <ul className="attachment-file-list">
          {filteredItems.map(item => <li key={item.id} className="tercis-attachment-row">
            <div className="flex items-center gap-3 min-w-0 flex-1">
              <div className="tercis-attachment-icon shrink-0">
                {item.mime_type.startsWith('image/') ? <Image size={19}/> : <FileText size={19}/>}
              </div>
              <div className="min-w-0">
                <p className="truncate text-[12px] font-semibold text-ink" title={item.file_name}>{item.file_name}</p>
                <p className="text-[11px] text-muted">
                  {Math.ceil(item.size_bytes / 1024)} KB · {new Date(item.created_at).toLocaleDateString('pt-PT')}
                </p>
              </div>
            </div>
            <span className={`inline-flex gap-1 items-center text-[11px] font-semibold ${item.scan_status==='clean'?'text-success-ink':item.scan_status==='infected'?'text-danger-ink':'text-warning-ink'}`}>
              {item.scan_status==='clean' && <CheckCircle2 size={14}/>}
              {LABELS[item.scan_status] || 'Em quarentena'}
            </span>
            <div className="attachment-file-actions flex flex-wrap items-center gap-1">
              {panelLink?.ids.includes(item.id)&&panelLink.onKindChange&&<PremiumSelect aria-label={'Classificação de '+item.file_name} disabled={panelLink.readOnly||busy} value={panelLink.kinds?.[item.id]??''} onChange={e=>{if(e.target.value)panelLink.onKindChange?.(item.id,e.target.value as NonNullable<PanelSpecification['document_kinds']>[string]);}}><option value="">Classificar documento</option>{Object.entries(documentKinds).map(([v,label])=><option key={v} value={v}>{label}</option>)}</PremiumSelect>}
              {panelLink&&<button type="button" className="tercis-button tercis-button-neutral" disabled={panelLink.readOnly||busy} aria-pressed={panelLink.ids.includes(item.id)} onClick={()=>panelLink.onChange(panelLink.ids.includes(item.id)?panelLink.ids.filter(id=>id!==item.id):[...panelLink.ids,item.id])}>{panelLink.ids.includes(item.id)?'Associado ao quadro':'Associar ao quadro'}</button>}
              {item.scan_status==='clean' && item.mime_type.startsWith('image/') && <button type="button"
                onClick={() => {void showImage(item);}} className="tercis-button tercis-button-neutral">
                <Eye size={14}/> Ver
              </button>}
              <button type="button" disabled={item.scan_status!=='clean'}
                onClick={() => {void downloadPrivate(item);}}
                className="tercis-button tercis-button-neutral disabled:opacity-40">
                Descarregar
              </button>
            </div>
          </li>)}
        </ul>}
    </div>
    {more&&query&&<p className="attachment-search-scope">A pesquisa inclui os ficheiros carregados. Carrega mais anexos para consultar os restantes.</p>}
    {more&&!loading&&<button type="button" className="tercis-button tercis-button-neutral" disabled={loadingMore} onClick={()=>{void loadMore();}}>{loadingMore?'A consultar…':'Carregar mais anexos'}</button>}
    <BudgetPhotoGallery budgetId={budget.id} items={items}/>
    <WorkspaceDialog open={Boolean(activeViewing)} onClose={() => setViewing(null)}
      title={activeViewing?.name || 'Fotografia'} description="Fotografia do orçamento, validada e disponível para consulta." size="wide" icon={<Image size={23}/>} eyebrow="Fotografias da proposta"
      meta={activeViewing?[{label:'Orçamento',value:budget.ref},{label:'Formato',value:activeViewing.item.mime_type.replace('image/','').toUpperCase()},{label:'Tamanho',value:fileSize(activeViewing.item.size_bytes)},{label:'Estado',value:'Validado'}]:undefined}
      footer={activeViewing?<><button type="button" className="tercis-button tercis-button-neutral" onClick={()=>setViewing(null)}>Fechar fotografia</button><button type="button" className="tercis-button tercis-button-primary" onClick={()=>{void downloadPrivate(activeViewing.item);}}><Download size={15}/> Descarregar fotografia</button></>:undefined}>
      {activeViewing && <img src={activeViewing.url} alt={activeViewing.name}
        className="attachment-large-photo"/>}
    </WorkspaceDialog>
  </section>;
}
