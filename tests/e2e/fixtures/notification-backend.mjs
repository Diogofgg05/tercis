// Deterministic transport fixture. No identities, messages or writes are real.
import {projectCommercial} from '../../../supabase/functions/_shared/commercial';
import {panelSnapshot} from '../../../src/quotation/panelWorkspace';
import {demoCommercialOperations} from '../../../src/lib/commercialOperations';
import {filterBudgets,DEFAULT_BUDGET_FILTERS} from '../../../src/lib/budgetFilters';
import {hasPermission} from '../../../src/domain/workflow';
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
  const filters={};const qa=window.__qa;let selection='',offset=0,limit=Infinity,insertion=null,deleting=false;
  const execute=async(single=false)=>{
    qa.calls.push({table,filters:{...filters},single});
    if(['industrial_cost_records','industrial_commercial_rules','industrial_quote_reviews'].includes(table)){
      const key=table==='industrial_cost_records'?'industrialCosts':table==='industrial_commercial_rules'?'industrialRules':'industrialReviews';
      const all=qa[key]??=[];
      if(insertion){const row={...insertion,id:insertion.id??crypto.randomUUID(),revision:all.length+1,created_at:new Date().toISOString()};all.unshift(row);return ok(single?row:null);}
      const rows=all.filter(row=>Object.entries(filters).every(([k,v])=>row[k]===v));return ok(single?rows[0]:rows.slice(offset,offset+limit));
    }
    if(table==='quote_panel_templates'){
      const all=qa.panelTemplates??=[];
      if(deleting){qa.panelTemplates=all.filter(row=>row.id!==filters.id);return ok(null);}
      if(insertion){
        if(all.some(row=>row.id===insertion.id))return {data:null,error:{code:'23505'}};
        const source=qa.saved[insertion.source_budget_id]??qa.workspaceBudgets?.find(b=>b.id===insertion.source_budget_id);
        if(!source||source.version!==insertion.source_version)return {data:null,error:{code:'40001'}};
        all.unshift({...insertion,snapshot:panelSnapshot({...source,items:source.budget_items??source.items},insertion.source_panel_id)});return ok(null);
      }
      const rows=all.filter(row=>!filters.id||row.id===filters.id);return ok(single?rows[0]:rows.slice(offset,offset+limit));
    }
    if(table==='quote_document_templates'){
      const all=qa.documentTemplates??=[];
      if(insertion){
        if(all.some(row=>row.id===insertion.id))return {data:null,error:{code:'23505'}};
        const source=qa.saved[insertion.source_budget_id]??qa.workspaceBudgets?.find(b=>b.id===insertion.source_budget_id);
        if(!source||source.version!==insertion.source_version)return {data:null,error:{code:'40001'}};
        all.unshift({...insertion,snapshot:{budget:source,items:source.budget_items??source.items,studio:source.studio}});return ok(null);
      }
      const rows=all.filter(row=>!filters.id||row.id===filters.id);
      return ok(single?rows[0]:rows.slice(offset,offset+limit));
    }
    if(table==='quote_material_templates'){
      const all=qa.materialSets??=[];
      if(deleting){qa.materialSets=all.filter(row=>row.id!==filters.id);return ok(null);}
      if(insertion){const row={...insertion,id:crypto.randomUUID()};all.unshift(row);return ok(row);}
      return ok(all.slice(0,limit));
    }
    if(table==='quote_studio_revisions')return ok((qa.revisions?.[filters.budget_id]??[]).filter(r=>!filters['lt:version']||r.version<filters['lt:version']).slice(0,limit));
    if(table==='company_contacts'||table==='company_followups'){
      const key=table==='company_contacts'?'companyContacts':'followups';const all=qa[key]??=[];
      if(insertion){let row=all.find(row=>row.id===filters.id&&(!filters.updated_at||row.updated_at===filters.updated_at));if(filters.id&&!row)return {data:null,error:{message:'Version conflict'}};if(!row){row={id:key+'-'+all.length,status:'open',active:true,...insertion};all.push(row);}Object.assign(row,insertion,{updated_at:new Date().toISOString()});return ok({id:row.id});}
      return ok(all.filter(row=>(!filters.company_id||row.company_id===filters.company_id)&&(!filters['gt:id']||row.id>filters['gt:id'])).sort((a,b)=>a.id.localeCompare(b.id)).slice(0,limit));
    }
    if(table==='organizations'){
      const organization=qa.organization;
      if(!organization||organization.id!==filters.id)return {data:null,error:{code:'PGRST116',message:'No visible organization'}};
      if(qa.organizationLegacy&&selection.includes('commercial_document'))return {data:null,error:{code:'42703',message:'Profile column unavailable'}};
      if(insertion)Object.assign(organization,insertion);
      return ok({...organization});
    }
    if(table==='budget_attachments'){
      const cursor=filters.search?.match(/id.lt.([^)]*)/)?.[1];
      const rows=(qa.attachments??[]).filter(row=>row.budget_id===filters.budget_id&&(!cursor||row.id<cursor)).sort((a,b)=>b.created_at.localeCompare(a.created_at)||b.id.localeCompare(a.id));
      return ok(rows.slice(0,Math.min(limit,qa.attachmentCap??50)),rows.length);
    }
    if(table==='custom_catalog_items'&&insertion){if(filters.id){const row=qa.catalogItems.find(item=>item.id===filters.id);if(row)Object.assign(row,insertion,{price_updated_at:new Date().toISOString()});return ok({id:filters.id});}const rows=(Array.isArray(insertion)?insertion:[insertion]).map(item=>({...item,id:'registered-'+item.code}));qa.catalogItems.push(...rows);qa.registered=rows[0];return ok(single?{id:rows[0].id}:rows.map(row=>({id:row.id,code:row.code})));}
    if(table==='custom_catalog_items'){const rows=qa.catalogItems.filter(item=>(!filters.organization_id||(item.organization_id??'org-a')===filters.organization_id)&&item.active!==false&&(!filters['gt:id']||item.id>filters['gt:id'])).sort((a,b)=>a.id.localeCompare(b.id));return ok(rows.slice(offset,offset+limit));}
    if(table==='companies'){
      if(qa.failCompanyDirectory)return {data:null,error:qa.failCompanyDirectory};
      if(insertion){const id=filters.id??'company-created-'+qa.companies.length;const row={...insertion,id,organization_id:'org-a',active:true,created_at:new Date().toISOString()};(qa.companyWrites??=[]).push(row);if(filters.id)Object.assign(qa.companies.find(company=>company.id===id)??{},insertion);else qa.companies.push(row);return ok({id});}
      let rows=qa.companies.filter(row=>!row.merged_into_id&&(!filters['gt:id']||row.id>filters['gt:id']));
      if(filters.active!==undefined)rows=rows.filter(row=>(row.active!==false)===filters.active);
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
    if(table==='budgets'&&filters.status==='rascunho'&&!single){const rows=(qa.workspaceBudgets??[]).filter(row=>row.status==='rascunho'&&!row.archived_at&&!row.is_example&&(!filters.organization_id||(row.organization_id??'org-a')===filters.organization_id));return ok(rows.slice(offset,offset+limit),rows.length);}
    if(table==='budgets'&&single){
      const id=filters.id;
      const result=()=>{const stored=qa.saved[id]??qa.workspaceBudgets?.find(row=>row.id===id);return qa.failQuotes?{data:null,error:{message:'Quote access denied'}}:stored?ok({...stored,budget_items:stored.budget_items??stored.items??[]}):id?.startsWith('quote-')?ok(quote(id)):{data:null,error:{message:'No visible row',code:'PGRST116'}};};
      if(qa.holdQuote)return new Promise(resolve=>qa.quoteResolvers.push(()=>resolve(result())));
      return result();
    }
    if(table==='budgets'&&Array.isArray(filters.id))return qa.failBudgetHydration?{data:null,error:qa.failBudgetHydration}:ok(filters.id.map(id=>{const row=qa.workspaceBudgets?.find(b=>b.id===id)??quote(id);return {...row,budget_items:row.budget_items??row.items??[]};}));
    if(table==='budgets'&&filters.company_id){const rows=qa.companyBudgets[filters.company_id]??[];return ok(rows.slice(offset,offset+limit),rows.length);}
    if(table==='budgets'&&selection.includes('company:companies(id,name)'))return ok(qa.withBudgets&&!filters['gt:id']?[quote('quote-a')]:[]);
    if(table==='budgets')return ok([{id:'quote-a',ref:'QUOTE-A',name:'Old notification title',status:'pendente_aprovacao',valid_until:'2026-12-19'},
      {id:'quote-b',ref:'QUOTE-B',name:'Second quote',status:'pendente_aprovacao',valid_until:'2026-12-19'}]);
    return ok(single?null:[]);
  };
  const builder={select:fields=>{selection=fields;return builder;},eq:(key,value)=>{filters[key]=value;return builder;},
    insert:row=>{insertion=row;return builder;},
    update:row=>{insertion=row;return builder;},
    delete:()=>{deleting=true;return builder;},lt:(key,value)=>{filters['lt:'+key]=value;return builder;},
    is:()=>builder,or:value=>{filters.search=value;return builder;},in:(key,value)=>{filters[key]=value;return builder;},order:()=>builder,
    limit:value=>{limit=value;return builder;},range:(from,to)=>{offset=from;limit=to-from+1;return builder;},gt:(key,value)=>{filters['gt:'+key]=value;return builder;},
    ilike:(_key,value)=>{filters.body=value.replace(/^%|%$/g,'').replace(/\\([%_])/g,'$1');return builder;},
    single:()=>execute(true),maybeSingle:()=>execute(true),then:(resolve,reject)=>execute().then(resolve,reject)};
  return builder;
}
export const supabase={from:query,
  auth:{mfa:{listFactors:async()=>ok({totp:window.__qa.mfaEnabled?[{id:'factor',status:'verified',friendly_name:'Test TOTP'}]:[]}),unenroll:async()=>{const qa=window.__qa;qa.unenrollCalls=(qa.unenrollCalls??0)+1;if(qa.failMfa)return {data:null,error:new Error('Falha de teste 2FA')};qa.mfaEnabled=false;return ok({});}}},
  storage:{from:()=>({
    download:async path=>{
      const qa=window.__qa;(qa.downloads??=[]).push(path);
      const item=qa.attachments?.find(item=>item.file_path===path);
      if(item?.scan_status!=='clean')return {data:null,error:{message:'Quarantine access denied'}};
      const bytes=qa.photoBytes??Array.from(atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Wl6L1AAAAAASUVORK5CYII='),c=>c.charCodeAt(0));
      return ok(new Blob([new Uint8Array(bytes)],{type:qa.photoMime??'image/png'}));
    },
  })},
  rpc:(name,args)=>{
    if(name==='tercis_budget_workspace_export'){
      const finish=()=>ok(window.__qa.exportRows??[]);
      if(window.__qa.holdExport)return new Promise(resolve=>{window.__qa.finishExport=()=>resolve(finish());});
      return Promise.resolve(finish());
    }
    if(name==='tercis_review_industrial_quote')return Promise.resolve().then(()=>{const q=window.__qa;if(q.versions[args.p_budget_id]!==args.p_expected_version)return {data:null,error:{code:'40001'}};const row={id:crypto.randomUUID(),budget_id:args.p_budget_id,budget_version:args.p_expected_version,stage:args.p_stage,decision:args.p_decision,reason:args.p_reason,created_at:new Date().toISOString()};(q.industrialReviews??=[]).unshift(row);return ok(row.id);});
    if(name==='tercis_client_configuration_options')return Promise.resolve(ok(window.__qa.configurationOptions??{version:args.p_expected_version,options:[]}));
    if(name==='tercis_client_configuration_preview')return Promise.resolve().then(()=>{
      const qa=window.__qa,quote=qa.clientFeed?.find(b=>b.id===args.p_budget_id);if(!quote)return {data:null,error:{code:'42501'}};
      const c=structuredClone(qa.customerConfiguration);c.alternatives=c.alternatives.map(a=>({...a,selected:args.p_selections[a.id]??a.selected}));return ok({...quote,items:projectCommercial(quote.items,c)});
    });
    if(name==='tercis_transition_budget'||name==='tercis_transition_quote'||name==='tercis_accept_client_configuration')return {single:async()=>{
      const qa=window.__qa,id=args.p_budget_id,current=qa.versions[id]??9;
      qa.calls.push({rpc:name,args});
      if(current!==args.p_expected_version)return {data:null,error:{code:'40001',message:'Version conflict'}};
      if(name==='tercis_accept_client_configuration'){
        args={...args,p_to:'aceite'};
        const c=structuredClone(qa.customerConfiguration);c.alternatives=c.alternatives.map(a=>({...a,selected:args.p_selections[a.id]??a.selected}));qa.clientFeed?.filter(b=>b.id===id).forEach(b=>Object.assign(b,{items:projectCommercial(b.items,c),version:current+1}));
      }
      if(name==='tercis_transition_quote'&&['rejeitado','pedido_alteracoes'].includes(args.p_to)&&!args.p_reason?.trim())return {data:null,error:{code:'22023',message:'Indique o motivo da resposta.'}};
      qa.versions[id]=current+1;
      if(qa.saved[id])Object.assign(qa.saved[id],{status:args.p_to,version:current+1});
      qa.workspaceBudgets?.filter(b=>b.id===id).forEach(b=>Object.assign(b,{status:args.p_to,version:current+1}));
      qa.clientFeed?.filter(b=>b.id===id).forEach(b=>Object.assign(b,{status:args.p_to,can_respond:false}));
      ((qa.histories??={})[id]??=[]).unshift({key:'response-'+(current+1),kind:'transition',version:current+1,created_at:new Date().toISOString(),from_status:'enviado',to_status:args.p_to,reason:args.p_reason??''});
      return ok({id,status:args.p_to,version:current+1});
    }};
    if(['save_quotation_cost_confirmation','save_quotation_industrial','save_quotation_composition','save_quotation_studio','save_budget_commercial','save_budget_with_panels'].includes(name)&&window.__qa.noCommercialRpc)return {single:async()=>({data:null,error:{code:'PGRST202',message:'Endpoint unavailable'}})};
    if(['save_quotation_cost_confirmation','save_quotation_industrial','save_quotation_composition','save_quotation_studio','save_budget_with_panels','save_budget_commercial','save_budget_atomic_with_ref'].includes(name))return {single:async()=>{
      window.__qa.saves.push(args);
      const finish=()=>{
      const id=args.p_budget.id,previous=window.__qa.versions[id]??(id.startsWith('quote-')?9:0);
      if(previous&&previous!==args.p_budget.version)return {data:null,error:{code:'40001',message:'Version conflict'}};
      const version=previous+1;window.__qa.versions[id]=version;
      window.__qa.saved[id]={...args.p_budget,version,ref:'ORC-CONFIRMED',created_by:actor,organization_id:'org-a',created_at:'2026-11-20T12:00:00Z',budget_items:projectCommercial(args.p_items.map(i=>{const record=window.__qa.industrialCosts?.find(r=>r.id===i.cost_source?.id);return record?{...i,cost_source:{...i.cost_source,snapshot:record}}:i;}),args.p_budget.commercial_config)};
      if((name==='save_quotation_industrial'||name==='save_quotation_studio'||name==='save_quotation_composition')){const revisions=window.__qa.revisions??={};(revisions[id]??=[]).unshift({version,actor_id:actor,actor_name:profile.full_name,created_at:new Date().toISOString(),snapshot:{budget:{...args.p_budget,version},items:args.p_items,studio:args.p_budget.studio}});}
      return window.__qa.invalidReceipt?ok(null):ok({id,version,ref:'ORC-CONFIRMED'});
      };
      if(window.__qa.holdSave)return new Promise(resolve=>window.__qa.saveResolvers.push(()=>resolve(finish())));
      return finish();
    }};
    const run=async()=>{
    window.__qa.calls.push({rpc:name,args});
    if(['tercis_commercial_operations','tercis_commercial_alert_feed'].includes(name)){
      const qa=window.__qa;if(qa.failOperations)return {data:null,error:{code:'42501'}};
      if(qa.operationsUnavailable)return {data:null,error:{code:'PGRST202'}};
      const actorProfile=qa.operationsProfile??profile;
      const rows=filterBudgets((qa.workspaceBudgets??[]).filter(b=>!b.is_example).map(b=>({...b,items:b.items??b.budget_items??[]})),{...DEFAULT_BUDGET_FILTERS,query:args.p_query??'',status:args.p_status||'todos',archived:args.p_archived??false,companyId:args.p_company??'',assigneeId:args.p_assignee??'',dateFrom:args.p_date_from??'',dateTo:args.p_date_to??'',validity:args.p_validity??'all'});
      const value=demoCommercialOperations(rows,args.p_today??new Date().toISOString().slice(0,10),hasPermission(actorProfile,'view_reports'));
      if(name==='tercis_commercial_alert_feed'){value.alerts.items=value.alerts.items.slice(0,args.p_limit??10);value.alerts.has_more=value.alerts.total>value.alerts.items.length;return ok(value.alerts);}
      value.rows=Object.fromEntries(Object.entries(value.rows).filter(([id])=>args.p_ids?.includes(id)));
      const result=ok(qa.operationsOverride??value);
      return qa.holdOperations?new Promise(resolve=>(qa.operationsResolvers??=[]).push(()=>resolve(result))):result;
    }
    if(name==='tercis_studio_capabilities')return window.__qa.studioUnavailable?{data:null,error:{code:'PGRST202'}}:ok({available:true,panel_workspace:true});
    if(name==='tercis_quote_studio'){
      if(window.__qa.studioUnavailable)return {data:null,error:{code:'PGRST202'}};
      const result=await query('budgets').eq('id',args.p_budget_id).single();if(result.error)return result;
      const {budget_items,...header}=result.data;return ok({...header,items:[...budget_items].sort((a,b)=>(a.sort_order??0)-(b.sort_order??0))});
    }
    if(name==='tercis_quote_studio_metrics'){
      const rows=(window.__qa.workspaceBudgets??[]).filter(b=>!b.is_example&&Boolean(b.archived_at)===args.p_archived&&(!args.p_status||b.status===args.p_status)&&(!args.p_company||b.company_id===args.p_company)&&(!args.p_query||[b.ref,b.name,b.company?.name].join(' ').toLowerCase().includes(args.p_query.toLowerCase())));
      const sum=statuses=>rows.filter(r=>!statuses||statuses.includes(r.status)).reduce((n,r)=>n+(r.items??r.budget_items??[]).reduce((s,i)=>s+(i.unit_cost??0)*i.quantity*(1+(i.margin??0)/100)*(1-(i.discount??0)/100),0)*(r.include_tax?1+(r.tax_rate??0)/100:1),0);
      return ok({count:rows.length,total:sum(),negotiation:sum(['enviado','pedido_alteracoes']),approved:sum(['aprovado','aceite','em_execucao','concluido']),pending:rows.filter(r=>r.status==='pendente_aprovacao').length,expired:rows.filter(r=>r.status==='expirado').length,conversion:rows.length?100*rows.filter(r=>['aceite','em_execucao','concluido'].includes(r.status)).length/rows.length:null});
    }
    if(name==='tercis_company_team')return window.__qa.failTeamDirectory?{data:null,error:window.__qa.failTeamDirectory}:ok(window.__qa.team??[]);
    if(name==='tercis_team_budget_counts')return window.__qa.failTeamCounts?{data:null,error:{message:'Counts unavailable'}}:ok(window.__qa.teamCounts??[]);
    if(name==='tercis_report_range'||name==='tercis_report_documents_page'){
      const qa=window.__qa;
      if(qa.failReports)return {data:null,error:{message:'Reports unavailable'}};
      const filter=(from,to)=>((qa.reportRows??[]).filter(row=>row.date>=from&&row.date<=to&&(!args.p_status||row.status===args.p_status)&&(!args.p_company_id||row.company_id===args.p_company_id)&&(!args.p_without_company||!row.company_id)));
      const summary=(from,to,override)=>{
        if(override)return {...override,from,to};
        const rows=filter(from,to),months=[];const cursor=new Date(from.slice(0,7)+'-01T00:00:00Z');
        while(cursor.toISOString().slice(0,7)<=to.slice(0,7)){const key=cursor.toISOString().slice(0,7),matched=rows.filter(row=>row.date.startsWith(key));months.push({key,count:matched.length,value:matched.reduce((n,row)=>n+row.amount,0)});cursor.setUTCMonth(cursor.getUTCMonth()+1);}
        return {from,to,count:rows.length,value:rows.reduce((n,row)=>n+row.amount,0),client_count:new Set(rows.map(row=>row.company_id).filter(Boolean)).size,months,
          by_status:[...new Set(rows.map(row=>row.status))].map(status=>({status,count:rows.filter(row=>row.status===status).length,value:rows.filter(row=>row.status===status).reduce((n,row)=>n+row.amount,0)})),
          by_company:[...new Set(rows.map(row=>row.company_id))].map(id=>({company_id:id,company_name:rows.find(row=>row.company_id===id)?.company_name??null,count:rows.filter(row=>row.company_id===id).length,value:rows.filter(row=>row.company_id===id).reduce((n,row)=>n+row.amount,0)}))};
      };
      if(name==='tercis_report_documents_page'){const rows=filter(args.p_from,args.p_to).sort((a,b)=>b.date.localeCompare(a.date)||a.id.localeCompare(b.id));return ok({total:rows.length,value:rows.reduce((n,row)=>n+row.amount,0),items:args.p_export?rows:rows.slice(args.p_page*args.p_page_size,(args.p_page+1)*args.p_page_size)});}
      const days=(Date.parse(args.p_to)-Date.parse(args.p_from))/86400000+1,previousFrom=new Date(Date.parse(args.p_from)-days*86400000).toISOString().slice(0,10),previousTo=new Date(Date.parse(args.p_from)-86400000).toISOString().slice(0,10);
      return ok({current:summary(args.p_from,args.p_to,qa.reportSummary),...(args.p_compare?{previous:summary(previousFrom,previousTo,qa.reportPrevious)}:{})});
    }
    if(name==='tercis_client_quote_feed')return ok(window.__qa.invalidClientFeed?{unexpected:true}:window.__qa.clientFeed??[]);
    if(name==='tercis_client_quote')return ok(structuredClone((window.__qa.clientFeed??[]).find(row=>row.id===args.p_budget_id)??null));
    if(name==='tercis_client_quote_page'){
      const qa=window.__qa;if(qa.invalidClientFeed)return ok({unexpected:true});
      const rows=[...(qa.clientFeed??[])].sort((a,b)=>String(b.created_at??'').localeCompare(String(a.created_at??''))||b.id.localeCompare(a.id));
      const start=args.p_before_id?rows.findIndex(row=>row.id===args.p_before_id)+1:0;
      const items=rows.slice(start,start+Math.min(100,qa.clientPageSize??args.p_page_size));const more=start+items.length<rows.length;
      return ok({items,has_more:more,next:more?{id:items.at(-1).id,created_at:items.at(-1).created_at??null}:null});
    }
    if(name==='tercis_quote_history')return ok({events:window.__qa.histories?.[args.p_budget_id]??[],has_more:false});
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
    if(name==='tercis_budget_workspace_page'){
      const qa=window.__qa;
      if(qa.failWorkspace)return {data:null,error:{message:'Pesquisa temporariamente indisponível'}};
      if(qa.failWorkspaceMore&&args.p_after)return {data:null,error:{message:'Não foi possível carregar a página seguinte'}};
      const rows=(qa.workspaceBudgets??(qa.withBudgets?[quote('quote-a')]:[])).filter(b=>
        (!args.p_query||[b.ref,b.name,b.company?.name].join(' ').toLowerCase().includes(args.p_query.toLowerCase()))&&
        (!args.p_status||b.status===args.p_status)&&Boolean(b.archived_at)===args.p_archived&&
        (!args.p_company||(args.p_company==='none'?!b.company_id:b.company_id===args.p_company))&&
        (!args.p_assignee||(args.p_assignee==='none'?!b.assigned_to:b.assigned_to===args.p_assignee))&&
        (!args.p_date_from||b.date>=args.p_date_from)&&(!args.p_date_to||b.date<=args.p_date_to));
      const sorted=[...rows].sort((a,b)=>args.p_sort==='date_asc'?a.date.localeCompare(b.date):b.date.localeCompare(a.date)||a.id.localeCompare(b.id));
      const start=args.p_after?sorted.findIndex(row=>row.id===args.p_after.id)+1:0;
      const page=sorted.slice(start,start+(qa.workspacePageSize??100));
      const more=start+page.length<sorted.length;
      const value=ok({items:page.map(b=>({id:b.id})),total:rows.length,has_more:more,next:more?{id:page.at(-1).id,value:page.at(-1).date}:null});
      return qa.holdWorkspace?new Promise(resolve=>(qa.workspaceResolvers??=[]).push(()=>resolve(value))):value;
    }
    if(name==='tercis_dashboard_summary'){
      const qa=window.__qa;
      if(qa.failDashboard)return {data:null,error:{message:'Indicadores temporariamente indisponíveis'}};
      const rows=(qa.workspaceBudgets??[]).filter(b=>!b.archived_at&&!b.is_example),by_status={};
      rows.forEach(b=>by_status[b.status]=(by_status[b.status]??0)+1);
      const value=ok(qa.dashboardSummary??{quote_count:rows.length,pending_count:rows.length,approved_count:0,client_count:0,companies_count:0,quote_volume:rows.length*12.3,approval_count:by_status.pendente_aprovacao??0,expiring_count:0,by_status,recent:rows.slice(0,7).map(b=>({...b,amount:12.3}))});
      return qa.holdDashboard?new Promise(resolve=>(qa.dashboardResolvers??=[]).push(()=>resolve(value))):value;
    }
    if(name==='tercis_chat_contact_requests')return window.__qa.failContacts
      ?{data:null,error:{message:'Contact refresh failed'}}:ok([]);
    if(name==='tercis_chat_contacts')return ok(window.__qa.contacts);
    if(name==='tercis_conversation_previews')return ok(args.p_peers.map(peer=>({peer_id:peer,message:(window.__qa.directMessages??[])
      .filter(row=>(row.sender_id===actor&&row.recipient_id===peer)||(row.recipient_id===actor&&row.sender_id===peer))
      .sort((a,b)=>b.created_at.localeCompare(a.created_at)||b.id.localeCompare(a.id))[0]??null})));
    if(name==='tercis_catalog_summary')return ok({total:window.__qa.catalogItems.length,brands:[...new Set(window.__qa.catalogItems.map(item=>item.brand).filter(Boolean))],pending_prices:window.__qa.catalogItems.filter(item=>item.price_pending).length,verified_references:0});
    if(name==='tercis_company_duplicate_matches'){
      if(window.__qa.failDuplicateCheck)return {data:null,error:{message:'Lookup unavailable'}};
      const tax=value=>(value??'').toUpperCase().replace(/[^A-Z0-9]/g,'').replace(/^PT(?=\d{9}$)/,'');
      const email=value=>(value??'').trim().toLowerCase();
      return ok(window.__qa.companies.filter(company=>company.id!==args.p_exclude_id).map(company=>({...company,matched_tax:Boolean(tax(args.p_tax_id)&&tax(company.tax_id)===tax(args.p_tax_id)),matched_email:Boolean(email(args.p_email)&&email(company.email)===email(args.p_email))})).filter(company=>company.matched_tax||company.matched_email));
    }
    if(name==='tercis_company_merge_preview'){const qa=window.__qa,source=qa.companies.find(row=>row.id===args.p_source),target=qa.companies.find(row=>row.id===args.p_target);return ok({source,target,fingerprint:'review-proof',blocked_reasons:[],impact:{budgets:(qa.companyBudgets[source.id]??[]).length,contacts:(qa.companyContacts??[]).filter(row=>row.company_id===source.id).length,tasks:(qa.followups??[]).filter(row=>row.company_id===source.id).length}});}
    if(name==='tercis_merge_companies'){const qa=window.__qa,source=qa.companies.find(row=>row.id===args.p_source),target=qa.companies.find(row=>row.id===args.p_target);for(const [key,side]of Object.entries(args.p_choices)){if(side==='source')target[key]=source[key];}source.merged_into_id=target.id;source.active=false;for(const row of [...qa.companyContacts??[],...qa.followups??[]])if(row.company_id===source.id)row.company_id=target.id;qa.mergeReceipt={id:target.id,merged_source_id:source.id};return ok(qa.mergeReceipt);}
    if(name==='tercis_company_history_page'){const items=window.__qa.companyBudgets[args.p_company]??[];return ok({items:items.slice(args.p_page*10,(args.p_page+1)*10),total:items.length});}
    if(name==='tercis_save_company_contact'){const qa=window.__qa;const rows=qa.companyContacts??=[];let row=rows.find(row=>row.id===args.p_id);if(!row){row={id:'contact-'+rows.length,company_id:args.p_company,active:true};rows.push(row);}if(args.p_fields.is_primary)rows.filter(row=>row.company_id===args.p_company).forEach(row=>row.is_primary=false);Object.assign(row,args.p_fields,{updated_at:new Date().toISOString()});return ok(row.id);}
    if(name==='tercis_confirm_catalog_price'){const row=window.__qa.catalogItems.find(row=>row.id===args.p_item);row.price_updated_at=new Date().toISOString();row.price_review_version=(row.price_review_version??0)+1;return ok(row.id);}
    if(name==='tercis_catalog_price_history'){
      const value=ok([{old_cost:1,new_cost:2,new_supplier:'History '+args.p_item_id,changed_at:'2026-11-19T12:00:00Z'}]);
      return window.__qa.holdHistory?new Promise(resolve=>window.__qa.historyResolvers.push({id:args.p_item_id,finish:()=>resolve(value)})):value;
    }
    if(name==='tercis_platform_data_page'){window.__qa.platformReads++;return ok(window.__qa.platformData);}
    if(name==='tercis_catalog_exact_page'){
      const value=args.p_identifier.trim().toLowerCase(),all=window.__qa.catalogItems.filter(row=>[row.code,row.reference].some(v=>v?.trim().toLowerCase()===value)).sort((a,b)=>a.id.localeCompare(b.id));
      const after=args.p_after,rows=all.filter(row=>!after||row.id>after),items=rows.slice(0,args.p_page_size??100);
      return ok({items,total:all.length,snapshot:JSON.stringify(all),next:rows.length>items.length?items[items.length-1].id:null});
    }
    if(name==='tercis_catalog_page_v2'||name==='tercis_catalog_page_v3'||name==='tercis_catalog_page_v4'){
      let rows=window.__qa.catalogItems.filter(item=>(!args.p_brand||item.brand===args.p_brand)&&(!args.p_sector||item.sector===args.p_sector)&&(!args.p_category||item.category===args.p_category)&&(!args.p_supplier||(item.supplier??'').toLowerCase().includes(args.p_supplier.toLowerCase()))&&(!args.p_price_status||args.p_price_status==='all'||(args.p_price_status==='stale'?!item.price_pending&&(!item.price_updated_at||Date.parse(item.price_updated_at)<Date.now()-180*86400000):(args.p_price_status==='pending')===Boolean(item.price_pending)))&&(!args.p_updated_from||item.price_updated_at?.slice(0,10)>=args.p_updated_from)&&(!args.p_updated_to||item.price_updated_at?.slice(0,10)<=args.p_updated_to)&&(!args.p_query||[item.code,item.description,item.brand].join(' ').toLowerCase().includes(args.p_query.toLowerCase())));
      const compare=(a,b)=>a.code.localeCompare(b.code)||a.id.localeCompare(b.id);
      rows.sort(args.p_sort==='brand'?(a,b)=>a.brand.localeCompare(b.brand)||compare(a,b):args.p_sort==='recent'?(a,b)=>(b.price_updated_at??'').localeCompare(a.price_updated_at??'')||compare(a,b):compare);
      if(args.p_sort==='balanced'){
        const brands=[...new Set(rows.map(row=>row.brand))].sort();const groups=brands.map(brand=>rows.filter(row=>row.brand===brand));
        rows=Array.from({length:Math.max(0,...groups.map(group=>group.length))},(_,i)=>groups.flatMap(group=>group[i]?[group[i]]:[])).flat();
      }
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
