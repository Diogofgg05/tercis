import type { SupabaseClient } from '@supabase/supabase-js';
import {parseCommercialAlerts} from './commercialOperations';
import type {CommercialReason} from './commercialOperations';

export type NotificationMessage={id:string;sender_id:string;body:string;created_at:string;attachment_name:string|null};
export type NotificationQuote={id:string;ref:string;name:string;status:string;valid_until:string|null;reasons?:CommercialReason[]};
export type NotificationFeed={messages:NotificationMessage[];quotes:NotificationQuote[];quoteCount:number;drafts:NotificationQuote[];draftCount:number;unread:number;requests:number};

export function emptyNotificationFeed():NotificationFeed {
  return {messages:[],quotes:[],quoteCount:0,drafts:[],draftCount:0,unread:0,requests:0};
}

/** Commit only a complete refresh: a failed query must not mix old/new counts. */
export async function readNotificationFeed(client:SupabaseClient,userId:string,clientPortal:boolean,now=new Date(),organizationId?:string|null):Promise<NotificationFeed> {
  const soon=new Date(now);soon.setDate(soon.getDate()+7);
  const localDay=new Date(soon.getTime()-soon.getTimezoneOffset()*60000).toISOString().slice(0,10);
  async function commercialAlerts(){
    if(clientPortal)return {data:[],error:null,count:0};
    const result=await client.rpc('tercis_commercial_alert_feed',{p_today:new Date(now.getTime()-now.getTimezoneOffset()*60000).toISOString().slice(0,10),p_limit:10});
    if(result.error?.code==='PGRST202')return scopedQuotes().or(`status.eq.pendente_aprovacao,and(status.eq.enviado,valid_until.lte.${localDay})`).order('updated_at',{ascending:false}).limit(10);
    if(result.error)throw result.error;
    const alerts=parseCommercialAlerts(result.data);return {data:alerts.items,error:null,count:alerts.total};
  }
  const scopedQuotes=()=>{let query=client.from('budgets').select('id,ref,name,status,valid_until').is('archived_at',null).eq('is_example',false);if(organizationId)query=query.eq('organization_id',organizationId);return query;};
  const scopedDrafts=()=>{let query=client.from('budgets').select('id,ref,name,status,valid_until',{count:'exact'}).is('archived_at',null).eq('is_example',false).eq('status','rascunho');if(organizationId)query=query.eq('organization_id',organizationId);return query.order('updated_at',{ascending:false}).limit(5);};
  const [messages,contacts,quotes,drafts]=await Promise.all([
    client.from('tercis_direct_messages').select('id,sender_id,body,created_at,attachment_name',{count:'exact'})
      .eq('recipient_id',userId).is('read_at',null).order('created_at',{ascending:false}).limit(10),
    client.rpc('tercis_chat_contact_requests'),
    commercialAlerts(),
    clientPortal?Promise.resolve({data:[],error:null,count:0}):scopedDrafts(),
  ]);
  for(const result of [messages,contacts,quotes,drafts])if(result.error)throw result.error;
  const draftRows=((drafts.data??[]) as NotificationQuote[]).filter(row=>row.status==='rascunho');
  return {
    messages:(messages.data??[]) as NotificationMessage[],
    quotes:(quotes.data??[]) as NotificationQuote[],
    quoteCount:quotes.count??quotes.data?.length??0,
    drafts:draftRows,draftCount:drafts.count??draftRows.length,
    unread:messages.count??0,
    requests:((contacts.data??[]) as {direction:string;status:string}[])
      .filter(row=>row.direction==='incoming'&&row.status==='pending').length,
  };
}
