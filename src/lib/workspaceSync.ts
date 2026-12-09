export type SyncPhase='idle'|'syncing'|'current'|'offline'|'paused'|'error';
export type SyncState={phase:SyncPhase;checkedAt:number|null};
type Options={read:()=>Promise<unknown>;canRead:()=>boolean;online:()=>boolean;visible:()=>boolean;onState:(state:SyncState)=>void;
  interval?:number;now?:()=>number;later?:(work:()=>void,delay:number)=>number;cancel?:(id:number)=>void};
/** A coalesced reader with no writes, overlap, hidden-tab polling or stale commits. */
export function createWorkspaceSync(options:Options){
  const later=options.later??((work,delay)=>window.setTimeout(work,delay)),cancel=options.cancel??(id=>window.clearTimeout(id));
  const interval=options.interval??60000,now=options.now??Date.now;
  let timer:number|undefined,disposed=false,running=false,failures=0,pending=false,checkedAt:number|null=null;
  const state=(phase:SyncPhase)=>{if(!disposed)options.onState({phase,checkedAt});};
  const schedule=(delay:number)=>{if(disposed)return;if(timer!==undefined)cancel(timer);timer=later(()=>{timer=undefined;void read();},delay);};
  async function read(){
    if(disposed)return;
    if(running){pending=true;return;}
    if(!options.online()){state('offline');schedule(interval);return;}
    if(!options.visible()||!options.canRead()){state('paused');schedule(interval);return;}
    running=true;state('syncing');
    try{await options.read();if(!disposed){failures=0;checkedAt=now();state('current');}}
    catch{if(!disposed){failures++;state('error');}}
    finally{running=false;if(!disposed){const delay=pending?350:failures?Math.min(interval,3000*2**Math.min(failures-1,5)):interval;pending=false;schedule(delay);}}
  }
  return {
    start:()=>schedule(interval),
    wake:()=>{if(!disposed){if(running)pending=true;else schedule(350);}},
    check:read,
    dispose:()=>{disposed=true;if(timer!==undefined)cancel(timer);},
  };
}

/** Wait for the entire refresh batch, even when one resource fails. This keeps
 * the scheduler from starting another batch while a sibling read is pending. */
export async function settleWorkspaceReads(tasks: readonly Promise<unknown>[]): Promise<void> {
  const results=await Promise.allSettled(tasks);
  const failure=results.find((result):result is PromiseRejectedResult=>result.status==='rejected');
  if(failure)throw failure.reason;
}
