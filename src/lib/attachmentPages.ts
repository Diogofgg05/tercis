import type {supabase} from './supabase';
export type PrivateAttachment={id:string;file_name:string;file_path:string;mime_type:string;size_bytes:number;created_at:string;scan_status:'pending'|'scanning'|'clean'|'infected'|'error'};
export async function readAttachmentPage(client:Pick<typeof supabase,'from'>,budgetId:string,cursor?:Pick<PrivateAttachment,'created_at'|'id'>){
  let query=client.from('budget_attachments').select('id,file_name,file_path,mime_type,size_bytes,created_at,scan_status',{count:'exact'})
    .eq('budget_id',budgetId).order('created_at',{ascending:false}).order('id',{ascending:false}).limit(50);
  if(cursor)query=query.or(`created_at.lt.${cursor.created_at},and(created_at.eq.${cursor.created_at},id.lt.${cursor.id})`);
  const {data,error,count}=await query;
  if(error)throw error;
  if(!Array.isArray(data)||!Number.isSafeInteger(count)||count===null||count<data.length||data.length===0&&count>0)throw new Error('Não foi possível confirmar a página de anexos. Tente novamente.');
  return {items:data as PrivateAttachment[],more:data.length<count};
}
