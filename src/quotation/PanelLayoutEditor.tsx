import {useEffect,useMemo,useRef,useState} from 'react';
import type {BudgetItem,PanelSpecification} from '../types';
import {Input,Checkbox} from '../components/Input';
import {PremiumSelect} from '../components/PremiumSelect';
import {FormField,FormGrid} from '../components/FormLayout';
import {Button} from '../components/Button';
import {emptyPanelLayout,outsidePanel,verifiedPanelDimensions} from './panelLayout';
import {usePanelCommands} from './usePanelCommands';
import {PanelCanvasWorkspace} from './PanelCanvasWorkspace';

type Props={name:string;spec:PanelSpecification;lines:BudgetItem[];readOnly:boolean;showCosts?:boolean;revision?:number;onChange:(spec:Partial<PanelSpecification>)=>void;onInspect?:(id:string)=>void};
/** Geometry is private commercial metadata, not an electrical model. */
export function PanelLayoutEditor({name,spec,lines,readOnly,showCosts=false,revision,onChange,onInspect}:Props){
 const layout=spec.layout??emptyPanelLayout(),ready=verifiedPanelDimensions(spec);
 const canvas=useRef<HTMLDivElement>(null),[available,setAvailable]=useState(600);
 useEffect(()=>{const node=canvas.current;if(!node)return;const measure=()=>{const css=getComputedStyle(node);setAvailable(Math.max(1,node.clientWidth-parseFloat(css.paddingLeft)-parseFloat(css.paddingRight)));};measure();const observer=new ResizeObserver(measure);observer.observe(node);return()=>observer.disconnect();},[ready]);
 const [selected,setSelected]=useState(''),[search,setSearch]=useState(''),[error,setError]=useState('');
 const [editingStructure,setEditingStructure]=useState('');
 const [kind,setKind]=useState('component'),[item,setItem]=useState(''),[label,setLabel]=useState('');
 const [form,setForm]=useState({x:'',y:'',width:'',height:'',source:'',verified:false});
 const matching=useMemo(()=>lines.filter(i=>[i.reference,i.code,i.description].join(' ').toLocaleLowerCase('pt-PT').includes(search.toLocaleLowerCase('pt-PT'))),[lines,search]);
 const currentLine=lines.find(i=>i.id===selected),placement=layout.placements[selected];
 const commands=usePanelCommands(layout,spec,lines,revision,readOnly,onChange,setError);
 const commit=commands.commit;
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
 const overflow=[...(spec.zones??[]).flatMap(z=>z.bounds?[z.bounds]:[]),...(layout.plate?[layout.plate]:[]),...layout.structures,...Object.values(layout.placements).filter(p=>p.width&&p.height).map(p=>({...p,width:p.width!,height:p.height!}))].filter(r=>outsidePanel(r,spec)).length;
 return <details className="panel-visual-editor"><summary>Organização visual 2D <span>{Object.keys(layout.placements).length} artigos posicionados</span></summary>
  <p>Esquema comercial simplificado. Não verifica encaixe, compatibilidade, proteção, dissipação ou conformidade. Cada símbolo corresponde à linha completa da BOM, não a uma verificação de ocupação.</p>
  <FormGrid><FormField label="Fonte das dimensões do armário" size="lg"><Input disabled={readOnly} maxLength={240} placeholder="Documento ou medição verificada" value={spec.dimensions_source??''} onChange={e=>onChange({dimensions_source:e.target.value,dimensions_verified:false})}/></FormField><label className="panel-verification"><Checkbox disabled={readOnly||!spec.width||!spec.height||!spec.dimensions_source?.trim()} checked={spec.dimensions_verified===true} onChange={e=>onChange({dimensions_verified:e.target.checked})}/> Confirmei as dimensões na fonte indicada</label></FormGrid>
  {error&&<p role="alert" className="qs-danger">{error}</p>}
  {!ready?<p className="panel-visual-placeholder">Confirme largura, altura e fonte do armário para ativar a representação interativa. A organização guardada é preservada.</p>:<div ref={canvas}>
   {overflow>0&&<p role="status" className="qs-danger">{overflow} elementos ultrapassam os limites declarados. Reveja a organização; as posições não foram alteradas automaticamente.</p>}
   <PanelCanvasWorkspace query={search} onQueryChange={setSearch} name={name} spec={spec} layout={layout} lines={lines} readOnly={readOnly} showCosts={showCosts} available={available} {...commands} onError={setError} onSelect={setSelected} onInspect={onInspect}/>
  </div>}
  <fieldset disabled={readOnly}><FormGrid>
   <FormField label="Elemento visual"><PremiumSelect value={kind} onChange={e=>{setKind(e.target.value);setEditingStructure('');setItem('');setForm({x:'',y:'',width:'',height:'',source:'',verified:false});}}><option value="component">Componente da BOM</option><option value="zone">Zona comercial</option><option value="plate">Chapa de montagem</option><option value="rail">Trilho DIN</option><option value="duct">Calha</option></PremiumSelect></FormField>
   {kind==='zone'?<FormField label="Zona a organizar" size="lg"><PremiumSelect value={item} onChange={e=>{setItem(e.target.value);const r=spec.zones?.find(z=>z.id===e.target.value)?.bounds;setForm({x:r?String(r.x):'',y:r?String(r.y):'',width:r?String(r.width):'',height:r?String(r.height):'',source:'',verified:false});}}><option value="">Escolher zona</option>{spec.zones?.map(z=><option key={z.id} value={z.id}>{z.name}</option>)}</PremiumSelect></FormField>:kind==='component'?<FormField label="Componente a posicionar" size="lg"><PremiumSelect value={item} onChange={e=>{setItem(e.target.value);const p=layout.placements[e.target.value];if(p)setForm({x:String(p.x),y:String(p.y),width:p.width==null?'':String(p.width),height:p.height==null?'':String(p.height),source:p.source??'',verified:p.verified===true});else setForm({x:'',y:'',width:'',height:'',source:'',verified:false});}}><option value="">Escolher artigo</option>{matching.slice(0,100).map(i=><option key={i.id} value={i.id}>{i.reference||i.code} · {i.description}</option>)}</PremiumSelect></FormField>:kind!=='plate'&&<FormField label="Identificação do elemento"><Input maxLength={120} value={label} onChange={e=>setLabel(e.target.value)}/></FormField>}
   {(['x','y','width','height'] as const).map(k=><FormField key={k} label={{x:'Posição X (mm)',y:'Posição Y (mm)',width:'Largura visual (mm)',height:'Altura visual (mm)'}[k]} size="sm"><Input type="number" min="0" max="1000000" step="0.001" value={form[k]} onChange={e=>setForm({...form,[k]:e.target.value,...(k==='width'||k==='height'?{verified:false}:{})})}/></FormField>)}
   {kind!=='zone'&&<><FormField label="Fonte das dimensões do elemento" size="lg"><Input value={form.source} maxLength={240} onChange={e=>setForm({...form,source:e.target.value,verified:false})}/></FormField><label className="panel-verification"><Checkbox checked={form.verified} onChange={e=>setForm({...form,verified:e.target.checked})}/> Dimensões verificadas na fonte</label></>}
  </FormGrid><p>Sem largura e altura, um componente é representado apenas por um símbolo, sem escala física. As zonas são regiões comerciais, sem validação de segregação elétrica. Trilhos e calhas não criam custos; associe os materiais reais pela BOM.</p><Button size="sm" onClick={apply}>Guardar posição visual</Button></fieldset>
  {currentLine&&placement&&<aside className="panel-selected-component"><h4>{currentLine.reference||currentLine.code} · {currentLine.description}</h4><p>Marca: {currentLine.brand||'Não indicada'} · referência: {currentLine.reference||currentLine.code||'Não indicada'} · {currentLine.quantity} {currentLine.unit||'un'} · {currentLine.category||'Sem categoria'}</p><p>{placement.width?`${placement.width} × ${placement.height} mm · ${placement.source}`:'Símbolo sem dimensões físicas verificadas.'}</p><Button size="sm" disabled={readOnly} onClick={()=>{setKind('component');setItem(selected);setForm({x:String(placement.x),y:String(placement.y),width:placement.width==null?'':String(placement.width),height:placement.height==null?'':String(placement.height),source:placement.source??'',verified:placement.verified===true});}}>Editar posição selecionada</Button></aside>}
  {(layout.plate||layout.structures.length>0)&&<details><summary>Chapa, trilhos e calhas</summary>{layout.plate&&<div className="panel-element-row"><span>Chapa · {layout.plate.width} × {layout.plate.height} mm</span><Button size="sm" disabled={readOnly} onClick={()=>{const next={...layout};delete next.plate;commit(next);}}>Remover chapa</Button></div>}{layout.structures.map(r=><div key={r.id} className="panel-element-row"><span>{r.label} · {r.width} × {r.height} mm · X {r.x}, Y {r.y}</span><Button size="sm" disabled={readOnly} onClick={()=>{setKind(r.kind);setEditingStructure(r.id);setLabel(r.label);setForm({x:String(r.x),y:String(r.y),width:String(r.width),height:String(r.height),source:r.source,verified:r.verified});}}>Editar medidas</Button><Button size="sm" disabled={readOnly} onClick={()=>commit({...layout,structures:layout.structures.filter(s=>s.id!==r.id)})}>Remover {r.label}</Button></div>)}</details>}
 </details>;
}
