import {FileInput} from './Input';
import { useEffect, useState } from 'react';
import { FileText, ImagePlus, UploadCloud, X } from 'lucide-react';

const ALLOWED = ['image/png','image/jpeg','image/webp','application/pdf','text/plain'];
const LIMIT = 10 * 1024 * 1024;

/** Honest demo-only local preview; never sends or stores a customer's files. */
export function DemoAttachmentPreview() {
  const [file,setFile]=useState<File|null>(null);
  const [preview,setPreview]=useState('');
  const [error,setError]=useState('');

  useEffect(() => {
    setPreview('');
    if(!file || !file.type.startsWith('image/'))return;
    const url=URL.createObjectURL(file);
    setPreview(url);
    return ()=>URL.revokeObjectURL(url);
  },[file]);

  function choose(next:File|undefined){
    if(!next)return;
    setError('');
    if(!ALLOWED.includes(next.type) || next.size<1 || next.size>LIMIT){
      setFile(null);
      setError('Use PNG, JPEG, WebP, PDF ou TXT até 10 MB.');
      return;
    }
    setFile(next);
  }

  return <section className="tercis-card attachment-library attachment-demo p-4 sm:p-6 space-y-4">
    <div>
      <h2 className="tercis-card-title">Ficheiros e fotografias</h2>
      <p className="text-xs text-muted mt-1">
        Pode escolher fotografias para pré-visualização local.
      </p>
    </div>
    <p className="tercis-note">
      Pré-visualização local: o ficheiro não é enviado nem analisado pelo antivírus.
      O carregamento privado só está disponível numa organização real configurada.
    </p>
    <label className="tercis-upload-zone attachment-upload-zone">
      <span className="w-11 h-11 bg-surface border border-border rounded-xl grid place-items-center text-primary mb-3">
        <UploadCloud size={21}/>
      </span>
      <strong className="text-[13px] text-ink">Selecionar uma fotografia ou documento</strong>
      <span className="text-[11px] text-muted mt-1">Clique para experimentar o seletor de ficheiros</span>
      <span className="text-[10px] text-subtle mt-2">PNG, JPEG, WebP, PDF, TXT · até 10 MB</span>
      <FileInput type="file" className="sr-only" accept=".png,.jpg,.jpeg,.webp,.pdf,.txt"
        onChange={e=>{const next=e.target.files?.[0];e.target.value='';choose(next);}}/>
    </label>
    {error && <p role="alert" className="text-xs text-danger-ink p-3 bg-danger-soft rounded-xl">{error}</p>}
    {file && <div className="flex flex-col sm:flex-row items-start sm:items-center gap-3 rounded-xl border border-border p-3">
      {preview
        ? <img alt="Pré-visualização local" src={preview}
            className="w-28 h-28 bg-surface object-contain rounded-lg border border-border"/>
        : <div className="tercis-attachment-icon"><FileText size={20}/></div>}
      <div className="min-w-0 flex-1">
        <p className="font-semibold text-sm truncate">{file.name}</p>
        <p className="text-[11px] text-muted mt-1">{(file.size/1024).toFixed(1)} KB · ficheiro local, não enviado</p>
        <p className="text-[11px] text-primary flex items-center gap-1 mt-2"><ImagePlus size={13}/> Pré-visualização local</p>
      </div>
      <button type="button" onClick={()=>setFile(null)} className="tercis-button tercis-button-neutral">
        <X size={15}/> Limpar
      </button>
    </div>}
  </section>;
}
