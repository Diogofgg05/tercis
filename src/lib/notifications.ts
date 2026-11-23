import type { SupabaseClient } from '@supabase/supabase-js';

export type NotificationMessage={id:string;sender_id:string;body:string;created_at:string;attachment_name:string|null};
export type NotificationQuote={id:string;ref:string;name:string;status:string;valid_until:string};
export type NotificationFeed={messages:NotificationMessage[];quotes:NotificationQuote[];unread:number;requests:number};

export function emptyNotificationFeed():NotificationFeed {
  return {messages:[],quotes:[],unread:0,requests:0};
}

/** Commit only a complete refresh: a failed query must not mix old/new counts. */
export async function readNotificationFeed(client:SupabaseClient,userId:string,clientPortal:boolean,now=new Date()):Promise<NotificationFeed> {
  const soon=new Date(now);soon.setDate(soon.getDate()+7);
  const localDay=new Date(soon.getTime()-soon.getTimezoneOffset()*60000).toISOString().slice(0,10);
  const [messages,contacts,quotes]=await Promise.all([
    client.from('tercis_direct_messages').select('id,sender_id,body,created_at,attachment_name',{count:'exact'})
      .eq('recipient_id',userId).is('read_at',null).order('created_at',{ascending:false}).limit(10),
    client.rpc('tercis_chat_contact_requests'),
    clientPortal?Promise.resolve({data:[],error:null}):client.from('budgets')
      .select('id,ref,name,status,valid_until').is('archived_at',null).eq('is_example',false)
      .or(`status.eq.pendente_aprovacao,and(status.eq.enviado,valid_until.lte.${localDay})`)
      .order('updated_at',{ascending:false}).limit(10),
  ]);
  for(const result of [messages,contacts,quotes])if(result.error)throw result.error;
  return {
    messages:(messages.data??[]) as NotificationMessage[],
    quotes:(quotes.data??[]) as NotificationQuote[],
    unread:messages.count??0,
    requests:((contacts.data??[]) as {direction:string;status:string}[])
      .filter(row=>row.direction==='incoming'&&row.status==='pending').length,
  };
}
