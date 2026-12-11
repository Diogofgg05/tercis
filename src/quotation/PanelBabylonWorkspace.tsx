import {useState} from 'react';
import {Button} from '../components/Button';
import {Input,Checkbox} from '../components/Input';
import type {BudgetItem,PanelLayout,PanelSpecification} from '../types';
import {PanelCadShell} from './PanelCadShell';
import {PanelBabylonViewport} from './PanelBabylonViewport';
import {emptyPanelLayout} from './panelLayout';
import {assignCadSurface,structurePresets,makeStructure,isDoorLine,boundedPosition} from './panelCadSteps';
import type {CadStep,StructurePreset} from './panelCadSteps';
import {cabinetSize,assemblyBounds,moveStructure,rotateStructure,resizeStructure,structureAxis,overlap} from './panelBabylonGeometry';
import {inferPanelType,isPhysicalUnit,resolvePanelRender} from './panelVisual';
import {deviceArtworkUri} from './panelDeviceArtwork';
import {importBabylonCad} from './panelBabylonImport';
import type {BabylonCadModels} from './panelBabylonImport';
import {modelKey} from './panelCadImport';
import './panel-cad.css';
type Props={name:string;spec:PanelSpecification;lines:BudgetItem[];readOnly:boolean;onChange:(patch:Partial<PanelSpecification>)=>void;onClose:()=>void;onImport?:()=>void;onCatalog?:()=>void};
export function PanelBabylonWorkspace({name,spec,lines,readOnly,onChange,onClose,onImport,onCatalog}:Props){
 const [step,setStep]=useState<CadStep>('door'),[selected,setSelected]=useState(''),[length,setLength]=useState(300),[vertical,setVertical]=useState(false),[snap,setSnap]=useState(true),[angle,setAngle]=useState(110),[error,setError]=useState('');
 const [models,setModels]=useState<BabylonCadModels>({}),[busy,setBusy]=useState(false);
 const size=cabinetSize(spec),layout=spec.layout??emptyPanelLayout(),bounds=assemblyBounds(size.width,size.height),editable=!readOnly&&step!=='preview',selectedStructure=layout.structures.find(r=>r.id===selected),selectedLine=lines.find(l=>l.id===selected);
 const modelId=selectedLine?modelKey(selectedLine):null,selectedModel=modelId?models[modelId]:undefined;
 async function loadModel(file:File){if(readOnly||!modelId||busy)return;setBusy(true);setError('');try{const m=await importBabylonCad(file);setModels(old=>({...old,[modelId]:m}));}catch(e){setError(e instanceof Error?e.message:'Importação inválida.');}finally{setBusy(false);}}
 function commit(next:PanelLayout,patch:Partial<PanelSpecification>={}){if(!editable)return;onChange({...patch,layout:next});setError('');}
 function saveStructure(r:PanelLayout['structures'][number]){
  if(layout.structures.some(other=>other.id!==r.id&&overlap(other,r))){setError('A estrutura sobrepõe-se a outra. Escolha outra posição.');return;}
  if(Object.entries(layout.placements).some(([id,p])=>!isDoorLine(spec,id)&&p.width&&p.height&&r.kind==='duct'&&overlap(r,{x:p.x,y:p.y,width:p.width,height:p.height}))){setError('A calha sobrepõe-se a um equipamento com medidas conhecidas.');return;}
  commit({...layout,structures:layout.structures.some(x=>x.id===r.id)?layout.structures.map(x=>x.id===r.id?r:x):[...layout.structures,r]});setSelected(r.id);
 }
 function placeStructure(p:StructurePreset,x:number,y:number){if(step!=='interior'||!editable)return;if(layout.structures.length>=100){setError('Limite de 100 estruturas.');return;}try{saveStructure(makeStructure(p,length,vertical,x,y,bounds,crypto.randomUUID(),snap));}catch(e){setError(e instanceof Error?e.message:'Estrutura inválida.');}}
 function placeLine(id:string,x:number,y:number){
  if(!editable||!lines.some(l=>l.id===id&&isPhysicalUnit(l)))return;
  const line=lines.find(l=>l.id===id)!,key=modelKey(line),model=key?models[key]:undefined,old=layout.placements[id],w=old?.width??model?.sizeMm[0]??size.width/20,h=old?.height??model?.sizeMm[1]??size.height/15;
  if(w>bounds.width||h>bounds.height){setError('O componente não cabe na superfície.');return;}
  let pos=boundedPosition(x,y,w,h,bounds,snap);
  if(step==='interior'&&snap){const rail=layout.structures.filter(r=>r.kind==='rail'&&structureAxis(r)==='horizontal'&&r.x<=pos.x&&r.x+r.width>=pos.x+w).find(r=>Math.abs(r.y+r.height/2-(pos.y+h/2))<20);if(rail)pos=boundedPosition(pos.x,rail.y+rail.height/2-h/2,w,h,bounds,false);}
  if(old?.width&&old.height&&Object.entries(layout.placements).some(([other,p])=>other!==id&&isDoorLine(spec,other)===(step==='door')&&p.width&&p.height&&overlap({...pos,width:w,height:h},{x:p.x,y:p.y,width:p.width,height:p.height}))){setError('Sobreposição com outro equipamento.');return;}
  try{commit({...layout,placements:{...layout.placements,[id]:{...old,...pos}}},assignCadSurface(spec,id,step==='door'?'door':'interior',()=>crypto.randomUUID()));setSelected(id);}catch(e){setError(e instanceof Error?e.message:'Posição inválida.');}
 }
 function drop(id:string,x:number,y:number){const preset=structurePresets.find(p=>'structure:'+p.id===id);if(preset)placeStructure(preset,x,y);else placeLine(id,x,y);}
 function move(id:string,x:number,y:number){const r=layout.structures.find(v=>v.id===id);if(r)saveStructure(moveStructure(r,x,y,bounds,snap));else placeLine(id,x,y);}
 function remove(){if(!editable)return;const placements={...layout.placements};delete placements[selected];commit({...layout,placements,structures:layout.structures.filter(r=>r.id!==selected)});setSelected('');}
 function rotate(){if(!editable||!selectedStructure)return;try{saveStructure(rotateStructure(selectedStructure,bounds,snap));}catch(e){setError(e instanceof Error?e.message:'Rotação inválida.');}}
 function resize(value:number){if(!selectedStructure||!editable)return;const horizontal=structureAxis(selectedStructure)==='horizontal';saveStructure(resizeStructure(selectedStructure,'end',(horizontal?selectedStructure.x:selectedStructure.y)+value,bounds,snap));}
 function drag(e:React.DragEvent,id:string){e.dataTransfer.setData('application/x-tercis-babylon',id);e.dataTransfer.effectAllowed='copyMove';}
 return <PanelCadShell name={name} onClose={onClose}>
 <div className="pc-toolbar"><div className="pc-tabs">{([['door','1 · Porta'],['interior','2 · Interior'],['preview','3 · Visualização 3D']] as const).map(([v,label])=><Button key={v} variant={step===v?'primary':'ghost'} onClick={()=>{setStep(v);setSelected('');setError('');}}>{label}</Button>)}</div><span>Babylon.js · Montagem manual</span><Button onClick={onClose}>Voltar ao orçamento</Button></div>
 <div className="pc-workspace">
 <aside className="pc-library"><h3>{step==='interior'?'Estruturas e equipamentos':'Equipamentos'}</h3>
 {step==='interior'&&<><label>Comprimento de corte (mm)<Input type="number" min={50} max={10000} value={length} onChange={e=>setLength(Number(e.target.value))}/></label><label className="pb-toggle"><Checkbox checked={vertical} onChange={e=>setVertical(e.target.checked)}/> Vertical</label><div className="pb-structures">{structurePresets.map(p=><button type="button" className="pb-structure" key={p.id} draggable={editable} disabled={!editable} onDragStart={e=>drag(e,'structure:'+p.id)} onClick={()=>placeStructure(p,bounds.x,bounds.y)}><span className={'pb-structure-icon '+p.kind}/><span><strong>{p.name}</strong><small>{p.width} × {p.depth} mm · arrastar</small></span></button>)}</div></>}
 <div className="pc-actions">{onImport&&<Button size="sm" disabled={readOnly} onClick={onImport}>Importar BOM</Button>}{onCatalog&&<Button size="sm" disabled={readOnly} onClick={onCatalog}>Catálogo</Button>}</div>
 <div className="pc-library-grid">{lines.filter(l=>l.id&&isPhysicalUnit(l)).slice(0,200).map(l=><button type="button" key={l.id} className={'pc-part '+(selected===l.id?'is-selected':'')} draggable={editable} onDragStart={e=>drag(e,l.id!)} onClick={()=>setSelected(l.id!)}><img alt="" width={54} height={66} src={deviceArtworkUri(resolvePanelRender(inferPanelType(l),layout.placements[l.id!]?.width??null).key)}/><strong>{l.reference||l.code||l.description}</strong><small>{l.quantity} un.</small></button>)}</div>{!lines.length&&<p>Adicione equipamentos do catálogo para os montar.</p>}
 </aside><main className="pc-canvas"><div className="pc-canvas-heading"><span>{step==='door'?'Face da porta':step==='interior'?'Chapa de montagem':'Quadro completo'}</span><small>{size.width} × {size.height} × {size.depth} mm{size.provisional?' · desenho provisório':''}</small></div>
 <div className="pc-viewport"><PanelBabylonViewport spec={spec} layout={layout} lines={lines} step={step} selected={selected} readOnly={readOnly} angle={angle} models={models} onSelect={setSelected} onMove={move} onDrop={drop}/></div>
 <div className="pc-canvas-footer"><span>{step==='preview'?'Rode com o rato · zoom com a roda':'Arraste da biblioteca · mova diretamente na superfície'}</span>{step==='preview'&&<label className="pc-door-controls">Porta <input type="range" min={0} max={135} value={angle} onChange={e=>setAngle(Number(e.target.value))}/>{angle}°</label>}<Button size="sm" disabled={step==='preview'} onClick={()=>setStep(step==='door'?'interior':'preview')}>Seguinte</Button></div></main>
 <aside className="pc-inspector"><h3>Propriedades</h3><details open><summary>Armário paramétrico</summary><div className="pc-fields">{(['width','height','depth'] as const).map(k=><label key={k}>{({width:'Largura',height:'Altura',depth:'Profundidade'})[k]} (mm)<Input type="number" min={50} max={10000} disabled={readOnly} value={spec[k]??size[k]} onChange={e=>{const n=Number(e.target.value);if(Number.isFinite(n)&&n>=50&&n<=10000)onChange({[k]:n,dimensions_verified:false});}}/></label>)}</div><small>800 × 1000 × 300 mm são valores iniciais de desenho, não medidas oficiais. As alterações atualizam o modelo automaticamente.</small></details>
 <label className="pb-toggle"><Checkbox checked={snap} onChange={e=>setSnap(e.target.checked)}/> Encaixe / grelha 5 mm</label>
 {selectedStructure&&<details open><summary>{selectedStructure.label}</summary><label>Comprimento (mm)<Input key={selectedStructure.id+':'+selectedStructure.width+':'+selectedStructure.height} type="number" min={50} defaultValue={Math.max(selectedStructure.width,selectedStructure.height)} disabled={!editable} onBlur={e=>resize(Number(e.target.value))}/></label><div className="pc-actions"><Button size="sm" disabled={!editable} onClick={rotate}>Rodar 90°</Button><Button size="sm" disabled={!editable} onClick={remove}>Retirar</Button></div></details>}
 {selectedLine&&<details open><summary>{selectedLine.reference||selectedLine.description}</summary><p>{selectedLine.brand||'Fabricante não definido'}</p><small>Uma posição por linha BOM nesta versão.</small><div className="pc-model-input">{modelId?<><strong>{selectedModel?selectedModel.name:'Modelo genérico'}</strong><label>Importar CAD (STEP ou GLB)<input aria-label="Importar modelo CAD para Babylon" type="file" accept=".step,.stp,.glb" disabled={readOnly||busy} onChange={e=>{const f=e.target.files?.[0];e.target.value='';if(f)void loadModel(f);}}/></label>{busy&&<span role="status">A converter modelo…</span>}{selectedModel&&<><small>Geometria: {selectedModel.sizeMm.map(n=>n.toFixed(1)).join(' × ')} mm. Confirme no catálogo técnico.</small><Button size="sm" disabled={readOnly} onClick={()=>setModels(old=>Object.fromEntries(Object.entries(old).filter(([k])=>k!==modelId)))}>Retirar modelo CAD</Button></>}<small>Modelo disponível nesta sessão; materiais de cor preservados, texturas não importadas.</small></>:<small>Associe fabricante e referência para importar o modelo.</small>}</div><Button size="sm" disabled={!editable} onClick={remove}>Retirar do desenho</Button></details>}
 {error&&<p role="alert" className="qs-danger">{error}</p>}<p className="pc-note">Montagem geométrica. As medidas nominais e representações provisórias não certificam a instalação elétrica.</p></aside>
 </div></PanelCadShell>;
}
