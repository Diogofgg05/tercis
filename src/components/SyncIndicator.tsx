import * as Popover from '@radix-ui/react-popover';
import {CheckCheck,Clock3,RefreshCw,WifiOff,X} from 'lucide-react';
import type {SyncState} from '../lib/workspaceSync';

/** Reports confirmed reads; never claims a document was saved by the poller. */
export function SyncIndicator({online,state,onRetry}:{online:boolean;state:SyncState;onRetry:()=>void}){
 const phase=online?state.phase:'offline';
 const label=phase==='offline'?'Sem rede':phase==='syncing'?'A sincronizar…':phase==='error'?'Ligação interrompida':phase==='paused'?'Em pausa':state.checkedAt?'Sincronizado':'Automático';
 const Icon=phase==='offline'?WifiOff:phase==='syncing'?RefreshCw:phase==='error'||phase==='paused'?Clock3:CheckCheck;
 return <Popover.Root><Popover.Trigger asChild><button type="button" className="workspace-sync-trigger" data-state={phase} aria-label={'Estado da sincronização: '+label}><Icon size={14} aria-hidden="true"/><span>{label}</span></button></Popover.Trigger>
  <Popover.Portal><Popover.Content className="workspace-sync-panel" sideOffset={10} collisionPadding={12} align="end" aria-label="Sincronização do espaço de trabalho">
   <header><span className="workspace-sync-symbol"><Icon size={18}/></span><div><h2>{label}</h2><p>Atualização automática das listas</p></div><Popover.Close aria-label="Fechar estado da sincronização"><X size={15}/></Popover.Close></header>
   <p>{phase==='offline'?'As operações que precisam do servidor estão indisponíveis. A ligação será verificada quando voltar a estar online.':phase==='error'?'Não foi possível confirmar os dados mais recentes. A aplicação volta a tentar automaticamente.':phase==='paused'?'A atualização aguarda que esta área esteja disponível. As alterações em edição são preservadas.':'Os dados são consultados em segundo plano e após operações confirmadas. O documento em edição mantém o seu estado de gravação próprio.'}</p>
   {state.checkedAt&&<time dateTime={new Date(state.checkedAt).toISOString()}>Última consulta confirmada · {new Date(state.checkedAt).toLocaleTimeString('pt-PT',{hour:'2-digit',minute:'2-digit'})}</time>}
   {phase==='error'&&<Popover.Close asChild><button type="button" className="tercis-button tercis-button-neutral" onClick={onRetry}><RefreshCw size={14}/> Tentar novamente</button></Popover.Close>}
  </Popover.Content></Popover.Portal>
 </Popover.Root>;
}
