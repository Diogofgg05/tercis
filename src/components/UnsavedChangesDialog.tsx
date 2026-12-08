import {useSyncExternalStore} from 'react';
import {getUnsavedPrompt,subscribeUnsavedPrompt,resolveUnsavedPrompt} from '../lib/unsavedChanges';
import {ConfirmActionDialog} from './ConfirmActionDialog';
export function UnsavedChangesDialog(){
 const request=useSyncExternalStore(subscribeUnsavedPrompt,getUnsavedPrompt);
 return <ConfirmActionDialog open={request!==null} title="Descartar alterações por guardar?" description="Existem dados alterados que ainda não foram guardados. Pode cancelar para continuar a editar." danger confirmLabel="Descartar e continuar" onClose={()=>resolveUnsavedPrompt(false)} onConfirm={()=>resolveUnsavedPrompt(true)}><p>Se continuar, as alterações deste formulário não serão guardadas.</p></ConfirmActionDialog>;
}
