import {useState} from 'react';
import type {BudgetItem,PanelSpecification} from '../types';
import {Button} from '../components/Button';
import {Input,Checkbox} from '../components/Input';
import {PremiumSelect} from '../components/PremiumSelect';
import {WorkspaceDialog} from '../components/WorkspaceDialog';
import {buildPanelPlan,normalizePanelComponent,inferPanelType,componentLabels,mountLabels,zoneLabels} from './panelVisual';
import type {TechnicalInput,PanelComponentType,MountType,PanelPlan} from './panelVisual';
import {csvRows} from '../lib/catalogCsv';

type Props={spec:PanelSpecification;lines:BudgetItem[];onClose:()=>void;onApply:(patch:Partial<PanelSpecification>)=>void};
const number=(s:string)=>s.trim()===''?null:Number(s.replace(',','.'));
const blank=(line:BudgetItem):TechnicalInput=>({widthMm:null,heightMm:null,depthMm:null,source:'',mountType:'unknown',type:inferPanelType(line)});
export function PanelAutoLayout({spec,lines,onClose,onApply}:Props){
 const [inputs,setInputs]=useState<Record<string,TechnicalInput>>({});
 const [plate,setPlate]=useState({x:'',y:'',width:'',height:'',rail:'35',duct:'40',gap:'10',source:''});
 const [confirmed,setConfirmed]=useState(false),[replace,setReplace]=useState(false),[error,setError]=useState(''),[plan,setPlan]=useState<PanelPlan|null>(null);
 const [page,setPage]=useState(0);
 const physical=lines.filter(l=>l.id);
 function edit(id:string,line:BudgetItem,patch:Partial<TechnicalInput>){setInputs(old=>({...old,[id]:{...(old[id]??blank(line)),...patch}}));setPlan(null);setConfirmed(false);}
 function generate(){
  try{
   if(!confirmed||!spec.dimensions_verified||!spec.width||!spec.height||!spec.dimensions_source)throw Error('Confirme as medidas e fontes antes de gerar.');
   const x=number(plate.x),y=number(plate.y),width=number(plate.width),height=number(plate.height);
   if(x===null||y===null||width===null||height===null)throw Error('Preencha a posição e dimensões da chapa.');
   const next=buildPanelPlan(physical.map(line=>normalizePanelComponent(line,spec.quantity??1,inputs[line.id!]??blank(line))),{container:{widthMm:spec.width,heightMm:spec.height,depthMm:spec.depth??null,plate:{x,y,width,height},source:plate.source},railHeightMm:Number(plate.rail),ductWidthMm:Number(plate.duct),gapMm:Number(plate.gap),structureSource:plate.source},()=>crypto.randomUUID());
   setPlan(next);setError('');
  }catch(e){setError(e instanceof Error?e.message:'Não foi possível gerar.');setPlan(null);}
 }
 async function importFile(file:File){
  try{
   if(file.size>512000)throw Error('Use um CSV até 500 KB.');
   const raw=(await file.text()).replace(/^\uFEFF/,'');const rows=csvRows(raw,';');
   if(rows[0]?.join(';')!=='id;largura_mm;altura_mm;profundidade_mm;montagem;fonte')throw Error('Cabeçalho inválido. Use o modelo CSV.');
   if(rows.length>5001)throw Error('Limite de 5000 linhas.');
   const map=new Map(physical.map(l=>[l.id!,l])),next:Record<string,TechnicalInput>={};for(const row of rows.slice(1)){
    const [id,w,h,d,mount,source]=row,line=map.get(id);
    if(row.length!==6||!line||next[id]||!Object.prototype.hasOwnProperty.call(mountLabels,mount)||!source?.trim())throw Error('Linha inválida ou artigo não pertencente ao quadro: '+id);
    next[id]={...blank(line),widthMm:number(w),heightMm:number(h),depthMm:number(d),mountType:mount as MountType,source};
   }
   setInputs(old=>({...old,...next}));setPlan(null);setConfirmed(false);setError('');
  }catch(e){setError(e instanceof Error?e.message:'Importação inválida.');}
 }
 function download(){
  const quote=(s:string)=>'"'+s.replace(/"/g,'""')+'"';
  const csv=['id;largura_mm;altura_mm;profundidade_mm;montagem;fonte',...physical.map(l=>[quote(l.id!),'','','','unknown',''].join(';'))].join('\n');
  const url=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}));const a=document.createElement('a');a.href=url;a.download='tercis-dimensoes.csv';a.click();URL.revokeObjectURL(url);
 }
 function apply(){
  if(!plan||!confirmed||!replace&&spec.layout&&(Object.keys(spec.layout.placements).length||spec.layout.structures.length||spec.layout.plate))return;
  const zones=plan.zones.map(z=>({id:crypto.randomUUID(),name:zoneLabels[z.kind],kind:z.kind,bounds:z.bounds}));
  const item_zones=Object.fromEntries(plan.zones.flatMap((z,i)=>z.lineIds.map(id=>[id,zones[i].id])));
  onApply({layout:plan.layout,zones,item_zones});onClose();
 }
 return <WorkspaceDialog open title="Montagem automática do quadro" size="wide" onClose={onClose} description="Importe dimensões técnicas da BOM. A montagem é uma proposta geométrica, não uma validação elétrica." footer={<><Button onClick={onClose}>Cancelar</Button><Button onClick={generate}>Pré-visualizar organização</Button><Button variant="primary" disabled={!plan||!plan.items.length||!confirmed||(!replace&&Boolean(spec.layout&&(Object.keys(spec.layout.placements).length||spec.layout.structures.length||spec.layout.plate)))} onClick={apply}>Aplicar organização</Button></>}>
  <p>Caixa: {spec.width??'—'} × {spec.height??'—'} mm · {spec.quantity??1} quadro(s). Quantidades comerciais não são alteradas.</p>
  <div className="panel-auto-fields">{(Object.keys(plate) as (keyof typeof plate)[]).map(k=><label key={k}>{({x:'Chapa X (mm)',y:'Chapa Y (mm)',width:'Largura chapa (mm)',height:'Altura chapa (mm)',rail:'Altura carril (mm)',duct:'Largura calha (mm)',gap:'Folga de desenho (mm)',source:'Fonte das medidas da chapa e estruturas'})[k]}<Input value={plate[k]} onChange={e=>{setPlate(old=>({...old,[k]:e.target.value}));setConfirmed(false);setPlan(null);}}/></label>)}</div>
  <div className="qs-toolbar"><Button onClick={download}>Descarregar modelo CSV</Button><label>Importar dimensões CSV<input type="file" accept=".csv,text/csv" onChange={e=>{const f=e.target.files?.[0];if(f)void importFile(f);e.target.value='';}}/></label></div>
  <div className="qs-table-scroll"><table className="qs-panel-materials"><thead><tr><th>Artigo</th><th>Categoria</th><th> L × A × P (mm)</th><th>Montagem</th><th>Fonte</th></tr></thead><tbody>{physical.slice(page*50,page*50+50).map(line=>{const id=line.id!,v=inputs[id]??blank(line);return <tr key={id}><td>{line.reference||line.code||line.description} · {line.quantity}</td><td><PremiumSelect aria-label={'Tipo '+id} value={v.type} onChange={e=>edit(id,line,{type:e.target.value as PanelComponentType})}>{Object.entries(componentLabels).map(([k,label])=><option key={k} value={k}>{label}</option>)}</PremiumSelect></td><td><div className="panel-auto-measures">{(['widthMm','heightMm','depthMm'] as const).map(k=><Input key={k} aria-label={k+' '+id} type="number" min="0" value={v[k]??''} onChange={e=>edit(id,line,{[k]:number(e.target.value)})}/>)}</div></td><td><PremiumSelect aria-label={'Montagem '+id} value={v.mountType} onChange={e=>edit(id,line,{mountType:e.target.value as MountType})}>{Object.entries(mountLabels).map(([k,label])=><option key={k} value={k}>{label}</option>)}</PremiumSelect></td><td><Input aria-label={'Fonte '+id} value={v.source} maxLength={240} onChange={e=>edit(id,line,{source:e.target.value})}/></td></tr>;})}</tbody></table></div>
  <div className="qs-toolbar"><Button disabled={!page} onClick={()=>setPage(p=>p-1)}>Anterior</Button><span>{page+1} / {Math.max(1,Math.ceil(physical.length/50))}</span><Button disabled={(page+1)*50>=physical.length} onClick={()=>setPage(p=>p+1)}>Seguinte</Button></div>
  <label className="panel-verification"><Checkbox checked={confirmed} onChange={e=>{setConfirmed(e.target.checked);setPlan(null);}}/> Confirmei as dimensões, fontes e montagem indicadas.</label>
  <label className="panel-verification"><Checkbox checked={replace} onChange={e=>setReplace(e.target.checked)}/> Autorizar substituição das posições, estruturas e zonas existentes.</label>
  {error&&<p role="alert">{error}</p>}
  {plan&&<div role="status"><strong>{plan.items.length} unidades posicionadas · {plan.layout.structures.length} estruturas · {plan.unplaced.length} linhas por posicionar</strong>{plan.unplaced.slice(0,100).map(u=><p key={u.id}>{u.reference}: {u.reason}</p>)}</div>}
 </WorkspaceDialog>;
}
