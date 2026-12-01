import {AlertCircle,Loader2,RefreshCw} from 'lucide-react';
export type WorkspaceResourceState={loading:boolean;error:string};
export function WorkspaceDataStatus({resources}:{resources:{id:string;label:string;state:WorkspaceResourceState;retry:()=>void}[]}){
 const failed=resources.filter(resource=>resource.state.error);
 const loading=resources.filter(resource=>resource.state.loading);
 if(!failed.length&&!loading.length)return null;
 return <section aria-label="Estado dos dados de apoio" className="mx-3 my-3 sm:mx-6 rounded-xl border border-slate-200 bg-white p-3 text-xs">
  {failed.map(resource=><div key={resource.id} role="alert" className="flex flex-wrap items-start gap-3 py-2">
   <AlertCircle size={17} className="mt-0.5 shrink-0 text-amber-700"/>
   <div className="min-w-0 flex-1"><strong className="text-slate-900">{resource.label}: carregamento indisponível</strong><p className="mt-1 leading-5 text-slate-600">{resource.state.error}</p></div>
   <button type="button" disabled={resource.state.loading} className="tercis-button tercis-button-neutral disabled:opacity-50" onClick={resource.retry}><RefreshCw size={14} className={resource.state.loading?'animate-spin':''}/>{resource.state.loading?'A tentar…':'Tentar novamente'}</button>
  </div>)}
  {loading.length>0&&<p role="status" className="flex items-center gap-2 text-slate-600 py-1"><Loader2 size={14} className="animate-spin"/>A carregar {loading.map(resource=>resource.label.toLocaleLowerCase('pt-PT')).join(' e ')}…</p>}
 </section>;
}
