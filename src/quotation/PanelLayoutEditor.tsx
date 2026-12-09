import {useEffect,useMemo,useRef,useState} from 'react';
import type {PointerEvent,KeyboardEvent} from 'react';
import type {BudgetItem,PanelLayout,PanelSpecification} from '../types';
import {Input,Checkbox} from '../components/Input';
import {PremiumSelect} from '../components/PremiumSelect';
import {FormField,FormGrid} from '../components/FormLayout';
import {Button} from '../components/Button';
import {emptyPanelLayout,outsidePanel,verifiedPanelDimensions} from './panelLayout';
import {PanelAutoLayout} from './PanelAutoLayout';
import {PanelDeviceFace,PanelPerspective} from './PanelPerspective';
import {inferPanelType,resolvePanelRender} from './panelVisual';

type Props={name:string;spec:PanelSpecification;lines:BudgetItem[];readOnly:boolean;onChange:(spec:Partial<PanelSpecification>)=>void;onInspect?:(id:string)=>void};
/** Geometry is private commercial metadata, not an electrical model. */
export function PanelLayoutEditor({name,spec,lines,readOnly,onChange,onInspect}:Props){
 const layout=spec.layout??emptyPanelLayout(),ready=verifiedPanelDimensions(spec),svg=useRef<SVGSVGElement>(null);
 const canvas=useRef<HTMLDivElement>(null),[available,setAvailable]=useState(600);
 useEffect(()=>{const node=canvas.current;if(!node)return;const measure=()=>{const css=getComputedStyle(node);setAvailable(Math.max(1,node.clientWidth-parseFloat(css.paddingLeft)-parseFloat(css.paddingRight)));};measure();const observer=new ResizeObserver(measure);observer.observe(node);return()=>observer.disconnect();},[ready]);
 const [zoom,setZoom]=useState(1),[selected,setSelected]=useState(''),[search,setSearch]=useState(''),[error,setError]=useState('');
 const [editingStructure,setEditingStructure]=useState('');
 const [autoOpen,setAutoOpen]=useState(false);
 const [viewMode,setViewMode]=useState<'front'|'perspective'>('front');
 const [kind,setKind]=useState('component'),[item,setItem]=useState(''),[label,setLabel]=useState('');
 const [form,setForm]=useState({x:'',y:'',width:'',height:'',source:'',verified:false});
 const drag=useRef<{id:string;point:{x:number;y:number};origin:{x:number;y:number};current:{x:number;y:number}}|null>(null);
 const [ghost,setGhost]=useState<{id:string;x:number;y:number}|null>(null);
 const matching=useMemo(()=>lines.filter(i=>[i.reference,i.code,i.description].join(' ').toLocaleLowerCase('pt-PT').includes(search.toLocaleLowerCase('pt-PT'))),[lines,search]);
 const matchingIds=new Set(matching.map(i=>i.id));
 const lineMap=new Map(lines.map(i=>[i.id,i]));
 const shown=Object.entries(layout.placements).filter(([id])=>matchingIds.has(id)).slice(0,200);
 const currentLine=lines.find(i=>i.id===selected),placement=layout.placements[selected];
 function commit(value:PanelLayout){if(!readOnly){onChange({layout:value});setError('');}}
 function apply(){
  try{
   const x=Number(form.x),y=Number(form.y),width=Number(form.width),height=Number(form.height);
   if(form.x===''||form.y===''||![x,y].every(n=>Number.isFinite(n)&&n>=0&&n<=1000000))throw Error('Indique X e Y válidos, em mm.');
   const measured=kind!=='component'||form.width!==''||form.height!=='';
   if(measured&&(![width,height].every(n=>Number.isFinite(n)&&n>0&&n<=1000000)||kind!=='zone'&&(!form.verified||!form.source.trim())))throw Error('Dimensões físicas exigem largura, altura, fonte e confirmação.');
   if(kind==='zone'){
    if(!spec.zones?.some(z=>z.id===item))throw Error('Escolha uma zona deste quadro.');
    onChange({zones:spec.zones.map(z=>z.id===item?{...z,bounds:{x,y,width,height}}:z)});setError('');
   }else if(kind==='component'){
    if(!lines.some(i=>i.id===item))throw Error('Escolha um artigo deste quadro.');
    const p={x,y,...(measured?{width,height,source:form.source.trim(),verified:true}:{})};commit({...layout,placements:{...layout.placements,[item]:p}});setSelected(item);
   }else if(kind==='plate')commit({...layout,plate:{x,y,width,height,source:form.source.trim(),verified:true}});
   else {if(!label.trim())throw Error('Indique a identificação do trilho ou calha.');if(!editingStructure&&layout.structures.length>=100)throw Error('Use até 100 trilhos/calhas.');const r={id:editingStructure||crypto.randomUUID(),kind:kind as 'rail'|'duct',label:label.trim(),x,y,width,height,source:form.source.trim(),verified:true};commit({...layout,structures:editingStructure?layout.structures.map(old=>old.id===editingStructure?r:old):[...layout.structures,r]});setEditingStructure('');}
  }catch(cause){setError((cause as Error).message);}
 }
 function point(e:PointerEvent){const matrix=svg.current?.getScreenCTM();if(!matrix)return {x:0,y:0};const p=new DOMPoint(e.clientX,e.clientY).matrixTransform(matrix.inverse());return {x:p.x,y:p.y};}
 function move(id:string,x:number,y:number){const p=layout.placements[id];if(!p||readOnly)return;commit({...layout,placements:{...layout.placements,[id]:{...p,x:Math.round(Math.max(0,Math.min(x,1000000))*1000)/1000,y:Math.round(Math.max(0,Math.min(y,1000000))*1000)/1000}}});}
 function start(e:PointerEvent<SVGGElement>,id:string){setSelected(id);if(readOnly||!ready||e.button!==0)return;e.preventDefault();e.currentTarget.setPointerCapture(e.pointerId);const origin=layout.placements[id];drag.current={id,origin,point:point(e),current:origin};}
 function moving(e:PointerEvent<SVGGElement>){const d=drag.current;if(!d)return;const p=point(e);d.current={x:Math.max(0,d.origin.x+p.x-d.point.x),y:Math.max(0,d.origin.y+p.y-d.point.y)};setGhost({id:d.id,...d.current});}
 function finish(e:PointerEvent<SVGGElement>){const d=drag.current;if(!d)return;drag.current=null;setGhost(null);if(e.currentTarget.hasPointerCapture(e.pointerId))e.currentTarget.releasePointerCapture(e.pointerId);move(d.id,d.current.x,d.current.y);}
 function key(e:KeyboardEvent<SVGGElement>,id:string){setSelected(id);if(readOnly)return;const p=layout.placements[id],step=e.shiftKey?10:1;const dx=e.key==='ArrowRight'?step:e.key==='ArrowLeft'?-step:0,dy=e.key==='ArrowDown'?step:e.key==='ArrowUp'?-step:0;if(dx||dy){e.preventDefault();move(id,p.x+dx,p.y+dy);}if(e.key==='Delete'){e.preventDefault();commit({...layout,placements:Object.fromEntries(Object.entries(layout.placements).filter(([k])=>k!==id))});}}
 const overflow=[...(spec.zones??[]).flatMap(z=>z.bounds?[z.bounds]:[]),...(layout.plate?[layout.plate]:[]),...layout.structures,...Object.values(layout.placements).filter(p=>p.width&&p.height).map(p=>({...p,width:p.width!,height:p.height!}))].filter(r=>outsidePanel(r,spec)).length;
 return <details className="panel-visual-editor"><summary>Organização visual do quadro <span>{Object.keys(layout.placements).length} artigos posicionados</span></summary>
  <p>Esquema comercial simplificado. Não verifica encaixe, compatibilidade, proteção, dissipação ou conformidade. Cada símbolo corresponde à linha completa da BOM, não a uma verificação de ocupação.</p>
  <FormGrid><FormField label="Fonte das dimensões do armário" size="lg"><Input disabled={readOnly} maxLength={240} placeholder="Documento ou medição verificada" value={spec.dimensions_source??''} onChange={e=>onChange({dimensions_source:e.target.value,dimensions_verified:false})}/></FormField><label className="panel-verification"><Checkbox disabled={readOnly||!spec.width||!spec.height||!spec.dimensions_source?.trim()} checked={spec.dimensions_verified===true} onChange={e=>onChange({dimensions_verified:e.target.checked})}/> Confirmei as dimensões na fonte indicada</label></FormGrid>
  {!readOnly&&<Button variant="primary" disabled={!ready||!lines.length} onClick={()=>setAutoOpen(true)}>Montar quadro automaticamente</Button>}
  {autoOpen&&<PanelAutoLayout spec={spec} lines={lines} onClose={()=>setAutoOpen(false)} onApply={patch=>{onChange(patch);setSelected('');}}/>}
  {error&&<p role="alert" className="qs-danger">{error}</p>}
  {!ready?<p className="panel-visual-placeholder">Confirme largura, altura e fonte do armário para ativar a representação interativa. A organização guardada é preservada.</p>:<>
   <div className="qs-toolbar"><Button size="sm" aria-pressed={viewMode==='front'} variant={viewMode==='front'?'primary':'secondary'} onClick={()=>setViewMode('front')}>Vista frontal</Button><Button size="sm" aria-pressed={viewMode==='perspective'} variant={viewMode==='perspective'?'primary':'secondary'} onClick={()=>setViewMode('perspective')}>Vista 2.5D</Button><Button size="sm" disabled={viewMode==='perspective'||zoom<=.5} onClick={()=>setZoom(n=>Math.max(.5,n-.25))}>Reduzir zoom</Button><output aria-label="Zoom do quadro">{Math.round(zoom*100)}%</output><Button size="sm" disabled={viewMode==='perspective'||zoom>=3} onClick={()=>setZoom(n=>Math.min(3,n+.25))}>Ampliar zoom</Button><Button size="sm" disabled={viewMode==='perspective'} onClick={()=>setZoom(1)}>Ajustar vista</Button></div>
   {overflow>0&&<p role="status" className="qs-danger">{overflow} elementos ultrapassam os limites declarados. Reveja a organização; as posições não foram alteradas automaticamente.</p>}
   <div ref={canvas} className="panel-visual-scroll" role="region" aria-label="Área de configuração visual" tabIndex={0}>
    {viewMode==='perspective'?<PanelPerspective spec={spec} layout={layout} lines={matching} selected={selected} onSelect={setSelected}/>:<svg ref={svg} viewBox={`0 0 ${spec.width} ${spec.height}`} style={{width:Math.min(available,480*(spec.width!/spec.height!))*zoom,maxWidth:'none',height:Math.min(480,available/(spec.width!/spec.height!))*zoom}} role="group" aria-label={'Organização visual de '+name}>
     <rect className="panel-cabinet" x="0" y="0" width={spec.width} height={spec.height}/>
     {spec.zones?.map((z,i,list)=>{const r=z.bounds??{x:0,y:spec.height!*i/list.length,width:spec.width!,height:spec.height!/list.length};return <g className="panel-region" key={z.id}><rect {...r}/><text x={r.x+8} y={r.y+20} fontSize={Math.max(9,spec.height!/50)}>{z.name}</text></g>;})}
     {layout.plate&&<rect className={'panel-plate '+(outsidePanel(layout.plate,spec)?'is-outside':'')} x={layout.plate.x} y={layout.plate.y} width={layout.plate.width} height={layout.plate.height}><title>Chapa de montagem · {layout.plate.source}</title></rect>}
     {layout.structures.map(r=><g key={r.id} className={'panel-structure '+r.kind+(outsidePanel(r,spec)?' is-outside':'')}><rect x={r.x} y={r.y} width={r.width} height={r.height}/><text x={r.x+4} y={r.y+Math.min(r.height/2,18)} fontSize={Math.max(8,spec.height!/60)}>{r.label}</text></g>)}
     {shown.map(([id,p])=>{const line=lineMap.get(id)!,pos=ghost?.id===id?ghost:p,w=p.width??spec.width!/30,h=p.height??spec.height!/35,font=Math.max(8,spec.height!/65),characters=Math.floor((w-6)/(font*.6));return <g key={id} role="button" tabIndex={0} aria-label={'Selecionar '+(line.reference||line.code||line.description)} aria-pressed={selected===id} className={'panel-component '+(selected===id?'is-selected ':'')+(!p.width?'is-symbol':'')+(outsidePanel({x:pos.x,y:pos.y,width:w,height:h},spec)?' is-outside':'')} transform={`translate(${pos.x} ${pos.y})`} onClick={()=>setSelected(id)} onPointerDown={e=>start(e,id)} onPointerMove={moving} onPointerUp={finish} onPointerCancel={()=>{drag.current=null;setGhost(null);}} onKeyDown={e=>key(e,id)}><title>{line.description} · {line.quantity} {line.unit||'un'}{p.source?' · '+p.source:' · Símbolo sem dimensões verificadas'}</title><rect width={w} height={h}/>{p.width&&p.height&&<PanelDeviceFace asset={resolvePanelRender(inferPanelType(line),p.width).key} width={w} height={h}/>}<rect className="panel-device-outline" width={w} height={h}/>{characters>=4&&<text x="3" y={Math.min(h/2,18)} fontSize={font}>{(line.reference||line.code||'Artigo').slice(0,characters)}</text>}</g>;})}
    </svg>}
   </div><p>{shown.length} de {Object.keys(layout.placements).length} posições apresentadas. Use a pesquisa para conjuntos extensos. Na vista frontal, setas movem 1 mm, Shift + seta 10 mm; Delete retira apenas a posição visual. A vista 2.5D é de consulta.</p>
  </>}
  <Input aria-label="Pesquisar componentes para o desenho" value={search} onChange={e=>setSearch(e.target.value)} placeholder="Pesquisar na BOM deste quadro"/>
  <fieldset disabled={readOnly}><FormGrid>
   <FormField label="Elemento visual"><PremiumSelect value={kind} onChange={e=>{setKind(e.target.value);setEditingStructure('');setItem('');setForm({x:'',y:'',width:'',height:'',source:'',verified:false});}}><option value="component">Componente da BOM</option><option value="zone">Zona comercial</option><option value="plate">Chapa de montagem</option><option value="rail">Trilho DIN</option><option value="duct">Calha</option></PremiumSelect></FormField>
   {kind==='zone'?<FormField label="Zona a organizar" size="lg"><PremiumSelect value={item} onChange={e=>{setItem(e.target.value);const r=spec.zones?.find(z=>z.id===e.target.value)?.bounds;setForm({x:r?String(r.x):'',y:r?String(r.y):'',width:r?String(r.width):'',height:r?String(r.height):'',source:'',verified:false});}}><option value="">Escolher zona</option>{spec.zones?.map(z=><option key={z.id} value={z.id}>{z.name}</option>)}</PremiumSelect></FormField>:kind==='component'?<FormField label="Componente a posicionar" size="lg"><PremiumSelect value={item} onChange={e=>{setItem(e.target.value);const p=layout.placements[e.target.value];if(p)setForm({x:String(p.x),y:String(p.y),width:p.width==null?'':String(p.width),height:p.height==null?'':String(p.height),source:p.source??'',verified:p.verified===true});else setForm({x:'',y:'',width:'',height:'',source:'',verified:false});}}><option value="">Escolher artigo</option>{matching.slice(0,100).map(i=><option key={i.id} value={i.id}>{i.reference||i.code} · {i.description}</option>)}</PremiumSelect></FormField>:kind!=='plate'&&<FormField label="Identificação do elemento"><Input maxLength={120} value={label} onChange={e=>setLabel(e.target.value)}/></FormField>}
   {(['x','y','width','height'] as const).map(k=><FormField key={k} label={{x:'Posição X (mm)',y:'Posição Y (mm)',width:'Largura visual (mm)',height:'Altura visual (mm)'}[k]} size="sm"><Input type="number" min="0" max="1000000" step="0.001" value={form[k]} onChange={e=>setForm({...form,[k]:e.target.value,...(k==='width'||k==='height'?{verified:false}:{})})}/></FormField>)}
   {kind!=='zone'&&<><FormField label="Fonte das dimensões do elemento" size="lg"><Input value={form.source} maxLength={240} onChange={e=>setForm({...form,source:e.target.value,verified:false})}/></FormField><label className="panel-verification"><Checkbox checked={form.verified} onChange={e=>setForm({...form,verified:e.target.checked})}/> Dimensões verificadas na fonte</label></>}
  </FormGrid><p>Sem largura e altura, um componente é representado apenas por um símbolo, sem escala física. As zonas são regiões comerciais, sem validação de segregação elétrica. Trilhos e calhas não criam custos; associe os materiais reais pela BOM.</p><Button size="sm" onClick={apply}>Guardar posição visual</Button></fieldset>
  {currentLine&&placement&&<aside className="panel-selected-component"><h4>{currentLine.reference||currentLine.code} · {currentLine.description}</h4><p>Marca: {currentLine.brand||'Não indicada'} · referência: {currentLine.reference||currentLine.code||'Não indicada'} · {currentLine.quantity} {currentLine.unit||'un'} · {currentLine.category||'Sem categoria'}</p><p>{placement.width?`${placement.width} × ${placement.height} mm · ${placement.source}`:'Símbolo sem dimensões físicas verificadas.'}</p><Button size="sm" onClick={()=>onInspect?.(selected)}>Consultar ficha exata do catálogo</Button><Button size="sm" disabled={readOnly} onClick={()=>{setKind('component');setItem(selected);setForm({x:String(placement.x),y:String(placement.y),width:placement.width==null?'':String(placement.width),height:placement.height==null?'':String(placement.height),source:placement.source??'',verified:placement.verified===true});}}>Editar posição selecionada</Button><Button size="sm" disabled={readOnly} onClick={()=>commit({...layout,placements:Object.fromEntries(Object.entries(layout.placements).filter(([id])=>id!==selected))})}>Retirar do desenho</Button></aside>}
  {(layout.plate||layout.structures.length>0)&&<details><summary>Chapa, trilhos e calhas</summary>{layout.plate&&<div className="panel-element-row"><span>Chapa · {layout.plate.width} × {layout.plate.height} mm</span><Button size="sm" disabled={readOnly} onClick={()=>{const next={...layout};delete next.plate;commit(next);}}>Remover chapa</Button></div>}{layout.structures.map(r=><div key={r.id} className="panel-element-row"><span>{r.label} · {r.width} × {r.height} mm · X {r.x}, Y {r.y}</span><Button size="sm" disabled={readOnly} onClick={()=>{setKind(r.kind);setEditingStructure(r.id);setLabel(r.label);setForm({x:String(r.x),y:String(r.y),width:String(r.width),height:String(r.height),source:r.source,verified:r.verified});}}>Editar medidas</Button><Button size="sm" disabled={readOnly} onClick={()=>commit({...layout,structures:layout.structures.filter(s=>s.id!==r.id)})}>Remover {r.label}</Button></div>)}</details>}
 </details>;
}
