// Synthetic transport for the production React request workflow. SQL authorization
// is tested independently against the real migration in PGlite.
export function visualRpc(name,args,qa,profile){
 if(!name.startsWith('tercis_visual_')&&!['tercis_save_visual_request','tercis_read_visual_events','tercis_add_visual_comment','tercis_resolve_visual_comment','tercis_prepare_visual_asset','tercis_finish_visual_asset'].includes(name))return undefined;
 const ok=data=>Promise.resolve({data,error:null}),fail=message=>Promise.resolve({data:null,error:{message,code:'40001'}}),p=qa.operationsProfile??profile,staff=p.role!=='client',now=()=>new Date().toISOString();
 const all=qa.visualRequests??={},assets=qa.visualAssets??={},comments=qa.visualComments??=[],revisions=qa.visualRevisions??={};
 const view=r=>{const {working,...safe}=structuredClone(r);return {...safe,document:structuredClone(staff?working??r.document:r.published??r.original??r.document)};};
 if(name==='tercis_visual_notification_feed')return ok({items:[],total:0});
 if(name==='tercis_read_visual_events')return ok(null);
 if(name==='tercis_visual_requests'){const items=Object.values(all).filter(r=>r.organization_id===p.organization_id&&(r.owner_id===p.id||staff&&!['draft','demo'].includes(r.state))).map(r=>{const {document,working,original,published,...rest}=r;void document;void working;void original;void published;return rest;});return ok({items,has_more:false});}
 if(name==='tercis_visual_request')return all[args.p_id]?ok(view(all[args.p_id])):fail('Pedido indisponível');
 if(name==='tercis_visual_revisions')return ok(revisions[args.p_id]??[]);
 if(name==='tercis_save_visual_request'){
  if(qa.failVisualSave)return fail('Conflito de revisão. O rascunho local foi preservado.');
  let r=all[args.p_id];if(r&&r.version!==args.p_version)return fail('Conflito de revisão');
  if(!r)r=all[args.p_id]={id:args.p_id,organization_id:p.organization_id,company_id:staff?args.p_company_id:p.company_id,owner_id:p.id,owner_name:p.full_name,name:args.p_name,document:structuredClone(args.p_document),state:'draft',version:0,created_at:now(),updated_at:now(),original:null,published:null,budget_id:null,panel_id:null,technical_note:null,validated_by:null,validated_at:null};
  if(['draft','demo'].includes(r.state)){r.document=structuredClone(args.p_document);r.name=args.p_name;}else if(staff&&['save','review','publish'].includes(args.p_action))r.working=structuredClone(args.p_document);
  let kind;
  if(args.p_action==='demo')r.state='demo';
  if(args.p_action==='submit'){r.original=structuredClone(r.document);r.state='submitted';kind='request';}
  if(args.p_action==='review')r.state='review';
  if(args.p_action==='publish'){r.published=structuredClone(r.working);r.state='proposal';kind='proposal';}
  if(args.p_action==='visual_approve'){r.state='visual_approved';kind='visual_approval';}
  if(args.p_action==='technical_validate'){r.state='technical_validated';r.technical_note=args.p_reason;r.validated_by=p.id;r.validated_at=now();kind='technical_record';}
  r.version++;r.updated_at=now();if(kind){const rows=revisions[r.id]??=[];rows.push({id:crypto.randomUUID(),revision:rows.length+1,kind,document:structuredClone(r.published??r.original),actor_name:p.full_name,note:args.p_reason??'',created_at:now()});}return ok(view(r));
 }
 if(name==='tercis_visual_comments')return ok(comments.filter(c=>c.request_id===args.p_request&&(staff||c.visibility==='shared')));
 if(name==='tercis_add_visual_comment'){const id=crypto.randomUUID();comments.push({id,request_id:args.p_request,parent_id:args.p_parent,entity_id:args.p_entity,surface:args.p_surface,x:args.p_x,y:args.p_y,body:args.p_body,author_id:p.id,author_name:p.full_name,visibility:args.p_internal?'internal':'shared',resolved:false,resolved_by:null,created_at:now()});return ok({id,confirmed:true});}
 if(name==='tercis_resolve_visual_comment'){const row=comments.find(c=>c.id===args.p_id);if(row)row.resolved=args.p_resolved;return ok({id:args.p_id,resolved:args.p_resolved,confirmed:true});}
 if(name==='tercis_prepare_visual_asset'){assets[args.p_id]={id:args.p_id,name:args.p_name,path:p.organization_id+'/'+args.p_id,kind:args.p_kind,mime:args.p_mime,size:args.p_size,source:args.p_source,license:args.p_license,license_confirmed:args.p_confirmed};return ok({id:args.p_id,path:assets[args.p_id].path,confirmed:true});}
 if(name==='tercis_finish_visual_asset')return ok({id:args.p_id,ready:true,confirmed:true});
 if(name==='tercis_visual_asset')return assets[args.p_id]?ok(assets[args.p_id]):fail('Ficheiro indisponível');
 return fail('RPC visual desconhecida: '+name);
}
