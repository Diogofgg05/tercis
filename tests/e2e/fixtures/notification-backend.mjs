// Deterministic transport fixture. No identities, messages or writes are real.
export const isSupabaseConfigured=true,isDemoAllowed=false;
export const supabaseUrl='https://fixture.example.test',supabaseKey='public-fixture';
const actor='00000000-0000-4000-8000-000000000001';
export const profile={id:actor,organization_id:'org-a',full_name:'Test administrator',
  role:'company_admin',active:true,email:'test@example.test',permissions:[]};
const quote=id=>({id,ref:id.toUpperCase(),name:'Current '+id,organization_id:'org-a',
  company_id:null,assigned_to:null,created_by:actor,status:'rascunho',version:window.__qa.versions[id]??9,
  created_at:'2026-11-19T12:00:00Z',is_example:false,
  date:'2026-11-19',valid_until:'2026-12-19',sector:'eletricidade',include_tax:true,
  tax_rate:23,notes:'',client_contact:'',client_email:'',
  budget_items:[{id:'item-'+id,description:'Fresh line '+id,quantity:1,unit_cost:10,sort_order:0}]});
const ok=(data,count=0)=>({data,error:null,count});
window.__qa={calls:[],holdQuote:false,quoteResolvers:[],failQuotes:false,
  holdMessages:false,messageResolvers:[],message:'Original notification',failContacts:false,
  changeProfile:null,realtime:null,catalogItems:[],historyResolvers:[],holdHistory:false,
  platformData:null,platformReads:0,withBudgets:false,notesText:'Original note',holdNotes:false,noteResolvers:[],
  companies:[],companyBudgets:{},saved:{},versions:{},saves:[],holdSave:false,saveResolvers:[],invalidReceipt:false,contacts:[],directMessages:null};
function query(table){
  const filters={};const qa=window.__qa;let selection='',offset=0,limit=Infinity,insertion=null;
  const execute=async(single=false)=>{
    qa.calls.push({table,filters:{...filters},single});
    if(table==='budget_attachments'){
      const cursor=filters.search?.match(/id.lt.([^)]*)/)?.[1];
      const rows=(qa.attachments??[]).filter(row=>row.budget_id===filters.budget_id&&(!cursor||row.id<cursor)).sort((a,b)=>b.created_at.localeCompare(a.created_at)||b.id.localeCompare(a.id));
      return ok(rows.slice(0,Math.min(limit,qa.attachmentCap??50)),rows.length);
    }
    if(table==='custom_catalog_items'&&insertion){const rows=(Array.isArray(insertion)?insertion:[insertion]).map(item=>({...item,id:'registered-'+item.code}));qa.catalogItems.push(...rows);qa.registered=rows[0];return ok(single?{id:rows[0].id}:rows.map(row=>({id:row.id,code:row.code})));}
    if(table==='custom_catalog_items'){const rows=qa.catalogItems.filter(item=>(!filters.organization_id||(item.organization_id??'org-a')===filters.organization_id)&&item.active!==false&&(!filters['gt:id']||item.id>filters['gt:id'])).sort((a,b)=>a.id.localeCompare(b.id));return ok(rows.slice(offset,offset+limit));}
    if(table==='companies'){
      let rows=qa.companies.filter(row=>!filters['gt:id']||row.id>filters['gt:id']);
      if(filters.search){const term=filters.search.match(/ilike\."%(.+?)%"/)?.[1]?.replace(/\\([%_"\\])/g,'$1')||'';rows=rows.filter(row=>[row.name,row.email,row.tax_id].some(v=>String(v??'').toLowerCase().includes(term.toLowerCase())));}
      if(filters.sector)rows=rows.filter(row=>row.sector===filters.sector);
      return ok(rows.slice(offset,offset+limit),rows.length);
    }
    if(table==='budget_messages'){
      if(qa.noNotes)return ok([]);
      if(filters['gt:id']||filters.body&&!qa.notesText.toLowerCase().includes(filters.body.toLowerCase()))return ok([]);
      const value=ok([{id:'note',budget_id:'quote-a',body:qa.notesText,sender_id:actor,visibility:'internal',channel:'portal',created_at:'2026-11-19T12:00:00Z'}]);
      return qa.holdNotes?new Promise(resolve=>qa.noteResolvers.push(()=>resolve(value))):value;
    }
    if(table==='tercis_direct_messages'){
      const text=qa.message;
      const result=()=>{let rows=qa.directMessages??[{id:'m1',sender_id:'peer',recipient_id:actor,body:text,created_at:'2026-11-19T12:00:00Z'}];if(filters.body)rows=rows.filter(row=>row.body.toLowerCase().includes(filters.body.toLowerCase()));
        const cursor=filters.search?.match(/created_at.lt.([^,]+),.*id.lt.([^)]*)/);
        if(cursor)rows=rows.filter(row=>row.created_at<cursor[1]||row.created_at===cursor[1]&&row.id<cursor[2]);
        rows=[...rows].sort((a,b)=>b.created_at.localeCompare(a.created_at)||b.id.localeCompare(a.id));return ok(rows.slice(offset,offset+limit),rows.length);};
      if(qa.holdMessages)return new Promise(resolve=>qa.messageResolvers.push(()=>resolve(result())));
      return result();
    }
    if(table==='budgets'&&single){
      const id=filters.id;
      const result=()=>qa.failQuotes?{data:null,error:{message:'Quote access denied'}}:qa.saved[id]?ok(qa.saved[id]):id?.startsWith('quote-')?ok(quote(id)):{data:null,error:{message:'No visible row',code:'PGRST116'}};
      if(qa.holdQuote)return new Promise(resolve=>qa.quoteResolvers.push(()=>resolve(result())));
      return result();
    }
    if(table==='budgets'&&Array.isArray(filters.id))return ok(filters.id.map(quote));
    if(table==='budgets'&&filters.company_id){const rows=qa.companyBudgets[filters.company_id]??[];return ok(rows.slice(offset,offset+limit),rows.length);}
    if(table==='budgets'&&selection.includes('company:companies(id,name)'))return ok(qa.withBudgets&&!filters['gt:id']?[quote('quote-a')]:[]);
    if(table==='budgets')return ok([{id:'quote-a',ref:'QUOTE-A',name:'Old notification title',status:'pendente_aprovacao',valid_until:'2026-12-19'},
      {id:'quote-b',ref:'QUOTE-B',name:'Second quote',status:'pendente_aprovacao',valid_until:'2026-12-19'}]);
    return ok(single?null:[]);
  };
  const builder={select:fields=>{selection=fields;return builder;},eq:(key,value)=>{filters[key]=value;return builder;},
    insert:row=>{insertion=row;return builder;},
    is:()=>builder,or:value=>{filters.search=value;return builder;},in:(key,value)=>{filters[key]=value;return builder;},order:()=>builder,
    limit:value=>{limit=value;return builder;},range:(from,to)=>{offset=from;limit=to-from+1;return builder;},gt:(key,value)=>{filters['gt:'+key]=value;return builder;},
    ilike:(_key,value)=>{filters.body=value.replace(/^%|%$/g,'').replace(/\\([%_])/g,'$1');return builder;},
    single:()=>execute(true),maybeSingle:()=>execute(true),then:(resolve,reject)=>execute().then(resolve,reject)};
  return builder;
}
export const supabase={from:query,
  rpc:(name,args)=>{
    if(name==='save_budget_commercial'&&window.__qa.noCommercialRpc)return {single:async()=>({data:null,error:{code:'PGRST202',message:'Endpoint unavailable'}})};
    if(name==='save_budget_commercial'||name==='save_budget_atomic_with_ref')return {single:async()=>{
      window.__qa.saves.push(args);
      const finish=()=>{
      const id=args.p_budget.id,previous=window.__qa.versions[id]??(id.startsWith('quote-')?9:0);
      if(previous&&previous!==args.p_budget.version)return {data:null,error:{code:'40001',message:'Version conflict'}};
      const version=previous+1;window.__qa.versions[id]=version;
      window.__qa.saved[id]={...args.p_budget,version,ref:'ORC-CONFIRMED',created_by:actor,organization_id:'org-a',created_at:'2026-11-20T12:00:00Z',budget_items:args.p_items};
      return window.__qa.invalidReceipt?ok(null):ok({id,version,ref:'ORC-CONFIRMED'});
      };
      if(window.__qa.holdSave)return new Promise(resolve=>window.__qa.saveResolvers.push(()=>resolve(finish())));
      return finish();
    }};
    const run=async()=>{
    window.__qa.calls.push({rpc:name,args});
    if(name==='tercis_account_directory'){
      if(window.__qa.accountUnavailable)return {data:null,error:{code:'PGRST202',message:'Internal migration detail'}};
      const rows=(window.__qa.accounts??[]).filter(row=>row.organization_id===profile.organization_id&&(args.p_state==='all'||row.active===(args.p_state==='active'))&&[row.full_name,row.email].join(' ').toLowerCase().includes(args.p_query.toLowerCase()));
      return ok({items:rows.slice(args.p_offset,args.p_offset+25),total:rows.length});
    }
    if(name==='tercis_admin_update_user'){
      const row=window.__qa.accounts.find(row=>row.id===args.p_user_id);
      Object.assign(row,{role:args.p_role,active:args.p_active,company_id:args.p_company_id});return ok(row.id);
    }
    if(name==='tercis_budget_search_cursor')return ok(window.__qa.withBudgets?[{id:'quote-a',created_at:'2026-11-19T12:00:00Z'}]:[],window.__qa.withBudgets?1:0);
    if(name==='tercis_chat_contact_requests')return window.__qa.failContacts
      ?{data:null,error:{message:'Contact refresh failed'}}:ok([]);
    if(name==='tercis_chat_contacts')return ok(window.__qa.contacts);
    if(name==='tercis_conversation_previews')return ok(args.p_peers.map(peer=>({peer_id:peer,message:(window.__qa.directMessages??[])
      .filter(row=>(row.sender_id===actor&&row.recipient_id===peer)||(row.recipient_id===actor&&row.sender_id===peer))
      .sort((a,b)=>b.created_at.localeCompare(a.created_at)||b.id.localeCompare(a.id))[0]??null})));
    if(name==='tercis_catalog_summary')return ok({total:window.__qa.catalogItems.length,brands:[],pending_prices:window.__qa.catalogItems.filter(item=>item.price_pending).length,verified_references:0});
    if(name==='tercis_catalog_price_history'){
      const value=ok([{old_cost:1,new_cost:2,new_supplier:'History '+args.p_item_id,changed_at:'2026-11-19T12:00:00Z'}]);
      return window.__qa.holdHistory?new Promise(resolve=>window.__qa.historyResolvers.push({id:args.p_item_id,finish:()=>resolve(value)})):value;
    }
    if(name==='tercis_platform_data_page'){window.__qa.platformReads++;return ok(window.__qa.platformData);}
    if(name==='tercis_catalog_page_v2'){
      const rows=window.__qa.catalogItems.filter(item=>(!args.p_sector||item.sector===args.p_sector)&&(!args.p_query||[item.code,item.description,item.brand].join(' ').toLowerCase().includes(args.p_query.toLowerCase())));
      return ok({items:rows.slice(args.p_page*args.p_page_size,(args.p_page+1)*args.p_page_size),total:rows.length,page:args.p_page,page_size:args.p_page_size});
    }
    if(name==='tercis_team_invitation_directory')return ok(window.__qa.invites??[]);
    if(name==='tercis_report_summary')return ok(window.__qa.reportSummary??{count:0,value:0,client_count:0,months:[],by_status:[],by_company:[]});
    if(name==='tercis_dashboard_kpis')return ok(window.__qa.kpis??{quote_count:0,pending_count:0,approved_count:0,client_count:0,companies_count:0,quote_volume:0});
    return ok([]);
    };return run();
  },
  channel:()=>{const c={on:(_event,_filter,refresh)=>{window.__qa.realtime=refresh;return c;},subscribe:()=>c};return c;},
  removeChannel:async()=>{},
};
