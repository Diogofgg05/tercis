import type { ReactNode } from 'react';
import { AlertTriangle } from 'lucide-react';
import { WorkspaceDialog } from './WorkspaceDialog';

/** Consistent confirmation; actions occur only after explicit user acceptance. */
export function ConfirmActionDialog({
  open,title,description,confirmLabel='Confirmar',onClose,onConfirm,busy=false,danger=false,children,
}:{
  open:boolean;title:string;description:string;confirmLabel?:string;onClose:()=>void;
  onConfirm:()=>void;busy?:boolean;danger?:boolean;children?:ReactNode;
}){
  return <WorkspaceDialog open={open} onClose={onClose} busy={busy} title={title}
    className={danger?'studio-confirmation is-danger':'studio-confirmation'}
    description={description} size="sm" icon={<AlertTriangle size={21}/>} eyebrow="Confirmar ação"
    footer={<>
      <button type="button" disabled={busy} onClick={onClose}
        className="tercis-button tercis-button-neutral">Cancelar</button>
      <button type="button" disabled={busy} onClick={onConfirm}
        className={danger
          ? 'tercis-button text-white bg-rose-700 hover:bg-rose-800'
          : 'tercis-button tercis-button-primary'}>
        {busy?'A processar…':confirmLabel}
      </button>
    </>}>
    <div className="tercis-confirm-context">{children || 'Confirme os dados antes de continuar.'}</div>
  </WorkspaceDialog>;
}
