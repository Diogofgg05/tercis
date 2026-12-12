import {useEffect,useRef,useState} from 'react';
import {ArcRotateCamera} from '@babylonjs/core/Cameras/arcRotateCamera';
import {ArcRotateCameraPointersInput} from '@babylonjs/core/Cameras/Inputs/arcRotateCameraPointersInput';
import {Camera} from '@babylonjs/core/Cameras/camera';
import {Color3,Color4} from '@babylonjs/core/Maths/math.color';
import {Vector3} from '@babylonjs/core/Maths/math.vector';
import {Plane} from '@babylonjs/core/Maths/math.plane';
import {Engine} from '@babylonjs/core/Engines/engine';
import {Scene} from '@babylonjs/core/scene';
import {HemisphericLight} from '@babylonjs/core/Lights/hemisphericLight';
import {DirectionalLight} from '@babylonjs/core/Lights/directionalLight';
import {HighlightLayer} from '@babylonjs/core/Layers/highlightLayer';
import {Mesh} from '@babylonjs/core/Meshes/mesh';
import {InstancedMesh} from '@babylonjs/core/Meshes/instancedMesh';
import {TransformNode} from '@babylonjs/core/Meshes/transformNode';
import {PointerDragBehavior} from '@babylonjs/core/Behaviors/Meshes/pointerDragBehavior';
import {PointerEventTypes} from '@babylonjs/core/Events/pointerEvents';
import {CreateSphere} from '@babylonjs/core/Meshes/Builders/sphereBuilder';
import {CreateLineSystem,CreateLines} from '@babylonjs/core/Meshes/Builders/linesBuilder';
import '@babylonjs/core/Culling/ray';
import '@babylonjs/core/Rendering/outlineRenderer';
import '@babylonjs/core/Layers/effectLayerSceneComponent';
const MeshBuilder={CreateSphere,CreateLineSystem,CreateLines};
import {cabinetGeometry,doorGeometry,entityGeometry,ghostMaterial,importedEntityGeometry,material,previewGeometry} from './panelBabylonGeometry';
import type {BabylonCadModel} from './panelBabylonImport';
import {CadSpatialIndex,constrain} from './panelCadConstraints';
import type {Placement} from './panelCadConstraints';
import {footprint,inside} from './panelCadModel';
import type {CadDocument,CadEntity} from './panelCadModel';
export type CadView='front'|'back'|'left'|'right'|'top'|'iso';
export type CadViewportCommand={id:number;action:'fit'|'selection'|'view';view?:CadView};
type Props={models?:Record<string,BabylonCadModel>;document:CadDocument;surface:'plate'|'door'|'final';selected:string[];pending:CadEntity|null;readOnly:boolean;grid:number;showGrid:boolean;doorAngle:number;command:CadViewportCommand;pan:boolean;onSelect:(id:string,extend:boolean)=>void;onSelectMany:(ids:string[],extend:boolean)=>void;onPlace:(e:CadEntity)=>void;onMove:(e:CadEntity)=>void;onPreview:(p:Placement|null)=>void;onCancel:()=>void};
type Runtime={engine:Engine;scene:Scene;camera:ArcRotateCamera;highlight:HighlightLayer;roots:Map<string,{signature:string;mesh:Mesh;model?:BabylonCadModel}>;cabinet?:TransformNode;door?:TransformNode;cabinetKey?:string;doorKey?:string;ghost?:Mesh;handles:Mesh[];grid?:Mesh;gridKey?:string;cancelDrag?:()=>void};
export function PanelBabylonViewport(props:Props){
 const canvas=useRef<HTMLCanvasElement>(null),latest=useRef(props),[runtime,setRuntime]=useState<Runtime>(),[error,setError]=useState('');latest.current=props;
 const marquee=useRef<{start:{x:number;y:number};screen:{x:number;y:number};extend:boolean}|null>(null),[selectionBox,setSelectionBox]=useState<{left:number;top:number;width:number;height:number}|null>(null);
 useEffect(()=>{
  const element=canvas.current;if(!element)return;let r:Runtime|undefined;
  try{
   const engine=new Engine(element,true,{preserveDrawingBuffer:true,stencil:true,adaptToDeviceRatio:false},false),scene=new Scene(engine);
   scene.clearColor=new Color4(.89,.92,.92,1);scene.ambientColor=new Color3(.7,.74,.75);
   const camera=new ArcRotateCamera('Câmara CAD',-Math.PI/2,Math.PI/2,1500,Vector3.Zero(),scene);camera.minZ=1;camera.maxZ=50000;camera.lowerRadiusLimit=50;camera.upperRadiusLimit=30000;camera.wheelDeltaPercentage=.08;camera.panningSensibility=1;camera.inertia=.45;camera.attachControl(element,true);(camera.inputs.attached.pointers as ArcRotateCameraPointersInput).buttons=[1,2];
   new HemisphericLight('Luz ambiente',new Vector3(0,1,-1),scene).intensity=1.1;const sun=new DirectionalLight('Luz direcional',new Vector3(.3,-.6,1),scene);sun.intensity=2;sun.position.set(-1000,1500,-2000);
   scene.imageProcessingConfiguration.toneMappingEnabled=true;scene.imageProcessingConfiguration.exposure=1.1;scene.imageProcessingConfiguration.contrast=1.12;
   const highlight=new HighlightLayer('Seleção',scene);r={engine,scene,camera,highlight,roots:new Map(),handles:[]};const active=r;
   engine.setHardwareScalingLevel(Math.max(1,(window.devicePixelRatio||1)/1.5));
   const resize=new ResizeObserver(()=>{engine.resize();if(camera.mode===Camera.ORTHOGRAPHIC_CAMERA)fit(active,latest.current.document);});resize.observe(element);
   engine.runRenderLoop(()=>scene.render());
   scene.onPointerObservable.add(info=>{
    const p=latest.current,event=info.event as PointerEvent,mesh=info.pickInfo?.pickedMesh,selection=marquee.current;
    if(selection&&info.type===PointerEventTypes.POINTERMOVE){const bounds=element.getBoundingClientRect(),x=event.clientX-bounds.x,y=event.clientY-bounds.y;setSelectionBox({left:Math.min(x,selection.screen.x),top:Math.min(y,selection.screen.y),width:Math.abs(x-selection.screen.x),height:Math.abs(y-selection.screen.y)});return;}
    if(selection&&info.type===PointerEventTypes.POINTERUP){const end=surfacePoint(active,event.clientX,event.clientY);if(end&&Math.abs(end.x-selection.start.x)+Math.abs(end.y-selection.start.y)>3){const minX=Math.min(end.x,selection.start.x),maxX=Math.max(end.x,selection.start.x),minY=Math.min(end.y,selection.start.y),maxY=Math.max(end.y,selection.start.y);p.onSelectMany(p.document.entities.filter(e=>{const f=footprint(e);return e.surface===p.surface&&e.x>=minX&&e.y>=minY&&e.x+f.width<=maxX&&e.y+f.height<=maxY;}).map(e=>e.id),selection.extend);}marquee.current=null;setSelectionBox(null);return;}
    if(info.type!==PointerEventTypes.POINTERDOWN)return;
    if(p.pending&&event.button===0){const point=surfacePoint(active,event.clientX,event.clientY);if(point){const f=footprint(p.pending),placement=constrain(p.document,p.pending,point.x-f.width/2,point.y-f.height/2,p.grid,tolerance(active));if(placement.valid)p.onPlace(placement.entity);else p.onPreview(placement);}return;}
    if(event.button===0&&!mesh?.metadata?.resizeId){const id=mesh?.metadata?.cadId;if(id)p.onSelect(id,event.shiftKey);else if(!p.pan&&p.surface!=='final'){const point=surfacePoint(active,event.clientX,event.clientY),bounds=element.getBoundingClientRect();if(point)marquee.current={start:point,screen:{x:event.clientX-bounds.x,y:event.clientY-bounds.y},extend:event.shiftKey};if(!event.shiftKey)p.onSelect('',false);}}
   });
   const cancel=(e:KeyboardEvent)=>{if(e.key==='Escape'){marquee.current=null;setSelectionBox(null);active.cancelDrag?.();latest.current.onCancel();}};window.addEventListener('keydown',cancel);
   camera.inputs.removeByType('ArcRotateCameraMouseWheelInput');
   const wheel=(event:WheelEvent)=>{event.preventDefault();const factor=event.deltaY>0?1.12:1/1.12;if(camera.mode===Camera.ORTHOGRAPHIC_CAMERA){const before=surfacePoint(active,event.clientX,event.clientY),top=Math.max(15,Math.min(15000,(camera.orthoTop??500)*factor)),aspect=engine.getRenderWidth()/engine.getRenderHeight();camera.orthoTop=top;camera.orthoBottom=-top;camera.orthoLeft=-top*aspect;camera.orthoRight=top*aspect;camera.getProjectionMatrix(true);const after=surfacePoint(active,event.clientX,event.clientY);if(before&&after)camera.target.addInPlace(new Vector3(before.x-after.x,after.y-before.y,0));}else camera.radius=Math.max(50,Math.min(30000,camera.radius*factor));};
   element.addEventListener('wheel',wheel,{passive:false});setRuntime(active);fit(active,latest.current.document);
   return()=>{window.removeEventListener('keydown',cancel);element.removeEventListener('wheel',wheel);resize.disconnect();engine.stopRenderLoop();scene.dispose();engine.dispose();};
  }catch(e){r?.scene.dispose();r?.engine.dispose();setError(e instanceof Error?e.message:String(e));}
 },[]);
 useEffect(()=>{
  if(!runtime)return;const r=runtime,doc=props.document,c=doc.cabinet,key=JSON.stringify(c);
  if(key!==r.cabinetKey){const dimensionsChanged=r.cabinetKey&&JSON.stringify(JSON.parse(r.cabinetKey) as typeof c)!==key;r.cabinet?.dispose(false);r.cabinet=cabinetGeometry(r.scene,doc);r.cabinetKey=key;if(dimensionsChanged)fit(r,doc);}
  r.cabinet?.setEnabled(props.surface!=='door');
  const doorKey=key+':'+props.surface+':'+props.doorAngle;
  if(doorKey!==r.doorKey){for(const node of r.roots.values())node.mesh.parent=null;r.door?.dispose(false);r.door=doorGeometry(r.scene,doc,props.doorAngle,props.surface==='door');r.doorKey=doorKey;}
  r.door?.setEnabled(props.surface!=='plate');
  const ids=new Set(doc.entities.map(e=>e.id));for(const [id,value] of r.roots)if(!ids.has(id)){value.mesh.dispose(false);r.roots.delete(id);}
  for(const entity of doc.entities){
   const detail=doc.entities.length>250&&!props.selected.includes(entity.id)?'compact':'full',imported=props.models?.[entity.id],signature=JSON.stringify(entity)+':'+c.width+':'+c.height+':'+detail;let node=r.roots.get(entity.id);
   if(!node||node.signature!==signature||node.model!==imported){node?.mesh.dispose(false);const mesh=imported?importedEntityGeometry(r.scene,entity,doc,imported):entityGeometry(r.scene,entity,doc,detail);node={signature,mesh,model:imported};r.roots.set(entity.id,node);attachDrag(r,mesh,entity.id,latest);}
   const root=node.mesh;root.parent=null;const f=footprint(entity);root.position.set(entity.x+f.width/2-c.width/2,c.height/2-entity.y-f.height/2,0);
   if(entity.surface==='door'&&props.surface==='final'&&r.door){const leafIndex=c.doors==='double'&&entity.x+f.width/2>c.width/2?1:0,sign=c.doors==='double'?(leafIndex===0?1:-1):c.hinge==='left'?1:-1;root.parent=r.door.getChildTransformNodes(true).find(n=>n.name==='Folha '+leafIndex)??r.door;root.position.x+=sign*c.width/2;root.position.z=-4;}
   root.setEnabled(props.surface==='final'||entity.surface===props.surface);
   const behavior=root.getBehaviorByName('PointerDrag') as PointerDragBehavior|null;if(behavior)behavior.enabled=!props.readOnly&&props.surface!=='final'&&!entity.locked&&!props.pending&&!props.pan;
  }
  const gridKey=[c.width,c.height,props.grid,props.showGrid,props.surface].join(':');
  if(r.gridKey!==gridKey){r.grid?.dispose();r.grid=undefined;r.gridKey=gridKey;if(props.showGrid&&props.surface!=='final'){
   const step=Math.max(props.grid||5,Math.ceil(Math.max(c.width,c.height)/100/5)*5),lines:Vector3[][]=[];
   for(let x=20;x<c.width-20;x+=step)lines.push([new Vector3(x-c.width/2,c.height/2-20,-.5),new Vector3(x-c.width/2,-c.height/2+20,-.5)]);
   for(let y=20;y<c.height-20;y+=step)lines.push([new Vector3(-c.width/2+20,c.height/2-y,-.5),new Vector3(c.width/2-20,c.height/2-y,-.5)]);
   const mesh=MeshBuilder.CreateLineSystem('Grelha mm',{lines},r.scene);mesh.color=new Color3(.41,.5,.5);mesh.alpha=.3;mesh.isPickable=false;r.grid=mesh;
  }}
 },[runtime,props.models,props.selected,props.document,props.surface,props.doorAngle,props.readOnly,props.pending,props.pan,props.grid,props.showGrid]);
 useEffect(()=>{if(runtime&&props.surface==='final')fit(runtime,latest.current.document);},[runtime,props.doorAngle,props.surface]);
 useEffect(()=>{
  if(!runtime)return;const r=runtime;r.highlight.removeAllMeshes();for(const value of r.roots.values())for(const mesh of value.mesh.getChildMeshes()){mesh.renderOutline=false;}for(const id of props.selected)for(const mesh of r.roots.get(id)?.mesh.getChildMeshes()??[]){if(mesh instanceof InstancedMesh){mesh.renderOutline=true;mesh.outlineColor=new Color3(.05,.6,.4);mesh.outlineWidth=1;}else if(mesh instanceof Mesh)r.highlight.addMesh(mesh,new Color3(.05,.6,.4));}
  for(const h of r.handles)h.dispose();r.handles=[];
  if(props.readOnly||props.surface==='final'||props.selected.length!==1)return;
  const entity=props.document.entities.find(e=>e.id===props.selected[0]);if(!entity||entity.locked||!['rail','duct'].includes(entity.kind))return;
  for(const end of ['start','end'] as const){
   const f=footprint(entity),handle=MeshBuilder.CreateSphere('Redimensionar '+end,{diameter:Math.max(9,tolerance(r)*.65),segments:8},r.scene),horizontal=entity.rotation===0;
   handle.position.set(entity.x+(horizontal?(end==='start'?0:f.width):f.width/2)-props.document.cabinet.width/2,props.document.cabinet.height/2-entity.y-(horizontal?f.height/2:end==='start'?0:f.height),-entity.depth-8);
   handle.material=material(r.scene,'#078259');handle.metadata={resizeId:entity.id};r.handles.push(handle);
   const drag=new PointerDragBehavior({dragPlaneNormal:new Vector3(0,0,1)});drag.moveAttached=false;drag.useObjectOrientationForDragging=false;handle.addBehavior(drag);
   let start=Vector3.Zero(),candidate=entity,valid=false,cancelled=false;
   drag.onDragStartObservable.add(ev=>{start=ev.dragPlanePoint.clone();candidate=entity;valid=false;cancelled=false;r.cancelDrag=()=>{cancelled=true;latest.current.onPreview(null);};});
   drag.onDragObservable.add(ev=>{const p=latest.current,delta=horizontal?ev.dragPlanePoint.x-start.x:-(ev.dragPlanePoint.y-start.y),step=p.grid||.1,length=Math.max(10,Math.round((entity.width+(end==='end'?delta:-delta))/step)*step);candidate={...entity,width:length,...(end==='start'?(horizontal?{x:entity.x+entity.width-length}:{y:entity.y+entity.width-length}):{})};valid=inside(candidate,p.document)&&new CadSpatialIndex(p.document).overlaps(candidate).length===0;const nextF=footprint(candidate);const children=p.document.entities.filter(e=>e.railId===candidate.id);if(children.some(e=>{const ef=footprint(e);return e.x<candidate.x||e.y<candidate.y-ef.height||e.x+ef.width>candidate.x+nextF.width&&horizontal||e.y+ef.height>candidate.y+nextF.height&&!horizontal;}))valid=false;p.onPreview({entity:candidate,valid,reason:valid?'Comprimento: '+length+' mm':'Comprimento inválido ou componente fora do carril.',guides:[]});const node=r.roots.get(entity.id)?.mesh;if(node){node.scaling.x=length/entity.width;node.position.x=candidate.x+nextF.width/2-p.document.cabinet.width/2;node.position.y=p.document.cabinet.height/2-candidate.y-nextF.height/2;}});
   drag.onDragEndObservable.add(()=>{const node=r.roots.get(entity.id);if(node){node.mesh.scaling.x=1;node.signature='';}r.cancelDrag=undefined;if(valid&&!cancelled)latest.current.onMove(candidate);else latest.current.onMove(entity);latest.current.onPreview(null);});
  }
 },[runtime,props.models,props.selected,props.document,props.surface,props.readOnly]);
 useEffect(()=>{if(!runtime)return;const r=runtime,p=latest.current;if(props.surface==='final'){r.camera.mode=Camera.PERSPECTIVE_CAMERA;setView(r,'iso');}else{r.camera.mode=Camera.ORTHOGRAPHIC_CAMERA;setView(r,'front');}fit(r,p.document);},[runtime,props.surface]);
 useEffect(()=>{if(!runtime)return;const command=props.command,p=latest.current;if(command.action==='view')setView(runtime,command.view??'front');if(command.action==='selection'){const list=p.document.entities.filter(e=>p.selected.includes(e.id));if(list.length){const minX=Math.min(...list.map(e=>e.x)),minY=Math.min(...list.map(e=>e.y)),maxX=Math.max(...list.map(e=>e.x+footprint(e).width)),maxY=Math.max(...list.map(e=>e.y+footprint(e).height));fit(runtime,p.document,{x:minX,y:minY,width:maxX-minX,height:maxY-minY});return;}}fit(runtime,p.document);},[runtime,props.command]); // Selection alone never resets the camera.
 useEffect(()=>{if(runtime)(runtime.camera.inputs.attached.pointers as ArcRotateCameraPointersInput).buttons=props.pan?[0,1,2]:[1,2];},[runtime,props.pan]);
 function previewAt(clientX:number,clientY:number){if(!runtime||!props.pending)return;const point=surfacePoint(runtime,clientX,clientY);if(!point)return;const f=footprint(props.pending),placement=constrain(props.document,props.pending,point.x-f.width/2,point.y-f.height/2,props.grid,tolerance(runtime));props.onPreview(placement);const ghost=runtime.ghost??previewGeometry(runtime.scene,placement.entity,props.document);ghost.position.set(placement.entity.x+f.width/2-props.document.cabinet.width/2,props.document.cabinet.height/2-placement.entity.y-f.height/2,0);for(const mesh of ghost.getChildMeshes()){mesh.material=ghostMaterial(runtime.scene,placement.valid);mesh.isPickable=false;}ghost.isPickable=false;runtime.ghost=ghost;}
 useEffect(()=>{if(!props.pending&&runtime){runtime.ghost?.dispose(false);runtime.ghost=undefined;}},[runtime,props.pending]);
 return <div className="pb-viewport" data-engine="babylon" onDragOver={e=>{if(!props.readOnly&&props.surface!=='final'){e.preventDefault();previewAt(e.clientX,e.clientY);}}} onDrop={e=>{e.preventDefault();if(!runtime||props.readOnly||!props.pending)return;const point=surfacePoint(runtime,e.clientX,e.clientY);if(point){const f=footprint(props.pending),result=constrain(props.document,props.pending,point.x-f.width/2,point.y-f.height/2,props.grid,tolerance(runtime));if(result.valid)props.onPlace(result.entity);else props.onPreview(result);}}} onPointerMove={e=>{if(props.pending)previewAt(e.clientX,e.clientY);}}>
  <canvas ref={canvas} aria-label="Área de montagem Babylon.js" tabIndex={0}/>{error&&<div className="pb-webgl-error" role="alert">Não foi possível iniciar WebGL: {error}</div>}
  {selectionBox&&<div className="pb-selection-box" style={selectionBox}/>}
  <div className="pb-viewcube" aria-label="ViewCube">{(['front','back','left','right','top','iso'] as const).map((view,i)=><button type="button" key={view} onClick={()=>{if(runtime){setView(runtime,view);fit(runtime,props.document);}}}>{['Frente','Trás','Esquerda','Direita','Topo','3D'][i]}</button>)}</div>
 </div>;
}
function setView(r:Runtime,view:CadView){const angles:Record<CadView,[number,number]>={front:[-Math.PI/2,Math.PI/2],back:[Math.PI/2,Math.PI/2],left:[-Math.PI,Math.PI/2],right:[0,Math.PI/2],top:[-Math.PI/2,.01],iso:[-Math.PI/2-.55,Math.PI/2-.3]};[r.camera.alpha,r.camera.beta]=angles[view];}
function fit(r:Runtime,doc:CadDocument,rect?:{x:number;y:number;width:number;height:number}){
 const c=doc.cabinet,aspect=Math.max(.1,r.engine.getRenderWidth()/Math.max(1,r.engine.getRenderHeight())),w=rect?.width??c.width,h=rect?.height??c.height;let extent=Math.max(h,w/aspect)*.65;
 r.camera.target.copyFrom(rect?new Vector3(rect.x+w/2-c.width/2,c.height/2-rect.y-h/2,0):Vector3.Zero());
 if(!rect){
  let min=new Vector3(Infinity,Infinity,Infinity),max=new Vector3(-Infinity,-Infinity,-Infinity);const points:Vector3[]=[];
  for(const mesh of r.scene.meshes)if(mesh.isEnabled()&&mesh.isVisible&&mesh.getTotalVertices()>0&&!mesh.name.startsWith('Redimensionar')&&mesh!==r.grid&&mesh.parent!==r.ghost){mesh.computeWorldMatrix(true);const bounds=mesh.getBoundingInfo().boundingBox;min=Vector3.Minimize(min,bounds.minimumWorld);max=Vector3.Maximize(max,bounds.maximumWorld);points.push(...bounds.vectorsWorld);}
  if(Number.isFinite(min.x)){const center=min.add(max).scale(.5);r.camera.target.copyFrom(center);const view=r.camera.getViewMatrix(true);let vw=0,vh=0;for(const p of points){const v=Vector3.TransformCoordinates(p,view);vw=Math.max(vw,Math.abs(v.x));vh=Math.max(vh,Math.abs(v.y));}extent=Math.max(vh,vw/aspect)*1.18;if(r.camera.mode===Camera.PERSPECTIVE_CAMERA){const fov=Math.min(r.camera.fov,2*Math.atan(Math.tan(r.camera.fov/2)*aspect));r.camera.radius=Math.max(100,Vector3.Distance(min,max)/2/Math.sin(fov/2)*1.08);}}
 }
 if(r.camera.mode===Camera.ORTHOGRAPHIC_CAMERA||rect)r.camera.radius=Math.max(100,extent/Math.tan(r.camera.fov/2)*1.5);
 r.camera.orthoTop=extent;r.camera.orthoBottom=-extent;r.camera.orthoLeft=-extent*aspect;r.camera.orthoRight=extent*aspect;
}
function surfacePoint(r:Runtime,clientX:number,clientY:number){const rect=r.engine.getRenderingCanvas()!.getBoundingClientRect(),ray=r.scene.createPickingRay((clientX-rect.left)*r.engine.getRenderWidth()/rect.width,(clientY-rect.top)*r.engine.getRenderHeight()/rect.height,null,r.camera),distance=ray.intersectsPlane(new Plane(0,0,1,0));if(distance===null)return null;const p=ray.origin.add(ray.direction.scale(distance)),c=latestCabinet(r);return {x:p.x+c.width/2,y:c.height/2-p.y};}
function latestCabinet(r:Runtime):CadDocument['cabinet']{return JSON.parse(r.cabinetKey??'{"width":600,"height":800}') as CadDocument['cabinet'];}
function tolerance(r:Runtime){return Math.max(2,Math.min(30,Math.abs((r.camera.orthoTop??500)-(r.camera.orthoBottom??-500))/Math.max(1,r.engine.getRenderHeight())*10));}
function attachDrag(r:Runtime,mesh:Mesh,id:string,latest:{current:Props}){
 const drag=new PointerDragBehavior({dragPlaneNormal:new Vector3(0,0,1)});drag.moveAttached=false;drag.useObjectOrientationForDragging=false;drag.updateDragPlane=false;mesh.addBehavior(drag);
 let start=Vector3.Zero(),original:CadEntity|undefined,result:Placement|undefined,cancelled=false;
 drag.onDragStartObservable.add(ev=>{const p=latest.current;original=p.document.entities.find(e=>e.id===id);start=ev.dragPlanePoint.clone();result=undefined;cancelled=false;p.onSelect(id,(ev.pointerInfo?.event as PointerEvent|undefined)?.shiftKey??false);r.cancelDrag=()=>{cancelled=true;restore();p.onPreview(null);};});
 function restore(){const p=latest.current;if(!original)return;for(const e of p.document.entities.filter(e=>e.id===id||e.railId===id)){const node=r.roots.get(e.id)?.mesh,f=footprint(e);if(node)node.position.set(e.x+f.width/2-p.document.cabinet.width/2,p.document.cabinet.height/2-e.y-f.height/2,0);}}
 drag.onDragObservable.add(ev=>{const p=latest.current;if(!original||cancelled)return;const ignore=new Set(p.document.entities.filter(e=>e.railId===id).map(e=>e.id));result=constrain(p.document,original,original.x+ev.dragPlanePoint.x-start.x,original.y-ev.dragPlanePoint.y+start.y,p.grid,tolerance(r),new CadSpatialIndex(p.document),ignore);
  const dx=result.entity.x-original.x,dy=result.entity.y-original.y;for(const child of p.document.entities.filter(e=>e.railId===id)){const next={...child,x:child.x+dx,y:child.y+dy};if(!inside(next,p.document)||new CadSpatialIndex(p.document).overlaps(next,new Set([id,...ignore])).length)result.valid=false;const node=r.roots.get(child.id)?.mesh,f=footprint(next);if(node)node.position.set(next.x+f.width/2-p.document.cabinet.width/2,p.document.cabinet.height/2-next.y-f.height/2,0);}
  const f=footprint(result.entity);mesh.position.set(result.entity.x+f.width/2-p.document.cabinet.width/2,p.document.cabinet.height/2-result.entity.y-f.height/2,0);p.onPreview(result);
 });
 drag.onDragEndObservable.add(()=>{r.cancelDrag=undefined;if(result?.valid&&!cancelled)latest.current.onMove(result.entity);else restore();latest.current.onPreview(null);});
}
