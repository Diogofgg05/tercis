import type {SupabaseClient} from '@supabase/supabase-js';
import type {Budget} from '../types';
import type {DirectMessage} from './messaging';

export type BudgetNote={id:string;budget_id:string;body:string;visibility:'internal'|'client'|'both';sender_id:string|null;channel:string;created_at:string};
type BudgetNoteHeader=Pick<Budget,'id'|'name'|'ref'|'status'|'date'|'created_at'|'company_id'|'organization_id'|'created_by'|'assigned_to'|'archived_at'>&{company?:{id:string;name:string}|null};
export async function readBudgetNoteDirectory(client:SupabaseClient,query:string,clientPortal:boolean){
  if(clientPortal){
    const [quotes,notes]=await Promise.all([client.rpc('tercis_client_quote_feed'),client.rpc('tercis_client_message_feed')]);
    if(quotes.error)throw quotes.error;if(notes.error)throw notes.error;
    if(!Array.isArray(quotes.data)||!Array.isArray(notes.data))throw new Error('Resposta inválida do portal.');
    return {budgets:quotes.data as Budget[],messages:notes.data as BudgetNote[]};
  }
  const messages:BudgetNote[]=[];let after:string|null=null;
  for(;;){
    let request=client.from('budget_messages').select('id,budget_id,body,visibility,sender_id,channel,created_at').order('id').limit(100);
    if(after)request=request.gt('id',after);
    // Filter text in the database, including messages older than any loaded page.
    if(query.trim())request=request.ilike('body','%'+query.trim().slice(0,100).replace(/\\/g,'\\\\').replace(/[%_]/g,'\\$&')+'%');
    const {data,error}=await request;if(error)throw error;
    if(!Array.isArray(data))throw new Error('Resposta inválida do histórico de notas.');
    if(!data.length)break;
    const last=data[data.length-1]?.id;if(typeof last!=='string'||last===after)throw new Error('A paginação das notas não avançou.');
    messages.push(...data);after=last;
  }
  // Header-only pages: never download line-item costs to build the note inbox.
  const budgets:BudgetNoteHeader[]=[];after=null;
  for(;;){
    let request=client.from('budgets').select('id,ref,name,status,date,created_at,company_id,organization_id,created_by,assigned_to,archived_at,company:companies(id,name)').order('id').limit(100);
    if(after)request=request.gt('id',after);
    const {data,error}=await request;if(error)throw error;
    if(!Array.isArray(data))throw new Error('Resposta inválida da lista de propostas.');
    if(!data.length)break;
    const last=data[data.length-1]?.id;if(typeof last!=='string'||last===after)throw new Error('A paginação das propostas não avançou.');
    budgets.push(...data.map(row=>({...row,company:Array.isArray(row.company)?row.company[0]:row.company})));after=last;
  }
  // A header match must retain its conversation even if no body contains the query.
  const term=query.trim().toLocaleLowerCase('pt-PT');
  const matched=term?budgets.filter(b=>[b.name,b.ref,b.company?.name].some(value=>value?.toLocaleLowerCase('pt-PT').includes(term))).map(b=>b.id):[];
  const deduplicated=new Map(messages.map(message=>[message.id,message]));
  for(let offset=0;offset<matched.length;offset+=50){
    let cursor:string|null=null;
    for(;;){
      let request=client.from('budget_messages').select('id,budget_id,body,visibility,sender_id,channel,created_at').in('budget_id',matched.slice(offset,offset+50)).order('id').limit(100);
      if(cursor)request=request.gt('id',cursor);
      const {data,error}=await request;if(error)throw error;
      if(!Array.isArray(data))throw new Error('Resposta inválida das notas da proposta.');
      if(!data.length)break;
      const next=data[data.length-1]?.id;if(typeof next!=='string'||next===cursor)throw new Error('A paginação das notas não avançou.');
      for(const message of data)deduplicated.set(message.id,message);
      cursor=next;
    }
  }
  return {budgets,messages:[...deduplicated.values()]};
}
/** Scalar batches cannot lose quiet conversations to a global message limit.
 * Only an absent endpoint may use the legacy bounded-concurrency path. */
export async function readConversationPreviews(client:SupabaseClient,userId:string,peers:string[]){
  peers=[...new Set(peers)];
  const batched:Record<string,DirectMessage>={};
  for(let offset=0;offset<peers.length;offset+=200){
    const batch=peers.slice(offset,offset+200);
    const {data,error}=await client.rpc('tercis_conversation_previews',{p_peers:batch});
    if(error?.code==='PGRST202')return readLegacyConversationPreviews(client,userId,peers);
    if(error)throw error;
    if(!Array.isArray(data)||data.length!==batch.length)throw new Error('Resposta incompleta das conversas.');
    const expected=new Set(batch);
    for(const row of data){
      if(!row||!expected.delete(row.peer_id))throw new Error('Resposta inválida das conversas.');
      const message=row.message;
      if(message===null)continue;
      if(!message||typeof message.id!=='string'||typeof message.created_at!=='string'
        ||!((message.sender_id===userId&&message.recipient_id===row.peer_id)
          ||(message.recipient_id===userId&&message.sender_id===row.peer_id)))throw new Error('Resposta inválida das conversas.');
      batched[row.peer_id]=message as DirectMessage;
    }
  }
  return batched;
}

async function readLegacyConversationPreviews(client:SupabaseClient,userId:string,peers:string[]){
  const result:Record<string,DirectMessage>={};let index=0;
  async function worker(){
    for(;;){const peer=peers[index++];if(!peer)return;
      const {data,error}=await client.from('tercis_direct_messages').select('*')
        .in('sender_id',[userId,peer]).in('recipient_id',[userId,peer])
        .order('created_at',{ascending:false}).order('id',{ascending:false}).limit(1);
      if(error)throw error;
      if(!Array.isArray(data))throw new Error('Resposta inválida das conversas.');
      if(data[0])result[peer]=data[0] as DirectMessage;
    }
  }
  await Promise.all(Array.from({length:Math.min(4,peers.length)},()=>worker()));return result;
}
