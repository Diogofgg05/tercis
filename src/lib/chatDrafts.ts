export type ChatDraftScope={userId:string;organizationId:string};
type DraftStorage=Pick<Storage,'getItem'|'setItem'|'removeItem'>;
const TTL=7*24*60*60*1000;
function key(scope:ChatDraftScope,peer:string){return 'tercis:chat-draft:v1:'+encodeURIComponent(JSON.stringify([scope.userId,scope.organizationId,peer]));}
export function readChatDraft(storage:DraftStorage,scope:ChatDraftScope,peer:string,now=Date.now()):string {
  const raw=storage.getItem(key(scope,peer));if(!raw)return '';
  let row:unknown;try{row=JSON.parse(raw);}catch{return '';}
  if(!row||typeof row!=='object')return '';
  const value=row as Record<string,unknown>;
  if(typeof value.body!=='string'||value.body.length>4000||typeof value.updatedAt!=='number'||!Number.isFinite(value.updatedAt)||value.updatedAt>now+60000)return '';
  if(now-value.updatedAt>TTL){storage.removeItem(key(scope,peer));return '';}
  return value.body;
}
export function writeChatDraft(storage:DraftStorage,scope:ChatDraftScope,peer:string,body:string){
  if(!scope.userId||!scope.organizationId||!peer||body.length>4000)throw new Error('Contexto de rascunho inválido.');
  if(body)storage.setItem(key(scope,peer),JSON.stringify({body,updatedAt:Date.now()}));else storage.removeItem(key(scope,peer));
}
/** Sending in one tab cannot remove another tab's newer draft. */
export function clearSentChatDraft(storage:DraftStorage,scope:ChatDraftScope,peer:string,expected:string){
  if(readChatDraft(storage,scope,peer)!==expected)return false;
  storage.removeItem(key(scope,peer));return true;
}
